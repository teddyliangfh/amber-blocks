# Brief · Phase 25b 音乐岛：打磨与儿童实测准备（给开发 agent）

> 来源：PRD [docs/music-island-prd.md](../docs/music-island-prd.md) v0.2 §10.3；前置 25-0 与 25a 已完成——先读 `tasks/todo.md` 的两节（尤其"与 PRD 的出入""已知遗留""需要 Ted 决定"）。本 Phase 不加玩法，只把 25a 落地时的毛边磨平、补齐仪式与家长区，并准备实测材料。

## 开工前必读

PRD §4.1（第 2、7 条）、§6.3、§7（全部）、§10.3、§11、§12；`tasks/todo.md` Phase 25-0 / 25a；`src/screens/MusicPlay.tsx`、`BossOpening.tsx`、`cheer.ts` / `juice.ts`、`ParentScreen.tsx`（开关的样子）、`Confetti.tsx`、`AmberGuide.tsx`；25a 的走查截图 `docs/review-assets/p25a-*.jpg`。

## 硬约束

同 25a：不碰 git、不加依赖、`src/core` 不动、`schemaVersion` / `CONTENT_VERSION` 不动（本 Phase 不改题库）、`lint:purity` 零命中、五道门禁全绿、常量命名照 PRD §11。

## 任务

### 25b-1 仪式与节奏

- Boss 登场：★ 弹起（`STAR_POP_AT_MS`）+ `boss-arrive`，与 `BossOpening` 的 `bossOpeningOf` 接上（`'score'` 一种：谱条弹入时 ★ 先弹）；普通站 `look` 音与谱条弹入对齐 0.45 s。
- 回放与纸屑：整首回放先起、纸屑随第一个音落；Boss 回放完 `fanfare` 不与最后一个琴音叠（`SOLVE_AFTER` 的做法）；过关卡滑下在回放开始 300 ms 后。
- Amber：开站探身（`useNod` + 向谱条 6 px）、按错摇头、先听时轻点头（每音）、整首完跳一下；`useReducedMotion` 分支全部走一遍（不呼吸、不跳、亮键改实色描边、手机图标静止 + 箭头）。
- 谱条：8 个数字在 667 宽不溢出；曲名长时 11.5 px 灰字截断只截曲名；过关卡标题两行；SE 上次按钮圆图标。

### 25b-2 家长区

- 开关：`KEY_LABEL`（小数字 / 数字 + 唱名 / 无）、琴音量（0.5 / 0.75 / 1，`PIANO_GAIN`）、`SAY_SYLLABLE`（先听时说 / 只求助时说）；存 localStorage（同 `SFX_MUTED_KEY` 的做法），不进存档。
- 帮助页加"音乐岛"一段（PRD §7.1 的六条，zh / en）；`'samples'` 音色时的署名行（现在只留 key，默认不显示）。

### 25b-3 实测材料

- `docs/review-assets/p25-observation.md`：PRD §7.3 的观察表（每站一行：用时、求助次数 / 级、错键数、是否等回放、是否跟唱、重玩次数、说出的唱名、横屏卡反应、放弃点），对照 M1–M7。
- `docs/review-assets/p25b-*.jpg`：三视口的 n1 / ★4 / n10 / ★12 / ★17 与竖屏卡、家长区开关，各一张。

### 25b-3b 评审遗留的真机前置（[code-review-25a.md](../docs/research/music-island-2026-10-31/code-review-25a.md) 真机风险）

- 唱名语音在第一次触摸里预热（`speechSynthesis.speak` 一句空白或极短句），否则 iOS 上由计时器触发的第一句可能被静默丢掉；记常量 `WARM_SPEECH = true`。
- 英文唱名的 TTS 读法：`do` 可能被读成 "doo"——试 `doh` / `doe` / SSML 不可用时用拼写变体，挑一个在 jsdom 里只能记文本、真机听的；中文唱名用"哆 来 咪 发 唆 拉 西"。
- 语音与琴音叠加时 iOS 可能压低琴音（ducking）：先听时唱名延迟 150 ms 的常量留着，真机听了再调。
- 低端 Android 上计时器驱动的回放可能抖：回放改用 `AudioContext.currentTime` 排程（`strike(key, gain, when)`），数字跳动仍用计时器。

### 25b-4 收尾

- 五道门禁；`tasks/todo.md` "Phase 25b"；决策日志接着编号；README "当前实现" 与 "已知缺口与待验证"（真机项）；`docs/music-island-prd.md` 顶部状态改为"已实现到 25b，待真机与儿童实测"，§11 表加一列"实现取值"。

## 不做

Phase 26 的一切（节奏、两个八度、低音曲目、采样、听辨、作曲、原生）；新站；改判定。

## 交回时写清楚

门禁与测试数、改动文件、家长区开关的键名、与 PRD 的出入、只能真机确认的清单（延迟、音色、静音键、横屏栏、手腕死区、Android lock）。
