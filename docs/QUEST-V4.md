# AnswerGate V4 · 答案之门 — 智慧大闯关（Android 版设计说明）

> 本次重新设计把原来的「桌面答题门禁」改造成**可直接打包成 APK 的儿童闯关答题游戏**：
> 进入游戏前先选学科，闯关过程参考趣味算数类游戏的答题推进方式，覆盖 **语文 / 英语 / 数学 / 科普** 四科。

---

## 1. 一句话玩法

四扇智慧之门 → 选一扇门进入该科的 12 关地图 → 逐关答题（限时、生命、连击、道具）→
按正确率评 1~3 星 → 解锁下一关、攒金币与「娱乐时长」→ 集勋章。

## 2. 界面与流程

| 屏幕 | 内容 | 关键交互 |
| --- | --- | --- |
| 首页 | 四扇门（语文/英语/数学/科普），每扇门显示该科星级与通关数 | 点门 → 进入学科地图（**进入游戏前选择学科**） |
| 关卡地图 | 蛇形路径上的 12 个关卡节点，第 4/8/12 关为 BOSS | 状态：已通关(✓+星) / 当前关(高亮跳动) / 未解锁(🔒) |
| 答题 | 题目卡 + 倒计时环 + ❤️生命 + 连击 + 得分 + 三个道具 | 四种题型，答完自动进入下一题 |
| 结算 | 星星逐颗弹出、得分/答对/最高连击/金币、彩带 | 下一关 / 再挑战 / 回地图 |
| 家长设置 | PIN 锁、音效/震动、每关奖励时长、每日上限、进度总览、清空存档、存档复制 | 防孩子自改 |
| 勋章墙 | 12 枚勋章，达成自动点亮 | 长期目标感 |

## 3. 四种题型（参考趣味算数闯关）

1. **选择题 `c`**：四宫格大按钮（选项顺序每题打乱，避免背位置）
2. **判断题 `j`**：✔ / ✘ 两大按钮
3. **口算题 `i`**：数字键盘输入（数学门主力题型）
4. **连一连 `o`**：按顺序点字块连成句子 / 拼单词（语文连词成句、英语拼写）

**BOSS 关**（第 4/8/12 关）：综合前 3 关题组抽 8 题，限时 13 秒/题、只有 2 颗心、金币双倍。

## 4. 学科与关卡

| 门 | 名称 | 12 关主题 |
| --- | --- | --- |
| 📜 语文之门 | 诗文书院 | 拼音小径 / 字词宝库 / 古诗初醒 / **BOSS 诗人擂台** / 成语天地 / 近反义词 / 标点城堡 / **BOSS 故事大王** / 文学常识 / 偏旁部首 / 谚语歇后语 / **BOSS 诗词大会** |
| 🌍 英语之门 | 单词星球 | 字母启蒙 / 数字颜色 / 动物朋友 / **BOSS 单词快打** / 家人称呼 / 水果食物 / 文具书包 / **BOSS 拼写达人** / 日常问候 / 方位介词 / 时间星期 / **BOSS 情景对话** |
| 🧮 数学之门 | 口算森林 | 十以内加法 / 十以内减法 / 二十以内加减 / **BOSS 快算风暴** / 乘法口诀 / 除法闯关 / 百以内加减 / **BOSS 找规律** / 元角分 / 图形计数 / 时间日历 / **BOSS 综合应用** |
| 🔬 科学之门 | 探索实验室 | 动物世界 / 植物生长 / 我的身体 / **BOSS 自然侦探** / 天气四季 / 天空大地 / 水与空气 / **BOSS 实验安全** / 力与运动 / 声音与光 / 安全与健康 / **BOSS 十万个为什么** |

## 5. 题库与自检

- 语文 / 英语 / 科普：`game/www/js/bank_*.js` 手工编写，每科 9 个主题关 × 6 题 = **54 题**，BOSS 关从前序关组合抽题。
- 数学：`game/www/js/mathgen.js` **程序化出题**（按关卡递进的加法、减法、口诀、除法、找规律、元角分、图形、时间、应用题），题源近乎无限且不占安装包体积。
- 实际每局出卷 48 关 × 题量 = **474 题**，全部通过自动校验：

```bash
node tools/verify_bank.js     # 题库/出题器静态校验
node tools/qa_ui.js           # jsdom 里用真实 DOM 点击跑通全部 48 关
npm run qa                    # 两条一起跑
# ✅ 题干/选项/答案/算式自洽，48 关出题数量达标
# ✅ jsdom：完成关卡 49 · 作答 315 题 · 断言 630 条
```

`tools/qa_ui.js` 覆盖：选科 → 地图 12 节点/3 BOSS/逐关解锁 → 四种题型逐题作答 →
结算评星/金币/时长 → 下一关解锁 → 失败路径不回退成绩 → 三种道具 → PIN 家长页 →
勋章墙 → 存档写盘 → **新窗口只喂存档的冷启动恢复**。

校验内容包括：选项不得重复、正确下标越界、算式与答案一致（逐题重算）、解析无 `undefined/NaN`、
同参数出题稳定可复现、排序题打乱后的顺序不得正好等于答案。

**扩展题库**：直接在 `bank_chinese.js` 等文件的对应关卡数组里追加对象即可，
格式 `{t:'c',q:'题干',o:['A','B','C','D'],a:0,e:'解析'}`，`t` 取 `c/j/i/o`。

## 6. 数值与激励

- 每题得分 `100 + 剩余时间加成`，连击倍率最高 ×2；满星额外 +10 金币，BOSS +12。
- 星级：全对 3★；错 1 题 2★；答对 ≥60% 1★（过关）；生命耗尽或未达线 → 失败可重打。
- 道具（金币消耗，每关各限一次）：✂️ 去两个错误项 20、⏳ 加 15 秒 15、🛡️ 免错卡 30。
- **奖励时长钱包**（保留 AnswerGate 的「门禁」立意，但不做系统级拦截）：每通一关默认奖励 15 分钟
  娱乐时长（BOSS 20 分钟，家长可调 0~60），首页顶栏可开始/暂停计时，支持每日上限。

## 7. 技术架构

```
game/www/                纯前端（无框架、无构建、离线）
├── index.html           单页多屏
├── css/base.css         设计系统（四学科主题变量、背景、按钮）
├── css/game.css         各屏样式与动画
└── js/                  util / audio / store / content / bank_* / mathgen / quiz / map / settings / app

android/                 原生外壳（最小化，仅 WebView + JS 桥）
├── app/build.gradle     assets.srcDirs 直指 ../../game/www —— 改前端即生效，无需同步拷贝
└── app/src/main/java/com/answergate/quest/MainActivity.java
```

- **WebViewAssetLoader** 以 `https://appassets.androidplatform.net/assets/...` 提供本地资源，
  使 `localStorage`（星级/金币/设置存档）与同源策略稳定可用，避免 `file://` 下存档丢
  失的问题。
- **JS 桥 `GateBridge`** 只暴露 6 个方法：`vibrate / toast / setKeepScreenOn / copyText / exit / appInfo`，
  除 `VIBRATE` 外不申请任何权限，纯离线运行。`appInfo()` 返回 JSON（版本、Android 版本、屏幕密度、
  WebView 在屏幕上的偏移），供前端与自动化脚本换算坐标。
- **仅 debug 包**开启 `WebView.setWebContentsDebuggingEnabled(true)`，可用
  `adb forward` + Chrome DevTools 协议在真机上直接执行 JS 排错（见 `tools/adb_inspect.js`）。
- **返回键**：先回调 `window.AGate.onBack()` 交给 H5 判断（答题中→回地图，地图→回首页），
  首页需连按两次才退出，防误触。
- 音效/背景音乐全部用 WebAudio 合成，不打包音频文件，整包仅 **≈0.9 MB**。

## 8. 打包与安装

```bash
./scripts/build-apk.sh              # 产出 dist/apk/AnswerGate-Quest-v4.0.0-{debug,release}.apk
./scripts/build-apk.sh --verify     # 出包前先跑题库自检
./scripts/build-apk.sh --install    # 构建后 adb 安装到已连接设备
./scripts/run-emulator.sh --shot    # 建/启 AVD，装包并截图（本机自测）
./scripts/install-android-mac.sh --studio --avd   # 国内源一键装全套环境
```

**从零装环境（macOS Intel / Apple Silicon 均可）**

`scripts/install-android-mac.sh` 已固化本机验证过的国内链路：

| 用途 | 源 | 备注 |
| --- | --- | --- |
| SDK 组件 / 系统镜像 | `mirrors.cloud.tencent.com/AndroidSDK` | 可按已知文件名直取，支持断点续传 |
| Android Studio dmg | `edgedl.me.gvt1.com/android/studio/install/...` | Intel 用 `...-mac.dmg`，M 系列用 `...-mac_arm.dmg` |
| Maven 依赖 | `maven.aliyun.com/repository/google`、`/public` | 见 `android/settings.gradle` |
| Gradle 发行包 | `mirrors.cloud.tencent.com/gradle` | 退路 `services.gradle.org` |
| npm 包 | `registry.npmmirror.com` | 仅装 devDependency jsdom |

实测结论：**不带 Google Play 的 `google_apis` 纯镜像**在这条链路上最容易拿全
（`sys-img/google_apis/x86_64-34_r14.zip`，1.53 GB，解压后 4.2 GB）。
手动铺 SDK 的坑：`build-tools / platform-tools / platforms / system-images` 的 zip 自带 `package.xml`，
但 **`emulator` 目录没有**，缺它时 `avdmanager create avd` 会报 `"emulator" package must be installed!`，
需照 `platform-tools/package.xml` 补一份 `path="emulator"` 的文件（脚本已处理）。

本机安装结果：Android Studio **2026.2（Rabbit 3 Patch 1，Intel 版）**已装到 `/Applications`，
`LSMinimumSystemVersion = 10.13`，当前 macOS 12.7.6 满足；自带 JBR 25。
AVD：`AnswerGate`（Pixel 5 / Android 14 / x86_64，3 GB 内存），冷启动 99 s，WebView 113。

环境要求与本机现状：

| 组件 | 要求 | 备注（国内网络） |
| --- | --- | --- |
| JDK | 17 | 本机 `/Library/Java/JavaVirtualMachines/jdk-17.0.20+8` |
| Android SDK | `platforms/android-34`、`build-tools/34.0.0`、`platform-tools`、`cmdline-tools/latest`、`emulator` | `dl.google.com` 被墙，改用 `mirrors.cloud.tencent.com/AndroidSDK` |
| 系统镜像 | `system-images;android-34;google_apis;x86_64`（无 Google Play 的纯 AOSP 镜像） | 同上镜像，路径 `sys-img/google_apis/x86_64-34_r14.zip` |
| Gradle / AGP | Gradle 8.7 + AGP 8.5.2 | 依赖仓库走 `maven.aliyun.com/repository/google`、`/public` 镜像 |
| 模拟器加速 | Hypervisor.framework | 本机 `emulator -accel-check` 返回 `accel: 0`（可用） |

- release 签名：`android/keystore.properties` + `android/keystore/answergate-quest.jks`
  （均已 gitignore，**务必备份**，丢了以后无法覆盖升级同一台机器上的老版本）。
  没有该文件时脚本自动退回 debug 签名，debug 包同样可直接安装。
- 安装：手机开启「允许未知来源」后直接点 APK 安装；或 `adb install -r dist/apk/AnswerGate-Quest-v4.0.0-release.apk`。

## 9. 真机验证记录（2026-12-25，Android 14 模拟器）

全部交互走真实触摸事件（`adb shell input tap`），坐标换算依赖 `GateBridge.appInfo()` 的屏幕偏移。

| 步骤 | 结果 |
| --- | --- |
| 首页四扇门 / 顶栏金币·星·时长·静音 / 小狐博士气泡 | 渲染正确，字体与圆角无异常 |
| 语文之门 → 关卡地图 | 12 节点、11 锁、3 BOSS、蛇形连线正确 |
| 第 1 关开场浮层 → 答题（选择题） | 生命 3、进度 1/6、倒计时环、四个选项、道具栏正常 |
| 逐题真实点击作答 | 6/6 答对，3★，得分 1013，金币 60→93，奖励 15 分钟 |
| 结算 → 「获得新勋章」→「下一关解锁」 | 浮层队列顺序正确，按钮横排不竖堆 |
| `am force-stop` 后冷启动 | 进度/金币/时长/勋章/解锁状态全部保留（见 §10 缺陷 1） |
| 数学 BOSS 第 4 关 | 8 题（`iicciiic`）、生命 2、题间组合抽题、13 秒/题、金币双倍，击败后 +20 分钟 |
| 返回键 | 答题中→回地图，地图→回首页，首页连按两次退出 |
| 音效/BGM | WebAudio 合成，首次触摸后起播，静音按钮生效 |

## 10. 本轮修掉的缺陷（真机 / 自动化测试才暴露）

1. **`Store.merge()` 吞掉自由结构 → 重启丢进度**（最严重）。补全默认值时只遍历 `DEFAULT` 的键，
   而 `progress`/`badges` 的真实键（关卡号、勋章 id）不在默认值里，于是每次冷启动都被重置为空对象。
   修法：merge 末尾把 `got` 中多出来的键原样带回；已加「新窗口只喂存档」的冷启动回归断言。
2. **空浮层永久遮挡首页**。`#overlay { display:flex }` 的优先级高于 UA 的 `[hidden]{display:none}`，
   于是带 `hidden` 属性的浮层仍然渲染成一块米色胶囊。修法：全局 `[hidden]{display:none !important}`，
   并把 CSS 内联进 jsdom 用 `getComputedStyle` 做级联回归。
3. `map.js`/`app.js`/`settings.js` 使用 `$` 别名但未定义 → 进入地图即报错。
4. 模块全局名 `Map` 覆盖内置 `Map` → 改为 `GameMap`。
5. 路由 `go()` 丢失 `badges/settings` 的渲染挂钩；`Store.recordResult` 缺 `var total`；
   `allPerfect` 依赖已删除的返回值 → 改由 `quiz.js` 本地计算。
6. `MainActivity` 调用了不存在的 `ConsoleMessage.sourceLine()` → 改 `sourceId() + lineNumber()`。
7. 「下一关解锁」浮层在重复通关时仍会弹 → 增加 `r.firstClear` 条件；奖励时长本就只在首通发放（防刷）。
8. `scripts/*.sh` 里 `$VAR` 紧跟全角括号会让 bash 在 C locale 下把多字节首字节并入变量名 → 统一改 `${VAR}`。

## 11. 与旧版（Tauri 桌面门禁）的关系

- 旧的 Rust/Tauri 工程（`src/`、`src-tauri/`、`docs/PRD*.md`）完整保留，未改动：
  桌面端的进程监控、暂停/kill、白名单启动等能力仍在原分支里。
- 新增的 `game/` + `android/` 是 V4 主线，出包入口是 `scripts/build-apk.sh`；
  旧的 `scripts/build-android.sh`（Tauri + NDK 交叉编译）依赖更重，作为备选保留。
- Android 端如需真正的「应用门禁」（答对才允许打开某 App），需要额外做：
  `<queries>` 包可见性声明 + `QUERY_ALL_PACKAGES`/UsageStats 权限 + 无障碍或设备管理器策略，
  这是独立一期工作，本版未包含。
