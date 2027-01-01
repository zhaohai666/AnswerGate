<h1 align="center">AnswerGate Quest</h1>

<p align="center">
  <strong>An offline, ad-free quiz-battle game that makes practice feel like play — answer correctly to push forward, a wrong answer never ends the run, and there is no timer!</strong><br/>
  For kids in grades 1–6 (ages 6–12). Fully offline. No ads. No tracking. No account.
</p>

<p align="center">
  <a href="https://github.com/zhaohai666/AnswerGate/releases/latest"><img alt="Release" src="https://img.shields.io/github/v/release/zhaohai666/AnswerGate?include_prereleases&label=release&logo=github"></a>
  <a href="LICENSE"><img alt="License" src="https://img.shields.io/badge/license-Apache--2.0-blue"></a>
  <img alt="Platform" src="https://img.shields.io/badge/platform-Android%207.0%2B-green?logo=android">
  <img alt="Offline" src="https://img.shields.io/badge/100%25-offline-success">
  <img alt="APK Size" src="https://img.shields.io/badge/APK-~1.5%20MB-orange">
  <a href="README.zh-CN.md"><img alt="中文" src="https://img.shields.io/badge/README-中文文档-red"></a>
</p>

---

## ✨ Highlights

| | |
|---|---|
| 🎮 **Answer-to-Advance** | Correct answers light up a progress token on the meadow and push the scene forward. Wrong answers never end the game; they show a friendly hint and the correct answer instead. |
| 📚 **4 Subjects, 6 Grade Levels** | Math (auto-generated arithmetic + 13 puzzle types), Chinese, English, and General Knowledge — all tagged with grade and knowledge-point metadata, so questions never exceed the child's grade level. |
| 🎨 **5-Act Progress Scenes** | Meadow → Pond Bridge → Cliff Waterfall → Ice Cave → Star Gate unlock in order as progress goes 0% → 100%, with plank-laying transitions, a spotlight Answer Gate result, and no character/monster combat. Three scene themes (Forest / Starlight / Future City) only recolor the backdrop. |
| 🔇 **Voice, Privacy-First** | Listening & speaking exercises use on-device TTS and speech recognition. Audio is processed locally and never uploaded. Denying mic permission simply skips speaking tasks. |
| 👧👦 **Multi-Kid Profiles** | Each child gets an isolated save: level progress, difficulty, mistake notebook, and stats. A PIN-protected parent area controls difficulty, math config, and custom question banks. |
| 💾 **Reliable Saves** | Triple-layer persistence (localStorage + two atomic file backups). Survives force-kill, reboot, and in-place upgrades; exportable as text for full restore. |
| ⏱️ **Zero Pressure** | No timers, no countdown, no game-over. Mistakes are collected gently into a review notebook (2 correct redos = mastered). |

<p align="center">
  <img src="docs/screenshots6/05-battle-question.png" alt="Battle question" width="280"/>
  <img src="docs/screenshots6/06-battle-attack.png" alt="Attack animation" width="280"/>
  <img src="docs/screenshots6/08-result-clear.png" alt="Level cleared" width="280"/>
</p>

## 📦 Download

Grab the latest APK from [**GitHub Releases**](https://github.com/zhaohai666/AnswerGate/releases/latest):

| File | Purpose |
|---|---|
| `AnswerGate-Quest-v*-release.apk` | Production build (recommended) |
| `AnswerGate-Quest-v*-debug.apk` | Debug build with CDP enabled for development |

Install the APK on any Android 7.0+ phone or tablet (allow "install unknown apps" when prompted). The app is ~1.5 MB and requires **no network permission at all** — airplane mode works fine.

## 🛠️ Build from Source

**Prerequisites:** Node.js 18+, JDK 17+, Android SDK (with `ANDROID_HOME` set).

```bash
git clone https://github.com/zhaohai666/AnswerGate.git
cd AnswerGate
npm install

# Build debug + release APKs → dist/apk/
./scripts/build-apk.sh

# Run the full frontend QA suite (content + UI regression)
npm run qa
```

### Device regression (optional)

With an emulator or USB device running the debug build:

```bash
node tools/device5.js --serial <serial>   # 29-step end-to-end device regression via CDP
```

## 📁 Project Structure

```
AnswerGate/
├── game/www/          # Game frontend (vanilla JS + Svelte shell, no framework lock-in)
│   ├── js/            # Battle engine, question generators, store, voice, themes
│   └── css/           # V6/V67 battle layout, themes, animations
├── android/           # Thin Android WebView shell (manifest, MainActivity, gradle)
├── docs/              # FRD, version changelogs, architecture notes, screenshots
├── tools/             # QA suites (qa_ui5.js, qa_content.js) and device drivers (device5.js)
├── scripts/           # Build, emulator, and env-setup scripts
├── src/ + src-tauri/  # Legacy desktop (Tauri) gate prototype — see docs/README-legacy-zh.md
└── resources/         # Static seed data
```

## 📚 Documentation

| Doc | Content |
|---|---|
| [docs/README-legacy-zh.md](docs/README-legacy-zh.md) | 完整中文需求文档（FRD）、家长指南与 V1–V6 演进史 |
| [docs/QUEST-V6.md](docs/QUEST-V6.md) | v6 implementation notes & acceptance records |
| [docs/QUEST-V5.md](docs/QUEST-V5.md) | v5 FRD implementation mapping |
| [docs/QUEST-V4.md](docs/QUEST-V4.md) | v4 architecture & verification |

## 🗺️ Roadmap

- [x] v6.4.0 — Character-free scene animation system: 5 progress-driven scenes, plank-laying scene transit, spotlight Answer Gate result, bridge crossing cutscene; battle styles split into battle.css
- [x] v6.3.7 — Extended answer feedback, per-level monster rosters, video-faithful battle animations, cross-battle animation-state fix
- [x] v6.3.6 — Hanzi question banks, cross-session question dedup, tablet layout
- [x] v6.3.x — Comprehensive gate expansion (1774+ unique questions)
- [ ] iOS / HarmonyOS shells
- [ ] Learning report export (PDF for parents)

## 🤝 Contributing

Issues and PRs are welcome! For question-bank additions, please keep entries grade-appropriate and run `npm run qa` before submitting — the QA suite enforces answer correctness, grade constraints, and uniqueness.

## 📄 License

Licensed under the [Apache License 2.0](LICENSE).
