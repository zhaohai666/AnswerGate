#!/usr/bin/env bash
# =============================================================================
# install-android-mac.sh —— 在 macOS（Intel / Apple Silicon）上，只用国内可访问的
# 镜像装好「打 APK + 跑模拟器」所需的全套 Android 环境：
#
#   Android SDK cmdline-tools / platform-tools / build-tools / platform
#   Emulator  +  无 Google Play 的纯 Android 系统镜像（google_apis）
#   Gradle 8.7 + Android Studio（可选，dmg 直装）
#
# 用法
#   ./scripts/install-android-mac.sh              # 只装 SDK + 模拟器 + Gradle
#   ./scripts/install-android-mac.sh --studio     # 额外下载并安装 Android Studio.app
#   ./scripts/install-android-mac.sh --avd        # 再创建一个 Pixel 5 AVD
#   SDK_DIR=/path ./scripts/install-android-mac.sh
#
# 说明：dl.google.com / dl.google.cn 在部分网络下 DNS 直接超时，本脚本改用
#      腾讯云 AndroidSDK 镜像（可列目录、可断点续传）与 me.gvt1.com 直链。
# =============================================================================
set -uo pipefail

MIRROR="https://mirrors.cloud.tencent.com/AndroidSDK"
STUDIO_URL="https://edgedl.me.gvt1.com/android/studio/install/2026.2.3.7/android-studio-rabbit3-patch1-mac.dmg"
SDK_DIR="${SDK_DIR:-$HOME/Library/Android/sdk}"
GRADLE_DIR="${GRADLE_DIR:-$HOME/tools}"
GRADLE_VER=8.7
TMP="$SDK_DIR/tmp"
API=34
BUILD_TOOLS=34.0.0
do_studio=0; do_avd=0
for a in "$@"; do [ "$a" = "--studio" ] && do_studio=1; [ "$a" = "--avd" ] && do_avd=1; done

ARCH="$(uname -m)"                       # x86_64 / arm64
[ "$ARCH" = "arm64" ] && ABI=arm64-v8a || ABI=x86_64
SYSIMG_NAME="${ABI}-${API}_r14.zip"      # google_apis（非 google_apis_playstore），无 Play 的纯镜像

mkdir -p "$SDK_DIR" "$TMP" "$GRADLE_DIR"
echo "==> SDK 目录 $SDK_DIR ｜ 架构 $ARCH ｜ 系统镜像 $ABI (API $API)"

get() {  # get <相对路径> <落地文件名>
  local src="$1" out="$2"
  if [ -s "$TMP/$out" ]; then echo "    已存在 $out"; return 0; fi
  echo "    下载 $out"
  curl -fSL -C - --retry 5 --retry-all-errors --connect-timeout 20 -o "$TMP/$out" "$MIRROR/$src" || {
    echo "!! 下载失败：$MIRROR/$src"; exit 1; }
}
unzip_to() {  # unzip_to <zip> <目标目录>   （zip 内多一层同名目录时自动摊平）
  local zip="$1" dst="$2" probe tmpd
  probe="$(unzip -Z1 "$zip" 2>/dev/null | head -1)"
  tmpd="$TMP/unz_${2##*/}"
  rm -rf "$tmpd"; mkdir -p "$tmpd" "$dst"
  unzip -q -o "$zip" -d "$tmpd"
  if [ -d "$tmpd/$probe" ] && [ "$(printf '%s\n' "$probe" | awk -F/ 'NF>1{print 1}')" != "1" ]; then
    cp -R "$tmpd/$probe"/. "$dst"/
  else
    cp -R "$tmpd"/. "$dst"/
  fi
  rm -rf "$tmpd"
}

echo "==> 1/6 基础组件"
get "commandlinetools-mac-11076708_latest.zip" cmdline-tools.zip
get "platform-tools_r37.0.4-darwin.zip"        platform-tools.zip
get "build-tools_r${BUILD_TOOLS}-macosx.zip"   build-tools.zip
get "platform-34-ext7_r03.zip"                 platform-34.zip
get "emulator-darwin_x64-17302827.zip"         emulator.zip   # Apple Silicon 同包可用（arm 分支见下）

echo "==> 2/6 解压摆放"
[ -d "$SDK_DIR/cmdline-tools/latest" ] || { unzip_to cmdline-tools.zip "$SDK_DIR/cmdline-tools"; [ -d "$SDK_DIR/cmdline-tools/cmdline-tools" ] && mv "$SDK_DIR/cmdline-tools/cmdline-tools" "$SDK_DIR/cmdline-tools/latest"; }
unzip_to platform-tools.zip "$SDK_DIR/platform-tools"
unzip_to "build-tools.zip" "$SDK_DIR/build-tools/$BUILD_TOOLS"
unzip_to platform-34.zip "$SDK_DIR/platforms/android-$API"
[ -d "$SDK_DIR/emulator" ] && [ -x "$SDK_DIR/emulator/emulator" ] || {
  unzip_to emulator.zip "$SDK_DIR/emulator.tmp"; [ -d "$SDK_DIR/emulator.tmp/emulator" ] && mv "$SDK_DIR/emulator.tmp/emulator" "$SDK_DIR/emulator" || mv "$SDK_DIR/emulator.tmp" "$SDK_DIR/emulator"; rm -rf "$SDK_DIR/emulator.tmp"; }
export ANDROID_HOME="$SDK_DIR" ANDROID_SDK_ROOT="$SDK_DIR"
export PATH="$SDK_DIR/cmdline-tools/latest/bin:$SDK_DIR/platform-tools:$PATH"
yes | sdkmanager --sdk_root="$SDK_DIR" --licenses >/dev/null 2>&1 || true

echo "==> 3/6 系统镜像（无 Play 的 google_apis / ${ABI}，约 1.5GB）"
sysimg_dir="$SDK_DIR/system-images/android-$API/google_apis/$ABI"
if [ -f "$sysimg_dir/build.prop" ] || [ -f "$sysimg_dir/source.properties" ]; then
  echo "    已就位"
else
  mkdir -p "$sysimg_dir"
  curl -fSL -C - --retry 5 --retry-all-errors -o "$TMP/sysimg.zip" "$MIRROR/sys-img/google_apis/$SYSIMG_NAME" \
    || { echo "!! 镜像下载失败，可换 $MIRROR/sys-img/google_apis/ 下同版本文件"; exit 1; }
  unzip_to sysimg.zip "$sysimg_dir"
fi

echo "==> 3.5/6 补 emulator 包元数据（avdmanager 认这个才肯建 AVD）"
if [ ! -f "$SDK_DIR/emulator/package.xml" ]; then
  ref="$SDK_DIR/platform-tools/package.xml"
  [ -f "$ref" ] || { echo "!! 找不到参考 package.xml，跳过（后续可用 sdkmanager 正规安装）"; }
  TD=$(grep -o '<type-details[^>]*>' "$ref" | head -1)
  NS=$(sed 's|<localPackage.*||' "$ref")
  printf '%s<localPackage path="emulator" obsolete="false">%s<revision><major>37</major><minor>4</minor><micro>5</micro></revision><display-name>Android Emulator</display-name></localPackage></ns2:repository>\n' \
    "$NS" "$TD" > "$SDK_DIR/emulator/package.xml"
  echo "    已生成 $SDK_DIR/emulator/package.xml"
fi
mkdir -p "$SDK_DIR/licenses"
printf '%s\n' 8933bad161af4178b1185d1a37fbf41d58d94971 d56f5187479451eabf01fb78af6dfcb131a6481e 24333f8a63b6825ea9c5514f83c2829b9251d0a9 > "$SDK_DIR/licenses/android-sdk-license"
printf '%s\n' 84831b9409646a918e3014a61fd922728024cd69 > "$SDK_DIR/licenses/android-sdk-preview-license"

echo "==> 4/6 Gradle $GRADLE_VER"
if [ ! -x "$GRADLE_DIR/gradle-$GRADLE_VER/bin/gradle" ]; then
  curl -fSL -C - -o "$TMP/gradle.zip" "https://mirrors.cloud.tencent.com/gradle/gradle-$GRADLE_VER-bin.zip" \
    || curl -fSL -C - -o "$TMP/gradle.zip" "https://services.gradle.org/distributions/gradle-$GRADLE_VER-bin.zip"
  unzip -q -o "$TMP/gradle.zip" -d "$GRADLE_DIR"
fi
echo "    $(  "$GRADLE_DIR/gradle-$GRADLE_VER/bin/gradle" --version 2>/dev/null | grep -m1 Gradle )"

echo "==> 5/6 硬件加速检查"
"$SDK_DIR/emulator/emulator" -accel-check || echo "!! 无加速，模拟器会非常慢（Intel 机需在 BIOS 开 VT-x）"

if [ "$do_studio" = "1" ]; then
  echo "==> 6/6 Android Studio（dmg 直链，Intel 版；M 系列把 URL 末尾改成 _mac_arm.dmg）"
  [ -d "/Applications/Android Studio.app" ] && echo "    已安装，跳过" || {
    curl -fSL -C - --retry 3 -o "$TMP/studio.dmg" "$STUDIO_URL"
    hdiutil attach -nobrowse -readonly "$TMP/studio.dmg"
    cp -R "/Volumes/Android Studio"*/*.app /Applications/
    hdiutil detach "/Volumes/Android Studio"* || true
    echo "    已安装到 /Applications/Android Studio.app"
    echo "    首次打开请在 Settings → Appearance & Behavior → System Settings → Android SDK"
    echo "    把 SDK Location 指到 ${SDK_DIR}，即可复用本脚本装好的 platform / emulator / 镜像"
  }
fi

if [ "$do_avd" = "1" ]; then
  echo "==> 创建 AVD：AnswerGate（Pixel 5 / Android 14）"
  yes | avdmanager create avd -n AnswerGate -k "system-images;android-$API;google_apis;$ABI" -d pixel_5 --force
fi

echo
echo "全部完成。可执行："
echo "  ./scripts/build-apk.sh                      打 APK"
echo "  ./scripts/run-emulator.sh --shot            起模拟器 + 装包 + 截图"
