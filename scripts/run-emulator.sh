#!/usr/bin/env bash
# =============================================================================
# 启动 Android 模拟器（AVD），并把 dist/apk 里的 debug 包装进去
#   ./scripts/run-emulator.sh              创建/启动 AVD
#   ./scripts/run-emulator.sh --install    启动后自动等待开机并安装 APK
#   ./scripts/run-emulator.sh --shot       安装并截图（联调用）
#   ./scripts/run-emulator.sh --headless   无窗口跑回归（CI / 自动化）；默认弹窗口给人玩
#   ./scripts/run-emulator.sh --release    装 release 包（默认装 debug）
# =============================================================================
set -uo pipefail
cd "$(dirname "$0")/.."
SDK="${ANDROID_HOME:-$HOME/Library/Android/sdk}"
export ANDROID_HOME="$SDK"; export ANDROID_SDK_ROOT="$SDK"
AVD_NAME="${AVD_NAME:-AnswerGate}"
# Intel Mac 用 x86_64 镜像，Apple Silicon 用 arm64-v8a（两者都要先跑 install-android-mac.sh 下好）
if [ "$(uname -m)" = "arm64" ]; then ABI="arm64-v8a"; else ABI="x86_64"; fi
AVD_API="system-images;android-34;google_apis;${ABI}"   # 无 Google Play 的纯 AOSP+Google APIs 镜像
EMU="$SDK/emulator/emulator"
ADB="$SDK/platform-tools/adb"
AVDM="$SDK/cmdline-tools/latest/bin/avdmanager"
export PATH="$SDK/cmdline-tools/latest/bin:$PATH"
PK_KIND="debug"; case " $* " in *" --release "*) PK_KIND="release" ;; esac
APK="$(ls -t dist/apk/*-${PK_KIND}.apk 2>/dev/null | head -1 || true)"

do_install=0; do_shot=0
for a in "$@"; do [ "$a" = "--install" ] && do_install=1; [ "$a" = "--shot" ] && { do_install=1; do_shot=1; }; done

# 1) 没有 AVD 就建一个
if ! "$AVDM" list avd 2>/dev/null | grep -q "Name: $AVD_NAME"; then
  echo "==> 创建 AVD：${AVD_NAME}（Pixel 5 / Android 14 / ${ABI}）"
  mkdir -p "$HOME/.android"
  yes | "$AVDM" create avd -n "$AVD_NAME" -k "$AVD_API" -d pixel_5 --force >/dev/null
  # 给模拟器多点内存与磁盘，跑起来更顺
  CFG="$HOME/.android/avd/${AVD_NAME}.avd/config.ini"
  for kv in "hw.ramSize=3072" "disk.dataPartition.size=6442450944" "hw.gpu.enabled=yes" "hw.keyboard=yes"; do
    k="${kv%%=*}"
    if grep -q "^$k=" "$CFG" 2>/dev/null; then sed -i '' "s|^$k=.*|$kv|" "$CFG"; else echo "$kv" >> "$CFG"; fi
  done
fi

# 2) 已在跑就直接用
if "$ADB" devices | grep -q "emulator-.*device"; then
  echo "==> 模拟器已在运行"
else
  # --safe：SwiftShader 软渲染 + 关闭音频后端。
  # Intel macOS 上 -gpu auto（Metal）+ 麦克风录音会让 QEMU 主循环卡死，
  # 模拟器自带 HangDetector 会主动 SIGSEGV 自杀，跑听说题回归时建议加 --safe。
  GPU_MODE="auto"; AUDIO="-audio coreaudio"
  case " $* " in *" --safe "*) GPU_MODE="swiftshader_indirect"; AUDIO="-no-audio" ;; esac
  echo "==> 启动模拟器（首次冷启动约 1~2 分钟，gpu=${GPU_MODE} ${AUDIO}）"
  # 关键：-no-metrics + ANDROID_EMU_HEADLESS 避免模拟器崩溃后弹「发送崩溃报告」
  # 对话框把启动卡死（QEMU 主循环 0% CPU，adb devices 一直为空）。
  # 默认弹「模拟器窗口」（给人玩）；--headless 才无窗口。
  # 注意：崩溃弹窗坑与窗口无关，-no-metrics 必须保留。
  HEADLESS=false; WIN=""
  case " $* " in *" --headless "*) HEADLESS=true; WIN="-no-window" ;; esac
  ANDROID_EMU_HEADLESS=$HEADLESS nohup "$EMU" -avd "$AVD_NAME" -gpu "$GPU_MODE" -accel on -no-boot-anim -no-metrics -memory 3072 $AUDIO $WIN >/tmp/agq_emulator.log 2>&1 &
  echo "==> 窗口模式：HEADLESS=${HEADLESS} （无窗口请加 --headless）"
fi

if [ "$do_install" = "0" ]; then
  echo "==> 完成。稍等片刻即可在模拟器窗口看到桌面。"
  exit 0
fi

echo "==> 等待开机完成"
"$ADB" wait-for-device
for i in $(seq 1 90); do
  b="$("$ADB" shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')"
  [ "$b" = "1" ] && break
  sleep 3
done
echo "==> 已开机"
[ -n "$APK" ] || { echo "!! 未找到 dist/apk/*-debug.apk，先跑 scripts/build-apk.sh"; exit 1; }
echo "==> 安装 $APK"
"$ADB" install -r -g "$APK"
"$ADB" shell am start -n com.answergate.quest/.MainActivity
sleep 6
if [ "$do_shot" = "1" ]; then
  mkdir -p /tmp/agq
  "$ADB" exec-out screencap -p > /tmp/agq/01_home.png
  echo "==> 截图：/tmp/agq/01_home.png"
fi
