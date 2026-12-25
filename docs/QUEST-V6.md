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

- **v6.1.0：`versionCode 61` / `versionName '6.1.0'`**；`minSdk 24`，`targetSdk 34`；权限仍只有 `RECORD_AUDIO` + `VIBRATE`（**无 INTERNET**，断网可玩是硬约束）；
- 出包：`./scripts/build-apk.sh` → `dist/apk/AnswerGate-Quest-v6.1.0-release.apk`（**1,414,156 B ≈ 1.35 MB**）与 `-debug.apk`（1.5 MB）；v6.0.0 release 为 1,401,192 B；
- release/debug 签名不同，互相换装要 `adb uninstall`；v5→v6 同为 release 签名可直接 `adb install -r` 保数据；
- 部署到之前那台模拟器（窗口模式）：`node tools/device5.js --out docs/screenshots6`（脚本现在会在应用没在前台时自动拉起）。

## 5. 验收记录（2026-12-25，AVD AnswerGate / Android 14 / x86_64 / release 包）

| 层级 | 命令 | 结果 |
| --- | --- | --- |
| 内容层 | `node tools/qa_content.js` | **10693 项全通过** |
| 界面/玩法回归 | `node tools/qa_ui5.js` | **226 项全通过**（v6.1 再 +42 条：弹框 CSS 必须真实存在、PIN 12 键与只读输入框、错码拦截与清空、主题表完整性、三套主题的舞台类名/主角/敌人/装饰/HUD、全题型参考答案文本扫描、版本号一致性；沿用原 184 项口径，即 v5 是 149，v6 +35 条，本轮 +35 条 v6 断言：横屏 CSS 关键类与关键帧、原生备份桥、舞台结构与装饰、弹道-拖尾-受击-爆星-掉血、连击特效、答错举盾不扣血、结算星星、备份 API 与 `AGSAVE1` 往返导入、以及「v6.css 不得给未激活屏幕强制 display」防回归） |
| 模拟器 25 步 | `node tools/device5.js --out docs/screenshots6` | **25 / 25 全绿**（v6.1 新增第 24 步真点数字键盘、第 25 步三套主题演出），截图见 `docs/screenshots6/`；单次全量实测：横屏 802×393｜家长卡高 310/393｜最小热区 ≥40px｜三套主题弹道 🟢/✨/🚀｜重启后主题保持 |

关键实测数字（最后一次全量）：横屏 802×393｜舞台 319 px + 题面 451 px｜云朵 3 装饰 6｜攻击：冲刺 1、弹道 1、拖尾 4、爆星 9、冲击圈 1、白闪 1、飘字 -1、血 8→7｜冷启动 4406 ms｜生成 12 道口算 40.2 ms｜语文抽 1 题 p50 1.2 ms｜备份 external 4 KB + internal 4 KB｜导出文本 5924 字符。

> 验收脚本本轮做了两处方法论修正：① 攻击改成 320 ms 后分阶段落地，瞬时采样会漏帧 → 步骤 5/22 改用 `MutationObserver` 记录全程；② `connect()` 增加重试并能在应用未前台时自动 `am start`，消除 17~19 步的 `fetch failed` 假失败。

## 6. 已知限制与建议

1. **卸载 / 清除数据仍会丢**：这是 Android 沙箱机制，无 `INTERNET` 权限就不能云端同步。若要「卸载也不丢」，可加一个可选的「备份到公共下载目录」（API 29+ 用 MediaStore，卸载后文件留在 Download，代价是存档文件在文件管理器里可见）。**需要的话我再加。**
2. **麦克风真录音链路未验证**：本机模拟器以 `-no-audio` 启动（Intel Mac 上开 coreaudio 会让 QEMU 自杀），TTS 与识别引擎探测为 `{tts:true, recognizer:true, perm:granted, api:34}`，等级 `full`，但真实语音作答需在真机上验一次。
3. **平板/折叠屏**：当前锁 `sensorLandscape`，不会随重力转竖屏；若希望平板也能竖屏玩，把清单改成 `fullSensor`（竖屏回退样式层已经写好，改一个属性即可）。
4. **美术上限**：场景装饰与主角仍是 emoji + 一张内置狐狸插画；换成成套真实插画会让包体 +3~8 MB，需要时再做。
5. 竖屏回退层只在调试/桌面浏览器可见，真机进不去竖屏，属预期。
6. **三套动画主题是原创 emoji/CSS 演出，不含任何版权素材**：主角、僵尸/怪兽/机甲、弹道与配色全由程序绘制，与原作美术和角色无关联，名称只作玩法描述；若要成套授权插画需另行提供素材。
7. **主题是全局设置**（一个 App 一套演出），不按孩子档案分别记忆；要多孩子各选各的，把 `theme` 从 settings 挪进档案数据层即可（存档骨架已支持）。

## 7. 复现命令

```bash
cd /Users/haizai/project/AnswerGate
npm run qa:quick                     # 内容层 + 界面回归（10693 + 184）
./scripts/build-apk.sh               # 出 v6 release/debug 包
adb install -r dist/apk/AnswerGate-Quest-v6.0.0-release.apk
node tools/device5.js --out docs/screenshots6     # 23 步模拟器验收 + 截图
node tools/cdp-eval.js "Store.backupStatus()"     # 直读页面变量看备份状态
```

---

## 8. v6.1 修订（2026-12-25 下午）：家长门、三套动画主题、undefined 弹框

### 8.1 「设置无法进去、默认密码打不开」——两个叠加的真缺陷

| 现象 | 实测证据 | 修法 |
| --- | --- | --- |
| PIN 卡「进入设置 / 直接玩」渲染成纯文本，看不出是按钮 | `.ov-b` 全项目只有 v6.css 一条 `flex:1;min-height:52px`，`.ov/.ov-h/.ov-row/.ov-btns` 无定义；遮罩样式写在 `#overlay` 而 JS 建的是 `div.ov`；实测 `#pinOk` 热区仅 65×52 CSS px | `base.css` 补齐 `.ov/.ov-h/.ov-row/.ov-btns/.ov-b/.ov-b.main/.ov-b.danger/.ov-txt`（`.ov` 为 `position:fixed;inset:0` 遮罩 + 居中）；`profiles.js` 中被当正文复用的 `.ov-b` 改名 `.ov-txt`，消除类名撞车 |
| 横屏放不下，按钮被顶出屏幕 | 802×393 视口里 PIN 卡 `top 76 → bottom 585`（高 509px，视口只有 393px），「进入设置」在屏幕外 | v6.css 新增横屏媒体查询：卡片改左右两栏（左说明+输入、右 12 键键盘），`.g-lock` 允许滚动兜底；实测卡片高 **310/393px**、最小热区 **≥40px** |
| 横屏弹系统软键盘遮挡输入 | 清单本就带 `windowSoftInputMode="adjustResize"`，但横屏键盘仍占约半屏，输完密码看不到按钮 | 输入框改 `readonly`，改用应用内 **12 键数字键盘（0-9 / C 清空 / ⌫ 删除）**，满 4 位自动校验，不依赖系统键盘 |

密码校验逻辑本身没坏（`Store.settings().pin === '2580'`，程序化提交返回 UNLOCKED）。此前第 10 步用 `#pinIn.value = '2580'` 直接赋值，绕开了真实交互，所以一直绿——**这就是漏测原因**；v6.1 第 24 步改为真点键盘按键，并断言「错码不解锁 + 错码后清空输入 + 卡片不超出视口」。

### 8.2 三套闯关动画主题

- 入口：**家长设置 → 🎮 玩法 → 🎬 闯关动画（动画主题）**，四选一：`🚪 经典小狐` / `🌻 植物大战僵尸` / `🦸 奥特曼大战怪兽` / `🤖 大战变形金刚`；写入 `settings.theme`，说明卡实时显示当前主题的主角、敌人牌面、弹道与击杀台词。
- 每套主题换的是演出与美术层（`battle.js` 的 `THEMES` 表 + `TH()` / `monIco()`）：

| 主题 | 主角 | 敌人（BOSS） | 弹道 | 场景配色 / 装饰 | 击杀台词 |
| --- | --- | --- | --- | --- | --- |
| 🚪 经典小狐 | 🦊 狐狸插画 | 👻 学科小妖 | ⭐ 🔥 ⚡ | 草地 / 雪原 / 星夜 / 火山（原逻辑） | 被打跑啦！ |
| 🌻 植物大战僵尸 | 🌻 | 🧟 🧟‍♂️ 🧟‍♀️（🧟‍♂️） | 🟢 🌻 ☀️ | 嫩绿天空 + 草坪，装饰 🌿🍄🌷🪴🌼 | 被豌豆打倒，化成肥料啦！ |
| 🦸 奥特曼大战怪兽 | 🦸 | 👾 🛸 🦖 🐙（🐉） | ✨ 💥 🌟 | 夜空城市蓝紫渐变 + 光晕，装饰 🏙️🌃🛰️ | 被光之光线打回宇宙啦！ |
| 🤖 大战变形金刚 | 🤖 | 👾 🛸 ⚙️ 🦾（🛸） | 🚀 💥 ⚙️ | 钢灰金属渐变 + 条纹钢板地，装饰 ⚙️🔩🔧💾 | 被打得零件乱飞！ |

- **不换题目与判定**：题型、答对才攻击、答错不扣血不结束、目标题量、金币与时长奖励全部不变；战斗 HUD 标出当前主题（如「拼音小径 · 🌻植物大战僵尸」），选关确认页新增「动画」一行，出场怪物图标同步换成主题牌面。
- 实测（第 25 步，模拟器真点）：三套主题分别让 `#bStage` 带上 `th-plant / th-ultra / th-robot`，主角 🌻/🦸/🤖，敌人 🧟/👾/👾，弹道 🟢/✨/🚀，命中爆星 9 + 冲击圈 1；`am force-stop` 重启后仍是所选主题（`robot`），随后复位为经典。
- 新增对外接口：`Battle.THEMES` / `Battle.theme()` / `Battle.monIco(m, i)`、`Settings.relock()`。

### 8.3 弹框显示 `undefined`

- 根因：`qgen.js` 的答案兜底 `String(o.ans)` 对口语/朗读题（`k='say'/'read'`，只有 `say`/`kws`/`al`，没有 `ans`）产出**字符串 `"undefined"`**，答错面板渲染成「正确答案：undefined」；同一值走 `U.toast → native.toast` 就成了系统 Toast 直接弹「undefined」。
- 四层修法：① `qgen.js` 按题型分支生成答案文案（口语/朗读取 `say || al`、排序取序列、`'undefined'/'null'` 归零）；② `battle.js` 的 `ansText()` 加净化与回退链 `opts[ans] → 对/错 → say/al → kws`，**没有答案文案就整行不渲染**，口语题前缀改「可以说：」；③ `store.js` 装载时把存量错题里的 `'undefined'/'null'` 清洗为空；④ `util.js` 的 `U.toast` 兜底替换 `undefined/NaN/[object Object]`，并新增 `window.onerror` / `unhandledrejection` 环形错误日志（本机 localStorage，最近 20 条）。
- 防回归：`qa_ui5.js` 用 `MutationObserver` 全局扫描渲染文本与 Toast，命中即附当前题目上下文；另加全题型 × 1–6 年级 × 三档的参考答案文本扫描。

### 8.4 历史记录与重启（v6.1 复核）

- 覆盖安装（同 release 签名 `adb install -r`）与 `am force-stop` 重启：档案、关卡进度、金币、娱乐时长、错题本、主题选择**全部保留**（本轮实测：金币 190、记录 3、档案 3、时长 30′、主题 `robot`）。
- `pm clear`（清除数据）或卸载会删除应用私有目录（实测目录整体消失），需靠家长区「♻️ 从备份恢复」或「📤 导出存档文本」接档；本轮导出文本实测 12400 字符，备份 external 9 KB + internal 9 KB。

### 8.6 战斗改为「半透明全屏背景演出」（v6.1.1）

用户反馈：动画被塞在左边一个小方框里，像贴在角落的插图，难看。已改成场景铺满整屏当背景、题面浮在右侧的半透明玻璃卡。

| 位置 | 改法 | 实测（802×393） |
| --- | --- | --- |
| `.b-stage` | `position:absolute; inset:0`，去掉边框/圆角/内阴影，场景层压到 84% 透明、装饰层 70%，右侧再叠一层 `rgba(8,4,24,.6)` 渐变遮罩保证文字对比度 | 舞台 **802×393 铺满**，`border-radius:0`，装饰透明度 **0.7** |
| `.b-q` 题面 | 从「右栏」改成**浮在背景上的绝对定位玻璃卡**：`backdrop-filter:blur(5px)` + `rgba(16,9,40,.74→.56)` 渐变底 + 24px 大圆角 | 浮层宽 **369px**（46% 上限 430），`backdrop-filter: blur(5px)` 生效 |
| 主角 / 怪物 | 重新安排在左半边，主角放大（狐狸 74→100px，主题 emoji 54→76px），怪物移到 `left:19%`，怪物右缘与题面浮层无交叠 | 怪物右缘 **385px** < 题面左边 **433px** |
| 特效层 `#bFx` | 随舞台一起铺满，弹道与爆星横穿整屏，不再被小方框裁掉 | 特效层宽 **802px** |
| 选项排布 | 浮层变窄，1×4 会把拼音挤成两行 → 改 **2×2 大按钮**，题干字号矮屏 23→24px | 选项 2 行 × 高 54px，拼音不再折行 |
| 其它 | HUD 变相对定位浮在场景上并加文字投影；答错解析面板 `.b-judge` 与结算浮层不受影响 | 攻击演出实测：弹道 1 + 拖尾 4｜爆星 9｜冲击圈 1｜白闪 1｜血 8→7 |

回归口径同步更新：`qa_ui5.js` 新增「舞台必须 `position:absolute;inset:0` 且无圆角边框」「题面必须有 `backdrop-filter` 与半透明底」「场景装饰必须压透明度」三条 CSS 断言（229 项）；`device5.js` 第 21 步改为按上表逐层量几何，并断言怪物不被题面遮挡、特效层铺满、选项 2×2。

### 8.5 复现与部署

```bash
cd /Users/haizai/project/AnswerGate
node tools/qa_content.js && node tools/qa_ui5.js        # 10693 + 226
./scripts/build-apk.sh                                   # → AnswerGate-Quest-v6.1.0-release.apk
adb install -r dist/apk/AnswerGate-Quest-v6.1.0-release.apk   # 同签名保数据
adb shell am start -n com.answergate.quest/.MainActivity
node tools/device5.js --out docs/screenshots6            # 25 步
node tools/device5.js --out docs/screenshots6 --only 24,25   # 只验家长门 + 主题
```
