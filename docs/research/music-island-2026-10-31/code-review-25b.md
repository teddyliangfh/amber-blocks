# Phase 25b 冷读代码评审（2026-11-01）

范围：HEAD `d31bbb8`（评审进行中 Ted 把 25-0 / 25a / 25b 一起提交了，工作树干净；被评文件的修改时间都早于评审开始，读到的就是提交内容）。25b 动到的：`audio-i18n/piano.ts`（`strike(key, gain, when)` → `CancelStrike`）、`speak.ts`（`warm`）、`index.ts`；`blocks-ui/juice.ts`（`usePop` 的 `delay`、`useShake`、`useBeat`）、`ScoreLine.tsx`；`content/copy.ts`（`credit.salamander`）；`screens/MusicPlay.tsx`、`melody-hints.ts`、`sound.ts`、`voice.ts`、`ParentScreen.tsx`、`PianoScreen.tsx`、`BossOpening.tsx`、新文件 `music-settings.ts`；`docs/review-assets/p25-observation.md`。对照 `tasks/brief-phase-25b.md`、PRD §4.1 / §6.3 / §7 / §10.3 / §11（含"实现取值"列）、`tasks/todo.md` "Phase 25b"、D-163 – D-168、`code-review-25-0.md` / `code-review-25a.md`。

测试对比的限制：`MusicPlay.test.web.tsx`、`LevelScreen.music.test.web.tsx`、`piano.test.ts`、`sound.test.web.tsx` 在提交前都是未跟踪文件，没有 25a 的版本可以 `git diff`；这四份按 agent 的自述逐条读了被改用例的现有断言。跟踪中的 `speak.test.ts`、`ParentScreen.test.web.tsx`、`LevelScreen.sound.test.web.tsx` 对 Phase 24 的 diff 只有新增，没有删改断言。Reanimated 4.7 的 `withSpring` 默认值在 `node_modules` 里核过。门禁没跑（调用方跑），除本文件外没写任何东西。

## 规格对照

| 项 | 结论 | 依据 |
|---|---|---|
| 普通站开站：谱条峰值对齐 `look` 0.45 s | 合规（回弹见 I1） | `melody-hints.ts:168-169` `SCORE_POP_AT_MS = 450 − 220`；`MusicPlay.tsx:605, 708`；`juice.ts:173-187` 的 `delay`；走查 476 / 455 ms |
| Boss 开站：★ 先弹（`STAR_POP_AT_MS`）+ `boss-arrive`，`bossOpeningOf` → `'score'`，谱条后弹 | 合规（先缩后弹的顺序见 S2） | `BossOpening.tsx:44-46`；`MusicPlay.tsx:604-605, 614-620`（★ 在 `lastingTimers`，先听清不掉，25a I1 的修法保住了）；`BOSS_OPENING = 'join-only'` 时 ★ 不弹，与其他岛一致 |
| Amber：开站探身 6 px + 点头（随谱条）、按错白键摇头、先听每音轻点头、整首完跳 | 合规（时长见 I1） | `MusicPlay.tsx:695, 801-814`；`:335`（每音 `setBeats`）、`:472`（只在 `miss`，黑键早返回）、`:494` |
| 整首完：跳 → 500 ms 回放 + 纸屑随第一音 → +300 卡 → +300 按钮 → 回放完 600 ms + `SOLVE_AFTER` 过关音 | 合规 | `MusicPlay.tsx:491-498, 395-427, 382-390`；`sfx.ts:151-170`；`MusicPlay.test` "★4 played through" 逐拍断言 |
| 过关音只响一次（被打断时由"再听一遍"带上） | 合规 | `passPending`（`:232, 399-410, 525`）；"review I4" 用例 |
| 减少动效：谱条不弹、Amber 不动、不呼吸、亮键实色描边、示范手静止、竖屏卡静止 + 箭头、无纸屑、回放照放 | 合规（jsdom 只断言了 props，见 S7） | 所有 juice hook 与 `Confetti` 在 `reduced` 时早返回；`MusicPlay.tsx:734, 748`；`TurnCard` 箭头有用例 |
| 谱条：8 个数字 667 宽不溢出；曲名 11.5 px 一行只截曲名；过关卡标题两行；SE 圆图标 | 合规 | `ScoreLine.tsx:78, 177-178`（`left/right` 撑开 + `numberOfLines={1}`）；26 × 8 + 14 × 7 + 32 + 2 = 340；`MusicPlay.tsx:740`（无 `numberOfLines`）、`:679-683` |
| 家长区三个开关：localStorage、不进存档、立即生效（含 `/piano`） | 合规 | `music-settings.ts:15-89`（`useSyncExternalStore`）；`sound.ts:31-58, 66-68`（每次 `strike` 读当前音量）；`PianoScreen.tsx:63, 74, 86`；`ParentScreen.test` 断言存档字节不变 |
| 开关的坏值回默认 | 合规 | `read()` 白名单（`music-settings.ts:29-36`）；`readPianoGain` `Number()` 后白名单（`sound.ts:36-43`）；`MusicPlay.test` / `sound.test` 各有用例 |
| 陪玩提示 PRD §7.1 六条 zh / en | 合规（放在家长区，没有单独帮助页，已记出入） | `ParentScreen.tsx:56-63, 113-120` 与 PRD §7.1 逐条对上 |
| 采样署名行：只留 key，默认不显示 | 合规 | `ParentScreen.tsx` `PIANO_CREDIT = 'none'`；`copy.ts:273` |
| 唱名预热：第一次手势里、每次访问一次、`WARM_SPEECH = true` | **部分** | 只在第一个 `pointerup` 里热，随即撤掉 `touchend / click` 的监听，见 I2；无 `speechSynthesis` 时是静音语音的空操作（`speak.ts:121-132`） |
| 英文唱名：说的拼法 vs 写的 do re mi | 合规（"Press me" 见 S6） | `melody-hints.ts:32-46`；先听 / 按对 / 点谱条 / 求助第 1 级都走 `spokenSyllable`（`MusicPlay.tsx:273, 478-488, 577`；`melody-hints.ts:223-228`）；键上与文案仍是 `syllable.*` |
| 中文唱名照文案"哆 来 咪 发 唆 拉 西 高音哆" | 合规 | `spokenSyllable` 中文走 `format(syllableKey(d))` |
| `SYLLABLE_DELAY_MS` 150 留着 | 合规 | `melody-hints.ts:22`；`MusicPlay.tsx:337, 479, 488` |
| 音频时钟：`strike(key, gain, when)`、提前 `SCHEDULE_AHEAD_MS`、打断收回 | 合规（同键掐音的两个边角见 S1） | `piano.ts:249-330`；`MusicPlay.tsx:252-270`（`flowNotes`）、`:206-211`（`clearFlow` 一并收回）；时间点都相对一次排程的起点，不累积漂移 |
| 没有在跑的时钟时退回计时器 | 合规 | `sound.ts:73-76`；`MusicPlay.tsx:257-263`；`piano.ts:290-304`（resume 后 `due = undefined`） |
| 数字跳、键沉、唱名、点头仍在计时器 | 合规 | `note()` 的 `then` 在 `laterFlow(ms)`；被收回的音的 `then` 同时被清，不会只亮键不出声 |
| 观察表对 PRD §7.3 | 合规 | 九列齐全，另加"按对但没前进"与备注；M1–M7、T1–T3、A1–A5；"只能真机确认"十二项覆盖 brief 要求的六项 |
| 截图 `p25b-*` | 合规 | 三视口 × n1 / ★4 / n10 / ★12 / ★17、竖屏卡、家长区开关各有；874 / 640 的过关卡没拍（已记） |
| 硬约束 | 合规 | `src/core` 对 Phase 24 零 diff；`CONTENT_VERSION = 13`；codec `schemaVersion` 1；`package.json` 的改动都属 25-0 / 25a；`lint:purity` 含 `music-core` |
| 文档：todo / D-163 – D-168 / README / PRD 状态与 §11"实现取值" | 合规（小错见 S9） | §11 抽查 #1 #2 #3 #8 #9 #10 #12 #13 #14 #19 #21b #21c 与代码一致（`voices.ts:16,19`、`Keyboard.tsx:30,32,37`、`chapter-7.ts:36`、`MapScreen.tsx:82,90,104`、`catalog/index.ts:107`、`pitch.ts:35-36`、`IslandDoneScreen.tsx:42`） |

---

## 阻塞（0）

没有。判定、存档、排程的主路径都对；下面的问题都不会让孩子卡住或丢进度。

---

## 重要（2）

### I1 音乐岛的弹簧在 Reanimated 4 下要晃 2 s 以上：谱条、数字跳、Amber 的摇头 / 点头都远长于 PRD §6.3 和注释写的时长

- 位置：`src/blocks-ui/juice.ts:22`（`SETTLE = { damping: 9, stiffness: 240 }`，没给 `mass`）、`:182-183`（`usePop` 回弹 `{ damping: 7, stiffness: 200 }`）、`:201-202`（`useShake`）、`:218-219`（`useBeat`）、`:190`（注释"0.5 s"）；`src/blocks-ui/ScoreLine.tsx:144, 151`（数字跳 / 歪的回弹）。Reanimated 4.7 的 `withSpring` 默认取 `GentleSpringConfig`（`node_modules/react-native-reanimated/src/animation/spring/spring.ts:65-73`、`springConfigs.ts:29-33`：`mass: 4`），只覆盖 `damping / stiffness` 时 `mass` 仍是 4。
- 问题：这些参数是按 Reanimated 3 的 `mass: 1` 调的。`mass: 4` 时 `SETTLE` 的阻尼比 ≈ 0.15、周期 ≈ 0.8 s、振幅衰到 5% 约 2.7 s（`mass: 1` 是 0.29、约 0.7 s）。具体到 25b 的东西：
  1. 谱条入场：升到 1.4 后回弹阻尼比 ≈ 0.12、周期 ≈ 0.9 s，约 +0.45 s 缩到 0.73、+0.9 s 回到 1.18、+1.3 s 0.88——正好压在开站后 0.9 s / 1.4 s 的头两个先听音上；`rock` 同样晃 ±4° 一秒多（todo"已知遗留"里的"略斜略大"就是它）。
  2. 数字跳：PRD §6.3"数字跳 7 px 0.3 s"，实际 120 ms 升上去后在 ±2–5 px 之间弹约 2 s；先听 500 ms 一个音、回放 420 ms 一个音，同时有两三个数字在弹，"这个数字 = 这个音"的对应被冲淡——三重编码里视觉那一路。
  3. `useShake` 注释写 0.5 s，实际 0.34 s 的摆动后再晃约 2 s；`useBeat` 每 500 ms 叠一次，先听全程 Amber 一直在晃。
- 为什么要紧：25b 就是"仪式与节奏"的打磨 Phase，D-163 记的节拍只量了峰值时刻；Ted 会拿截图和真机判断"开站是否跟上 chime"，现在看到的是一张一直在抖的纸条。
- 修法（只动音乐岛的调用点，别的岛一字不变）：
  1. `useShake / useBeat`（只有 `MusicAmber` 用）改用 `{ ...SETTLE, mass: 1 }`（命名常量，如 `BEAT_SETTLE`）。
  2. `usePop` 加可选第 5 参数 `spring`（默认就是现在的 `{ damping: 7, stiffness: 200 }`，其他调用方不变）；`ScoreLine` 的谱条与 ★ 传 `mass: 1` 的版本；`ScoreDigit` 两处回弹加 `mass: 1`。
  3. `useHop`（Amber 的跳）和 `AmberGuide` 的 lean 是共用的，先不动；把"全站 `SETTLE` / 回弹要不要补 `mass: 1`"作为一行常量的决定记进 todo"需要 Ted 决定"（影响所有岛）。
  4. 测试：jsdom 看不到物理量，导出这几份配置并断言 `mass: 1`；无头走查记开站后 0.9 s / 1.4 s 谱条缩放在 1 ± 0.05 内、先听第二个音时第一个数字已回到 0。

### I2 语音预热只在第一个 `pointerup` 里做，随即撤掉 `touchend / click`：iOS 上恰好押在最不确定的那个事件上

- 位置：`src/screens/sound.ts:102`（`SPEECH_WARM_EVENTS = ['touchend', 'pointerup', 'click', 'keydown']`）、`:129-137`（第一个事件热完就撤掉全部四个监听）；`src/screens/sound.test.web.tsx:163-198`（断言的正是"`pointerup` 热、之后的 `touchend` / `click` 不再热"）。
- 问题：手指触屏的事件顺序是 `pointerdown → touchstart → pointerup → touchend → click`，所以预热永远发生在 `pointerup` 里，`touchend` 和 `click` 不再有机会。HTML 规范把非鼠标的 `pointerup` 算作激活事件，但 iOS WebKit 给 `speechSynthesis` / 媒体放行看的是它自己的"正在处理用户手势"范围，`touchend` 和 `click` 是确定的，iOS 上由触摸合成的 `pointerup` 没有把握。WebKit 若不认它，这句空格就成了"手势外的第一句"——正是要防的那种，会被吞；而预热本来只为 iOS 而做。D-166 把"空格预热是否管用"列为只能真机，但实现先押了最没把握的事件，真机上没响时也分不清是事件不对还是空格不算。
- 为什么要紧：唱名是三重编码里唯一的语音通道（PRD 评审 #1），先听的第一个"哆"被吞就是 M1 / M6 的观察噪声；修法几乎零成本。
- 修法：`SPEECH_WARM_EVENTS` 改为 `['touchend', 'click', 'keydown']`（鼠标有 `click` 跟着；触屏即使 RNGH 对 `touchstart` 调了 `preventDefault`、`click` 被吞，`touchend` 也一定到）；或保留 `pointerup` 但只在 `touchend / click / keydown` 之后才撤监听（最多热两次）。`sound.test` 改为：只有 `pointerup` 不热、`touchend` 热一次、之后不再。空格会不会被 WebKit 当空串跳过另作真机项（备选：音量 0 说一个真字，如第一个唱名）。

---

## 建议（9）

### S1 同键掐音与"已交出、还没响"的音：两个边角（agent 只报了一个）

- 位置：`src/audio-i18n/piano.ts:186-198`（`choke` 取 `voices` 里这个键现有的任何一个音）、`:269-280`（排在 `when` 的音一交出就做掐音、就进 `voices`，比它真正发声早 150 ms）、`:312-329`（收回只停自己，不撤销它对旧音的掐音）。
- A（已记）：E 的新音交出时把正在响的旧 E 排在 `t` 掐掉；新音被收回后，旧 E 仍在 `t` 被掐断（余音少了一截）。
- B（未记）：Amber 的音交出后到它响之前的 150 ms 里，同一个键的任何不停 Amber 钟的 `strike`——回放期间按键（PRD §4.1 #6 / #7"键仍能按"，孩子跟弹）、滑奏滑到这个键——会在 `voices` 里找到那个还没响的音，把它的增益设 0、`stop(now + 15 ms)`，早于它的 `start(t)`，于是 Amber 的这个音不出声，只剩孩子早最多 150 ms 的同音。25a 是到点才 `strike`，没有这个现象。
- 影响小（音高相同），但整首回放是奖励，跟弹时会丢音。修法：`voices` 记开始时刻 `t`；`choke` 遇到 `old.t` 晚于新音开始的，不掐也不顶替（两音叠响，总线限幅）；收回时若本音掐过前一个音，对它 `amp.gain.cancelScheduledValues(t)` 并重新 `stop(它的结束时刻)`（Web Audio：最后一次 `stop()` 生效）。`piano.test` 补 A、B 两例。至少把 B 写进 todo"已知遗留"。

### S2 开站时谱条先整张出现、再缩到 0.6 等着、数字先在小纸条上出完，最后才弹

- 位置：`src/blocks-ui/ScoreLine.tsx:72`、`juice.ts:176-184`（`s` 初值 1，开站那一刻 `s.set(from)` 跳到 0.6，`withDelay` 停 230 ms / Boss 440 ms）；`ScoreLine.tsx:90`（数字的 `FadeIn` 从挂载就开始，3 个数字 280 ms 出完）。
- 横过来的头一两帧谱条是满尺寸，然后缩成 0.6；Boss 站上三个数字在 0.6 的纸条上出完、★ 在 300 ms 弹在小纸条上（实际最大 0.9），440 ms 纸条才开始弹。PRD §4.1 #2 是"谱条弹入，这一句的数字从左依次出现"。
- 修法：`ScoreLine` 知道入场要来（如 `entrance` 将至时初值取 `from`，或弹之前透明），开站那一句的数字 `FadeIn` 推迟 `entranceDelay`；Boss 是"★ 弹在满尺寸纸条上"还是现在的次序，正是 todo"需要 Ted 决定 1"，截图给 Ted 看两种。

### S3 `SCORE_POP_RISE_MS` 与 `STAR_RISE_MS` 是 `usePop` 里写死的 220 / 140 的镜像

- `melody-hints.ts:168, 170` 对 `juice.ts:182` 的 `from < 1 ? 220 : 140`。谁改了 `usePop` 的升程，开站对齐就静默错开，测试只断言了镜像常量本身（`MusicPlay.test.web.tsx:736`）。修法：`juice.ts` 导出 `POP_RISE_MS = 140`、`POP_ENTRANCE_RISE_MS = 220` 并在 `usePop` 里用，`melody-hints.ts` 从它们派生。

### S4 整首回放被菜单 / 竖屏 / 家长区打断后，谱条停在被打断的那一句

- `MusicPlay.tsx:629-633`：回到 `done` 时只在 `!settled` 时补卡片；按钮在回放 600 ms 后就出来（★17 回放约 23 s），之后被打断时 `view` 留在中间某一句（全灰），过关卡下面挂着《哆来咪》第三句。修法：回到 `done` 一律 `set({ ...f, view: lastPhrase, sungAll: true, card: true, settled: true })`（相同就不变）。纸屑与过关音挪到"再听一遍"是 D-164 的决定，不动。

### S5 家长区与文档的两处小出入

- `ParentScreen.tsx:254-258`：存着的 `'always' / 'never'`（`music-settings.ts:19-22` 说"也认"）在家长区两个药丸都不亮，家长看不出当前状态。给第三个灰显的说明，或把 `'always'` 显示为"先弹时就说"选中。
- D-165（`discussion-and-decisions.md:389`）"家长区盖在……`/piano` 上时改了立刻生效"：`/piano` 的菜单没有家长区入口，只能地图 → 家长区 → 再进 `/piano`；改成"`/piano` 进来就读开关"。

### S6 英文求助第 1 级说成 "Press me"

- `copy.ts:261` `'Press {syllable}'` + `SPOKEN_SYLLABLES_EN[3] = 'me'`：Amber 对着孩子说 "Press me!"（按我），"Press tea" "Press so" 也别扭。只影响 en 的语音（屏幕不显示）。交 Ted 一行：en 改成 `'{syllable}! Press it'` 之类，或真机听过再定。

### S7 测试的缺口

- 音频时钟的收回只测了"孩子按键打断"（`MusicPlay.test.web.tsx:778-804`）；转竖屏、开菜单、家长区盖上、"再听一遍"重开时有一个已交出未响的音，这四条路径都没测（todo 写的"打断时收回"只覆盖其一）。各补一例：在交出后 50 ms 打断，断言那个音不进日志。
- 减少动效整条分支（`:835-865`）只断言 `reducedMotion` 传下去、无纸屑、手不透明、有箭头；`MusicAmber` 的三个 hook 与谱条 `usePop` 的"不动"只在无头走查里看过。至少 mock `useShake / useBeat / usePop` 记下收到的 `reduced` 分支，或在 I1 的配置测试里一起断言早返回。
- `ParentScreen.test.web.tsx:219-260` 把三个开关的清理放在用例末尾，中途失败会把 `both / 0.5 / help` 漏给同文件后面的用例；放进 `try / finally` 或 `afterEach`。
- `sound.test.web.tsx:187` 注释说"第二次安装会再热一次"，但紧接着就 `off2()`，没有断言再热；改注释或补断言。

### S8 覆盖列表

- `package.json:99` 起的 `collectCoverageFrom` 没加 `src/screens/music-settings.ts`（读写 / 白名单 / store，逻辑都在测试里走到了）；25a 评审 S13 起的规矩是有逻辑的非组件文件进列表。

### S9 注释与文档小错

- `melody-hints.ts:144` "D-158's open option" 应为 D-160（过关音放在完成那一刻是 D-160 的待定项）；`:137-142` 注释断行（"★17's" 单独一行）。
- `juice.ts:190` `useShake` 的"0.5 s"在 I1 修完后才成立。
- `MusicPlay.tsx:240` 每个音往 `lastingTimers` 推一个复位计时器，整页从不修剪（★17 加几次重听是几百个 id）；`flowNotes` 在整首回放后一直握着 56 个 source 节点直到下一次 `clearFlow`。都无害，顺手可以在 `setTimeout` 回调里把自己移出数组。
- D-164 / `melody-hints.ts:129-132` 的"间隔只会更大"：两个时刻各读一次 `currentTime`，它按音频回调的块推进，间隔可能小一个块（Android 上约 10–20 ms）。改成"约 700 ms，不会明显更短"。

---

## 真机风险（jsdom / headless 看不到，不算 bug）

1. **iOS 预热**：I2 修完后仍要听：音量 0 的空格会不会被 WebKit 当成空串跳过而不算"说过话"（iOS 上 `utterance.volume` 本来就可能被忽略）。
2. **画面与声音的对齐**：Amber 的音现在准时，键沉 / 数字跳仍在计时器上；Android 的输出延迟（`outputLatency` 常见 40–150 ms）让画面先于声音，主线程忙时画面又会晚于声音。若不齐，`then` 可按 `c.outputLatency ?? c.baseLatency` 后移（一行常量）。
3. **150 ms 不够的时候**：GC / 布局卡顿超过 `SCHEDULE_AHEAD_MS`，那一个音到点时才交出、当场响（晚）；低端 Android 上若听到个别音拖拍，先试 200–300。
4. **琴音量"小"**：`PIANO_GAIN` 只乘琴，`look / success / fanfare` 与语音不变，0.5 时过关音相对琴声大一倍，"回放完的 fanfare 突兀"更可能出现；真机在三档各听一次。
5. **切到后台不暂停**：`active`（`MusicPlay.tsx:600`）看横屏、菜单、焦点，不看 `document.visibilityState`。Android 切走后计时器被节流到约 1 次 / 秒，交出的音按 `max(when, now)` 挤在一起响，回来时求助钟可能已走到示范手；iOS 则整页挂起、`AudioContext` 进 `interrupted`。建议 `active` 加上可见性（与菜单同一条路径）。
6. **唱名排队**：`interrupt: false`，"高音哆" / "high doe" 在 rate 0.9 下可能超过 500 ms，之后的唱名越排越晚；孩子按键打断先听时，已排进合成器的唱名不会被 `clearFlow` 收回，按完还会听到上一句的"咪"。
7. **ducking**：唱名叠在琴声上时 iOS 是否压低琴声（`SYLLABLE_DELAY_MS` 150 未动）。
8. **英文与中文的读法**：doe / ray / me / fah / so / la / tea / high doe；中文"唆"读 suō，是否要换"嗦 / 索"（todo 已列）；S6 的 "Press me"。
9. **I1 的弹簧在低端机上**：先听时 Amber 的三层 `Animated.View` + 两三个数字同时在弹 + 谱条回弹，13 键的样式也在变，帧率要看一眼。
10. **跟弹丢音（S1-B）**：整首回放时让孩子跟着按，听是否有 Amber 的音消失。
11. **静音键 / `audioSession = 'playback'`**、延迟、`grand` 音色、Safari 横屏栏、手腕死区、Android 全屏与锁：todo 与观察表已列，不重复。

## 核过、没有问题的点（省得修复 agent 再查）

- `piano.ts`：`when` 在前 `start(when)`、已过 `max(due, currentTime)` 当场；不带 `when` 仍 `start(0)`；收回只停未来的音（`currentTime < t`），已响的照响；`cancelled` 也盖住等 resume 的音；resume 后 `due = undefined`；静音 / 无 context / 静音琴返回空函数；`stop` 抛错被吞。
- `MusicPlay` 排程：每次先听 / 回放在起点读一次 `audioNow()`，各音的计时器都相对起点设，不会累积漂移；自然结束时最后一个音不会被收回（先听在 +1 步才 `yourTurn`，句回放在 +420 ms 才 `nextPhrase`，整首回放的 `then` 不清钟）；被收回的音其 `then` 同在 flow 钟上一起清掉，不会出现"键亮了没声音"；第一个音"到时就是现在"时同步交出与同步 `then`。
- 打断：转竖屏、开菜单、家长区（`useIsFocused`）三条都走 effect 清理 → `clearFlow` 收回已交出的音；`lit` 的复位、★、卡片、按钮在 `lastingTimers` 上不受影响；回来时按 `phase` 分支正确。
- 整首完序列与过关音只响一次；"再听一遍"在过关音未响时带上它；`PASS_BUTTONS = 'after-playback'` 分支仍走得通（`showCard` 不置 `settled`，回放后一起置）。
- 设置：`useSyncExternalStore` 的快照是稳定引用；`ParentScreen` / `PianoScreen` 的新 hook 都在早返回之前；静态导出时 `localStorage` 不可用走 `try / catch` 回默认；音乐 UI 只在进度载入后渲染，没有水合不一致。
- 预热：`warmed` 模块级，一次访问只热一次；StrictMode 双挂载也只热一次；无 `speechSynthesis` 与 native 都是空操作；预热不 `cancel`，不会截断正在说的话。
- React Compiler：渲染期不读 ref（`opened / helpOnReturn / passPending / paperPending / flowNotes` 只在回调与 effect 里）；effect 里的 setState 都在计时器回调里；开站 effect 的依赖里没有 `host` 对象。
- 旧测试：agent 自述改过的五处（英文唱名、★4 整首、review I4、无曲名站、LevelScreen 的卡片时刻）现有断言都比改前更细（逐拍时刻、17 个回放音、fanfare 次数），没看到放宽；跟踪中的三份测试只有新增。
- PRD §11"实现取值"抽查的 12 行与代码一致；PRD 顶部状态、README 25b 一条与 todo"与 PRD 的出入"互相对得上。

---

## 照单修（交给修复 agent，按顺序）

1. **I1**：`useShake / useBeat` 用 `{ ...SETTLE, mass: 1 }`；`usePop` 加可选 `spring` 参数（默认不变），`ScoreLine` 的谱条与 ★ 传 `mass: 1`；`ScoreDigit` 两处回弹加 `mass: 1`；导出配置并加断言；todo"需要 Ted 决定"加"全站 `SETTLE` 要不要补 `mass: 1`"一条；无头走查补谱条开站后 0.9 / 1.4 s 的缩放。
2. **I2**：`SPEECH_WARM_EVENTS` 去掉 `pointerup`（或只在 `touchend / click / keydown` 后撤监听）；改 `sound.test` 的预热用例；D-166 补一句。
3. **S1**：`voices` 记开始时刻，`choke` 不碰更晚开始的音；收回时撤销对前一个音的掐音；`piano.test` 补 A、B 两例（或至少把 B 写进"已知遗留"）。
4. **S3、S4**：`juice.ts` 导出升程常量并派生；回到 `done` 时 `view` 归到最后一句。
5. **S7、S8**：补四条打断收回用例、减少动效的 hook 断言、`ParentScreen.test` 的清理进 `finally`、`sound.test` 注释；`collectCoverageFrom` 加 `music-settings.ts`。
6. **S9**：`melody-hints.ts:144` D-160、`:137-142` 断行、D-164 措辞；`lastingTimers` 自清（可选）。
7. 不动、请 Ted 定：**S2**（Boss 是 ★ 弹在满尺寸纸条上，还是现在的次序；修法里"数字推迟出现"可先做）、**S5**（存着的 `always / never` 怎么显示；D-165 措辞可直接改）、**S6**（英文求助句）。
8. 修完重跑五道门禁（`pnpm lint`、`pnpm typecheck`、`pnpm test:gate`、`pnpm lint:purity`、`pnpm build:web`），再补一段无头走查：n1 / ★4 开站逐帧记谱条缩放到 2 s，CDP 触屏一次确认预热发生在 `touchend`。

## 结论

- **Ted 的真机测试：可以照现状上**——没有阻塞；判定、存档、音频时钟排程与收回、整首完的次序、家长区开关都按 brief 落地，风险都在"只能真机"清单里。
- **儿童实测前先修重要 2 条（约 1 小时）**：I1 音乐岛的弹簧补 `mass: 1`（谱条、数字跳、Amber 现在都晃 2 s 以上，冲淡"数字 = 音"）；I2 唱名预热改在 `touchend / click` 里（现在押在 iOS 最没把握的 `pointerup` 上）。
- 其余 9 条建议（同键掐音的两个边角、开站谱条先缩后弹、升程常量镜像、打断后谱条停在中间、测试与覆盖缺口、文档小错）可并入下一轮；S2 / S5 / S6 三处措辞与次序交 Ted。
