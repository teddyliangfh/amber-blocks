# Phase 25-0 冷读代码评审（2026-11-01）

范围：`git diff`（18 个改动文件）+ `git status` 列出的全部新文件（`src/music-core/*`、`audio-i18n/piano.ts` + test、`blocks-ui/Keyboard.tsx` / `keyboard-layout.ts` + tests、`screens/TurnCard.tsx`、`web-shell/orientation.ts` + test、`screens/PianoScreen.tsx` + test、`app/piano.tsx`、`screens/sound.test.web.tsx`）。对照 `tasks/brief-phase-25-0.md`、PRD §6 / §9.1 / §10.1 / §11 / §12、`tasks/todo.md` "Phase 25-0"、D-142 – D-146。另读了 RNGH 3.2.1 的 web 实现（`web/tools/PointerEventManager.js`、`web/handlers/GestureHandler.js`、`ManualGestureHandler.js`、`handlers/gestures/gestureStateManager.web.js`）和 react-native-worklets 0.13 的 `scheduleOnRN`（web 上是 `queueMicrotask`，仍在同一个输入任务里）。门禁没跑（调用方跑）。

## 规格对照

| 项 | 结论 | 依据 |
|---|---|---|
| 一个 `AudioContext` | 合规 | `sound.ts:24` 钢琴只拿 `sfx.context()`；`sfx.ts` 的 `context()` 从不新建；`sound.test.web.tsx` 断言构造一次 |
| 缓冲懒算 | 合规 | `piano.ts:65-107, 139-142`；补齐由第一次 `strike` 触发（直接打开 `/piano` 时问候音被跳过，各键首敲都当场渲染） |
| `strike` 先 resume | 部分 | 有 `resume().then(start)`，但挂起的 resume 会积压，见 I1 |
| `pointerdown / touchstart` 解锁 | 部分 | 加了；"落指即解锁"的前提不成立，见 I2 |
| `visibilitychange / pageshow` | 合规 | `sound.ts:73-80`，只恢复已有 context |
| `WRIST_STRIP` | 合规 | `Keyboard.tsx:35, 86`，`keyboard-layout.ts:104-109`，从屏幕底边量、扣安全区 |
| 黑键发声 / 标签三档 | 合规 | `BLACK_KEYS = 'sounding'`（`'inert' / 'hidden'` 也实现）；`Keyboard.tsx:180-197` |
| `MUSIC_CHROME` | 合规（+`rim: 10`，已记） | `chrome.ts` |
| 卸载时 `release()` | 合规，有竞态 | `PianoScreen.tsx:50-55`；见 S5 |
| `TurnCard` 不卸载琴 | 合规 | `PianoScreen.tsx:77, 86`（`display: none`），测试断言 `mounts === 1` |
| `PIANO_ENTRY` | 合规，位置偏离（已记 D-145） | `MapScreen.tsx:81, 916-918`；见 S7 |
| PRD §11 命名常量 | 部分（都已记） | 有 `PIANO_VOICE / PIANO_VELOCITY / KEY_LABEL / BLACK_KEYS / PIANO_ENTRY / WRIST_STRIP / KEYBOARD_RANGE`；`BLACK_KEY_MISS`、`MULTI_TOUCH / GLISSANDO` 推到 25a，`MUSIC_PORTRAIT` 单值未建 |
| 纯度 / 覆盖 | 合规 | `lint:purity` 目录表加了 `src/music-core`（手动 grep 零命中）；95% 四项门槛；`piano.ts`、`keyboard-layout.ts` 进 `collectCoverageFrom`（无门槛） |
| 配方照搬 | 合规 | `GRAND` / `TOY` / `EP` 常量与试听页 `RECIPES START … END` 逐项一致 |
| 路由 / 静态导出 | 合规 | `app/piano.tsx`、`vercel.json`；`serve-dist.mjs` 本来就按 `${path}.html` 通配，只改注释是对的；`.expo/types/router.d.ts` 有 `/piano` |
| 文案 | 合规 | `turn.title / turn.sub / syllable.1–8` 与 PRD §8 一字不差；`map.piano` 放在 `MapScreen` 的 TEXT（偏离，已记） |
| React Compiler | 合规 | 手势回调不读 ref，状态走 shared value；worklet 里调用的 `keyAt / keysStep / isPressed` 都标了 `'worklet'` |
| 新逻辑有测试 | 部分 | 手势接线没测，见 I3 |

---

## 阻塞（1）

### B1 钢琴出声没有任何限幅：多指、拍键、同键连敲必然超满幅

- 位置：`src/audio-i18n/piano.ts:25-28`（常量与注释）、`:116-124`（每个音 `src → amp → c.destination` 直连）；`docs/discussion-and-decisions.md:366`（D-142 "两三指同按不过满幅"）。
- 问题：装载归一后单键峰值 0.85 ×（0.3 + 0.7 × 0.75）= 0.701，再乘 `PIANO_LEVEL` 0.6 → 0.42。两指 0.84，**三指 1.26**，一巴掌 4–5 键 1.7–2.1。同一键连敲时旧音不停（复音不限、每音响满 2.6 s）：每秒 5 下敲 C4，包络叠加上界 ≈ 0.42 × Σₖ(0.7·e^(−0.4k) + 0.3·e^(−0.067k)) ≈ 1.9。中间没有总线、压限或软削波。`piano.ts:26-27` 的注释和 D-142 说"两三指不过满幅"，三指就不成立。
- 为什么要紧：拍键、狂敲一个键是四岁孩子的常态；超出 ±1 的样本在输出端被钳位（Chromium / Android 是硬削波；iOS 交给系统混音，不可控）→ 噼啪声。§10.1 的退出门禁是 Ted 真机听音色定 `PIANO_VOICE`，削波会污染这次判断；§11 #22 默认要把 `/piano` 先发给孩子；25a 的"先听 500 ms/音、回放 420 ms/音"每音 2.6 s 长尾，5–6 个音同时在响（上界 ≈ 1.06），同样碰顶。
- 修法：
  1. 每个 context 建一次钢琴总线（闭包里按 context 缓存）：`bus = c.createGain()`（增益 `PIANO_LEVEL`）→ 限幅节点 → `c.destination`，每个音接 `amp → bus`。限幅二选一：`DynamicsCompressorNode`（threshold −6 dB、knee 0、ratio 20、attack 0.002、release 0.15；Chromium 里有约 6 ms 固定前瞻延迟）或 `WaveShaperNode` tanh 软削波（零延迟，`oversample = 'none'`）。`AudioLike` 加**可选**的 `createDynamicsCompressor?()` / `createWaveShaper?()`，没有就直连，现有假 context 不用改。
  2. 同键重敲先掐旧音：`voices: Map<Key, { src, amp }>`，新音起之前对旧的 `amp.gain.setTargetAtTime(0, now, 0.006)` + `src.stop(now + 0.04)`，`onended` 删表（这是技术报告 §1 的原方案："同一键重按：旧声 15 ms 淡出再起新声"）。它改了 brief"每个音自然衰减"在**同一键**上的语义，所以放进命名常量 `SAME_KEY_RESTRIKE: 'choke' | 'stack' = 'choke'`，带注释，Ted 一行可翻；跨键复音仍不限。`AudioLike` 的 source 要补 `stop(t)`，gain 要补 `setTargetAtTime`（或用已有的 `linearRampToValueAtTime`）。
  3. 改 `piano.ts:26-27` 注释和 D-142 的说法。
  4. 测试：假 context 记 connect 图，断言所有 source 进同一个 bus、每个 context 只建一次限幅节点；同键连敲两次 → 第一个 source 收到 `stop`；5 指和弦不抛；没有 `createDynamicsCompressor` 的 context 照样出声。

---

## 重要（3）

### I1 挂起的 `resume()` 让音在"之后某刻"一起补放

- 位置：`src/audio-i18n/piano.ts:129-135`。
- 问题：context 不在 running 时，每次 `strike` 都挂一个 `c.resume().then(start, …)`。注释说 "never queued past a refused resume"，只处理了 reject，没处理**长时间 pending**：Chromium 在页面还没有用户激活时，`resume()` 的 promise 一直挂到下一次激活事件（触摸的 `pointerup` / `touchend`）；iOS 被打断（`interrupted`）时也可能挂到打断结束。期间按下、滑过的每个键都排在队里，resolve 那一刻同时 `start`，变成一团和弦（再叠上 B1 的削波）。进页的 `PIANO_HELLO` 走同一条路，也可能很久以后才冒出来。
- 为什么要紧：直接打开 / 刷新 `/piano`（书签、家长刷新）后第一下按住滑奏，抬手时 N 个音一起炸；从后台回来同理。
- 修法：`strike` 记 `const at = now()`（`performance.now()`，可注入以便测试），`.then` 里 `if (now() - at > PIANO_STALE_MS) return`，`PIANO_STALE_MS = 300`（正常一次点按 80–200 ms 内抬手，"抬手才响"的第一音保留，积压的丢掉）。更稳的写法：维护一个待播队列，`statechange → 'running'` 时只放 300 ms 内的——这同时覆盖 WebKit 直接 reject 非手势 resume 的情况（见 I2）。测试：假 context 的 `resume` 返回手动 resolve 的 promise，连按 3 键，推进假时钟 500 ms 再 resolve → 0 个 `start`；100 ms 内 resolve → 只有新鲜的那些。

### I2 "落指即解锁"的前提和走查证据都不成立

- 位置：`src/screens/sound.ts:44-48`（"the finger going down too … or a piano key's first note waits for the finger to lift"）、`tasks/todo.md:2231`（"第一次 `pointerdown` 后 50 ms `state = 'running'`"）、D-142。
- 问题：HTML 标准的 activation triggering input event 只有 `keydown`、`mousedown`、**`pointerType === 'mouse'` 的** `pointerdown`、**非鼠标的** `pointerup`、`touchend`。手指的 `pointerdown` / `touchstart` 不给激活，Chromium 照此实现：页面还没被激活过时，落指那一下 `new AudioContext()` 拿到的是 suspended，`resume()` 挂到抬手（于是第一音"抬手才响"，叠 I1 就是积压）。WebKit 对非手势 `resume()` 倾向直接 reject（未核实），那第一音会整个丢掉。走查开着 `--autoplay-policy=no-user-gesture-required`，在这个开关下"50 ms running"必然成立，证明不了真机行为。
- 为什么要紧：PRD §12 把"第一个音丢"列为头号真机风险，给的缓解就是"`pointerdown` 解锁"，文档现在写成已解决。真实情况是：只有已经被激活过的页面（从地图点进来——地图上那一下 `pointerup` 已经激活）才落指即响；直接打开、刷新、iOS 切后台回来都不是。
- 修法：(1) 改 `sound.ts:44-47` 注释、D-142、todo 的说法：两个事件留着（无害；鼠标和已激活的页面受益），但写清首音条件；(2) 走查补一条**不带** autoplay 开关的：直接打开横屏 `/piano`，CDP `touchStart` 按住 300 ms 再 `touchEnd`，记 `start` 时刻相对 `touchEnd`；再测"按住滑过 3 键后抬手"的 `start` 次数（配合 I1 应 ≤ 1），结果写进 todo"只能真机确认"；(3) 不加代码绕规范——从地图进来已经覆盖主路径，配合 I1 让边缘情况"晚一点响"而不是"一起炸"。

### I3 手势接线不在任何门禁里

- 位置：`src/blocks-ui/Keyboard.tsx:103-139`；`src/blocks-ui/Keyboard.test.web.tsx`（5 例只看渲染）。
- 问题：brief 25-0-3 要求"手势回调用 RNGH 的 jest 工具或直接调 handler"。现在 `keysStep` 有逻辑测试，但把 RNGH 事件喂给它的那层——每次 down 的 `m.activate()`、"最后一根手指抬起才 `m.end()`"的判断（`:131`）、cancel 后的 `m.fail()`、`geo === null` 早退、`scheduleOnRN` 把 down/up 送回 JS、♪ 列表——只在一次 Playwright 走查里过过。RNGH web 还有一个隐含时序：`m.end()` 时 tracker 里还留着正在抬起的指针，`moveToState(END)` 会同步调 `cancelTouches()`，于是在 `onTouchesUp` 里**重入** `onTouchesCancelled` → `step('cancel')` → `m.fail()`。现在恰好无害（`pressed` 已为 0，`fail()` 对 END 是空操作），但 25a 要在键盘上加按错晃动、亮键时序，一改这里就可能坏，而门禁不会报。
- 修法：把四个回调体搬进 `keyboard-layout.ts` 成纯 worklet，例如 `touchesHandler(phase, e, m, step)`，`m` 是 `{ activate(): void; end(): void; fail(): void }`；`Keyboard.tsx` 只接线。逻辑测试：每次 down 都 activate；两指抬一指不 end、最后一指 end 恰好一次；end 后重入的 cancel 不产生 up/down；cancel 调 fail；`geo` 为 null 时不发事件。`Keyboard.test.web.tsx` 补一例：直接调导出的 handler，断言 `onDown` 在 down 那一步被调用、不是 up。

---

## 建议（11）

### S1 同一键上的第二根手指不发声（按键记账，不按手指记账）

- `src/blocks-ui/keyboard-layout.ts:111-120`；`keyboard-layout.test.ts:73-76` 把"两指一键 = 一个键"钉成了规格。
- 一根手指或手掌搭在 E 上时，另一根手指敲 E 永远没声。25a 跟弹里《玛丽》3 3 3、《小星星》1 1 5 5 这种同音反复，孩子换指时会被判"没按"。PRD 只写了"每根手指各响各的"。
- 修法：状态改成 `fingers: Record<id, Key>`，某根手指新到某键就发 down（哪怕那键已被别的手指按着），该键最后一根手指离开才发 up；或者加常量 `SECOND_FINGER_SAME_KEY: 'silent' | 'strike'` 交 Ted。**25a 开工前定**，否则判定层要返工。

### S2 新手势不清零、`ignored` 不收敛

- `keyboard-layout.ts:101-123`。万一某次 up 丢了（竖横切换时 `display: none`、原生 id 复用），残留位让**下一次**按同一键没有 down（was = 1、is = 1）→ 那一下没声；残留在 `ignored` 的 id 在原生上被复用，会让一根正常手指一直静音。
- 修法：`phase === 'down' && all.length === changed.length`（新手势第一指）时以 `NO_KEYS` 为基；每个事件把 `ignored` 过滤成 `all` 里还在的 id。各加一条测试。

### S3 每个 move 事件都写两个 shared value

- `Keyboard.tsx:108-110`。滑动时每帧每指一次 `pressed.set` + `ignored.set`（每次新数组），13 个键的 21 个 `useAnimatedStyle` mapper 全部重跑（web 上在 JS 线程）。
- 修法：`if (r.state.pressed !== pressed.get()) pressed.set(r.state.pressed)`；`ignored` 只在内容变了时 set。

### S4 两个数值守卫

- `keyboard-layout.ts:71-72`：`pitch = w + gap`。竖屏时琴 `display: none`，`onLayout` 正好给 0 × 0；`keyGap` 哪天调成 0 → `NaN` 下标 → `g.whites[NaN]!.key` 在 worklet 里抛。加 `if (pitch <= 0) return null`。
- `:118`、`:126`：`1 << (key − low)` 只够 31 个半音，第二期窗口若扩到 C3–C6 会静默错位。在 `keyboardGeometry` 里断言 `range.high − range.low <= 30`。

### S5 离开琴页与挂起的横屏锁有竞态

- `src/web-shell/orientation.ts:44-62` 对 `:65-77`。`tryLockLandscape` 在 `await requestFullscreen` 期间页面被卸载（摸卡后马上点左上回地图）时，`release()` 先跑（`ownFullscreen` 还是 false，什么也不退），随后全屏成功、`lock('landscape')` 生效——地图被锁在横屏全屏里。
- 修法：模块级 `epoch`，`release()` 自增；`tryLockLandscape` 每个 await 之后比对，变了就撤销（退自己开的全屏、unlock）并返回 false。测试里 `requestFullscreen` 用手动 resolve 的 promise。

### S6 全屏成功、锁失败时留在自己开的全屏里

- `orientation.ts:55-61`。设备有 `screen.orientation.lock` 却拒绝时（部分 Firefox / Samsung、触屏桌面），页面停在竖屏全屏 + 卡片，直到离开琴页。brief 写"任一失败静默返回 false"，应当没有副作用。
- 修法：`lock` 抛错时，若本次刚设了 `ownFullscreen`，就 `exitFullscreen` 并复位标志。`orientation.test.ts:83-86` 现在断言的正好是"留在全屏、离开时才退"，要跟着改。

### S7 地图 ♪ 钮挡住滚动末端的内容

- `src/screens/MapScreen.tsx:821`（`paddingBottom: insets.bottom + 110`）、`:916-918`、`:978`。♪ 钮顶边约在底边上方 16 + 70 + 6 + 52 ≈ 144 px，比滚动留白高约 34 px，也不在 `BottomShade` 110 px 的遮罩里；滚到底时最后一站 / 奖杯的下沿会在钮下面。
- 修法：`PIANO_ENTRY === 'map'` 时留白加 40 左右。另记一笔：钮绝对定位在父容器外（`bottom: '100%'`），原生 Android 不派发父边界外的触摸——web 没事，原生期要改。

### S8 25a 需要的"由程序点亮键"接口还没有

- `Keyboard.tsx:63-77`。PRD §9.1 的 props 里有 `pressed`；§6.3 的"先听：键依次亮""回放：键依次亮"要从外部点亮按下态 / 亮态。现在只有一个 `glow`（单键、琥珀"要按的键"样式）。
- 修法：25a 开工前定：加 `lit?: Key | null`（按下态外观）或明确复用 `glow`；别到 25a 里临时往内部 shared value 里写。

### S9 文档与注释的数字对不上

- 自相关偏高：D-146（`discussion-and-decisions.md:370`）写"+4.6 – +7 音分、13 个键"，`voices.test.ts:73` 写"+4.6 – +5.5"，`todo.md:2245` 写"约 +5"；测试只量了 C4。三处统一成实测值，并说明只测了 C4。
- D-142（`:366`）与 `piano.ts:26-27` 的"两三指同按不过满幅"（见 B1）。
- `todo.md:2231` 的"50 ms running"要注明是在 autoplay 开关下（见 I2）。
- `devices.ts:55` 的 `pianoKeySizeOf` 扣了 `insets.top`，`PianoScreen.tsx:78` 却把 top inset 包在顶栏 `bar` 高度里。横屏用例 top 都是 0，测试过了，但模型和实现不一致：改成不扣 top。

### S10 纯层的测试反向依赖音频层

- `src/music-core/pitch.test.ts:1` import `../audio-i18n/sfx`。`lint:purity` 不看测试所以没报，但依赖方向反了（应该是 audio-i18n 依赖 music-core）。把"`countPitch(n)` ≈ `hzOf({ degree: n })`"挪到 `sfx.test.ts` 或 `piano.test.ts`。

### S11 外观与 PRD §6.2 的小偏差

- `Keyboard.tsx:44`：象牙渐变的末色是 `#F1ECE0`，PRD 写 `#F6F2E8`。`:46`、`:275-283`：黑键是平色 `#2A221E` 加内阴影，PRD 是 `#3B332E → #1A1513` 渐变 + 左侧 1 px 高光（现在是 2 px、8 % 白）。都是一行的改动；不改就在 todo 的"与 PRD 的出入"里记一笔。

---

## 真机风险（jsdom / headless 看不到，不算 bug）

1. **首音**（I2）：Android Chrome 刚打开、刷新后，第一下按键要到抬手才响；iOS 上手指的 `touchstart` 可能不算手势，非手势 `resume()` 可能被直接拒，第一音整个丢。从地图点进来的主路径不受影响。
2. **iOS 打断**：来电、Siri、切后台回来后 context 处于 `interrupted`，`visibilitychange` 里的无手势 `resume()` 可能被拒；回来后的第一下可能没声（I1 的待播队列能兜住"晚响"）。
3. **低端 Android 卡顿**：首敲当场渲染 `grand`（桌面约 5 ms，低端机估计 30–60 ms），阻塞 JS 线程，声音和"键沉"动画一起晚。后台补齐时 `requestIdleCallback` 的 500 ms timeout 会在演奏中途强制执行；Safari 没有 rIC，每 30 ms 补一键。
4. **iOS 触点上限与系统手势**：iPhone 超过 5 个触点会取消全部触摸（全部键抬起，代码已处理）；横屏底部 home 条上滑、左缘右滑返回，可能让 Safari 离开琴页。
5. **Safari 横屏工具栏**：工具栏显隐会改 viewport 高度，键高跳变，手势中途重映射（按 MIDI 号记账，不会错键，但视觉会跳）。
6. **音量与平衡**：钢琴单音峰值 0.42，音效 `MASTER` 0.22 × gain，钢琴约是音效的 4 倍，25a 的 `success` / `fanfare` 叠在琴上时要真机听平衡；手机喇叭 300 Hz 以下弱，C4 主要靠二、三次部分音撑。
7. **静音键**：`audioSession.type = 'playback'` 只在 Safari 17+ 有，而且会打断孩子手机上正在放的音乐。
8. **Android 全屏 + 锁**：系统返回键先退全屏，锁随之解除，卡片会重新出现；回地图后是否真回到竖屏要实机看。
9. **转屏时手指没抬**：`display: none` 之后 pointer capture 在各浏览器表现不同，最坏是一个键视觉上卡着直到下次触摸（S2 修完后不会再吞掉下一音）。
10. **若按 B1 用 `DynamicsCompressorNode`**：Chromium 约 6 ms 前瞻延迟，叠在 Android 本来 20–40 ms 的输出延迟上；在意延迟就用 WaveShaper。

## 核过、没有问题的点（省得修复 agent 再查）

- 按键几何：白键 8 分区 + 2 px 键缝归近键、两侧 rim 与界外归边键、黑键矩形优先、黑键 `x` 居中于键缝，`keyAt` 的下标推导在键内不会越到下一键。
- RNGH web：多指走 `ADDITIONAL_POINTER_DOWN / UP`；手指滑出视图时 `LEAVE` 事件映射成 `UNDETERMINED`（不触发回调），下一次 move 由 `onPointerOutOfBounds` 更新 tracker → `y < 0` → 放开；`pointercancel` / `lostpointercapture` 都走 `cancelTouches` → 全部键抬起；`scheduleOnRN` 在 web 上是 `queueMicrotask`，仍在同一输入任务里，`onDown` 早于 `click`。
- builder API 的 `m.activate()` 在 web 上会先 `begin()` 再 `activate(true)`，第一指就进 ACTIVE。
- 合成器：resonator 初值让 y[0] = 0（无咔嗒）；τ > 0、r < 1，无 NaN 路径；`fadeTail` 末尾归零；每键 2.6 s × 48 k × 4 B ≈ 0.5 MB，13 键 6.5 MB，不增长；source 用完被回收。

---

## 照单修（交给修复 agent，按顺序）

1. **B1** ①③④：钢琴总线 + 限幅节点（可选能力探测）、改 `piano.ts:26-27` 注释与 D-142、补测试。必须做。
2. **B1** ②：同键掐旧音，常量 `SAME_KEY_RESTRIKE = 'choke'`（带注释，Ted 一行可翻成 `'stack'`），补测试。
3. **I1**：`PIANO_STALE_MS = 300`，或按 `statechange` 放行的待播队列；测试用手动 resolve 的 `resume`。
4. **I3**：手势四个回调抽成 `keyboard-layout.ts` 里的纯 worklet + 假 manager 测试；`Keyboard.test.web.tsx` 补 down 那一步调 `onDown` 的一例。
5. **I2**：改 `sound.ts:44-47` 注释、D-142、`todo.md:2231`；不带 autoplay 开关补一条 Playwright（按住 300 ms 抬手、按住滑 3 键抬手），结果写进 todo。
6. **S2 / S3 / S4**：新手势清零与 `ignored` 收敛、shared value 变了才写、`pitch <= 0` 与 31 半音守卫，各补测试。
7. **S5 / S6**：`orientation.ts` 的 epoch 撤销、锁失败退出自己开的全屏；改 `orientation.test.ts:83-86` 并加竞态一例。
8. **S7**：地图滚动留白 + 40（`PIANO_ENTRY === 'map'` 时）。
9. **S9 / S10**：统一 D-146 / 测试注释 / todo 的音分数字，`pianoKeySizeOf` 不扣 top；`countPitch` 交叉检查挪出 `music-core`。
10. 不动：**S1、S8**（25a 开工前请 Ted 定），**S11**（可选）。
11. 修完重跑五道门禁（`pnpm lint`、`pnpm typecheck`、`pnpm test:gate`、`pnpm lint:purity`、`pnpm build:web`），再跑 Playwright 的两指、滑奏、单 `AudioContext` 三条。

## 结论

- **先修再进 25a**：大约半天，改动集中在 `piano.ts`、`keyboard-layout.ts` / `Keyboard.tsx`、`orientation.ts` 和文档。
- 阻塞 1 条：钢琴总线没有限幅，多指、连敲、25a 回放都会碰顶。重要 3 条：挂起的 resume 会在抬手时一起补放；"pointerdown 解锁"的前提与走查证据不成立；手势接线不在门禁里。
- 其余合规：单 `AudioContext`、懒算、`WRIST_STRIP`、黑键发声、标签三档、`MUSIC_CHROME`、卡片不卸载琴、`release()`、`PIANO_ENTRY`、纯度与覆盖都到位。S1 / S8 要在 25a 开工前请 Ted 定。
