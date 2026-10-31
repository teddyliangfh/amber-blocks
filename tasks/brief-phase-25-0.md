# Brief · Phase 25-0 音乐岛：琴先到手（给开发 agent）

> 来源：Ted 2026-10-31 提出音乐岛；PRD [docs/music-island-prd.md](../docs/music-island-prd.md) v0.2（§10.1 是本 Phase；冷读评审 [prd-review.md](../docs/research/music-island-2026-10-31/prd-review.md) 的 #3 #4 #5 #21 直接关系本 Phase，先读）。本 brief 只做 **琴本身 + 自由弹琴页**：音色、播放器、键盘、横屏壳、`/piano` 路由与地图入口。**不动题库、不升 `CONTENT_VERSION`、不动存档。** 曲子引擎、17 站、`MusicPlay` 是 Phase 25a。

## 你的角色与目标

你是 Amber Blocks（给一位四岁半、还不识字的孩子做的中英双语积木游戏，Expo SDK 58 + React Native Web，手机网页优先）的开发 agent。本 Phase 的目标：孩子在手机横屏上能打开一台**真钢琴的中声部**（C4–C5，8 白键 + 5 黑键），按下即响、滑奏会响、两指各响各的；竖屏时是一张"把手机横过来"的卡。做完后 Ted 要在 iPhone 上听音色、试延迟、试静音键。

## 开工前必读（按顺序，读完再动手）

1. PRD §0、§4.1 第 4 条、§6.1–§6.4、§9.1、§10.1、§11、§12：[docs/music-island-prd.md](../docs/music-island-prd.md)。
2. 技术报告 §1（音色路线 a3）、§2（延迟、解锁、手势草图）、§3（横屏方案 A、键宽表）、§4（Expo / 路由 / typed routes）、§6（测试）、§8（spike 清单）：[docs/research/music-island-2026-10-31/tech-feasibility.md](../docs/research/music-island-2026-10-31/tech-feasibility.md)。
3. 音色报告 §2、§6（`grand` 配方的 TS 草图，照搬）、§7（验证法）：[piano-timbre.md](../docs/research/music-island-2026-10-31/piano-timbre.md)；试听页 [docs/mockups/piano-timbre-lab.html](../docs/mockups/piano-timbre-lab.html) 的 `RECIPES START … END` 之间是四个配方的 JS 原文。
4. 概念稿 [docs/mockups/music-island-piano.html](../docs/mockups/music-island-piano.html)：琴的外观（§2 琴键解剖）、竖屏卡、顶栏布局；它只是概念，尺寸以 PRD §6.1 和 `MUSIC_CHROME` 为准。
5. 代码：`src/audio-i18n/sfx.ts`（`AudioLike`、`createAudioSfx`、`countPitch`）、`src/screens/sound.ts`（解锁）、`src/blocks-ui/chrome.ts`（`SANDBOX_CHROME` 的样子）、`src/blocks-ui/devices.ts`（横屏用例）、`src/blocks-ui/use-draggable.ts`（RNGH + shared value 的写法，`scheduleOnRN`）、`src/blocks-ui/juice.ts`（`usePop / useBreathe / useWobble / useReducedMotion`）、`src/screens/SandboxScreen.tsx`（一个无任务页的样子：页脚按钮、横屏侧栏）、`src/screens/MapScreen.tsx`（沙盒 ▶ 入口在哪）、`src/screens/ui.tsx`（`RoundButton / PillButton`）、`src/screens/AmberGuide.tsx`、`src/app/sandbox.tsx` + `src/app/_layout.tsx`、`src/web-shell/`（全屏、dvh、touch-action）、`tools/serve-dist.mjs` + `vercel.json`（路由表）、`package.json`（`lint:purity`、覆盖率列表）。
6. `tasks/todo.md` Phase 24 一节（本仓库一个 Phase 的记法：任务勾选、门禁、走查、需要 Ted 决定、已知遗留）和 README "当前实现"。

## 硬约束

- **不执行任何 git 操作**（Ted 自己来）；不加依赖；不动 `src/core`、`src/content`、`src/progress`；`lint:purity` 零命中（目录列表要加上 `src/music-core`）；不加自动语音；每个待定取舍一个带注释的命名常量（PRD §11 的名字）；只改必要的文件。
- 门禁全绿才算完：`pnpm lint`、`pnpm typecheck`、`pnpm test:gate`（`src/music-core` 加进 `collectCoverageFrom` 与 `coverageThreshold`，四项 95%）、`pnpm lint:purity`、`pnpm build:web`。
- React Compiler lint：手势回调里不读 ref，用 shared value；render 时不调用会读 ref 的函数。
- 新路由要重生成 typed routes 才过 `typecheck`：`EXPO_ROUTER_APP_ROOT=$PWD/src/app node -e "require(require.resolve('@expo/router-server/build/typed-routes',{paths:[require.resolve('expo-router')]})).regenerateDeclarations('$PWD/.expo/types',{})"`。
- Playwright 走查：用 `~/.npm/_npx/9833c18b2d85bc59/node_modules/playwright` + `~/Library/Caches/ms-playwright/chromium_headless_shell-1223/…/chrome-headless-shell`（本机没有别的浏览器驱动；`--autoplay-policy=no-user-gesture-required`）；静态导出后 `PORT=8791 pnpm serve:web`；截图存 `docs/review-assets/p25-*.jpg`（只能写在项目内）。

## 任务（按顺序，各自跑完门禁再下一步）

### 25-0-1 `src/music-core/`（纯 TS）

- `pitch.ts`：`Jianpu`（`{ degree: 1–7, octave: -1 | 0 | 1 }`，第一期只用 octave 0 与 `{1, 1}` = 高音 1̇）↔ `Key`（白键 / 黑键的绝对音：MIDI 60–72）↔ Hz（12 平均律，A4 = 440；C4 = 261.63，与 `countPitch` 一致）。表覆盖 G3–G5（MIDI 55–79），第二期窗口用。`whiteKeys(range)`、`blackKeysBetween()`（C♯ D♯ F♯ G♯ A♯ 在第 1-2、2-3、4-5、5-6、6-7 白键之间）。
- `voices.ts`：`renderNote(hz, sampleRate, voice, velocity) → Float32Array`，`voice: 'toy' | 'grand' | 'epiano'`；`grand` 照音色报告 §6 的 TS 草图（`GRAND`、`grandPartials`、`renderGrand`，xorshift 噪声），`toy` 把现稿 `strikeHz` 搬成离线，`epiano` 照试听页。常量 `PIANO_VOICE = 'grand'`、`PIANO_VELOCITY = 0.75`（PRD §11 #1）。
- 测试：`pitch.test.ts`（C4 261.63、C5 523.25、黑键频率、`whiteKeys(8)` = 8 个、第一期 `countPitch(n)` 与 `hzOf({degree:n})` 一致）；`voices.test.ts`（三个音色 × 13 键 × 44.1k / 48k：无 NaN、峰值 ≤ 0.95、末尾 50 ms RMS < 0.01；`grand` C4 自相关测音高 ±2 音分；`grandPartials(C4)` 快照）；fast-check 可选。

### 25-0-2 `src/audio-i18n/piano.ts` + 解锁改动

- **一个 `AudioContext`**（评审 #4）：`Sfx` 加 `context(): AudioLike | null`（`sfx.ts` 闭包里的 `ctx`），`AudioLike` 补 `createBuffer / createBufferSource / sampleRate`；`createPiano(context: () => AudioLike | null, voice)` 用 sfx 的同一个 context，`piano.test` 断言没有第二个 `new AudioContext`。缓冲**懒算**：`strike` 时按下的键先算（`grand` 一键 ≈ 5 ms 桌面），其余 `requestIdleCallback`（没有就 `setTimeout`）后台补齐；`strike(key: Key, gain = 1)` 先看 `state === 'running'`，不是就 `resume().then(start)`；`createBufferSource` + `createGain` 包络（装载时归一到 0.85 × (0.3 + 0.7 v)）、复音不限、每个音 2.6 s 自然衰减；`setMuted` 跟 `sfx` 共用 `SFX_MUTED_KEY`；`createSilentPiano()` 给 native。
- `src/screens/sound.ts`：`installSoundUnlock` 的事件加 `pointerdown`、`touchstart`（技术报告 §2：现在第一下按键会没声），一次叫醒 sfx 和钢琴（同一个 context）；`visibilitychange`（回到可见）与 `pageshow` 时 `resume()`；导出 `piano` 单例 + `strike()`；`PianoScreen` 进页先响一声（C4，轻）验证解锁。
- 测试：`piano.test.ts` 假 context（记 `createBufferSource / start`、缓冲数、复音、静音、解锁前不响）；`sound` 的解锁事件表。

### 25-0-3 `src/blocks-ui/Keyboard.tsx` + `MUSIC_CHROME`

- Props：`{ range: { low: Key; high: Key }`（第一期固定 C4–C5）`; glow: Key | null; label: 'jianpu' | 'both' | 'none'; onDown(key: Key): void; onUp(key: Key): void; reducedMotion? }`。屏幕底边 `WRIST_STRIP = 12` px 内起始的触点忽略（评审 #21：手腕压底边；16 Pro 的 21 px 底条本来就在）。黑键只是响（判不判是 25a `MusicPlay` 的事，`BLACK_KEY_MISS = 'ignore'`）。外观照 PRD §6.2（琴盖 `#2A211D`、红毡 `#B63724` 4 px、象牙白键渐变、键缝 2 px、底边 6 px、黑键 58 % × 61 % 带高光落影；灰色小数字贴纸 13 px `#B2AA9A`，1̇ 头顶一点；亮键淡琥珀 + 2 px 琥珀内描边呼吸；按下沉 3 px）。
- 手势：**一个 `Gesture.Manual()` 盖住整排键**（技术报告 §2 草图）：`onTouchesDown / Move / Up / Cancelled` 里把每个触点的 x / y 映射到键（黑键矩形优先，否则按 8 分区），维护 `pressed` 位掩码 shared value；位掩码变化 → `scheduleOnRN(onDown / onUp)`；`onDown` 在落下那一帧调用（不是抬手）。两指各自成键；滑奏（触点进入新键）= 新键 `onDown`、旧键 `onUp`。**Spike ①**：先在 RNW（Playwright CDP `Input.dispatchTouchEvent` 两个 `touchPoints` + 跨 x 的 `touchMove`）验证 Manual 手势在 web 上收到多指；收不到就做 `Keyboard.web.tsx`（DOM `pointerdown / pointermove / pointerup` + `setPointerCapture`，对外 props 不变），把结论写进 todo。
- `blocks-ui/chrome.ts`：`MUSIC_CHROME = { topBar: { regular: 96, short: 90 }, shortBelow: 360, keyGap: 2, lid: 22, felt: 4 }`（PRD §6.1）；`devices.ts` 横屏用例已有，加一个 `pianoKeySizeOf(d)` 并测 13 台里横屏的键宽 ≥ 70、键高 ≥ 180。
- 测试：`Keyboard.test.web.tsx`（jsdom：13 个键、标签三档、`glow` 的样式类、黑键命中优先；手势回调用 RNGH 的 jest 工具或直接调 handler）。

### 25-0-4 横屏壳：`TurnCard` + `web-shell/orientation.ts`

- `orientation.ts`：`isLandscape(win)`、`tryLockLandscape()`（只在触摸回调里：`requestFullscreen` 成功后 `screen.orientation.lock('landscape')`，任一失败静默返回 false；iOS 永远 false）、`release()`（`exitFullscreen` + `unlock`，页面卸载时调：地图是竖屏页，评审 #5）。
- `screens/TurnCard.tsx`：天色底、Amber（`AmberGuide` 或 `assets/images/amber-girl.png`）、手机图标旋转动画（`useReducedMotion` 时静止 + 箭头）、"把手机横过来 / 横着弹琴"、左上回地图 `RoundButton`。**没有"就这样弹"**（评审 #5 删了 `'narrow-keys'`）。卡由 `PianoScreen` 在同一棵树里渲染（`width <= height` 时换成卡，琴组件不卸载）。文案进 `content/copy.ts`（`turn.title / turn.sub`，zh / en，PRD §8）。

### 25-0-5 自由弹琴页 `/piano`

- `src/app/piano.tsx` → `screens/PianoScreen.tsx`：竖屏 = `TurnCard`；横屏 = 顶栏（Amber 左、中间空、右上菜单：回地图 / 静音）+ `Keyboard` 占满；`label` 读常量 `KEY_LABEL = 'jianpu'`；按键 → `strike`；♪ 飘起、键沉；没有谱、没有任务、不写任何进度。
- 地图入口：沙盒 ▶ 旁一个 `RoundButton`（图标 ♪，`PIANO_ENTRY = 'map'`，`'none'` 则不画；`icons.tsx` 加 `piano` 图标）。`tools/serve-dist.mjs`、`vercel.json` 加 `/piano`；typed routes 重生成。
- 测试：`PianoScreen.test.web.tsx`（竖屏出卡、横屏出琴、按键调 `strike`、回地图）；`MapScreen.test.web.tsx` 加入口一例（现有硬编码按钮顺序的用例要跟着改）。

### 25-0-6 门禁、走查、文档

- 五道门禁全绿；覆盖率新目录 95%。
- Playwright：静态导出，三横屏视口 667 × 331 / 874 × 370 / 640 × 304 各一张 `/piano`（`p25-01` – `p25-03`），375 × 812 竖屏卡（`p25-04`），两指同按（`p25-05`，数 `createBufferSource` 调用 = 2）、滑奏 C4 → E4（`p25-06`，三次 `start`）、底边 12 px 内的触点不响；拦 `AudioContext` 构造：**整个页面只 `new` 了一次**，记第一次 `pointerdown` 后 `state`；控制台 0 error。
- `tasks/todo.md` 新一节 "Phase 25-0"（照 Phase 24 的格式：做了什么、门禁、走查、需要 Ted 决定、只能真机确认、已知遗留）；`docs/discussion-and-decisions.md` 从 **D-142** 起记本 Phase 的决定（音色路线、手势方案、横屏方案、常量默认值）；README "当前实现"加一行；`spec/CAPABILITY-MAP.md` 加 `music-core` 一行。

## 不做

- 题型 `melody`、`chapter-7`、`MusicPlay`、谱条 `ScoreLine`、求助、回放、作品、地图岛外观（都是 25a）。
- 采样音色、`ks`、原生音频、两个八度窗口、力度映射。
- 任何对 `src/core` / `src/content/catalog` / 存档格式的改动。

## 默认值（PRD §11；Ted 没说就按默认，各留一处可改）

`PIANO_VOICE = 'grand'`、`PIANO_VELOCITY = 0.75`、`KEY_LABEL = 'jianpu'`、`BLACK_KEYS = 'sounding'`、`MUSIC_PORTRAIT = 'turn-card'`（唯一取值）、`PIANO_ENTRY = 'map'`、`WRIST_STRIP = 12`、`KEYBOARD_RANGE = C4–C5`。多指：每根手指各响各的；滑奏：进入新键就响。

## 交回时写清楚

门禁输出（五条命令各一行结果 + 测试数）、改动文件清单、Spike ① 的结论（Manual 手势在 web 上是否收到多指；用了哪条路）、你自己定的默认值与理由、没做的、只能真机确认的、以及任何偏离 PRD 的地方（写进 todo 的"与 PRD 的出入"）。
