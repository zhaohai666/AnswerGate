#!/usr/bin/env bash
# =============================================================================
# 答案之门 · 智慧大闯关 —— 一键打包 APK
#   ./scripts/build-apk.sh            # 出 debug + release（release 需 android/keystore.properties）
#   ./scripts/build-apk.sh --install   # 构建后用 adb 安装到已连接的手机/模拟器
#   ./scripts/build-apk.sh --verify    # 构建后跑题库自检
# 依赖：JDK 17、Android SDK（platforms;android-34、build-tools;34.0.0）、Gradle 8.7
#      国内网络：仓库走 maven.aliyun.com 镜像，SDK 包可从 mirrors.cloud.tencent.com/AndroidSDK 取
# =============================================================================
set -euo pipefail
cd "$(dirname "$0")/.."
ROOT="$PWD"
ANDROID_PROJ="$ROOT/android"
OUT="$ROOT/dist/apk"

# ---------- 环境自检 ----------
pick_java() {
  if [ -n "${JAVA_HOME:-}" ] && [ -x "$JAVA_HOME/bin/java" ]; then echo "$JAVA_HOME"; return; fi
  for c in /Library/Java/JavaVirtualMachines/jdk-17*/Contents/Home "$HOME/Library/Java/JavaVirtualMachines/*/Contents/Home" /usr/local/opt/openjdk@17; do
    [ -x "$c/bin/java" ] && { echo "$c"; return; }
  done
  /usr/libexec/java_home -v 17 2>/dev/null || true
}
JAVA_HOME_PICKED="$(pick_java)"
[ -n "$JAVA_HOME_PICKED" ] || { echo "!! 未找到 JDK 17，请安装后重试"; exit 1; }
export JAVA_HOME="$JAVA_HOME_PICKED"

guess_sdk() {
  for c in "${ANDROID_HOME:-}" "${ANDROID_SDK_ROOT:-}" "$HOME/Library/Android/sdk" /usr/local/share/android-sdk "$HOME/Android/Sdk" "${LOCALAPPDATA:-}/Android/Sdk" "$HOME/AppData/Local/Android/Sdk"; do
    [ -n "$c" ] && [ -d "$c/platforms" ] && { echo "$c"; return; }
  done
  echo ""
}
SDK="$(guess_sdk)"
[ -n "$SDK" ] || { echo "!! 未找到 Android SDK（需要 platforms/android-34 与 build-tools/34.0.0）"; exit 1; }
SDK="$(printf '%s' "$SDK" | sed 's|\\|/|g')"
export ANDROID_HOME="$SDK"; export ANDROID_SDK_ROOT="$SDK"
# Windows 路径含盘符冒号，写进 Java properties 必须转义
SDK_PROP="$(printf '%s' "$SDK" | sed 's|:|\\:|g')"
echo "sdk.dir=$SDK_PROP" > "$ANDROID_PROJ/local.properties"
[ -f "$SDK/platforms/android-34/android.jar" ] || echo "!! 缺少 platforms/android-34"
[ -d "$SDK/build-tools/34.0.0" ] || echo "!! 缺少 build-tools/34.0.0"

GRADLE_BIN="${GRADLE_BIN:-}"
if [ -z "$GRADLE_BIN" ]; then
  for c in "$HOME/tools/gradle-8.7/bin/gradle" /usr/local/bin/gradle "$ROOT/android/gradlew"; do
    [ -x "$c" ] && { GRADLE_BIN="$c"; break; }
  done
fi
[ -n "$GRADLE_BIN" ] || { echo "!! 未找到 gradle（可安装 Gradle 8.7+，或设置 GRADLE_BIN 指向 gradle.bat / gradle，或在 Android Studio 中直接构建 android/）"; exit 1; }
echo "==> JAVA_HOME=$JAVA_HOME"
echo "==> ANDROID_HOME=$SDK"
echo "==> GRADLE=$GRADLE_BIN"

# ---------- 题库自检 ----------
if [ "${1:-}" = "--verify" ] || [ "${2:-}" = "--verify" ]; then
  echo "==> npm run qa（内容层 + 界面回归，替代 v4 遗留的 verify_bank.js）"
  npm run qa
fi

# ---------- 构建 ----------
cd "$ANDROID_PROJ"
echo "==> gradle assembleDebug assembleRelease"
"$GRADLE_BIN" --console=plain assembleDebug assembleRelease

# ---------- 归档产物 ----------
mkdir -p "$OUT"
DBG="$(find app/build/outputs/apk/debug -name '*.apk' 2>/dev/null | head -1 || true)"
REL="$(find app/build/outputs/apk/release -name '*.apk' 2>/dev/null | head -1 || true)"
VER="$(grep -m1 "versionName" app/build.gradle | sed -E "s/.*versionName[[:space:]]+'([^']+)'.*/\1/")"
[ -n "$DBG" ] && cp "$DBG" "$OUT/AnswerGate-Quest-v${VER:-4.0.0}-debug.apk"
[ -n "$REL" ] && cp "$REL" "$OUT/AnswerGate-Quest-v${VER:-4.0.0}-release.apk"

# ---------- 签名校验（防止产出无签名包，部分厂商安装器会报“安装包没有签名文件”） ----------
APKSIGNER="$SDK/build-tools/34.0.0/apksigner"
[ -x "$APKSIGNER" ] || APKSIGNER="$SDK/build-tools/34.0.0/apksigner.bat"
if [ -x "$APKSIGNER" ]; then
  for APK in "$OUT/AnswerGate-Quest-v${VER:-4.0.0}-debug.apk" "$OUT/AnswerGate-Quest-v${VER:-4.0.0}-release.apk"; do
    [ -f "$APK" ] || continue
    "$APKSIGNER" verify --min-sdk-version 23 "$APK" || { echo "!! 签名校验失败：$APK"; exit 1; }
    echo "==> 签名通过：$(basename "$APK")"
  done
fi
echo
echo "==> 产物目录：$OUT"
ls -lh "$OUT"/*.apk 2>/dev/null || true
echo
if [ "${1:-}" = "--install" ] || [ "${2:-}" = "--install" ]; then
  ADB="$SDK/platform-tools/adb"
  [ -x "$ADB" ] || { echo "!! 没有 platform-tools/adb，跳过安装"; exit 0; }
  "$ADB" devices -l
  TARGET="${3:-}"
  if [ -n "$TARGET" ]; then "$ADB" -s "$TARGET" install -r "$OUT/AnswerGate-Quest-v${VER}-debug.apk"; else "$ADB" install -r "$OUT/AnswerGate-Quest-v${VER:-4.0.0}-debug.apk"; fi
  echo "==> 已安装，可在手机桌面找到「答案之门·智慧闯关」"
else
  echo "提示：安装到手机  adb install -r dist/apk/*.apk   （或直接把 APK 拷到手机上打开）"
fi
