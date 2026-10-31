# Amber Blocks：音乐岛第一期（横屏虚拟钢琴）的技术可行性（2026-10-31）

范围：只读代码分析 + 外部资料核对，没有改任何文件。效标：Phase 23d 比一比岛重做 = **1 个会话日**（2026-10-27 一天三提交；`e916646` 61 个文件 +2784 / −1604、+216 例 → 1552，`tasks/todo.md:2089`；D-130 – D-136），含一个新 play 组件（`SignPlay.tsx` 596 行）、core `sign.ts`、content `sign.ts`、`sign-layout` / `SignStage`、`sign-hints`、种子存档与 v11 → v12 迁移；Phase 22 拿走岛 ≈ 2–3 天（上一份可行性 `shape-island-2026-10-22/tech-feasibility.md:3`）。下面所有"天"按 23d 这把尺子：**一天 ≈ 一个岛的纵切片**。音乐岛比它多三样没做过的东西（持续发声的乐器、多指手势、横屏壳），所以总量按 2–3 个 23d 算。

事实核对（与简报的出入）：

- 简报说 `sfx.test.ts` "patch `AudioContext.prototype.createOscillator`"。**不是**：测试把一个假 context 从工厂注入（`createAudioSfx(() => ctx)`，`sfx.test.ts:6-33,86`），记录 `createOscillator().start(t)` 的频率与时刻；没有 patch 任何原型。jsdom 没有 `AudioContext`，`createWebSfx` 在那里返回静音实现（`sfx.ts:293-299`），web 测试干脆 mock `./sound`（`LevelScreen.sound.test.web.tsx:46-53`）。
- "iPhone SE 568 × 320" 是初代 SE（320 × 568 pt）；SE 2 / 3 是 375 × 667，仓库的设备表用的是后者（`devices.ts:28` 横屏 667 × 331）。两种都列进 §3。
- 不需要新路由 `/music/[nodeId]`：`play/[nodeId].tsx:13-16` 只把 id 交给 `LevelScreen`，由 `puzzle` 的字段决定 play 组件（`LevelScreen.tsx:1189-1191` 的 `puzzle.sign` 先例）。
- 钢琴的八个音**已经在仓库里**：`sfx.ts:70` 的 `MAJOR`（C4 – B4）+ `countPitch`（`:72-75`），`countPitch(1..8)` = C4 … C5。点数音就是 do re mi，音乐岛与点数是同一条音阶。
- 装的 RNGH 是 3.2.1（`package.json:26`），自带 v3 的 hook API（`node_modules/react-native-gesture-handler/lib/module/v3/hooks/`）与 `useManualGesture`；仓库只用了 builder 写法（`use-draggable.ts:156,211`）。`expo-screen-orientation` 没装。

## 0. 一页结论

- **音色：第一期用"纯 TS 合成进缓冲区"（§1 方案 a3）**：`renderNote(f0, sampleRate) → Float32Array` 在 `src/music-core` 里算好 8（或 13）个音，解锁时灌进 `AudioBuffer`，按键 = `AudioBufferSourceNode.start(0)` + 释放包络。零文件、零网络、纯函数可在 jest 里验音高与衰减；而且**播放路径与采样完全一样**，以后换 Salamander 采样只换缓冲区来源（`PIANO_VOICE` 一个常量）。直接用振荡器现奏（`sfx.ts:249-266` 的做法）是退路；Karplus-Strong 现奏在原生节点上**做不到**（§1）。
- **延迟：按下即响**。用 `onTouchesDown` / `pointerdown`，不用 `onPress`（抬手才触发）；解锁要加 `pointerdown` / `touchstart`（现在只在 `touchend` / `pointerup` 唤醒，`sound.ts:52`，第一下按键会没声）。`latencyHint: 'interactive'` 本来就是默认值。多指：**一个 Manual 手势盖住整排键，`allTouches` 的 x → 键号**，和弦与滑奏（glissando）同一套逻辑；不用一键一个 Pressable（原生的 responder 一次只给一个，web 未核实）。
- **横屏：方案 A（竖屏出"把手机转过来"卡）+ 键盘占满整宽**，不复用 168px 侧栏（`chrome.ts:10`）。iOS Safari 不能锁方向（caniuse：iOS 3.2 – 26.5 不支持 lock）；Android 在第一次触摸里 `requestFullscreen`（`web-shell/fullscreen.ts:51-66`）再 `screen.orientation.lock('landscape')`，失败就回到卡。8 个白键在最小横屏（初代 SE 568 宽）也有 71px，竖屏只有 40 – 50px（§3 表）。方案 B（CSS 转 90°）只值一个 spike。
- **内容与引擎：照 23d 的 `sign` 先例**（D-131 / D-134）：`QuestionSpec` 加 `kind: 'melody'`，core 的 `Question` 不动（`judge.ts:8-31`），`Puzzle.melody` 带简谱序列，由新 play 组件 `MusicPlay.tsx` 判；作品 = 这首曲子的"积木阶梯"（每个音一列、高 = 简谱数字），所以 `work` / `album` 仍是 `BenchState`（`progress/schema.ts:9,29`），**`schemaVersion` 不动，`CONTENT_VERSION = 13`，新岛 ch7**。纯逻辑进新目录 `src/music-core`，加进 `lint:purity` 与 95% 覆盖门禁。
- **工作量 5.5 – 7.5 天**（§7），采样路线 +0.5 – 1。只有真机能回答的四件事：延迟手感、音色、静音键、横屏下 Safari 的栏（§6）。

| 音色方案 | 文件 / 网络 | iOS 风险 | 可测性（jest） | 升级路径 | 天 | 结论 |
|---|---|---|---|---|---|---|
| a1 振荡器现奏（`sfx.ts` 同法 + 低通 + 衰减） | 0 | 低 | 假 context 记频率 | 换成 a3 要重写播放 | 0.5 | 退路 |
| a2 Karplus-Strong 现奏（DelayNode 反馈） | 0 | **不可行**：环路里 delay 被钳到 128 帧 → 最高 ≈ 344 Hz（44.1k）/ 375 Hz（48k），F4 以上出不来；要 AudioWorklet | 中 | — | 1–2 | 不做 |
| **a3 合成进缓冲区（KS 或加性 + 非谐部分音，纯 TS 离线算）** | 0 | 低 | `Float32Array` 直接验音高 / 峰值 / 衰减 | 与采样同一播放路径 | 1 | **第一期** |
| b1 Salamander 采样（CC-BY 3.0，Tone.js 切好的 mp3） | 6 个文件 ≈ 425 KB（小三度一个，±1.5 半音变调） | mp3 通吃；ogg / opus 别用 | 假 `decodeAudioData` | 已是终点 | +0.5–1 | 第二期（Ted 听过 a3 再定） |
| b2 soundfont（FluidR3 CC-BY / MusyngKite CC-BY-SA）via soundfont-player / smplr | 整件乐器 base64 .js，MB 级；smplr 默认 CDN 限流 | 同上 | 差 | — | 1 | 不做 |
| b3 Tone.js Sampler | 多一个大依赖，只为 `playbackRate = 2^(n/12)` 三行代码 | 同上 | 差 | — | 1 | 不做 |

## 1. 音色：静态站、无后端、Web Audio

**现状。** 音效是振荡器 + 包络（`sfx.ts:249-266`：`setValueAtTime` → 8ms 线性起音 → 指数衰到 0.0001），`MASTER = 0.22` 压在语音之下（`:197`），没有 `AudioBuffer`、没有文件。`AudioLike` 是结构化的最小接口（`:199-215`），这是可测性的来源，也是以后换原生实现的接缝。

**a1 振荡器现奏。** 每个音 3 – 4 个振荡器（基音 triangle + 2 / 3 次部分音 sine，比率 2.003 / 3.01 稍"拉伸"，高次衰减更快）+ `BiquadFilter` 低通（起音 4 kHz → 800 ms 内降到 800 Hz）+ 起音 3ms、衰减 1.2s；效果是"电钢 / 玩具钢琴"，不是三角钢琴。半天。缺点：音色全写死在节点参数里，jest 只能数节点、验频率，听不出像不像；按键越多节点越多（8 指 × 4 振荡器 + 滤波仍很轻）。

**a2 Karplus-Strong 现奏不可行。** 规范：*"If DelayNode is part of a cycle, then the value of the delayTime attribute is clamped to a minimum of one render quantum"*，render quantum 默认 128 帧（https://webaudio.github.io/web-audio-api/#DelayNode）。一个 KS 环路的基频 = 采样率 / 延迟帧数，128 帧 → 44.1 kHz 下 344 Hz、48 kHz 下 375 Hz 封顶：C4 261 / D4 294 / E4 330 勉强，F4 349 起全部出不来。要做 KS 必须上 `AudioWorklet`（Safari 14.1+，未核实），worklet 模块文件要经 Metro 另外打包成 URL，在 Expo web 里是另一条产物链；不值。

**a3 合成进缓冲区（推荐）。** `music-core/voice.ts` 的纯函数 `renderNote(f0, sr, seconds) → Float32Array`：KS（一条延迟线 + 一阶低通，几行；偏拨弦 / 大键琴）或加性（12 个部分音，非谐系数 B ≈ 4e-4 让高次部分音略尖、每个部分音按 `exp(-k·t)` 独立衰减，第 1 – 2 秒只剩基音与二次音；偏钢琴）。成本：1.5 s × 48 kHz = 72k 样本 × 8 音 × 12 部分音 ≈ 7M 次 `Math.sin`，手机上几十毫秒（未核实；按键懒算 + `requestIdleCallback` 兜底，或在解锁后一次算完）。播放：`ctx.createBuffer(1, n, sr)` + `copyToChannel`，按下 `createBufferSource()` → `GainNode` → `destination`，`start(0)`；抬手 `gain.exponentialRampToValueAtTime(0.0001, now + 0.12)` 再 `stop`。同一键重按：旧声 15ms 淡出再起新声（防咔嗒）。复音上限 8。**手机喇叭 300 Hz 以下很弱（未核实数值），C4 基音靠二 / 三次部分音撑**（`sfx.ts:127-128` 的点数音已为此叠了高八度）。1 天（含假 context 测试）。

```ts
// audio-i18n/piano.ts（草图）：与 createAudioSfx 同一注入式样（sfx.ts:217），render 来自 music-core。
export function createPianoPlayer(make: () => PianoContextLike | null, render: (f0: number, sr: number) => Float32Array): Piano {
  const buffers = new Map<number, AudioBufferLike>();                    // 键号 → 缓冲区，解锁后懒算一次
  const voices = new Map<number, { src: SourceLike; amp: GainLike }>();  // 正在响的键，复音上限 8
  const noteOn = (key: number) => {
    const c = ctx(); if (c === null || muted) return;                    // 解锁前：跳过，不排队（sfx.ts:237-243 同）
    voices.get(key)?.amp.gain.setTargetAtTime(0, c.currentTime, 0.005);  // 同键重按先 15ms 淡出，防咔嗒
    const src = c.createBufferSource(); src.buffer = bufferFor(c, key);  // countPitch(key) 那一份（sfx.ts:72-75）
    const amp = c.createGain(); amp.gain.setValueAtTime(MASTER, c.currentTime);
    src.connect(amp); amp.connect(c.destination); src.start(0);         // 现在，不加 5ms 提前量
    voices.set(key, { src, amp }); if (voices.size > 8) stopOldest();
  };
  const noteOff = (key: number) => { /* gain → 0.0001 在 0.12s 内，再 src.stop(now + 0.15) */ };
  return { noteOn, noteOff, unlock, setMuted, isMuted };
}
```

采样路线下 `bufferFor` 换成 `decodeAudioData` 的结果 + `src.playbackRate.value = 2 ** (半音差 / 12)`，其余一行不动——这就是"同一播放路径"的意思。

**b1 采样。** Tone.js 的 Salamander 切片：A0 – C8 共 30 个音，mp3 + ogg 各一份，小三度一个（https://github.com/Tonejs/audio/tree/master/salamander，README 标 CC-BY 3.0，作者 Alexander Holm；原始 V3 是 Yamaha C5、48 kHz / 24 bit、16 力度层、1.9 GB：https://archive.org/details/SalamanderGrandPianoV3）。盖住 C4 – C5 只要 A3 / C4 / Ds4 / Fs4 / A4 / C5 六个文件，mp3 分别 74.5 / 78.7 / 73.5 / 68.2 / 61.1 / 68.9 KB ≈ **425 KB**（GitHub API 的 size），其余键 `playbackRate = 2^(半音/12)` 变调 ≤ 1.5 半音；仓库里的 ogg 反而大 3.4 倍（C4.ogg 266 KB，码率高）。自己切 13 个半音、每个 1.5s、96 kbps mp3 ≈ 18 KB/个 ≈ 240 KB，比一份 Fredoka 字重（`_layout.tsx:18-19`）大不了多少。**编码选 mp3**（或 AAC m4a，二者 iOS / Android 都解）：ogg/vorbis 容器播放 iOS 18.4 才有（https://webkit.org/blog/16574/webkit-features-in-safari-18-4/），Opus 容器 Safari 17.0 起（WebM / MP4，https://webkit.org/blog/14445/webkit-features-in-safari-17-0/），但 `decodeAudioData` 对 WebM Opus 的支持只有 bug 评论说 17.4 起一致（https://bugs.webkit.org/show_bug.cgi?id=226922，未核实），省几十 KB 不值这个险。缓存：`vercel.json:7-8` 只对 `_expo/static/` 给 immutable，`public/` 是 `no-cache` → 采样走 `require('./C4.mp3')` 进 Metro 资产（和字体同法，是否落在 `_expo/static` 未核实），或在 `vercel.json` 加一条 `/audio/(.*)` immutable。进岛时预取 + 解码一次，内存 13 × 1.5s × 48k × 4B ≈ 3.7 MB。许可：CC-BY 要署名，家长区（`ParentScreen`）加一行即可。

| 采样（Tone.js 切片，GitHub API `size`） | mp3 | ogg | 盖住的键（≤ 1.5 半音变调） |
|---|---|---|---|
| A3 | 74.5 KB | — | （B3 不用） |
| C4 | 78.7 KB | 265.9 KB | C4、D4（+2 半音，勉强）或 D4 用 Ds4 −1 |
| Ds4 | 73.5 KB | — | D4、E4 |
| Fs4 | 68.2 KB | — | F4、G4 |
| A4 | 61.1 KB | — | A4、B4（+2）或 B4 用 C5 −1 |
| C5 | 68.9 KB | 256.4 KB | C5 |
| 六个合计 | **≈ 425 KB** | ≈ 1.5 MB | 全部 30 个 mp3 共 2.01 MB、ogg 共 6.94 MB |

**b2 / b3 不做。** smplr（MIT）的采样全在 `smpldsnds.github.io`，默认主机限流、要网络，`baseUrl` 可自托管——那就又回到 b1（https://github.com/danigb/smplr）；gleitz 的 soundfont：FluidR3_GM CC-BY 3.0，MusyngKite / FatBoy **CC-BY-SA 3.0**（传染，避开），整件乐器一个 base64 .js（https://github.com/gleitz/midi-js-soundfonts）；Tone.js 为 8 个键引入整个库不值。

**推荐与退路。** 第一期 a3；`PIANO_VOICE: 'synth' | 'samples' = 'synth'`（§9），`samples` 分支按 b1 用同一个 `AudioBuffer` 播放路径。spike 2 做一页 A / B 给 Ted 在手机上听（§8）。

## 2. 延迟与触摸

**事件。** 音要在手指落下那一帧起：RNGH 的 `onTouchesDown`（或 DOM `pointerdown`），不用 `onPress`（抬手触发）也不用 `click`（抬手后再 100ms+）。现有 `use-draggable.ts:159-170` 的 `onBegin` 就是落下即响应（捏一下）。

**解锁。** `installSoundUnlock`（`sound.ts:38-61`）只挂 `touchend / pointerup / click / keydown`（`:52`），第一下按键的 `down` 时 context 还是 null → `play` 直接跳过（`sfx.ts:240-243`）：**第一个音丢掉**。改法：事件表加 `pointerdown` / `touchstart`（一行），或键盘自己在 `onTouchesDown` 里先 `sfx.unlock()`；`resume()` 是异步的，第一次要 `c.resume().then(() => start())`（iOS 在手势内 resume 几毫秒内完成，未核实）。`new AudioContext()`（`sfx.ts:299`）不传参即 `latencyHint: 'interactive'`，MDN 明说这是默认值、浏览器选"不爆音的最低延迟"（https://developer.mozilla.org/en-US/docs/Web/API/AudioContext/AudioContext）；实际值读 `baseLatency + outputLatency`（后者 Safari 18.4 起，未核实），spike 2 把它们打在屏幕上。

**iOS 的三件事。** (1) 静音键：`navigator.audioSession.type = 'playback'` 已设（`sound.ts:44-47`），MDN 只说 playback 是独占类型、会暂停别的播放，**没说绕过静音键**，该页标 experimental / limited availability（https://developer.mozilla.org/en-US/docs/Web/API/AudioSession/type）；`sound.ts:34-37` 自己也写着"需要真机验证"。对钢琴这是致命项：静音键开着就是哑琴。缓解：进岛先弹一个音 + 云朵问"听到了吗"（只能靠家长），§7 风险 2。(2) 打断：来电 / Siri / 切后台后 WebKit 的 context 进 `interrupted`（非标准，未核实），`play` 里已经"不在 running 就 resume"（`sfx.ts:245-247`），再加 `visibilitychange` → visible 与 `pageshow` 时 `unlock()`。(3) `playsinline` 是 `<video>` 的属性，这里没有媒体元素，无关。双击放大 / 长按菜单 / 选字已由 `+html.tsx:22`（`maximum-scale=1, user-scalable=no`）与 `global.css:11-14,22`（`user-select / touch-callout / touch-action: none`）挡住。

**多指与滑奏：一个手势盖整排。** RNGH v3 的 `useManualGesture` 给 `onTouchesDown / Move / Up`，事件带 `allTouches` / `changedTouches` / `numberOfTouches`，每个 touch 有 `id, x, y`（https://docs.swmansion.com/react-native-gesture-handler/docs/gestures/use-manual-gesture，https://docs.swmansion.com/react-native-gesture-handler/docs/fundamentals/callbacks-events；最多 12 个触点），3.2.1 的 web 实现确有 `allTouches`（`lib/module/web/handlers/GestureHandler.js`）。做法：`GestureDetector` 包住整排键的 `View`；每次 touches 事件算 `keys = Set(allTouches.map(t => clamp(floor((t.x − left) / keyW), 0, 7)))`，与上一次的集合求差 → `noteOn(新增)` / `noteOff(消失)`；滑奏 = 同一根手指换了格子，自然落在"增 / 减"里；黑键 `'hidden' | 'inert'`（§9）默认不画，`'inert'` 时只按 x 判白键、黑键区域不改判定。`onTouchesDown` 里 `GestureStateManager.activate`，全部抬起 `deactivate`。命中容差：键之间不留缝，整排外 8px 仍算边键（`clamp`），避免"按在缝上没声"。**不要一键一个 `Pressable`**：原生 RN 的 responder 一次只授予一个 view，和弦第二指不响；RNW 的 `PressResponder` 是逐元素监听 `touchstart`（`react-native-web/dist/modules/usePressEvents/PressResponder.js:191`），两键同按在 web 上**可能**都响（未核实），但滑奏要跨元素 capture，没法做。

```tsx
// blocks-ui/Keyboard.tsx（草图）：一个手势盖整排；按下集合是位掩码共享值，不是 ref。
// builder 写法照 use-draggable.ts:156-209；换 v3 hook 时 m.activate() 变 GestureStateManager.activate(e.handlerTag)。
const pressed = useSharedValue(0);
const update = (touches: ReadonlyArray<{ x: number }>) => {
  'worklet';
  let next = 0;
  for (const t of touches) next |= 1 << clamp(Math.floor(t.x / keyWidth), 0, 7);   // t.x 相对手势 view
  const prev = pressed.get();
  if (next === prev) return;
  pressed.set(next);
  for (let k = 0; k < 8; k += 1) {
    const was = (prev >> k) & 1, is = (next >> k) & 1;
    if (is && !was) scheduleOnRN(onKeyDown, k);   // 新按下：响（和弦第二指、滑奏进入的键都走这里）
    if (was && !is) scheduleOnRN(onKeyUp, k);     // 抬起或滑走：放
  }
};
const gesture = Gesture.Manual()
  .onTouchesDown((e, m) => { 'worklet'; m.activate(); update(e.allTouches); })
  .onTouchesMove((e) => { 'worklet'; update(e.allTouches); })
  .onTouchesUp((e, m) => { 'worklet'; update(e.allTouches); if (e.numberOfTouches === 0) m.end(); })
  .onTouchesCancelled((e, m) => { 'worklet'; update([]); m.fail(); });
```

`onKeyDown` 在 JS 侧只做两件事：`piano.noteOn(k)` 与 `melody.advance`（§5）；高亮不经 React，`useAnimatedStyle` 按 `(pressed.get() >> k) & 1` 给每个键算 `scaleY` / 颜色。示范手（`DemoHand`）与求助的"亮下一个键"走普通 props，与按下状态分开。

**React Compiler 下的写法。** 仓库规矩：手势每次渲染重建、worklet 直接拿本次渲染的 handler，不用 ref 存"最新 options"；共享值一律 `get()` / `set()`（`use-draggable.ts:80-82`）。键盘同理：按下集合放 `useSharedValue<number>` 的位掩码（8 键 = 8 位）而不是 `useRef<Set>`——`react-hooks/refs` 规则会把渲染期创建的闭包里的 `ref.current` 读写标出来（https://react.dev/reference/eslint-plugin-react-hooks/lints/refs，按名字 `*Ref` 推断）；高亮用 `useAnimatedStyle` 读位掩码；发声走 `scheduleOnRN(noteOn, i)`（`use-draggable.ts:173,192`；web 上 worklet 就是普通 JS，`scheduleOnRN` 同步到位，原生上是跨线程一跳，几毫秒）。音频对象（context、缓冲区、活动声部）放在模块级单例（`sound.ts:19` 的 `sfx` 同法），不进 React 状态。

## 3. 横屏

**不能锁。** `screen.orientation.lock()`：iOS Safari 3.2 – 26.5 不支持（https://caniuse.com/wf-screen-orientation-lock）；Chrome for Android 149 支持，但 WebKit 的讨论与 Android 的实践都说要在全屏里、且要用户手势触发（https://bugs.webkit.org/show_bug.cgi?id=257695，未核实 Chrome 的精确条件）；manifest 的 `orientation` 只在 standalone 生效，且是全局（`public/manifest.json:6` 现在是 `any`，`SPEC-web-shell.md:9` D-066 决定关卡页横竖都有布局、不锁），改成 `landscape` 会把整个游戏锁横，不行。

**三案。**

- **A 竖屏出卡**：`useWindowDimensions` 判 `width > height`（`SignPlay.tsx:90-91` 同法），竖屏时整页换成"把手机转过来"的卡（Amber + 转动手机的图标 + 一句话语音），横屏时渲染钢琴。Android 多一步：卡上的大按钮在触摸里 `requestFullscreen()`（`fullscreen.ts:51-66`，已处理拒绝）然后 `lock('landscape')`，`catch` 回卡。转屏时布局整体重算，`music-core` 的曲子状态与方向无关，不丢进度。0.5 天。
- **B 竖屏里 CSS 转 90°**：外层 `transform: rotate(90deg)` + 宽高对调。坐标：RNGH 的 `absoluteX/Y` 是页面坐标，转过的容器里要用 `y` 当键轴（`t.y → 键号`），RNGH 的 `x / y` 是否按变换矩阵反算未核实；安全区要左右上下对调；文字 / Reanimated 变换本身没问题；**但 Safari 的地址栏仍在物理顶部（画面侧面）**，而且孩子真把手机转过来时传感器会再转一次，变成双重旋转，还得检测方向再撤销。只值一个 spike（§8 #3）。
- **C 两种方向都放 8 键**：竖屏宽 320 / 360 / 375 / 390 / 402 → 每键 40 / 45 / 46 / 48 / 50px（减 12px 边距更小）；HIG 最小 44pt，四岁手指要 ≥ 56 – 60px（`SPEC-blocks-ui.md:40` 的托盘块 ≥ 40px 是拖的块，不是连按的键）。竖屏两行各 4 键（≈ 90px）能放下但钢琴不是这个样子。

**横屏键宽（8 白键，键盘占满宽；括号内是留 168 侧栏时）。** 视口与插边来源：逻辑尺寸 https://www.ios-resolution.com/ ；Safari 横屏栏高与插边取仓库设备表的假设（`devices.ts:28-31`：SE 2/3 横屏 331 高 = 44px 栏，16 Pro 370 高 = 32px 栏、左右 62、底 21）；12 – 14 的 47、14 Pro – 16 的 59 是通行说法，**未核实**，运行时以 `useSafeAreaInsets()`（`SignPlay.tsx:89`，web 走 `env(safe-area-inset-*)`：`react-native-safe-area-context/lib/module/NativeSafeAreaProvider.web.js:127-135`）为准。

| 设备（横屏 CSS px） | 插边 L+R | 可用宽 | 键宽 | 键高（高 − 底 21 − 简谱条 72） |
|---|---|---|---|---|
| iPhone SE 1 代 568 × 320（Safari 栏后 ≈ 276，未核实） | 0 | 568 | 71（50） | ≈ 183 |
| iPhone SE 2/3 667 × 375 → 667 × 331 | 0 | 667 | 83（62） | ≈ 238 |
| iPhone 12 – 14 844 × 390（栏后 ≈ 346 – 358，未核实） | 47 + 47 | 750 | 93（72） | ≈ 255 |
| iPhone 14 Pro – 16 852 × 393 | 59 + 59 | 734 | 91（70） | ≈ 258 |
| iPhone 16 Pro 874 × 402 → 874 × 370 | 62 + 62 | 750 | 93（72） | ≈ 277 |
| Android 360 × 640 Chrome → 640 × 304 | 0 | 640 | 80（59） | ≈ 211 |
| Pixel 7 780 × 360 | 0 | 780 | 97（76） | ≈ 267 |

**Safari 横屏的栏与 `100dvh`。** `global.css:7,18-23` 已是 `min-height: 100dvh` + `body position: fixed; overflow: hidden; touch-action: none`，栏收起 / 弹出时页面随 dvh 变、不滚；iOS 15+ 横屏时 Safari 的标签栏在顶部并随滚动收起（未核实，本页不滚所以常驻），所以表里的"栏后"高度要真机量（`tasks/todo.md:563` 早就列着"横屏只用视口高度近似"）。Android Chrome 横屏地址栏常驻，`devices.ts:30-31` 的 304 / 360 已扣掉。

**推荐 A + 整宽键盘。** 键 ≥ 71px、高 ≥ 180px，比任何竖屏方案都宽一倍；侧栏不要，简谱条（当前音符、进度、喇叭、菜单角标）放顶部 64 – 80px，与 `LEVEL_CHROME.sideColumn` 无关，在 `chrome.ts` 另起 `MUSIC_CHROME`（`SANDBOX_CHROME :59-64` 先例），`devices.ts` 加横屏用例给布局测试。竖屏行为 `MUSIC_PORTRAIT: 'turn-card' | 'narrow-keys'`，默认 `'turn-card'`；`'narrow-keys'`（≥ 375 宽时 46px 键）留作家长嫌麻烦时的一字开关。

## 4. Expo / RN 专项

- **`expo-screen-orientation`**：SDK 58 文档标 Android / iOS / Web，web "limited support"，`lockAsync` 在 web 是 W3C `screen.orientation.lock`（`lockPlatformAsync` 的 `screenOrientationLockWeb`），不支持时 reject（https://docs.expo.dev/versions/v58.0.0/sdk/screen-orientation/）。与手写 `screen.orientation.lock` 一样的能力，多一个原生依赖（Expo Go 自带）；第一期不装，直接在 `web-shell` 加 `orientation.ts`（`fullscreen.ts` 同式样，可注入 `screen`，jest 可测）。原生期再装，`lockAsync(LANDSCAPE)` 一行。`app.json:6` 的 `orientation: "default"` 只管原生；原生横屏按页锁用 Expo Router `Stack.Screen` 的 `orientation` 选项（文档推荐，原生 only）。
- **安全区**：`SafeAreaProvider` 在根（`_layout.tsx:42`），横屏左右插边大、底 21；`SignPlay.tsx:484` 按四边 padding 的写法照抄。
- **路由与静态导出**：不加路由（事实核对 #3）；`+html.tsx` 不动。若要一页自由弹琴（`/piano`，类似 `/sandbox`），要四处同步：`src/app/piano.tsx`、`vercel.json:11-18` rewrites、`tools/serve-dist.mjs` 注释、typed routes（`tasks/todo.md:856,916` 先例）。**typed routes 的坑**：`.expo/types/router.d.ts` 不由 `build:web` 刷新（`tasks/todo.md:773`），新路由后 `tsc` 仍报不认识；刷新命令（项目记忆，已核对导出存在：`node_modules/@expo/router-server/build/typed-routes/index.js:7,20`）：`EXPO_ROUTER_APP_ROOT=$PWD/src/app node -e "require('@expo/router-server/build/typed-routes').regenerateDeclarations('.expo/types', {})"`；worktree 里还要有 gitignore 的 `expo-env.d.ts`（`tasks/todo.md:2164`）。
- **原生以后一段话**：`react-native-audio-api`（Software Mansion）"严格遵循 Web Audio 规范"、支持 react-native-web、有 BiquadFilter，要 dev build 不能 Expo Go（https://docs.swmansion.com/react-native-audio-api/docs/fundamentals/introduction）。`sfx.ts` 只依赖 `AudioLike`（`:199-215`：`currentTime / state / destination / resume / createOscillator / createGain`）这个结构子集，`createAudioSfx(() => new AudioContext())` 换成它的 `AudioContext` 大概率直接通过类型检查（覆盖页未核对，`decodeAudioData` / `AudioBufferSourceNode` 同理未核实）；`sound.ts:19` 的 `Platform.OS === 'web'` 三元是唯一要改的地方，a3 的 `renderNote` 是纯 TS 本来就跨端。`expo-audio` 是文件播放器（`createAudioPlayer`），适合放整首曲子、不适合逐键低延迟复音，不用。

## 5. 内容与引擎

**先例：`sign` 怎么进来的（D-131 `discussion-and-decisions.md:355`、D-134 `:358`）。** core `Question` 没加分支（`judge.ts:8-31`），`generate.ts:157-165` 给比一比站一个平凡的 `quantity` 问题 + 终局材料，`Puzzle.sign` 带轮次（`schema.ts:204`），`SignPlay` 自己判（`core/sign.ts:9-11`），对了把这张"图"当 `work` 存（`LevelScreen.tsx:1081-1086`）。音乐岛照搬：

- **schema**：`QuestionSpec` 联合（`schema.ts:24-123`）加 `{ kind: 'melody'; notes: ReadonlyArray<Jianpu>; mode?: 'free' | 'follow' | 'echo'; tempo?: number }`，`Jianpu = 1 | 2 | … | 8`（8 = 高音 1，`1̇`）；`Puzzle.melody?: { notes; mode; tempo }`。tsc 的穷尽 switch 逼出每个分支：`generate.ts:40-166`（`materializeNode`，`question = { kind: 'quantity', target: notes.length }`、材料 = 曲子阶梯）、`validate.ts:362,381,469`（预置材料、`puzzle.melody` 与 `spec.kind` 一致、每个数字 1 – 8、长度 ≤ 工作台列数）、`bench.ts:97,146`（`fitBench`：列 = 音数、行 = 最大数字）、`challenge.ts:73-74`（`numberOf` 返回 0：随机题不出曲子）、`MapScreen.labelOf :108-131`（♪ 或第一个数字）。
- **作品 = 积木阶梯**：`melodyMaterial(notes, bounds, prefix)` 仿 `content/sign.ts` 的 `signMaterial`：第 i 个音一列、高 = 数字、颜色 `hueFor(数字)`——曲子的"画"就是一排数字伙伴，作品册 / 岛收尾页零改动地画它（`WorkPicture`）。`work` / `album` 仍是 `BenchState`（`progress/schema.ts:9,29`），`codec.ts:16-25` 不动，**`schemaVersion` 不动**。7 音 × 8 行的工作台只是存，不在上面玩，`layout.test` 的 ≥ 32px 断言要把 `melody` 站排除或按"只画不玩"放宽（`SPEC-blocks-ui.md:60`）。
- **纯逻辑在哪**：新目录 **`src/music-core/`**（`pitch.ts` 键号 ↔ 频率 ↔ 简谱，`melody.ts` 跟弹状态机 `advance(state, key) → { state, event: 'hit' | 'miss' | 'done' }` + 容错规则，`voice.ts` 的 `renderNote`），不是 `src/core`：core 是积木引擎（`SPEC-math-core`），`sign.ts` 进 core 是因为它挨着判题；曲子跟工作台无关，`CAPABILITY-MAP.md:11-19` 的模块表加一行 `music-core`，依赖 —，被 `content`、`audio-i18n`、`screens` 用。门禁：`package.json:55` 的 `lint:purity` 目录列表加 `src/music-core`；`:99-118` `collectCoverageFrom` 与 `:119-137` 阈值各加一组 95%。
- **岛**：`catalog/chapter-7.ts`（ch4 已退役永不复用，`index.ts:73-75`），`CONTENT_VERSION = 13`、`CONTENT_CHANGES[13] = []`（`:16,21-66` 先例：新站不列）；位置常量 `MUSIC_ISLAND_POSITION: 'append' | 'after-ch5'`，**做成支线岛**（`SIDE_ISLANDS :100`、`unlock.ts:27-37` 的 `openerOf` 会跳过它，数学主线不等它）；`UPGRADE_CURRENT = 'first-open'`（`migrate.ts:168`）自动落到新岛第一站。先用 v12 代码冻结三份种子 `archive-v12-phase24-*.json`（`progress/__fixtures__` 与 D-133 做法），`upgrade.test` 加 v12 → v13 组；`fingerprint.test` 新指纹、`catalog.test` 工作台表。地图：`map-looks.ts` 加一套外观（D-137 `:361`）、`labelOf` 分支、`IslandDoneScreen` 展示站、文案 `chapter.ch7.title` / `prompt.melody*`（`copy.ts:61,194-195` 式样）。
- **屏幕**：`screens/MusicPlay.tsx` 与 `SignPlay.tsx` 并列（D-134："不往 `LevelPlay` 塞分支"），`LevelScreen.tsx:1189-1191` 之前加 `if (puzzle.melody !== undefined)`，host 契约照 `SignHost`（`finished / boss / onSolved(work) / onReplay / actions / exit`）。`hints` 另起 `melody-hints.ts`（`sign-hints.ts:11-22` 的常量风格：`MELODY_TOLERANCE`、`SHOW_SOLFEGE`），不进 1153 行的 `hints.ts`。八站草案：1 – 3 单音找键（云朵给一个简谱数字）→ 4 Boss 三音序列 → 5 上行音阶 1 – 8 → 6 下行 → 7 四小节短曲（小星星前半）→ 8 Boss 整首跟弹；`mode: 'echo'` = 先听示范（阶梯逐列亮 + 发声）再弹。

```ts
// content/schema.ts 的新分支（草图），与 sign（schema.ts:119-123）并列。
| {
    readonly kind: 'melody';
    // 简谱：1 – 7，8 = 高音 1（1̇）。第一期没有休止、没有时值。
    readonly notes: ReadonlyArray<Jianpu>;
    // 'follow'：云朵亮下一个数字，按对前进；'echo'：先示范整句（阶梯逐列亮 + 发声）再弹；
    // 'free'：随便弹，弹够 notes.length 个音就算过（第一站用）。缺省 'follow'。
    readonly mode?: 'follow' | 'echo' | 'free';
    // 示范回放一拍的毫秒数，缺省 MELODY_BEAT_MS（music-core）。
    readonly beatMs?: number;
  }
```

| 站 | 玩法 | spec 草案 |
|---|---|---|
| ch7-n1 | 随便弹：每按一个键，阶梯长一列；弹满 5 个音过 | `notes: [1,1,1,1,1], mode: 'free'` |
| n2 | 找一个键：云朵出 `1`，按对云朵变绿 | `[1]` |
| n3 | 再找两个：`5`、`3`（各一问，同一站） | `[5, 3]` |
| n4 Boss | 三个音连着弹 `1 3 5`，先听再弹 | `[1, 3, 5], mode: 'echo'` |
| n5 | 上楼梯：`1 2 3 4 5 6 7 1̇` | `[1,2,3,4,5,6,7,8]` |
| n6 | 下楼梯 | `[8,7,6,5,4,3,2,1]` |
| n7 | 小星星前半 `1 1 5 5 6 6 5` | `[1,1,5,5,6,6,5], mode: 'echo'` |
| n8 Boss | 小星星整句 14 音，先听再弹 | `[1,1,5,5,6,6,5, 4,4,3,3,2,2,1], mode: 'echo'` |

跟弹的容错（`music-core/melody.ts`，`MELODY_MISS`）：按错不前进、不计分、不说"错"（PRD 的"永远不说错"口径，`sign-hints.ts` 的 `signWrongCard` 同理），错两次示范手指向正确的键；滑奏经过错键不算错（只看"停下来的那个键"：`noteOn` 后 120ms 内又 `noteOff` 且同一手指进了别的键 → 视为路过，未核实手感，spike 1 顺便试）。

## 6. 测试

- **jest（logic）**：`createPianoPlayer(make, render)` 与 `createAudioSfx` 同构（`sfx.ts:217`）；假 context 加 `createBuffer(ch, n, sr) → { copyToChannel(arr) }` 记下 `Float32Array`，`createBufferSource() → { buffer, playbackRate, connect, start(t), stop(t) }` 记起止时刻与变调；断言：键 k 用的缓冲区是 `countPitch(k)` 那份、和弦两次 `start` 同一 `currentTime`、抬手 `stop ≤ now + 0.15`、复音 > 8 时最老的被 stop、静音时不 start、坏节点不抛（`sfx.test.ts:104-122` 式样）。`renderNote` 直接验数值：峰值 ≤ 0.9、1.2s 后 RMS < 起始 1%、**过零率 / 自相关算出的基频与 f0 误差 < 1%**（这是只有 a3 才有的测试）。`music-core/melody.test`：按对前进、按错不前进也不跳、容错窗口、整首结束；fast-check 属性：任意按键序列不会越界、`advance` 幂等于结束态。
```ts
// 假 context（sfx.test.ts:6-33 的扩展，草图）：记下渲染进去的波形与每次 start。
function fakePianoContext() {
  const started: { at: number; rate: number; buffer: unknown }[] = [];
  const rendered: Float32Array[] = [];
  const ctx = {
    currentTime: 1, state: 'running', destination: {}, resume: () => Promise.resolve(),
    createBuffer: (_ch: number, n: number, sr: number) => ({ length: n, sampleRate: sr, copyToChannel: (a: Float32Array) => rendered.push(a) }),
    createBufferSource() {
      const node = { buffer: null as unknown, playbackRate: { value: 1 }, connect() {}, start(t: number) { started.push({ at: t, rate: node.playbackRate.value, buffer: node.buffer }); }, stop() {} };
      return node;
    },
    createGain: () => ({ gain: { setValueAtTime() {}, setTargetAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} }),
  };
  return { ctx, started, rendered };
}
```

- **jest（web-ui）**：`Keyboard.test.web.tsx` 不碰 RNGH——照 `SignStage.test.web.tsx:55-70` 把回调当 props 直接调（`onKeysChange(new Set([0, 4]))`），验高亮与标签；`MusicPlay.test.web.tsx` 照 `LevelScreen.sound.test.web.tsx:29-64`：mock `./sound` / `./voice`，用探针替换 `Keyboard` 拿到 props，按序喂键，断 `play` 记录、卡片文案、`onSolved` 收到的阶梯 `BenchState`、竖屏出卡 / 横屏出琴（`useWindowDimensions` 按 `devices.ts` 的横竖各一例）。jsdom 的坑在 `tools/jest-setup-web.js:1-29`（`matchMedia`、`ResizeObserver`）已补。
- **Playwright**：仓库惯例是静态产物 `PORT=8791 pnpm serve:web` + `isMobile / hasTouch` + CDP `Input.dispatchTouchEvent`（`tasks/todo.md:557,835`：touchStart、14 次 touchMove、touchEnd），Playwright 自己的 `touchscreen` 只有 `tap`（https://playwright.dev/docs/api/class-touchscreen）。两指 = `touchPoints` 两项、各自 `id`；滑奏 = 一根手指的 touchMove 横跨 x；音频按 `todo.md:673` 的做法拦截 `AudioContext`，记录 `createBufferSource().start` 的时刻与 `playbackRate`，断"落下 → start 的 `currentTime` 差 < 一帧"。横屏视口：`setViewportSize({ 844, 390 })`，Chromium 不模拟 `env(safe-area-inset-*)`（`todo.md:563`）。
- **只有真机能验**：触到响的实际毫秒（`baseLatency + outputLatency` + 触摸管线）、喇叭上的音色、静音键 / 来电打断、Safari 横屏栏的真实高度与收起、`lock('landscape')` 在 Android Chrome 的实际条件、四岁手指的和弦与滑奏误触。

## 7. 工作量与风险

| 组件 | 内容 | 天 |
|---|---|---|
| music-core | 音高表、简谱类型、跟弹状态机、`renderNote`（a3）、fast-check | 0.5 – 1 |
| 播放器 | `audio-i18n/piano.ts`（缓冲区、复音、释放、解锁改动）、假 context 测试 | 0.5（采样 +0.5 – 1：文件、缓存规则、署名） |
| 键盘 UI + 手势 | `blocks-ui/Keyboard.tsx`、Manual 手势、x → 键、位掩码高亮、按下动画、简谱 / do re mi 标签 | 1（+0.5 spike 1） |
| 横屏壳 | 方向判定、转过来卡、Android 全屏 + lock、`MUSIC_CHROME`、`devices.ts` 用例 | 0.5 |
| 曲子引擎 + 内容 | `melody` kind 全链、ch7 八站、阶梯材料、种子 v12、v12 → v13、指纹、地图外观 / 标签 / 文案 | 1 – 1.5 |
| MusicPlay + 提示 | 云朵（当前数字）、卡片、Amber、示范手指向下一个键、求助阶梯（亮键）、示范回放、过关两拍与 cheer | 1 – 1.5 |
| 测试 + 走查 + 文档 | web 测试、Playwright 两指 / 滑奏 / 横屏、D-14x、spec 更新 | 0.5 – 1 |
| **合计** | | **5.5 – 7.5** |

**依赖顺序与分期。**

```
spike 1（多指）∥ spike 2（音色 / 延迟）∥ spike 3（方向），各 ≤ 半天
  → 1a：music-core（pitch / renderNote）+ 播放器 + 键盘 + 横屏壳
       先挂在自由玩页（沙盒加一个"琴"开关，SandboxScreen 的页脚先例），不动题库、不升版本，可单独发布给孩子摸几天
  → 冻结 v12 种子存档（D-133 做法，每个 Phase 的第一步）
  → 1b：music-core/melody + content 'melody' + ch7 + v12 → v13 迁移测试 + MusicPlay + 提示 + 地图
  → Playwright 走查 → Ted 真机（延迟、音色、静音键、横屏栏）→ 决定 PIANO_VOICE
```

1a 约 2.5 天、1b 约 3 – 4 天；1a 单独发布的意义是风险 1 – 4 全在 1a 里，题库与存档的改动（1b）等它过了真机再做。

前五个风险：

1. **web 多指**：RNW + RNGH 3 的 Manual 手势在 iOS Safari / Android Chrome 上两指与滑奏没人验过。缓解：spike 1 先于任何 UI；备胎是 web 专用文件 `Keyboard.web.tsx` 直接挂 DOM `pointerdown / pointermove / pointerup` + `setPointerCapture`，对外 props 不变。
2. **真机音频**：静音键（`audioSession` 是否对 Web Audio 生效未核实）、第一个音丢（解锁在抬手）、打断后不恢复。缓解：解锁加 `pointerdown`；`visibilitychange` 恢复；进岛先响一声；只有 Ted 的 iPhone 能给答案（`todo.md:678` 这条已经欠了三周）。
3. **方向**：iOS 不能锁，孩子弹到一半转回竖屏 → 出卡、曲子状态保留在 `music-core`、转回来继续；Android 的 lock 条件靠 spike 3。
4. **音色接受度**：a3 可能偏"玩具"。缓解：`PIANO_VOICE` 一字切到 Salamander（425 KB、CC-BY），spike 2 让 Ted 在手机上 A / B。
5. **门禁与大文件**：`music-core` 要 95% 四项、`lint:purity` 零命中；`LevelScreen.tsx` 1247 行 / `hints.ts` 1153 行只加一个 `if` 与一个文件，不塞分支；React Compiler 下手势闭包不读 ref。

其余：产品口径（标签用简谱数字还是 do re mi，`KEY_LABEL`；C5 写 `1̇` 四岁认不认）；`layout.test` 对"只存不玩"的工作台要放宽；采样走 Metro 资产的缓存头未核实。

## 8. 预研 spike 清单（各 ≤ 半天）

1. **两指 + 滑奏**：`SandboxScreen` 里临时放一排 8 个 `View` + 一个 `useManualGesture`，Playwright CDP 两个 `touchPoints` 与横向 touchMove，再在 Ted 的 iPhone / Android 上手摸。产出：RNGH 够不够，还是 `Keyboard.web.tsx` 走 DOM。
2. **音色 A / B + 延迟**：一页里 a3（KS 与加性各一）与 6 个 Salamander mp3 并排、屏上打印 `baseLatency / outputLatency` 与 `touch → start` 差。产出：`PIANO_VOICE` 默认值、是否要采样。
3. **方向**：Android Chrome 在触摸里 `requestFullscreen` → `lock('landscape')` 实测；iOS 量 Safari 横屏栏高（SE / 16 Pro），顺手试 B 案转 90° 看 RNGH 坐标。产出：`devices.ts` 横屏真值、`MUSIC_PORTRAIT` 默认值。
4. **阶梯作品**：`melodyMaterial` + `fitBench` 跑 8 音 × 8 行，作品册与岛收尾页画出来看。产出：content 改法与 `layout.test` 的例外写法。

## 9. 待定取舍的常量（Ted 决定，各一行；`sign-hints.ts:11-22` 先例）

```ts
// music-core / content：第一期的声音来源。'synth' = renderNote 算进缓冲区；
// 'samples' = Salamander 六个 mp3（CC-BY 3.0，家长区署名），同一播放路径。
export const PIANO_VOICE: 'synth' | 'samples' = 'synth';
// 竖屏时：出"把手机转过来"的卡（默认），或照样放 8 个窄键（≥ 375 宽 46px）。
export const MUSIC_PORTRAIT: 'turn-card' | 'narrow-keys' = 'turn-card';
// 黑键：不画（默认）、画但不响、或也能弹（第二期）。
export const BLACK_KEYS: 'hidden' | 'inert' | 'playable' = 'hidden';
// 键上的字：简谱数字、唱名、或两行。
export const KEY_LABEL: 'jianpu' | 'solfege' | 'both' = 'jianpu';
// 跟弹时按错：不前进、重放示范（默认），或只提示不停。
export const MELODY_MISS: 'replay' | 'nudge' = 'replay';
// 音乐岛在地图上的位置；永远是支线岛（SIDE_ISLANDS），不挡数学主线。
export const MUSIC_ISLAND_POSITION: 'append' | 'after-ch5' = 'append';
```

参考：简谱（numbered notation）1 – 7 为移动 do 的音级、0 休止、上下点升降八度、横线延长时值（https://en.wikipedia.org/wiki/Numbered_musical_notation）。
