<h1 align="center">答案之门 · 智慧大闯关（AnswerGate Quest）</h1>

<p align="center">
  <strong>完全离线、无广告的小学生答题闯关游戏 —— 答对才能推进，答错不结束，全程不限时</strong><br/>
  面向小学 1–6 年级（6–12 岁）。无广告、无内购、无账号、不联网。
</p>

<p align="center">
  <a href="https://github.com/zhaohai666/AnswerGate/releases/latest"><img alt="Release" src="https://img.shields.io/github/v/release/zhaohai666/AnswerGate?include_prereleases&label=release&logo=github"></a>
  <a href="LICENSE"><img alt="License" src="https://img.shields.io/badge/license-Apache--2.0-blue"></a>
  <img alt="Platform" src="https://img.shields.io/badge/platform-Android%207.0%2B-green?logo=android">
  <img alt="Offline" src="https://img.shields.io/badge/100%25-%E7%A6%BB%E7%BA%BF-success">
  <a href="README.md"><img alt="English" src="https://img.shields.io/badge/README-English-red"></a>
</p>

---

## ✨ 核心特性

- **答对才推进**：答对一题在草地上点亮一处进度信物并推进场景进度；答错不结束游戏，温和提示正确答案并自动收进错题本。
- **四科 × 六年级不超纲**：数学（自动出题 + 13 类趣味数学）、语文、英语、综合，每题绑定年级与知识点标签，只出当前年级已学内容。
- **五幕进度场景**：蘑菇草甸 → 池塘木桥 → 悬崖瀑布 → 冰雪洞窟 → 星之门，随本关答题进度 0%→100% 依次切换并播放铺板过场；无打怪角色，结算为聚光答案之门 + 三星砸落 + 蓝紫奖励卡。
- **三套场景主题**：🌿 绿野森林 / ✨ 星光峡谷 / 🏙️ 未来钢城（钢铁天际线 + 能量光柱），只换配色与远景，不换判定。
- **听说读写四维练习**：语音全部本机离线评测，录音不上传不留存；拒绝麦克风权限自动跳过听说题。
- **多孩子档案**：进度、难度、错题本、统计全隔离；PIN 家长门管理难度、数学配置与自定义题库。
- **存档三层落盘**：杀进程 / 重启 / 覆盖安装都不丢，家长区可导出文本备份。
- **零压力设计**：全程无倒计时、无扣血、无 Game Over；错题答对 2 次自动标记掌握。

## 📦 下载安装

从 [GitHub Releases](https://github.com/zhaohai666/AnswerGate/releases/latest) 下载 APK（约 1.5 MB），Android 7.0+ 手机/平板直接安装，**不申请任何联网权限**，飞行模式可完整使用。

## 🛠️ 本地构建

前置：Node.js 18+、JDK 17+、Android SDK（已设置 `ANDROID_HOME`）。

```bash
git clone https://github.com/zhaohai666/AnswerGate.git
cd AnswerGate && npm install

./scripts/build-apk.sh   # 产出 dist/apk/AnswerGate-Quest-v*-{debug,release}.apk
npm run qa               # 前端全量 QA（内容层 + 界面回归）
node tools/device5.js --serial <设备号>   # 29 步真机/模拟器端到端回归
```

## 📁 目录说明

| 目录 | 内容 |
|---|---|
| `game/www/` | 游戏前端（战斗引擎、出题器、存档、语音、主题动画） |
| `android/` | Android WebView 薄壳（清单、MainActivity、gradle） |
| `docs/` | 完整中文需求文档、各版本实现记录、截图 |
| `tools/` | QA 套件与 CDP 设备驱动 |
| `scripts/` | 构建 / 模拟器 / 环境脚本 |
| `src/` + `src-tauri/` | 桌面答题门禁原型（历史） |

## 📚 文档

- **完整产品需求文档（FRD）、家长指南、V1–V6 演进史**：[docs/README-legacy-zh.md](docs/README-legacy-zh.md)
- 各版本实现与验收记录：[docs/QUEST-V6.md](docs/QUEST-V6.md) / [docs/QUEST-V5.md](docs/QUEST-V5.md) / [docs/QUEST-V4.md](docs/QUEST-V4.md)

## 📄 许可证

[Apache License 2.0](LICENSE)。欢迎提 Issue 与 PR（题库新增请保持年级适配，提交前跑 `npm run qa`）。
