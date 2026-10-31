# Phase 25a 冷读代码评审（2026-11-01）

范围：`git diff` 里 25a 动到的文件（content：`schema / generate / validate / bench / challenge / copy / index`、`catalog/index.ts`；progress：`schema / codec / sanitize / migrate / reducer`；screens：`LevelScreen / MapScreen / map-looks / IslandDoneScreen / AlbumScreen`；`blocks-ui/WorkPicture`；被改的旧测试）+ `git status` 里 25a 的新文件（`music-core/melody.ts` + test、`content/melody.ts` + test、`catalog/chapter-7.ts`、`progress/melody.ts` + test、三份 `archive-v12-phase23d-*.json`、`blocks-ui/ScoreLine.tsx` / `MelodyPicture.tsx` + test、`screens/MusicPlay.tsx` / `melody-hints.ts` + `MusicPlay.test.web.tsx`、`LevelScreen.music.test.web.tsx`）。25-0 的文件只在 25a 依赖它们的地方读（`Keyboard.tsx`、`keyboard-layout.ts` 的 `keysStep / handleTouches`、`orientation.ts`、`sfx.ts` 的 `LOOK_AT`）。对照 `tasks/brief-phase-25a.md`、PRD v0.2 §4 / §5 / §6 / §8 / §9 / §11、`prd-review.md`、`tasks/todo.md` "Phase 25a"（含"与 PRD 的出入"）、D-151 – D-157。17 站逐句、逐音数对了一遍；三份种子用 `python3 -I` 读了版本号和字样；被改的旧测试逐个看了删 / 改行。门禁没跑（调用方跑），没写任何文件以外的东西。

## 规格对照

| 项 | 结论 | 依据 |
|---|---|---|
| 17 站 id / 站名 / range / cue / 句子 / 音数 | 合规 | `chapter-7.ts:63-96` 与 PRD §5 逐句一致（n7 14、★8 26、★12 42、n14 23、★17 56）；n15 + n16 = n17；《哆来咪》八句首音 1…8；`catalog.test` 整表断言、音数由 `flat()` 得出 |
| `resume` 只在 n12 n15 n16 n17；Boss 4 / 8 / 12 / 17 | 合规 | `chapter-7.ts:85, 92, 94, 96`；`validate` 句数 ≥ 4；`catalog.test` |
| 文案 PRD §8 | 合规 | `copy.ts`：`chapter.ch7.title`、5 个 `tune.*`、12 个 `stop.ch7.*`（n9"哆来咪 · 开头"）、`prompt / hint / feedback.melody.*`、`button.listenAgain / playAgain`；zh / en 参数一致 |
| 判定：第一根手指 | **偏离** | 实现成"没有别的键按着才判"，见 B1；PRD §11 #13 的 `MULTI_TOUCH / GLISSANDO` 常量没建 |
| 黑键 / 腕条 `ignored`，不打断先听、不重置求助钟 | 合规 | `melody.ts:115`；`MusicPlay.tsx:332-334`；腕条在 `Keyboard` 层根本不发 `onDown` |
| 错 1 次亮键；`glow` 站常亮 | 合规 | `glowOf`（`melody.ts:93-100`）+ `GLOW_AFTER_WRONG = 1`；只在 `play` 阶段亮 |
| 先听：每句、500 ms、琴先响 150 ms 后 `say(…, false)` | 合规 | `MusicPlay.tsx:254-262`；按白键打断并照常判定（`:336-340`） |
| `PLAYBACK_MIN_NOTES = 3`、420 ms | 合规 | `MusicPlay.tsx:380-391` |
| 求助：计时从先听结束起；n1 5 s 示范手不轻推；8 s → 再 5 s | 合规 | `armHelp`（`:223-236`）、`yourTurn`（`:239-244`）、`firstStop`（`LevelScreen.tsx:1215`） |
| 开站仪式：Boss `boss-arrive` + ★ 弹起；谱条弹入 | **部分** | ★ 弹起是死代码（I1）；谱条本身不 `usePop`（S8）；普通站多响一声 `arrive`（与其他岛一致，可接受） |
| 竖屏卡在 `MusicPlay` 内、不卸载、计时全停、转回从当前音先听 | 合规 | `:551, 611`（`display: none`）；`:470-504` 的清理；测试断言 `mounts` 不变 |
| 卸载时 `release()` | 合规但多放 | "再弹一次"重挂也 `release()`，见 I3 |
| 过关：纸屑 → 整首回放 → 回放后 `fanfare / success` → 按钮 | 合规（顺序）；按钮等整首回放完是自加的出入 | `:294-312`；见 I4 |
| 续弹：`phraseDone` 存、`complete / replay / resetNode` 清、codec / sanitize / migrate | 合规 | `progress/melody.ts`、`reducer.ts:82-113`、`codec.ts` 的 `melody`、`sanitize.ts`、`migrate.ts` 两条分支（另：变了的站也丢，已记出入） |
| 旁岛：`openerOf('ch7-n1') === 'ch1-n12'`，ch2-n1 不变 | 合规 | `catalog/index.ts` `insertAfter` + `SIDE_ISLANDS`；`unlock.test` 三条 + `'append'` |
| `challenge.numberOf` → 0 | 合规 | `challenge.ts:78-79`；`challenge.test` 一条 |
| 指纹哈希 `melody`；旧 56 站指纹不动 | 合规 | `fingerprint.test` 只追加 17 行；`describePuzzle` 只在 melody 题上多一项 |
| `CONTENT_VERSION = 13`、`CONTENT_CHANGES[13] = []` | 合规 | `catalog/index.ts` |
| 作品 = 一排单块 + `MelodyPicture`；`fitBench` = 去重音数 × 1 | 合规（数字颜色见 S4） | `content/melody.ts`、`WorkPicture.tsx` `melody` 模式、`layout.test` 三处排除 |
| 收尾页 `'keys'`、作品册 | 合规 | `IslandDoneScreen.tsx:42-106, 251-256`；`AlbumScreen.tsx:59, 86, 133-137` |
| 地图：标签表、`'note' / 'stage' / 'keys' / 'piano'`、三道门 | 合规（站点仍带脸，已记出入，见 S6） | `MapScreen.tsx:83-90`；`map-looks.ts` ch7 行；`map-looks.test` 门用例 |
| 种子存档用 v12 冻结 | 合规 | 三份顶层与所有 ref 的 `contentVersion` 都是 12；文件里没有 `ch7` / `melody` 字样；`all` 56 完成、`current` ch6-n10 |
| 旧测试没删断言 | 合规 | 只有改名 / 改期望；放宽的两处有记录：`map-looks` 含 ch7 的组合 26 → 25 px（D-156）、v11 → v12 组 `CONTENT_VERSION` 改 `>= 12`（历次先例） |
| 纯度 | 合规 | `src/music-core`、`src/content`、`src/progress` 无 react / expo / DOM |
| 覆盖列表 | 部分 | `music-core` 95% 门槛在；`screens/melody-hints.ts`（纯函数）没进 `collectCoverageFrom`（`hints.ts` 在），见 S13 |
| PRD §11 命名常量 | 部分 | 有 `SAY_SYLLABLE / BLACK_KEY_MISS / GLOW_AFTER_WRONG / LISTEN_FIRST / PLAYBACK_MIN_NOTES / …/ BOSS_TUNE_LENGTH / MAP_MUSIC_LABEL / MUSIC_ISLAND_POSITION / ISLAND_CROWD`；缺 #13 `MULTI_TOUCH / GLISSANDO`（25-0 评审写明推到 25a） |
| 文档 | 部分 | D-154 写"★ 在 `STAR_POP_AT_MS` 弹起"与代码不符（I1）；`MapScreen.test.web.tsx:392` 注释与实现相反（S6）；README "七个模块"（S13） |

---

## 阻塞（1）

### B1 "第一根手指判定"实现成"没有别的键按着才判"：手掌、另一根手指或黑键搭着时一律只响不判，同键换指也不判

- 位置：`src/screens/MusicPlay.tsx:182-183`（`held`）、`:325-330`（`const first = held.current.size === 0`）、`:398-400`；`src/blocks-ui/keyboard-layout.ts:192-213`（`arrived` 把"新落指"和"滑入"混在一起）、`:265-270`（`handleTouches` 先发全部 down、再发 up）；D-152 末句。
- 问题：`held` 是"现在被按着的键"（任何手指、含黑键），只要非空，新落下的键就只 `strike` 不判。PRD §4.1 #4 与 §11 #13 说的是"两指**同时**按，第一根手指判定，其余只响"。现在会发生：
  1. 另一只手或手掌搭在任一琴键上（腕条只挡底边 12 px，键高 188–227 px）→ 之后每一下都不判：不前进、不算错、不亮键、不重置求助钟。8 s 后轻推亮键、再 5 s 示范手，孩子照着按——照样不判。无声卡死。
  2. 搭着的是黑键（骑在白键缝上、最容易碰到，"响但不判"）→ 同上，黑键反而把判定堵死。
  3. 叠音换指（《玛丽》3 3 3、《小星星》1 1 5 5）：A 指还按着 E，B 指落 E → `Keyboard` 按 D-148 `SECOND_FINGER_SAME_KEY = 'strike'` 发 `onDown(E)`，`held` 里有 E → 不判。D-148 正是为了这个场景定的，判定层把它抵消了。
  4. 连奏：前一键没抬就按下一键 → 不判。
  5. 一旦丢了一次 `onUp`（转竖屏时琴 `display: none`、浏览器取消指针的时机各异），`held` 永远非空；下一个新手势里 `keysStep` 会补发旧键的 up，但 `handleTouches` 先发 down 后发 up，所以那一下仍不判。
- 为什么要紧：M1–M3 是本岛头三条成功标准；四岁孩子另一只手搭在屏幕上是常态（教学法 §2 的手腕问题只处理了底边）。失败是无声的：家长看到的是"按对了也不走"，25b 的儿童实测会把它记成孩子的问题。MusicPlay 的测试都用 `tap()`（down 紧跟 up），两指用例是"同时落下、同时抬起"，所以门禁全绿。
- 修法：
  1. `Keyboard` 区分来源：`keysStep` 的 `down` 带上 `how`（`was === undefined` → `'press'`，否则 `'slide'`），`onDown(key, how?)` 第二参数可选（`PianoScreen` 不用改）；`handleTouches` 改为先发 up 再发 down（或让宿主不依赖顺序）。
  2. `MusicPlay` 只判 `how === 'press'`，且距上一次 press 超过 `CHORD_MS`（"同时"的窗口）。在 `melody-hints.ts` 建 PRD §11 #13 的两个常量：`MULTI_TOUCH: 'first-of-chord' | 'every-press' = 'first-of-chord'`、`CHORD_MS = 60`、`GLISSANDO: 'sound-only' = 'sound-only'`，带注释。`held` 删掉。
  3. 测试（`MusicPlay.test.web.tsx`，直接调 `kb().onDown(key, how)`）：A 按住 E 不抬、B 按目标 D → hit；A 按住 C♯、B 按目标 → hit；同键换指（E 按住、再 press E）→ 叠音的第二个 E 前进；两指 30 ms 内先后落 → 只判第一根；`'slide'` 进目标键 → 不判；`keyboard-layout.test` 补 `how` 的逻辑用例。
  4. 记 D-158；todo"与 PRD 的出入"删掉相应说法。

---

## 重要（4）

### I1 Boss 的 ★ 永远不弹：开站排的计时器被紧接着的 `listen()` 清掉

- 位置：`src/screens/MusicPlay.tsx:481-484`（`laterFlow(STAR_POP_AT_MS, …)` 之后立刻 `startPhrase()`）→ `:270` `listen()` → `:249` `clearFlow()`；`LISTEN_FIRST` 是别的值时走 `yourTurn()`，`:240` 同样 `clearFlow()`。`setStarPops` 全文件只有这一处调用。
- 问题：星星计时器和先听在同一只"Amber 的钟"上，先听一开始就整只清空。D-154（`discussion-and-decisions.md:378`）写"★ 在 `STAR_POP_AT_MS` 弹起"，与代码不符。`LevelScreen.music.test.web.tsx:159` 的标题是"a boss opens with its star"，但 `:171` 只断言 `[data-testid^="score-star-"]` 存在——没弹的 `score-star-0` 也满足。
- 为什么要紧：PRD §4.1 #2、§6.3 与 brief 25a-4 的开站仪式；Phase 24 的规矩是每个 Boss 有入场，音乐岛的四个 Boss 只剩 `boss-arrive` 一声。
- 修法：先 `startPhrase()` 再排星星；或开一只只在卸载 / 竖屏时清的"仪式钟"。测试：★4 开站 `tick(STAR_POP_AT_MS)` 后 `score-star-1` 存在、n1 没有 ★；`LevelScreen.music.test.web.tsx:171` 改为断言 `score-star-1`。

### I2 琴键的"按下"外观（`lit`）会卡住：复位计时器挂在会被整批清掉的两只钟上

- 位置：`src/screens/MusicPlay.tsx:186-191`（`sound()`：`setLit(key)` + `laterFlow(LIT_MS, 复位)`）、`:215-218`（示范手：`laterHelp(LIT_MS, 复位)`）、`:164-171`（`clearFlow / clearHelp` 只清计时器）。清钟的地方：按白键打断先听（`:337-339`）、灯泡（`:418-419`）、每次判定的按键 / 点谱条（`armHelp` → `clearHelp`，`:224`）、转竖屏（`:500-502`）。同理，示范手的 `setDemo(null)`（`:220`）在点谱条时被清掉，减少动效下手一直留在键上。
- 问题：Amber 每 500 ms 弹一个音、键沉 260 ms；孩子在这 260 ms 内按键打断先听（约一半的时机），复位被清掉，那个键一直"沉着、略暗"，直到 Amber 下一次弹琴（下一句先听或句回放）——digit 站一句 7–8 个音，整句都卡着。示范手按下后 260 ms 内孩子照着按（最可能的反应）同理。现有测试就走过这条路径：`MusicPlay.test.web.tsx:238-244` 手按下 C4 后立刻 `tap(C4)`，C4 卡 `lit` 约 750 ms，只是没断言。
- 为什么要紧：`Keyboard` 的 `lit` 和真按下同一个样子（`Keyboard.tsx:212-213`）；一个没人按的键沉着、旁边另一个键琥珀亮，孩子会去按沉着的那个。
- 修法：`clearFlow` 里 `setLit(null)`，`clearHelp` 里清示范手点亮的键并 `setDemo(null)`；或把 `LIT / DEMO` 的复位放进第三个只在卸载时清的列表。测试：先听第一个音后 100 ms 按对 → `kb().lit` 为空；示范手按下后 100 ms 按对 → `lit` 为空；减少动效下点谱条后 `piano-hand` 消失。

### I3 "再弹一次" / 菜单"重新开始"会把横屏锁和全屏还掉（Android）

- 位置：`src/screens/LevelScreen.tsx:1225`（`key={`${nodeId}-${melodyReplays}`}` 重挂）+ `src/screens/MusicPlay.tsx:173-180`（卸载时 `release()`）；`web-shell/orientation.ts` 的 `release()` 解锁并退出自己开的全屏。
- 问题：PRD §4.1 #1 的"离开 `MusicPlay`（回地图）时 `release()`"指离开这一页；现在每次重挂都 `release()`，而新挂上的 `MusicPlay` 已经是横的，不会出卡片，也就不会再 `tryLockLandscape()`。Android 上的结果：退出全屏，地址栏回来、视口变矮；方向锁解除，孩子若竖着拿手机（之前是锁让画面横着），画面翻回竖屏 → 横屏卡。jsdom 里 `orientation` 被 mock，看不到。
- 为什么要紧："再弹一次"是 PRD §4.1 #7 / #8 的主路径（M4、M7 都要它）。
- 修法：`release()` 放到不随 key 变的那一层（`LevelScreen` 卸载时，或 expo-router `useFocusEffect` 失焦时），`MusicPlay` 只清自己的计时器。测试：`LevelScreen.music.test` 里给 `release` 计数，"再弹一次"后 0 次、卸载后 1 次。

### I4 整首回放完才出"再听一遍 / 再弹一次 / 下一站"：★17 要干等约 24 s，期间唯一出口是菜单

- 位置：`src/screens/MusicPlay.tsx:294-312`（`settled` 只在回放结束 + `PASS_SOUND_AFTER_MS` 后置真）、`:543`、`:602-607`；灯泡在 `done && !settled` 时什么也不做（`:405-409`）；todo"与 PRD 的出入"第五条、D-154 末句。
- 问题：完成到出按钮 = `TUNE_PLAYBACK_AFTER_MS` 500 + (音数 − 1) × 420 + 600：★17 ≈ 24.2 s、★12 ≈ 18.3 s、n15 / n16 ≈ 12.4 s、★8 ≈ 11.6 s。过关音也一样晚，完成的那一刻只有纸屑、没有声音。
- 为什么要紧：PRD §4.1 #7 没有要求按钮等回放；M4"听完整首回放"是要在 25b 观察的假设，现在被强制成真，量不出来；T3 一站 ≤ 3 分钟。
- 修法：一个命名常量交 Ted，安全默认先发：`PASS_BUTTONS: 'at-once' | 'after-playback' = 'at-once'`（按钮随卡片出来、回放照放，"下一站"等回放完才开始呼吸），或 `PASS_BUTTONS_AFTER_MS = 3000` 封顶。过关音可另给一个选项：在完成那一刻（回放开始前 500 ms，只有孩子最后一个音在响，0.42 + 0.22 < 0.95）响、回放后不再响——也满足 25a-5b 的"不叠在回放上"。记 D 行，改 todo 的出入。

---

## 建议（13）

### S1 开站的 `look` 提示音压在第一句先听的第一个琴音上

- `sfx.ts:85` `LOOK_AT = 0.45`（B4 0.45–0.55 s、F♯5 0.55–0.73 s），`melody-hints.ts:34` `LISTEN_LEAD_MS = 500`；走查自己记了"先听第一个琴音在开站后 496–507 ms"。孩子最该听的那个音（n1 的 C4）和 B4 / F♯5 叠成不协和的一团；Boss 还要叠 `boss-arrive`（0–0.63 s）。PRD 的两个数字本身就撞。
- 修法：开站那一句用 `OPEN_LISTEN_LEAD_MS = 900`（`look` 结束后再弹），之后各句仍 500；或音乐岛开站不放 `look`。

### S2 菜单打开、进家长区时两只钟照跑

- `MusicPlay.tsx:576, 612-646`；家长区是 `router.push('/parent')`（`:636-640`），Stack 里上一页不卸载。先听继续弹、唱名继续说，8 s 轻推、13 s 示范手照样按一下琴键——在家长区里也听得见。
- 修法：`menuOpen` 时与竖屏同样处理（清两只钟，关菜单后从当前音重新先听）；`useFocusEffect` 失焦时清、回焦时重新先听（与 I3 放在同一处）。

### S3 灯泡级数与自动求助共用 `m.help`

- `MusicPlay.tsx:420` `helped(heard(f.m))`。自动轻推 + 示范手之后 `help = 2`，孩子第一次按灯泡就直接是第 3 级"听我弹一遍"。PRD §4.3 的触发列写的是"灯泡第 1 / 2 / 3 次"。二选一记 D：灯泡次数单独计（`bulbs` 字段），或写明"灯泡接着自动求助往上走"并回写 PRD。

### S4 作品图上的数字一律白字，2 / 3 / 4 几乎看不清

- `MelodyPicture.tsx:36` `color: '#FFFFFF'`。白对 3 的黄 `#F9D23C` ≈ 1.5:1、对 2 的橙 ≈ 2.3:1、对 4 的绿 ≈ 2.2:1；`palette.ts` 每个色本来就有 `text`（n2 / n3 / n4 是深色）。作品册 15 px 一格时字只有 8 px。
- 修法：按块的 hue 取 `colorsFor(hue).text`，高音点同色。

### S5 曲名 / 站名的 copy key 在运行时拼，两处重复、没有覆盖 17 站的测试

- `melody-hints.ts:95` 与 `AlbumScreen.tsx:59` 各自 `` `stop.${id.replace('-', '.')}` ``；`copyKey` 找不到就抛，只在渲染那一站时才炸。现在 12 个无曲名站的 key 都在，但以后加一站、改一个 id 就是运行时崩溃。
- 修法：抽一个 `stopTitleKey(node: NodeSpec)`（content 层或 `melody-hints.ts`），`AlbumScreen` 改用它；`catalog.test` 对 ch7 的 17 站各调一次。

### S6 地图上音乐岛的站点仍是带脸的数字角色，颜色与标签对不上；测试注释说反了

- `MapScreen.tsx:83-90` + 站点渲染（`labelOf` → `colorsFor(hueFor(range))` + `Face`）：n1 / n2 写着"1""2"，身子却是 3 的黄色、带脸；n3 就是一个完整的"3"角色——正是 A1 要隔开的"3 是咪不是三块"。`MapScreen.test.web.tsx:392` 注释"Its stops wear no number characters' faces"与实现相反。PRD §6.5 只规定 `number` 用来上色，todo 已列为出入。
- 修法：交 Ted 一个常量 `MAP_MUSIC_FACE: 'none' | 'face'`：`'none'` 时 ♪ 站不画 `Face`、颜色按引入的音（n1 用 1 的红）或统一淡紫；至少先把测试注释改对。

### S7 无曲名站的过关句读起来别扭

- `MusicPlay.tsx:545` 把站名填进 `feedback.melody.pass` 的 `{tune}`：zh"拉弹好了！""西弹好了！""发 唆弹好了！"，en "You played La!" "You played Skips!"。PRD §8 只给了曲名的例子。
- 修法：无曲名的站用一条新 key `feedback.melody.pass.stop`（"弹好了！ / You played it!"），或交 Ted 定措辞。

### S8 谱条开站不弹入

- PRD §4.1 #2"谱条弹入（`usePop`，同云朵 C 仪式）"；`ScoreLine.tsx` 只有数字 `FadeIn` 依次出现（`:82`），纸条本身不动。todo"与 PRD 的出入"没列。可以留给 25b，但先记进出入。

### S9 已完成的站"再弹一次"后仍逐句存档，再进时又被忽略

- `reducer.ts:108-113` 不看 `completedNodeIds`；`LevelScreen.tsx:1211-1216` 对已完成的站一律 `finished`、`phrasesDone = 0`。于是记录写进存档、下次打开不用、留到下次 `complete / replay` 才清。无害但自相矛盾；`LevelScreen.music.test.web.tsx` 最后两行恰好断言了这条记录存在。
- 修法：二选一记 D：`phraseDone` 对已完成站不写；或"已完成且有记录"的站按续弹打开（PRD §4.1 #8 说完成过的站停在过关态，倾向前者）。

### S10 竖屏再转回来，纸屑重放一次

- `MusicPlay.tsx:586` `tick={landscape ? celebration : 0}`：0 → n 又触发一次（`Confetti.tsx:74-80`）。页面竖屏时本来就 `display: none`，直接给 `celebration`。

### S11 `bossOpeningOf` 对音乐岛 Boss 返回 `'outline'`

- `BossOpening.tsx:39` 只特判 `sign`；melody Boss 落到 `'outline'`（画积木轮廓）。现在没人对 melody 调它，但它是"每个 Boss 怎么入场"的总表。加 `if (puzzle.melody !== undefined) return 'melody'`（或 `null`）并在注释里写明由 `MusicPlay` 自己演。

### S12 两个同名不同义的 `Jianpu`，两份"去重排序"

- `content/schema.ts:143` `Jianpu = 1 … 8` 与 `music-core/pitch.ts:15` `Jianpu = { degree, octave }` 都从各自的 index 导出；`content/melody.ts` `digitsOf` 与 `music-core/melody.ts` `degreesUsed` 是同一个函数。同时 import 两层时会撞名。
- 修法：content 那个改名 `ScoreDigit`（或 `type Jianpu = MelodyNote` 从 music-core 引——两层都是纯的），`digitsOf` 调 `degreesUsed`。

### S13 覆盖与文档的小项

- `package.json` `collectCoverageFrom` 加 `src/screens/melody-hints.ts`（纯函数，`hints.ts` 已在列）。
- `README.md:7` "七个模块"——现在是八个（`music-core`）；`spec/CAPABILITY-MAP.md` 的 Build order 没有 `music-core`。
- D-154 的"★ 在 `STAR_POP_AT_MS` 弹起"在 I1 修完后才成立；`MapScreen.test.web.tsx:392` 注释（S6）。
- `IslandDoneScreen.tsx:42` `ISLAND_CROWD` 与 `MapScreen.tsx:85` `MUSIC_INTRO` 用 `string` 作键，拼错 id 静默回退；改 `ChapterId` / `NodeId` 键（`MUSIC_INTRO` 有测试兜着，`ISLAND_CROWD` 没有）。

---

## 真机风险（jsdom / headless 看不到，不算 bug）

1. **多指与手掌**：B1 修完后 `CHORD_MS` 取多少、手掌搭在键上算不算 press，只能真手试；建议 25b 观察表加"按对未前进"一列。
2. **iOS 的定时语音**：先听的唱名是计时器里调的 `speechSynthesis.speak()`，不在手势里。iOS Safari 上一页从没在手势里说过话时，非手势的第一句可能被静默丢掉——`AUTO_SPEECH` 全关，以前的语音基本都是点出来的，这是第一处默认开着的定时语音。缓解：在横屏卡的触摸或第一次按键里先 `speak` 一个空格"热身"。三重编码里唯一的语音通道就在这里（PRD 评审 #1）。
3. **语音与琴声混音**：iOS 上 `speechSynthesis` 发声时可能压低或打断 Web Audio；每 500 ms 一句唱名会不会让琴声一顿一顿。
4. **唱名的读法与拖尾**：en `do` 很可能被读成 /duː/、`re` 读成 /riː/；zh"唆"的多音、"高音哆"三个字超过 500 ms 会让排队的唱名越拖越后。必要时给语音另配拼写（`doh / ray / me / fah / soh / lah / tee`），显示不变。
5. **节奏抖动**：先听 / 回放用 `setTimeout` 排音，每个音都 `setLit + setHop`（谱条、13 键的样式重算）；低端 Android 上一次渲染 30–60 ms 会让回放忽快忽慢。若不稳，琴音用 `AudioBufferSourceNode.start(when)` 按 context 时钟排，画面跟着计时器走。
6. **过关音叠余音**：D-155 只数了源的个数；最后一个回放音 600 ms 后的余音 + `fanfare`（含 `SOLVE_AFTER` 偏移）是否过满、是否突兀，要真机听。I4 若改到完成时响，这条换成"孩子最后一个音 + fanfare"。
7. **★17 的耐心**：24 s 的整首回放（I4）、A3 / A4 / T3。
8. **Android 全屏与锁**：I3 之外，从菜单进家长区时 `MusicPlay` 没卸载，家长区（竖屏页面）会被锁在横屏全屏里；系统返回键先退全屏、锁随之解除，卡片会重新出现。
9. **示范手的位置**：`PianoHand` 用 `MusicPlay` 外层盒子减 `lid + felt` 算几何（`MusicPlay.tsx:512`），不是 `Keyboard` 自己的那份；todo 承认示范手只在 jsdom 里走过。16 Pro 有左右安全区时手可能偏离键心，需要一张截图。
10. **16 Pro 的安全区**：Chromium 不扣刘海，谱条、过关卡右缘在真实 62 / 62 下的宽度没看过。
11. **按着键时转屏**：浏览器是否发 `pointercancel` 决定 `onUp` 会不会丢（B1 修完后不再致命）。

## 核过、没有问题的点（省得修复 agent 再查）

- 17 站逐句、逐音数与 PRD §5 一致；`BOSS_TUNE_LENGTH = 'half'` 分支只取两句、不带 `resume`（但会被 `catalog.test` 的"Boss ≥ 4 句"挡住，改它时要一起改测试）。
- `music-core/melody.ts`：`key === null` / 曲子已完 / 键盘外 → `ignored`；`'miss'` 规则下黑键算错；对键清 `wrong` 与 `help`、句完复位 `listened`；`resume` 对 0 / 负数 / 小数 / ≥ 句数回到 `START`；纯，无 React / DOM。fast-check 覆盖"不跳句不跳音、`done` 只在最后"。
- content：`assertMelody` 规则齐（range、句长、音域、`resume` ≥ 4 句、`Puzzle.melody` 与规格一致、材料一排）；平凡 `quantity`、`solution: []`、`display.target: null`；`needOf` / `fitBench` 分支；`challenge.numberOf` 0 且 `nextChallenge` 只从数 / 形 / 和里抽。
- progress：codec 只在有记录时写、在 `sandbox` 后、按 id 排序；解码时非数组报 `melody`、坏条目报 `melody#i` 各自丢；`sanitize` 用 `keepsPhrases`（未知站 / 非 resume 站 / 越界 / 非整数）；`migrate` 的 `changed === null` 全丢、其余随退役 / 变了 / 未知站丢；`complete` 的幂等判断把 `cleared` 算进去了；`withPhrases` 无变化返回同一引用、空表时字段省略（没玩过音乐岛的存档逐字节不变）。
- `LevelScreen`：`puzzle` 只按 `ref` memo，`phraseDone` 不动 `nodes`，`complete / replay` 保留 `ref` 引用 → `puzzle` 稳定 → `MusicPlay` 开站 effect 的依赖链（`startPhrase → listen → yourTurn → armHelp → showHand → spec`）不会因存档写入而重跑；`host` 每次新建只影响 `onKeyDown`，不在 effect 依赖里。
- 竖屏：两只钟全清，琴 `display: none` 不卸载、`pointerEvents: 'none'`；转回从当前音先听、句回放中直接下一句、整首回放中直接出按钮（过关音丢一次，已记）。
- 解锁推演：`CHAPTERS` = ch1 ch5 ch7 ch2 ch3 ch6，`SIDE_ISLANDS` = {ch5, ch7}；`openerOf('ch7-n1') = 'ch1-n12'`、`openerOf('ch2-n1') = 'ch1-n12'`；`'append'` 时 ch6-n10。`firstOpen` 让 v12 全通落 ch7-n1。
- 指纹：旧 56 行一行没改；`describePuzzle` 只在 melody 题上多一项，所以旧哈希不变；n6 / n7 材料相同、指纹不同。
- 种子：三份 `contentVersion` 12（顶层与所有 ref），无 `ch7` / `melody` 字样，`all` 56 完成 / 作品册 56 / `current` ch6-n10。
- React Compiler：渲染期不读 ref（`flowRef / held / opened / tick` 只在回调和 effect 里）；effect 里的 setState 都在计时器回调里；`useState` 初始化器纯。
- 卸载：两只钟与开站的 `setTimeout(0)` 都清；`ScoreLine / PianoHand / MiniKey` 只用 Reanimated。

---

## 照单修（交给修复 agent，按顺序）

1. **B1**：`keysStep / handleTouches` 给 down 带 `how`（press / slide）并先发 up；`Keyboard.onDown(key, how?)`；`MusicPlay` 改成"press 且距上一次 press > `CHORD_MS`"才判，删 `held`；`melody-hints.ts` 建 `MULTI_TOUCH / CHORD_MS / GLISSANDO`（带注释）；补 B1 第 3 条的五个用例与 `keyboard-layout.test`；记 D-158。
2. **I2**：`clearFlow` / `clearHelp` 同时复位 `lit` 与 `demo`；补三个用例。
3. **I1**：星星放到 `startPhrase()` 之后（或仪式钟）；补"★4 `score-star-1`、n1 无 ★"；`LevelScreen.music.test.web.tsx:171` 改断言。
4. **I3**：`release()` 挪到 `LevelScreen` 卸载 / 失焦；`LevelScreen.music.test` 断言"再弹一次"不 release、离开 release 一次。
5. **I4**：`PASS_BUTTONS = 'at-once'`（带注释，Ted 一行可翻 `'after-playback'`），"下一站"回放完才呼吸；过关音的时机作为第二个选项写进 D 行，不擅自改。
6. **S1、S2**：开站 lead 900 ms；菜单 / 失焦时清钟、回来重新先听（与 I3 同处）。
7. **S4、S5、S10、S13**：作品数字用 `colorsFor(hue).text`；`stopTitleKey` + 17 站测试；纸屑 `tick`；覆盖列表、README、CAPABILITY-MAP、D-154 文字、`ISLAND_CROWD / MUSIC_INTRO` 键类型。
8. **S11、S12**：`bossOpeningOf` 的 melody 分支；`Jianpu` 改名、`digitsOf` 复用 `degreesUsed`（可选）。
9. 不动、请 Ted 定：**S3**（灯泡计数）、**S6**（地图站点要不要脸）、**S7**（无曲名站的过关句）、**S9**（已完成站的续弹记录）、**S8**（谱条弹入，可并入 25b）。先把 S6 的测试注释改对。
10. 修完重跑五道门禁（`pnpm lint`、`pnpm typecheck`、`pnpm test:gate`、`pnpm lint:purity`、`pnpm build:web`），再补两条 Playwright：667 × 331 ★4 用 CDP 一指按住 C♯ 不放、另一指按目标键 → 谱条前进；★4 开站截一张 ★ 弹起后的图。

## 结论

- **先修再进 25b**：约半天，集中在 `MusicPlay.tsx`、`keyboard-layout.ts` / `Keyboard.tsx` 的 down 来源、`LevelScreen.tsx` 的 `release()` 位置。
- 阻塞 1 条：第一根手指判定实现成"没有别的键按着才判"，手掌 / 另一指 / 黑键搭着或同键换指时无声不判，孩子卡死。重要 4 条：Boss ★ 不弹（计时器被先听清掉）、琴键 `lit` 卡住、"再弹一次"还掉 Android 横屏锁与全屏、过关按钮要等整首回放（★17 约 24 s）。
- 其余合规：17 站逐句对上，续弹字段在 reducer / codec / sanitize / migrate / LevelScreen 五处接线正确，旧 56 站指纹未动，种子是 v12 冻结的，旁岛解锁、收尾页、作品册、地图外观到位。
