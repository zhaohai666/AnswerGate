# AnswerGate V6 · 横屏游戏化 + 打怪演出 + 存档双备份

> 版本 **v6.0.0（versionCode 60）** ｜ 2026-12-25 ｜ 上一版实现说明见 [docs/QUEST-V5.md](QUEST-V5.md)
>
> 本轮由三条明确诉求驱动：
> 1. **「这是一个游戏，需要横屏」** → 全应用锁定横屏 + 战斗屏改成「左舞台 / 右题面」两栏场景；
> 2. **「动画没有趣味算数有趣，闯关动画参考趣味算数」** → 重写战斗演出为分阶段打怪动画；
> 3. **「应用重启和重新部署以后历史记录是否会丢掉」** → 存档改为三层落盘 + 家长区备份/导出入口，并做了破坏性实测。

---

## 1. 横屏（游戏向）

| 层 | 改动 | 位置 |
| --- | --- | --- |
| 清单 | `android:screenOrientation="sensorLandscape"`、`resizeableActivity="true"`、`android:banner` | `android/app/src/main/AndroidManifest.xml` |
| 原生 | `hideSystemUi()`：API 30+ 用 `WindowInsetsController` 隐藏状态/导航栏，19+ 回退 `SYSTEM_UI_FLAG_IMMERSIVE_STICKY`；`onWindowFocusChanged` 回隐；`FLAG_KEEP_SCREEN_ON`；刘海屏 `LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES`；系统栏透明 | `MainActivity.java` |
| 前端 | 新增 `game/www/css/v6.css`（约 250 行，横屏规则全部包在 `@media (orientation: landscape)`；另有 `max-height:400px` 矮屏压缩层与 `@media (orientation: portrait)` 竖屏回退层） | `css/v6.css` |
| 版式 | 首页四门一排；地图 `.m-track` 改横向 scroll-snap 轨道；错题/档案/设置双栏；**战斗屏 `display:grid` 左 41% 舞台 + 右题面** | 同上 |
| 元信息 | `<meta name="screen-orientation" content="landscape">`；`index.html` 引入 v6.css | `game/www/index.html` |

实测（AVD AnswerGate / Pixel 5 / Android 14，横屏）：

- WebView 视口 **802 × 393 CSS px**，`matchMedia('(orientation: landscape)').matches = true`；
- 战斗屏 **舞台 319 px + 题面 451 px**（41% / 59%）；
- 首页 `#app` 高度铺满 393 px，仅 1 个屏幕处于激活态（修了一个真实缺陷：`v6.css` 曾给未加 `.on` 的屏幕写 `display:flex`，导致隐藏屏幕参与 flex 分配、首页被压成 200 px）。

---

## 2. 打怪演出（参考「趣味算数」）

参考图提炼出的视觉语言：横屏场景化舞台、怪物站在场景里、答对后**小英雄冲出去打一拳、怪物被打得后退抖动**、数字泡泡大按钮、连击与金币特效。落地如下（`game/www/js/battle.js`）：

**场景层**：天空渐变 + 太阳 + 3 朵循环漂移的云 + 远山 + 条纹草地；按学科与关卡注入 6 个装饰物（🍄🌻🦋📜🐰🌳，BOSS 关换成暗色/雪地/熔岩主题类名 `snow/night/lava`）。
**主角**：档案头像（默认 🦊，内置 `img/fox.webp` 插画可用）+ 影子 + 名牌「小豆」。
**怪物**：`#bMonIco` 内层（避免动画与定位打架）+ 头顶名字与血条 + 受击环 + 🛡️ 盾 + 影子。

| 时刻 | 演出 | 音效 |
| --- | --- | --- |
| 0 ms | 主角冲刺 `heroLunge`（挤压拉伸） | `swing` |
| ~90 ms | 弹道起飞：普通 ⭐ / 连击 🔥 / BOSS ⚡，带 **4 段拖尾** | `spawn` |
| 320 ms | 命中：爆星 **9~14 颗粒子** + 冲击圈 + 全屏白闪 + 怪物 `monHit6` 击退压扁 + `-1` 伤害飘字 + 掉血条 | `boom` |
| 命中后 | 连击 ≥2 盖「x N 连击」印章；≥4 触发镜头震动 `hot/quake` | — |
| 击杀 | 怪物 `monDie6` 旋转爆裂 + 金币飞向 HUD + 下一只怪 `b-mon-spawn` 入场 | `boom` |
| **答错** | 怪物举盾嘲讽 `taunt` + 「躲开了～」飘字，**不扣血、不结束、不收尾**，正确答案与解析照常给出 | `taunt` |
| 结算 | 「🎉 通关成功！」+ **3 颗星逐颗砸落**（修掉 v5 遗留缺陷：原 `starRow()` 误调 `U.paintStars()` 返回 undefined，结算星星区域一直是空的）+ 单行 `+22金币 · +15′` | — |

新增音效 `swing / boom / spawn / taunt`（`audio.js`，WebAudio 合成，无外部资源）；退出与每次结算后主动 `Store.backupNow()`。

---

## 3. 历史记录会不会丢（实测结论）

三层落盘（`game/www/js/store.js`）：

1. **localStorage 同步写**：答题即时生效，切屏/切档案不丢；
2. **原生文件双备份**：`save()` 防抖 2 s 后由 `GateBridge.saveBackup` 原子写（tmp + rename）两份
   —— `/storage/emulated/0/Android/data/com.answergate.quest/files/answergate_save.json` 与 `/data/user/0/com.answergate.quest/files/save_internal.json`；
3. **可读写的便携文本**：家长区「数据」分组新增备份区块 —— 上次备份时间、两个文件状态、💾立即备份、♻️从备份恢复、📤导出存档文本、📥导入存档文本（格式 `AGSAVE1:` + base64，本次导出 5924 字符）。

启动时若 localStorage 为空/损坏，`load()` 会自动读文件备份接档（`backupStatus().restored = 'backup'`），并立即回写 localStorage。

**破坏性实测（同一台 AVD，release 包）**：

| 场景 | 操作 | 结果 |
| --- | --- | --- |
| 应用重启 / 杀进程 | `am force-stop` → `am start` | 金币 190、记录 3、错题 1、档案 2（小豆）、娱乐时长 30′ **全部保留** ✅ |
| 重新部署（覆盖升级 v5→v6） | `adb install -r`（同签名 release） | 记录 2 / 错题 1 / 金币 130 / 时长 15′ / 档案 2 **与升级前逐项一致** ✅ |
| 飞行模式 | `svc wifi/data disable` | 全流程可玩，结算正常 ✅（离线应用本就不依赖网络） |
| 清除数据 | `adb shell pm clear` | **会丢**：实测 `/sdcard/Android/data/.../files` 整个目录被系统删除（`No such file or directory`），重启后回到 1 个默认档案、金币 80 ❌ |
| 卸载重装 | `adb uninstall` | **同样会丢**（Android 机制，应用私有目录随包删除）❌ |
| 备份文件回灌 | 把上面那份 `answergate_save.json` push 回原位 → `Store.restoreBackup()` | 记录 4 / 金币 250 / 档案 2（小豆）恢复，`restored='backup'` ✅ |
| 只剩文件、localStorage 被清 | `localStorage.clear()` → 页面 reload | 冷启动自动接档，记录 4 / 金币 250 ✅ |

**给用户的一句话结论**：正常重启、杀进程、覆盖安装升级**都不会丢**；只有「设置里清除数据」或「卸载」会丢，这时可以点「♻️ 从备份恢复」，卸载前请务必在家长区「📤 导出存档文本」把那段 `AGSAVE1:…` 存到备忘录/微信，换机或重装后「📥 导入」即可完整接档。

---

## 4. 版本与打包

- `versionCode 60` / `versionName '6.0.0'`，`minSdk 24`，`targetSdk 34`；权限仍只有 `RECORD_AUDIO` + `VIBRATE`（**无 INTERNET**，断网可玩是硬约束）；
- 出包：`./scripts/build-apk.sh` → `dist/apk/AnswerGate-Quest-v6.0.0-release.apk`（**1,401,196 B ≈ 1.34 MB**）与 `-debug.apk`（1.5 MB）；
- release/debug 签名不同，互相换装要 `adb uninstall`；v5→v6 同为 release 签名可直接 `adb install -r` 保数据；
- 部署到之前那台模拟器（窗口模式）：`node tools/device5.js --out docs/screenshots6`（脚本现在会在应用没在前台时自动拉起）。

## 5. 验收记录（2026-12-25，AVD AnswerGate / Android 14 / x86_64 / release 包）

| 层级 | 命令 | 结果 |
| --- | --- | --- |
| 内容层 | `node tools/qa_content.js` | **10693 项全通过** |
| 界面/玩法回归 | `node tools/qa_ui5.js` | **184 项全通过**（v5 是 149，本轮 +35 条 v6 断言：横屏 CSS 关键类与关键帧、原生备份桥、舞台结构与装饰、弹道-拖尾-受击-爆星-掉血、连击特效、答错举盾不扣血、结算星星、备份 API 与 `AGSAVE1` 往返导入、以及「v6.css 不得给未激活屏幕强制 display」防回归） |
| 模拟器 23 步 | `node tools/device5.js --out docs/screenshots6` | **23 / 23 全绿**，截图见 `docs/screenshots6/` |

关键实测数字（最后一次全量）：横屏 802×393｜舞台 319 px + 题面 451 px｜云朵 3 装饰 6｜攻击：冲刺 1、弹道 1、拖尾 4、爆星 9、冲击圈 1、白闪 1、飘字 -1、血 8→7｜冷启动 4406 ms｜生成 12 道口算 40.2 ms｜语文抽 1 题 p50 1.2 ms｜备份 external 4 KB + internal 4 KB｜导出文本 5924 字符。

> 验收脚本本轮做了两处方法论修正：① 攻击改成 320 ms 后分阶段落地，瞬时采样会漏帧 → 步骤 5/22 改用 `MutationObserver` 记录全程；② `connect()` 增加重试并能在应用未前台时自动 `am start`，消除 17~19 步的 `fetch failed` 假失败。

## 6. 已知限制与建议

1. **卸载 / 清除数据仍会丢**：这是 Android 沙箱机制，无 `INTERNET` 权限就不能云端同步。若要「卸载也不丢」，可加一个可选的「备份到公共下载目录」（API 29+ 用 MediaStore，卸载后文件留在 Download，代价是存档文件在文件管理器里可见）。**需要的话我再加。**
2. **麦克风真录音链路未验证**：本机模拟器以 `-no-audio` 启动（Intel Mac 上开 coreaudio 会让 QEMU 自杀），TTS 与识别引擎探测为 `{tts:true, recognizer:true, perm:granted, api:34}`，等级 `full`，但真实语音作答需在真机上验一次。
3. **平板/折叠屏**：当前锁 `sensorLandscape`，不会随重力转竖屏；若希望平板也能竖屏玩，把清单改成 `fullSensor`（竖屏回退样式层已经写好，改一个属性即可）。
4. **美术上限**：场景装饰与主角仍是 emoji + 一张内置狐狸插画；换成成套真实插画会让包体 +3~8 MB，需要时再做。
5. 竖屏回退层只在调试/桌面浏览器可见，真机进不去竖屏，属预期。

## 7. 复现命令

```bash
cd /Users/haizai/project/AnswerGate
npm run qa:quick                     # 内容层 + 界面回归（10693 + 184）
./scripts/build-apk.sh               # 出 v6 release/debug 包
adb install -r dist/apk/AnswerGate-Quest-v6.0.0-release.apk
node tools/device5.js --out docs/screenshots6     # 23 步模拟器验收 + 截图
node tools/cdp-eval.js "Store.backupStatus()"     # 直读页面变量看备份状态
```
