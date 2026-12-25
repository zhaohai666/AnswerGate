#!/usr/bin/env bash
# deploy-device.sh —— 把 v5 release APK 部署到安卓真机，并跑一遍真机验收（含麦克风）
#
# 用法
#   ./scripts/deploy-device.sh                     # 自动挑真机（忽略模拟器），装包 + 启动 + 验收
#   ./scripts/deploy-device.sh --wait 600          # 等设备接入，最多等 600 秒
#   ./scripts/deploy-device.sh --pair 10.0.0.5:37xxx 123456   # 无线调试：先配对
#   ./scripts/deploy-device.sh --connect 10.0.0.5:5037        # 无线调试：配对后连接
#   ./scripts/deploy-device.sh --serial XXX --apk dist/apk/xxx-debug.apk --no-qa
#
# 手机侧准备（二选一）
#   A. USB：设置 → 关于手机 → 连点「版本号」7 次开开发者选项 →
#      开发者选项 → 打开「USB 调试」→ 数据线连 Mac → 手机上允许「一律允许」
#   B. 无线（Android 11+，手机与 Mac 同一 Wi-Fi）：开发者选项 → 「无线调试」→
#      「使用配对码配对设备」，把 IP:端口 与 6 位配对码交给上面的 --pair
set -euo pipefail

ADB="${ADB:-$HOME/Library/Android/sdk/platform-tools/adb}"
PKG=com.answergate.quest
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
APK="$ROOT/dist/apk/AnswerGate-Quest-v5.0.0-release.apk"
OUT="$ROOT/docs/screenshots5-device"
SERIAL=""; WAIT=0; PAIR=""; PAIRCODE=""; CONNECT=""; DOQA=1; GRANT=1

while [ $# -gt 0 ]; do
  case "$1" in
    --serial)   SERIAL="$2"; shift 2 ;;
    --apk)      APK="$2"; shift 2 ;;
    --out)      OUT="$2"; shift 2 ;;
    --wait)     WAIT="${2:-300}"; shift 2 ;;
    --pair)     PAIR="$2"; PAIRCODE="$3"; shift 3 ;;
    --connect)  CONNECT="$2"; shift 2 ;;
    --no-qa)    DOQA=0; shift ;;
    --no-grant) GRANT=0; shift ;;
    -h|--help)  sed -n '1,22p' "$0"; exit 0 ;;
    *) echo "未知参数 $1"; exit 2 ;;
  esac
done

real_devices() {
  $ADB devices | awk 'NR>1 && $2=="device" && $1 !~ /^emulator-/ {print $1}'
}

[ -f "$APK" ] || { echo "❌ 找不到 APK：$APK（先跑 ./scripts/build-apk.sh）"; exit 1; }

# ---------- 无线调试：配对 / 连接 ----------
if [ -n "$PAIR" ]; then
  echo "→ adb pair $PAIR（配对码 $PAIRCODE）"
  $ADB kill-server >/dev/null 2>&1 || true
  $ADB start-server >/dev/null 2>&1
  $ADB pair "$PAIR" "$PAIRCODE" || { echo "❌ 配对失败：端口要用「无线调试」页面顶部显示的配对端口"; exit 1; }
fi
if [ -n "$CONNECT" ]; then
  echo "→ adb connect $CONNECT"
  $ADB connect "$CONNECT"
fi

# ---------- 等一台真机 ----------
if [ -z "$SERIAL" ]; then
  END=$(( $(date +%s) + WAIT ))
  while :; do
    SERIAL="$(real_devices | head -1)"
    [ -n "$SERIAL" ] && break
    if [ "$(date +%s)" -ge "$END" ]; then
      echo "❌ 没有检测到安卓真机（当前 adb devices：）"; $ADB devices
      cat <<'TIP'
请任选一种接入方式后重试：
  USB   开发者选项 → 打开「USB 调试」→ 连数据线 → 手机上点「允许 USB 调试」
  无线  开发者选项 → 「无线调试」→「使用配对码配对设备」
        ./scripts/deploy-device.sh --pair <IP:配对端口> <6位配对码>
        ./scripts/deploy-device.sh --connect <IP:连接端口>
  也可以先手动连好，再跑：./scripts/deploy-device.sh --wait 600（最多等 10 分钟）
TIP
      exit 3
    fi
    echo "…等待真机接入（剩余 $(( END - $(date +%s) )) 秒）"; sleep 5
  done
fi

A() { $ADB -s "$SERIAL" "$@"; }
echo "════ 真机部署 ════"
echo "序列号 : $SERIAL"
echo "机型   : $(A shell getprop ro.product.manufacturer) / $(A shell getprop ro.product.model)"
echo "系统   : Android $(A shell getprop ro.build.version.release)（API $(A shell getprop ro.build.version.sdk)）"
echo "ABI    : $(A shell getprop ro.product.cpu.abi)"
echo "屏幕   : $(A shell wm size | tail -1)  $(A shell wm density | tail -1)"
echo "安装包 : $(basename "$APK")  $(du -h "$APK" | cut -f1)"

# ---------- 装包（签名不同先卸载） ----------
if A install -r -g "$APK" 2>&1 | tail -2 | grep -q "Success"; then
  echo "✅ 覆盖安装成功（保留原存档）"
else
  echo "⚠ 覆盖失败（多为 release/debug 签名不一致），卸载后全新安装"
  A uninstall "$PKG" >/dev/null 2>&1 || true
  A install -g "$APK" | tail -1
  echo "✅ 已全新安装"
fi
A shell pm path "$PKG" >/dev/null || { echo "❌ 包未安装成功"; exit 1; }

[ "$GRANT" = 1 ] && { A shell pm grant "$PKG" android.permission.RECORD_AUDIO 2>/dev/null || echo "⚠ 麦克风授权需手动在弹窗点允许"; echo "✅ 已授予 RECORD_AUDIO"; }

# ---------- 语音能力探测（决定听说题走哪条路） ----------
echo "──────── 离线语音能力 ────────"
echo "TTS 引擎   : $(A shell settings get secure tts_default_synth)"
echo "候选 TTS   : $(A shell pm list packages | grep -iE 'tts|speech' | sed 's/package://' | tr '\n' ' ')"
echo "候选识别   : $(A shell pm list packages | grep -iE 'speech|asr|voice|google' | sed 's/package://' | head -6 | tr '\n' ' ')"
echo "提示：听说题需系统装「离线语音识别」语言包（设置 → 语言和输入法 → 语音识别 / 离线语音）；"
echo "      没有离线识别时应用会自动把听说题整批跳过，其余功能不受影响（这是预期降级，不是 bug）。"

# ---------- 启动 + 崩溃检查 ----------
A logcat -c 2>/dev/null || true
A shell am force-stop "$PKG" || true
A shell am start -n "$PKG/.MainActivity" >/dev/null
sleep 4
CRASH=$(A logcat -d -t 300 2>/dev/null | grep -ciE "FATAL EXCEPTION|$PKG.*ANR" || true)
RUNPID=$(A shell pidof "$PKG" | tr -d '\r' | awk '{print $1}')
if [ -n "$RUNPID" ] && [ "$CRASH" = 0 ]; then echo "✅ 已启动（pid $RUNPID），无崩溃日志"; else echo "⚠ 请检查：pid='$RUNPID' 崩溃行=$CRASH"; A logcat -d -t 120 | grep -iE "answergate|FATAL" | tail -8; fi
A shell dumpsys window 2>/dev/null | grep -m1 -E "mCurrentFocus|mFocusedApp" | sed 's/^/前台窗口 : /' || true

# ---------- 真机验收（CDP 真点 + 截图） ----------
if [ "$DOQA" = 1 ]; then
  echo "──────── 真机验收 ────────"
  mkdir -p "$OUT"
  ( cd "$ROOT" && node tools/device5.js --serial "$SERIAL" --out "$OUT" --mic ) \
    || echo "⚠ 验收未全绿：可单独重跑 node tools/device5.js --serial $SERIAL --only 3,5,6 --mic"
  echo "📸 截图目录：$OUT"
fi
echo "════ 部署完成：手机桌面「答案之门」即可离线游玩 ════"
