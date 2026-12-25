# Amber Blocks：音乐岛 PRD（第一阶段：横屏钢琴，从一个音到《哆来咪》）

版本：v0.2（v0.1 经一轮冷读评审修订，评审稿 [research/music-island-2026-10-31/prd-review.md](research/music-island-2026-10-31/prd-review.md)，22 条已全部处理：#1 唱名默认在先听时说、#2 续弹改逐站标记并写全接线、#3 黑键响但不判、#4 一个 `AudioContext` + 懒算、#5 横屏卡在 `MusicPlay` 内渲染并暂停计时、#6 作品改一排、#7 收尾页不画数字角色、#8–#11 工程事实订正、#12–#22 内容与表述）
日期：2026-10-31
状态：**已实现到 25b，待真机与儿童实测**（Phase 25-0 / 25a / 25b，2026-11-01，决策 D-142 – D-173，内容版本 13；实现与本文的出入记在 [tasks/todo.md](../tasks/todo.md) 各 Phase 的"与 PRD 的出入"，常量的实际取值见 §11 的"实现取值"列）。所有"孩子会……"仍是【假设】，没有儿童实测；实测用 [观察表](review-assets/p25-observation.md)。

起点是 Ted 的话（2026-10-31）：

1. 音效的基本功能已经有了，可以做一个新岛"音乐岛"；第一阶段聚焦虚拟钢琴（横屏玩）；玩法从最简单的认识简谱、弹出对应 key 下的音符开始，慢慢增加长度、音阶、曲子。
2. 琴键要和真实钢琴贴近，可以简化成只有中声部；**每一个关卡的虚拟钢琴是一样的**；上面的数字 / 音符提示要弱化一些。
3. 喜欢《音乐之声》的《哆来咪 / Do-Re-Mi》，多加一些关卡慢慢弹到它；小星星也保留。
4. 曲子复杂了，要不要考虑扩到完整键盘（§6.4）。
5. 另起一份调研：怎么让钢琴音更接近真钢琴或电钢琴（§2.4）。

做了什么：四个独立视角各一份报告（全文在 `docs/research/music-island-2026-10-31/`），本文是它们的收敛。

| 报告 | 视角 | 文件 |
|---|---|---|
| 市场 | 35 款 3–6 岁钢琴 / 音乐产品与中国简谱 app 的机制、年龄、弹错处理、键数 | [market-scan.md](research/music-island-2026-10-31/market-scan.md) |
| 教学法 | 4.5 岁的音高感知、节拍、手指、记谱（简谱 / 唱名 / 颜色）、曲目表、反馈 | [pedagogy-music.md](research/music-island-2026-10-31/pedagogy-music.md) |
| 技术 | Web Audio 音色路线、延迟与多指、横屏、内容 / 存档接法、测试、工作量 | [tech-feasibility.md](research/music-island-2026-10-31/tech-feasibility.md) |
| 玩法 | 五个发散方向、17 站草案、求助阶梯、文案、键盘扩容路线 | [game-design.md](research/music-island-2026-10-31/game-design.md) |
| 音色 | 真钢琴 / 电钢琴的合成与采样配方、A/B 试听页 | [piano-timbre.md](research/music-island-2026-10-31/piano-timbre.md)、试听页 [mockups/piano-timbre-lab.html](mockups/piano-timbre-lab.html) |

可试玩的概念稿：[mockups/music-island-piano.html](mockups/music-island-piano.html)（横屏关卡页、琴键解剖、竖屏卡、地图岛、17 站表；琴真的会响）。关联：[PRD v0.10 §5](prd.md)（交互原则）、[比一比岛 PRD](compare-island-prd.md)（`sign` 题型的先例）、[第八轮评审](map-boss-ux-review-2026-10-27.md)（每个 Boss 一个 twist）。

---

## 0. 一页摘要

- **做什么**：地图上第三个岛"音乐岛 / Music Island"（`ch7`，旁岛，数字岛 Boss `ch1-n12` 完成即开）。横屏一台**真钢琴的中声部**（C4–C5，8 白键 + 5 黑键，每站同一台琴），顶上一条安静的简谱（墨色数字，"现在"的那个下面一道琥珀线）。孩子按谱上的数字弹键：**按对就前进，不计时、不判错、钢琴永远响**。一句弹完 Amber 回放一句，整首弹完回放整首。17 站：从一个音到三个音（★4 面包歌）、五个音与音阶（★8 玛丽的小羊）、6 与跳进（★12 小星星）、7 与高音 1、《哆来咪》逐句铺到 ★17 整首。唱名（哆来咪）在 Amber 先弹时跟着说，是孩子听到的第一条线索。
- **为什么是它**：游戏里点数的声音已经是 do re mi（`countPitch(1..8)` = C4…C5），简谱的 1–7 是孩子已经认得的数字——这是市场上没人占的位置（市场 §6）；四岁半能"看数字按键、跟回声弹"，不能"听出一个音是几"、不能稳住节拍（教学法 §0），所以第一阶段只做看与跟、不做听辨与节奏；等待式判定是中美两边独立收敛的做法（市场 §0）。
- **三条设计约束**（Ted）：琴贴近真实（象牙白键、黑键、琴盖、红毡，不上彩色）、每站同一台琴（难度全在旋钮：用到的音、提示方式、句长、句数）、提示弱（键上只有灰色小数字贴纸，谱条是纸上的墨字，没有带脸的积木）。
- **技术**：零文件零网络——音色用纯 TS 离线合成进 `AudioBuffer`（和以后换采样同一条播放路径，`PIANO_VOICE` 一个常量切换）；一个手势盖整排键、按下即响；竖屏出"把手机横过来"卡（iOS 不能锁方向）；照比一比岛 `sign` 的先例加题型 `melody`，core 不动、`schemaVersion` 不动、`CONTENT_VERSION` 13。纯逻辑进新目录 `src/music-core`，加进 `lint:purity` 与 95% 覆盖门禁。5.5–7.5 天，分三个 Phase，每个 Phase 一个 brief、一道门禁，可由后台 agent 链式执行（§10）。
- 需要 Ted 拍板的都写成一个常量或一行（§11，24 项，没说就按默认）。

---

## 1. 问题定义与成功标准

**HMW**：怎样让一个四岁半、不识字、已经认得数字 1–17 的孩子，在手机横屏上用"数字 = 音"的简谱，从一个音到一首《哆来咪》自己弹出来，并且觉得这是 Amber Blocks 的一个新岛，而不是另一个 app？

用户：Ted 的孩子（≈ 4.5 岁，中英双语，爱数数和 Numberblocks）；陪玩的家长。设备：手机浏览器横屏，667 × 331（iPhone SE）为最小，兼顾 874 × 370（16 Pro，刘海 62 / 62）与 Android 640 × 304；竖屏只出一张卡。

可观察的成功（下次试玩对照本表，都是【假设】）：

| # | 行为 | 目标 |
|---|---|---|
| M1 | n1 第一次开站 | 10 秒内自己按下亮着的键，不用家长指 |
| M2 | n2–n3 两个 / 三个音 | 从左往右按，5 句里 ≥ 3 句不用家长指 |
| M3 | 按错之后 | 键亮起来后 5 秒内自己改按对的；不扔手机、不要求退出 |
| M4 | ★4 面包歌回放 | 听完整首回放；要求"再听一遍"或"再弹一次" |
| M5 | ★8 玛丽的小羊（键不亮） | 只看谱连续按对 ≥ 4 个音不求助 |
| M6 | n13–n17（默认 `SAY_SYLLABLE = 'listen'`） | 能说 / 唱出哆 来 咪 发 唆 拉 西 里至少三个，并指出它的键 |
| M7 | ★17 哆来咪 | ≤ 3 次坐下弹完整首（句子进度存档）；主动要求再弹 |
| T1 | 真机手感 | 按下即响、无丢音 / 卡音、静音键下仍响（Ted 判断） |
| T2 | 方向切换 | 竖屏卡 → 横屏关卡页 → 转回竖屏（暂停）→ 转回来，句 / 音 / 求助级不丢；回地图后地图是竖的（Android 退出全屏与方向锁） |
| T3 | 一次游玩 | 一站 ≤ 3 分钟、一次 10–15 分钟自然结束（教学法 §2） |

---

## 2. 调研结论（摘要）

### 2.1 教学法（[全文](research/music-island-2026-10-31/pedagogy-music.md)，38 个来源）

- 4.5 岁能看着数字按键、跟着回声弹；**不能**听出调内一个音是几（7 岁才出现，Trainor & Trehub 1994），5 岁才能判两音升降；稳定节拍 5 岁才可靠（Provasi 2014）。→ 第一阶段不判时间、不做听辨；"听"只做回声（置信度高）。
- 先声后形：Gordon、Kodály、Suzuki、Faber 四方一致。→ 每句先听 Amber 弹一遍再弹（可打断）。
- 简谱数字可用，但要三重编码：数字 + 唱名语音（哆来咪发唆拉西 / do re mi fa so la ti）+ 键亮；口中永远不念"一二三"。颜色只能当脚手架且要褪色（Rogers 1991：彩色记谱组更依赖颜色、读谱更差）。→ Ted 的"琴不上彩色"与此一致。
- 音域 C4–C5 八白键，黑键显示（Faber / Little Mozarts 用黑键组找 C）；只用食指点、不教指法；一站 2–3 分钟、一次 10–15 分钟。
- 错音照常发声但变暗、目标键脉动并重放、无失败音；夸过程不夸人；家长靠歌词认歌，所以曲目要家长会唱的。
- 阶梯：单音回声（1–3）→ 两音级进 → 三音级进（Hot Cross Buns 动机）→ 3–5 音含跳进 → 音阶 1–8 → 分句短曲 → 整曲 Boss；每站只加一个新动作（n5 同站引入 4 和 5 是唯一的例外：两个相邻的键）。曲目表给了 14 首的简谱、音数、音域、双语熟悉度。

### 2.2 市场（[全文](research/music-island-2026-10-31/market-scan.md)，35 款，48 个来源）

- 带五线谱 + 麦克风的"学钢琴"产品一律 ≥ 7 岁；真正给 3–5 岁的只有无对错的玩具键盘和"按亮的下一个键"的跟弹。学前简谱 app 在中国市场存在但没有一款做好（亲亲熊 2 条评分、初级钢琴HD 带广告）。**空白：无广告、不要真琴、中英双语的 1–7 / do-re-mi 学前游戏。**
- 等待式判定是最稳的机制（Synthesia "等到弹对"、小叶子 "弹错光标不动、停 5 秒给提示"、Piano Dust Buster Practice 模式）；它们的对立面（Magic Tiles 漏一块就停、Rhythm Cat 苛刻时值）都收到"小孩会灰心"。
- 可抄的三件事：数字 + 键亮 + 角色指的三重提示；每关"听 → 跟 → 自己弹"；8 个大键一个八度（iPhone SE 横屏 ≥ 75pt / 键）。不做：下落条、计时、失败态、五线谱、88 键、双手 / 和弦。

### 2.3 技术（[全文](research/music-island-2026-10-31/tech-feasibility.md)）

- 音色：第一期**纯 TS 合成进缓冲区**（`renderNote(f0, sampleRate) → Float32Array`，按下的键先算、其余后台补齐，按键 = `AudioBufferSourceNode.start`）；零文件、jest 里能验音高与衰减、与采样同一播放路径（取值见 §2.4 / §11 #1）。Karplus-Strong 现奏在原生节点上做不到（DelayNode 环路钳在 128 帧，F4 以上出不来）；采样第二期（Salamander CC-BY 3.0，6 个 mp3 ≈ 425 KB，mp3 不用 ogg / opus）。
- 延迟：`pointerdown` / `onTouchesDown`，不用 `onPress`；**现有解锁只挂在 `touchend / pointerup`（`sound.ts:52`），第一下按键会没声——要加 `pointerdown / touchstart`**，而且钢琴和音效要**共用一个 `AudioContext`**（`sfx.ts:217-235` 的 context 是闭包私有，`Sfx` 要露出 `context()`，否则再开一个 context 解锁叫不醒它）；`noteOn` 先看 `state === 'running'`，不是就 `resume().then(start)`；`visibilitychange / pageshow` 后 resume；静音键下 `audioSession = 'playback'` 是否对 Web Audio 生效未核实（最大的真机风险）。
- 手势：一个 `Gesture.Manual` 盖住整排键，`allTouches` 的 x → 键号位掩码（shared value），和弦与滑奏同一套；不用一键一个 Pressable；React Compiler 下手势闭包不读 ref。备胎 `Keyboard.web.tsx` 直接挂 DOM pointer 事件。
- 横屏：方案 A——竖屏出"把手机横过来"卡 + 键盘占满整宽（不复用 168 侧栏，另起 `MUSIC_CHROME`）；iOS 不能锁；Android 在触摸里 `requestFullscreen` + `screen.orientation.lock('landscape')`，失败回到卡。8 白键横屏键宽：SE1 71、SE2/3 83、12–16 Pro 91–93、Android 640 宽 80、Pixel 7 97 px；竖屏只有 40–50。
- 内容 / 引擎：照 `sign` 的先例——`QuestionSpec` 加 `kind: 'melody'`，core `Question` 不动，`Puzzle.melody` 带曲子，`MusicPlay.tsx` 自己判；作品 = "积木阶梯"（`BenchState`，`schemaVersion` 不动）；`CONTENT_VERSION = 13`、`CONTENT_CHANGES[13] = []`、ch7 旁岛；先冻结 v12 种子。纯逻辑进 `src/music-core`。工作量 5.5–7.5 天；四个 ≤ 半天的 spike（多指、音色 / 延迟、方向、阶梯作品）。

### 2.4 音色（[全文](research/music-island-2026-10-31/piano-timbre.md)，试听页 [piano-timbre-lab.html](mockups/piano-timbre-lab.html)）

- 四个纯 TS 离线配方都做进了试听页（同一台 8 + 5 键，第一次触摸时渲染）：`toy`（现稿的 4 部分音 + 低通扫频，像八音盒）、**`grand`**（加性 / 模态：部分音按 f_n = n·f0·√(1 + B n²) 拉伸，每个部分音两段衰减 + 略失谐余音，锤击点梳状 × 力度倾斜 × 锤毡低通，二阶谐振递推不调 `Math.sin`；13 键 × 2.6 s 桌面 60–80 ms）、`ks`（扩展 Karplus-Strong 离线，像竖琴，基音弱，只留实验页）、`epiano`（DX7 E.PIANO 1 结构的 2 算子 FM × 3 对，圆、软、5 Hz 颤音）。
- 实测（headless Chromium）：控制台 0 错误；四组采样率 × 力度全部无 NaN、原始峰值 < 1；`grand` C4 前五个部分音 0 / −2.7 / −8.1 / −13.6 / −19.4 dB、比率 1.001 / 2.003 / 3.007 / 4.015 / 5.028（有拉伸）；`AudioContext` 在第一次 `pointerdown` 后 `running`，`baseLatency` 5.3 ms、`outputLatency` 24–32 ms。
- 采样：Salamander（CC-BY 3.0）6 个 mp3 ≈ 425 KB，或自切 3 个（C4 / F♯4 / C5，变调 ≤ 3 半音）≈ 90 KB；Pianobook 许可禁止打包进软件，不能用；Iowa 无正式许可证。第二期的事。
- **没人用耳朵听过**：四个音色"像什么"是从谱推的，真机喇叭上的听感、低端 Android 的渲染时间、iOS 解锁时机都要 Ted 的手机。→ `PIANO_VOICE` 默认 `'grand'`，`PIANO_VELOCITY = 0.75`（触屏没有力度），Ted 在试听页上听了再定（§11 #1）。
### 2.5 三方一致与分歧

一致：等待式、不计时、不判错（三方）；每站同一台琴、8 白键（Ted、市场、教学法）；数字 + 唱名 + 键亮、颜色不当记谱（教学法、市场、Ted）；先听后弹（教学法、市场）。

分歧与裁决：

| 题 | 教学法 | 市场 | 技术 | 裁决 |
|---|---|---|---|---|
| 黑键 | 显示、课内不响 | — | 默认不画 | **画、也响，但不判**（Ted：贴近真琴；没有一首歌用到；擦到黑键只响、不晃、不计错、不亮答案、不打断先听，`BLACK_KEY_MISS = 'ignore'`——评审 #3） |
| 键上写什么 | 数字 + 唱名 + 颜色三重 | 数字印键、颜色第四层可淡 | `KEY_LABEL` 三选一 | **灰色小数字贴纸**（Ted：弱化），唱名靠语音，颜色不上键 |
| 首曲 | Hot Cross Buns（1–3，17 音） | 小星星 / 两只老虎 / Mary | 1 3 5 三音 Boss | **★4 Hot Cross Buns（"面包歌"）**，Mary ★8，小星星 ★12，哆来咪 ★17 |
| 每站先听 | 每站回声 | 听 → 跟 → 弹 | `mode: 'echo'` 只在部分站 | **每句先听一遍、可打断**（`LISTEN_FIRST = 'phrase'`） |
| 站数 | 阶梯 8 级 | — | 8 站草案 | **17 站**（Ted：多加站慢慢弹到哆来咪；★ 4 / 8 / 12 / 17——第一个四 Boss 的岛，路上三道门） |

---

## 3. 产品概念（按 idea-refine 收敛）

**方向**：歌架走路——顶上一句简谱，下面一台琴，按对就走到下一个数字。五个发散方向里（[game-design.md Part 1](research/music-island-2026-10-31/game-design.md)）它唯一同时满足"教看谱弹"、"四岁能做"、"引擎改动小"；"跟着亮弹"并进来当第一级提示，"听音找键"留第二阶段，"积木作曲"留给自由弹琴页第二阶段，"算式弹琴"明确不做（3 = 三块 与 3 = 咪 的语义冲突）。

**押的假设（要在试玩里验）**：
- [ ] A1 孩子接受"同一个 3 在这里是咪不是三块"——靠不画积木、说唱名不说数量、地图牌子画音符来隔开（M6）。
- [ ] A2 弱提示（灰色贴纸 + 墨字谱）足够她找到键——靠新音站的键自动亮、错一次就亮（M1–M3）。
- [ ] A3 回放是奖励——她会等着听完（M4）。
- [ ] A4 56 音的《哆来咪》分三次坐下能弹完（M7）。
- [ ] A5 横屏卡不会把她赶走（T2）。

**不做（第一阶段）**：节奏 / 时值、听辨、双手 / 和弦、两个八度、低音曲目（两只老虎结尾、生日快乐、新年好）、采样音色、原生音频、作曲、录音、麦克风 / MIDI、数学 × 音乐。

---

## 4. 玩法

### 4.1 一站怎么玩（宿主 `MusicPlay`）

1. **进站**：竖屏先出"把手机横过来"卡（Amber + 转动的手机图标 + 一行字 + 回地图），一转过来就是关卡页。卡由 `MusicPlay` **在同一棵树里**渲染（`width <= height` 时换成卡，琴和状态不卸载）；竖屏 = 暂停：进卡清掉所有计时器（先听、回放、轻推、示范手），转回来从当前这个音重新先听。离开 `MusicPlay`（回地图）时 `orientation.release()`：退出全屏、解除方向锁，地图是竖的。没有"就这样弹"的后门（评审 #5：375 宽只有 42 px 一键、谱条塞不下）。
2. **开站仪式**：谱条弹入（`usePop`，同云朵 C 仪式），这一句的数字从左依次出现（60 ms 一个），"现在"的那个放大 1.2、下面一道琥珀线；Amber 点头探身；`look` 音 0.45 s。Boss：★ 弹起（`STAR_POP_AT_MS`）、`boss-arrive`。
3. **先听**（`LISTEN_FIRST = 'phrase'`）：每句开始 0.5 s 后 Amber 把这句弹一遍（`LISTEN_STEP_MS` 500 一个音，键跟着亮、数字跟着跳，**琴音先响、150 ms 后 `say()` 唱名**，`interrupt: false`，不盖琴音——`SAY_SYLLABLE = 'listen'`）；孩子一按键就打断，按下的那个照常判定。求助的计时器从先听结束（或被打断）时起算（§4.3）。
4. **弹**：`pointerdown` 即响；键沉 3 px、略暗、♪ 灰色飘起。滑到别的键也响（钢琴就是这样），但只有按下那一下判定。**黑键照响、沉下去，但不判**：不晃、不计错、不亮答案、不打断先听（`BLACK_KEY_MISS = 'ignore'`）。两指同时按各响各的，**第一根手指判定**，其余只响。屏幕底边 `WRIST_STRIP` 12 px 内起始的触点不响不判（手腕压底边）。
5. **判定**：按的 = "现在"的 → 数字跳一下变灰（弹过），下一个变黑、琥珀线移过去；`cue: 'glow'` 的站按对时也说唱名；不是 → 键左右晃 2 px、数字歪一下、Amber 摇头，**错 1 次后要按的键亮**（`GLOW_AFTER_WRONG = 1`）。没有卡片、不说"错"、没有错误音（钢琴发出的那个音就是反馈）。
6. **一句弹完**：≥ 3 个音的句（`PLAYBACK_MIN_NOTES = 3`）320 ms 后回放这一句（按歌的拍子，一拍 `PLAYBACK_STEP_MS` 420；不是歌的练习站每音一拍；键跟着亮、数字依次跳，D-215）；一两个音的句不回放（n1 的每个音不必听三遍，评审 #15），直接下一句滑入、先听；谱条下的句点变琥珀。回放期间她一按白键，回放就停，这一下算下一句的第一个音（D-202，原来是"照响、不判定"）；一句刚弹完的 0.32 秒里多碰到的错键只响，回放照旧；黑键和滑过去的手指只响。
7. **整首弹完**：纸屑 + 回放整首，Boss 回放后 `fanfare`、普通站 `success`；过关卡从谱条位置滑下（"面包歌弹好了！听，这是你弹的"）：[再听一遍] 由 `MusicPlay` 自画，[再弹一次] 与 [下一站 ▶]（呼吸）来自 `host.actions`（`PlayActionParts` 只有 `again` 与 next）。卡片右缘让开灯泡 / 菜单（SE 上两个次按钮改圆图标钮），标题可折两行、不省略。键仍能按。谱条上数字依次跳的动画是 `MusicPlay` 自己的事，不加 `CheerMove`。
8. **离开 / 重开**：标了 `resume: true` 的站（n12、n15、n16、n17，§5）句子进度存档（§9.3）；其余离开重来。完成过的站打开停在过关态、键随便弹；"再弹一次"从第一句起、清掉续弹记录，歌不洗牌。

### 4.2 旋钮（难度在旋钮里，琴不变）

| 旋钮 | 取值 | 作用 |
|---|---|---|
| `range` | 3–8 | 这站的歌用到 1 到几（8 = 高音 1̇）。只决定歌，不决定键盘 |
| `cue` | `'glow'` / `'digit'` | 要按的键自己亮（引入新音的站），还是只看谱（错后 / 求助才亮） |
| `phrases` | 句子数组 | 一句 1–8 个音 |
| `tune` | 曲名 id | 有名字的站：谱条角上、过关句、作品册写曲名 |

### 4.3 求助阶梯（三级，同 D-076）

| 级 | 触发 | 做什么 | 说（zh / en） |
|---|---|---|---|
| 0 | `cue: 'glow'` 的站自动；其他站错 1 次后（黑键不算） | 要按的键琥珀色 + 深色粗描边，键面呼吸（D-214） | — |
| 1 | 灯泡第 1 次 / 先听结束后 `NUDGE_AFTER_MS` 8 s 没动（n1 除外） | 键亮 + 谱条上"现在"的数字沿一条淡线落到键上再回去 | "按 咪" / "Press mi" |
| 2 | 灯泡第 2 次 / n1 先听结束后 `DEMO_AFTER_MS` 5 s 没动（n1 不轻推，直接示范）/ 其他站轻推后再 5 s | 示范手落到键上按一下（琴响）、缩回、等孩子 | "像这样" / "Like this" |
| 3 | 灯泡第 3 次 | Amber 把这句慢慢弹一遍（600 ms 一个音），回到孩子停的地方 | "听我弹一遍" / "Listen" |

点谱条上任何一个数字：响它的音、跳一下、说唱名（重听，不算求助）。

一条时间轴：开站 → 先听（0.5 s + 0.5 s × 音数，可打断）→ 计时器从这里起算 → n1：5 s 示范手；其他站：8 s 轻推 → 再 5 s 示范手；任何触摸都重置；竖屏卡清零。

### 4.4 说什么、写什么（细表 §8）

- 唱名 `SYLLABLES`：zh 哆 来 咪 发 唆 拉 西 高音哆；en do re mi fa so la ti high do。永远不念"一二三"。
- 自动语音沿用 `AUTO_SPEECH`（全关）；新增 `SAY_SYLLABLE: 'never' | 'help' | 'listen' | 'always'` 默认 **`'listen'`**：先听时每个音亮键的同时说唱名（琴音先响、150 ms 后 `say()`，`interrupt: false`）；`cue: 'glow'` 的站孩子按对也说；`digit` 站只在求助 / 点谱条说。唱名是三重编码（数字 + 唱名 + 键亮）里唯一的语音通道，和 `speech-policy.ts` 留着 `countNumbers: true` 一个道理：报数就是那一课，这里唱名就是那一课。
- 键上：灰色小数字（`KEY_LABEL = 'jianpu'`）。

---

## 5. 关卡表（`ch7`，17 站，默认；简谱数字，1̇ = 高音 1）

| # | id | 站名 zh / en | range | cue | 句子 | 音数 | 新东西 |
|---|---|---|---|---|---|---|---|
| 1 | ch7-n1 | 哆 来 咪 / Do re mi | 3 | glow | `[1] [2] [3] [1] [3] [2]` | 6 | 一个音：先听、键亮、再按 |
| 2 | ch7-n2 | 两个音 / Two notes | 3 | glow | `[1 2] [2 3] [3 2] [1 3] [3 1]` | 10 | 从左往右两个一句 |
| 3 | ch7-n3 | 三个音 / Three notes | 3 | glow | `[3 2 1] [1 2 3] [2 3 2] [3 2 1]` | 12 | 三个一句 |
| 4 ★ | ch7-n4 | 面包歌 / Hot Cross Buns | 3 | digit | `[3 2 1] [3 2 1] [1 1 1 1 2 2 2 2] [3 2 1]` | 17 | 第一首歌、键不再自己亮、整首回放 |
| 5 | ch7-n5 | 发 唆 / Fa so | 5 | glow | `[4] [5] [4 5] [5 4] [3 4 5]` | 9 | 4 和 5 |
| 6 | ch7-n6 | 上楼梯 / Up the stairs | 5 | digit | `[1 2 3 4 5] [5 4 3 2 1]` | 10 | 音阶 = 数数的声音 |
| 7 | ch7-n7 | 跳一跳 / Skips | 5 | digit | `[1 3 5] [5 3 1] [1 3] [3 5] [5 1] [1 5]` | 14 | 隔着跳 |
| 8 ★ | ch7-n8 | 玛丽的小羊 / Mary Had a Little Lamb | 5 | digit | `[3 2 1 2 3 3 3] [2 2 2 3 5 5] [3 2 1 2 3 3 3 3] [2 2 3 2 1]` | 26 | 第二首、七个一句 |
| 9 | ch7-n9 | 哆来咪 · 开头 / Do-Re-Mi, the start | 4 | digit | `[1 2 3 1 3 1 3] [2 3 4 4 3 2 4]` | 14 | 哆来咪前两句 |
| 10 | ch7-n10 | 拉 / La | 6 | glow | `[6] [5 6] [6 5] [3 4 5 3 5 3 5] [4 5 6 6 5 4 6]` | 19 | 6，哆来咪三、四句 |
| 11 | ch7-n11 | 粉刷匠 / The Painter | 5 | digit | `[5 3 5 3 5 3 1] [2 4 3 2 5] [5 3 5 3 5 3 1] [2 4 3 2 1]` | 24 | 第三首、跳进多 |
| 12 ★ | ch7-n12 | 小星星 / Twinkle, Twinkle | 6 | digit | `[1 1 5 5 6 6 5] [4 4 3 3 2 2 1] [5 5 4 4 3 3 2] [5 5 4 4 3 3 2] [1 1 5 5 6 6 5] [4 4 3 3 2 2 1]` | 42 | 整首六句（`BOSS_TUNE_LENGTH`）；`resume` |
| 13 | ch7-n13 | 西 / Ti | 7 | glow | `[7] [6 7] [7 6] [5 6 7] [6 2 3 4 5 6 7]` | 15 | 7，哆来咪第六句 |
| 14 | ch7-n14 | 大楼梯 / The big stairs | 8 | glow | `[1 2 3 4 5 6 7 1̇] [1̇ 7 6 5 4 3 2 1] [7 3 4 5 6 7 1̇]` | 23 | 高音 1̇（第一次见"头顶一点"，所以键亮）、八个一句、哆来咪第七句 |
| 15 | ch7-n15 | 哆来咪 · 上半 / Do-Re-Mi, part 1 | 6 | digit | 哆来咪 1–4 句 | 28 | 四句连起来；`resume` |
| 16 | ch7-n16 | 哆来咪 · 下半 / Do-Re-Mi, part 2 | 8 | digit | `[5 1 2 3 4 5 6] [6 2 3 4 5 6 7] [7 3 4 5 6 7 1̇] [1̇ 7 6 4 7 5 1̇]` | 28 | 后四句、全部八键、5 → 1 的大跳；`resume` |
| 17 ★ | ch7-n17 | 哆来咪 / Do-Re-Mi | 8 | digit | 八句 | 56 | 整首；`resume` |

- 四个 ★ 落在 4 / 8 / 12 / 17（数字岛是 4 / 8 / 17 三个；音乐岛是第一个四 Boss 的岛，路上三道门，`bossesOf` 自动给，`MapScreen.test` 的门用例要加这一岛）；每个 ★ 一个 twist：第一首歌 + 键不亮 / 七个一句 / 六句整首 / 八键全用 56 音可分次。音数由 `phrases.flat().length` 得出，`catalog.test` 不手抄。
- 《哆来咪》每句从它命名的音开始（Doe = 1 … Tea = 7，back to Do = 1̇），用到 C4–C5 八个白键、没有黑键和低音，每句 7 个音级进为主，中英都唱——它就是简谱课本身。
- 曲目都在 C 大调、不出黑键、不出低音。两只老虎结尾 "1 5̣ 1" 要低音，放第二阶段（§6.4）。候补：欢乐颂 A 段、London Bridge、Jingle Bells 副歌、小蜜蜂（教学法 §6 曲目表）。
- **版权**：《Do-Re-Mi》Rodgers & Hammerstein 1959，旋律仍在版权期（美国至 2054 年，澳洲到 2049 年）。这个游戏每次推 main 就上 Vercel（公开 URL，`noindex`），所以是**公开的非商业分发**，不是家庭自用：Ted 接受这个风险，或换成候补《欢乐颂》A 段（公有领域、全级进、双语都熟，30 音）；商业发布前必须授权或换曲（PRD v0.10 §5）。站名不引歌词（n9 改为"哆来咪 · 开头"）。面包歌、玛丽、小星星（Ah! vous dirai-je）、粉刷匠（波兰民歌）是公有领域旋律。

---

## 6. 界面

### 6.1 横屏关卡页（667 × 331 为准，概念稿 §1）

```
┌──────────────────────────────────────────────────────────────────┐
│ [Amber]   ┌─ 面包歌 ──────── ★ ┐              (💡)  (☰)          │ 顶栏 90 (≥360 高时 96)
│           │  3  2  1   ·  ·  · │  ← 谱条：纸色条、墨色数字        │
│           └────────────────────┘    "现在"放大 1.2 + 琥珀线       │
│              ● ○ ○ ○  ← 句点                                      │
├──────────────────────────────────────────────────────────────────┤
│ ▓▓▓▓▓▓▓▓▓▓▓▓▓▓ 琴盖 22 + 红毡 4 ▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓ │
│ │   ■   ■   │   │   ■   ■   ■   │   │   8 白键，黑键在 1-2 2-3 4-5 5-6 6-7 之间
│ │ 1 │ 2 │ 3 │ 4 │ 5 │ 6 │ 7 │ 1̇│  ← 灰色小贴纸                  │ 键 ≈ 79 × 215
└──────────────────────────────────────────────────────────────────┘
```

- `MUSIC_CHROME`（`chrome.ts` 新常量，和 `SANDBOX_CHROME` 并列）：顶栏 90 / 96，无侧栏；琴占满剩余，安全区（刘海 62 / 62、底条 21）从琴的左右 / 下扣。
- 键宽（8 白键，`(w − 插边 − 20 − 14) / 8`）：SE 667 → 79；16 Pro 874 − 124 → 90；Android 640 → 76；Pixel 7 780 → 93。键高：331 → 215、370 → 227、304 → 188。都 ≥ 60 × 180（四岁手指）。键底 `WRIST_STRIP` 12 px 死区（16 Pro 的 21 px 底条本来就在）。
- 谱条最多放 8 个数字（26 px 字 + 14 px 间距 ≈ 320 px），一句 ≤ 8 个音是内容规则（`validate`）。曲名 11.5 px 灰字在谱条左上角；Boss 的 ★ 在右上角。
- 按钮：灯泡（求助）与菜单两个 42 px 圆钮在右上；回地图、再弹一次、家长区在菜单里（同其他岛）。过关卡滑下盖住谱条，右缘停在灯泡左边 10 px；SE（667）上 [再听一遍] [再弹一次] 是两个 42 px 圆图标钮，只有 [下一站 ▶] 是药丸；标题 18 px 可折两行、不省略（"Mary Had a Little Lamb!" 两行）。

### 6.2 琴的外观（琴键解剖，概念稿 §2）

- 琴盖深棕 `#2A211D` 渐变、红毡 `#B63724` 4 px、白键象牙渐变 `#FFFEFA → #F6F2E8`、键缝 2 px、底边 6 px 的"厚度" `#D9D2C2`、底角 5 px 圆；黑键 58 % 宽、61 % 高，`#3B332E → #1A1513` 渐变 + 5 px 落影 + 左侧 1 px 高光。
- 键上的字：13 px 灰 `#B2AA9A` 数字贴纸，1̇ 头顶一点；`KEY_LABEL = 'both'` 时下面加 10 px 唱名；`'none'` 什么都没有。
- 状态：**要按的键** 琥珀色键面（`#FFC95C`）呼吸 1.1 s + 4 px 深琥珀描边（`#BF7800`，不呼吸；D-214）、贴纸变琥珀深色；**按下** 沉 3 px、略暗、底边 3 px；**按错** 左右晃 2 px 0.28 s。黑键按下沉 3 px。
- 不上彩色：伙伴色只用在地图站点、作品册的小塔和纸屑上。

### 6.3 动效与声音（按 game-feel 的分级）

| 事件 | 级 | 视觉 | 声音 |
|---|---|---|---|
| 按键 | 小 | 键沉 3 px、♪ 灰色飘起 0.55 s | 钢琴音本身（无叠加） |
| 按对 | 小 | 数字跳 7 px 0.3 s、变灰；下一个变黑 + 琥珀线 | — |
| 按错 | 小 | 键晃、数字歪 7°、Amber 摇头 0.5 s、目标键亮 | 钢琴音本身（不响 `adjust`，钢琴不骂人） |
| 一句完 | 中 | 回放：键依次亮、数字依次跳；句点变琥珀 | 这句按歌的拍子回放，一拍 420 ms（D-215） |
| 整首完 | 大 | 纸屑、过关卡滑下、下一站呼吸 | 整首回放，Boss 后 `fanfare`、普通 `success` |
| 开站 | 中 | 谱条弹入、数字依次出现、Amber 探身 | `look`；Boss `boss-arrive` + ★ 弹起 |
| 先听 | 中 | 键依次亮、数字依次跳 | 500 ms / 音，按键即停 |

减少动效（`useReducedMotion`）：不呼吸不跳，亮键的键面和描边都是实色；回放仍有。

### 6.4 键盘的扩容路线（Ted 的追问）

| 阶段 | 键盘 | 为什么 |
|---|---|---|
| 第一阶段 | C4–C5 固定，8 白 + 5 黑，整宽 | 17 站没有一首歌出这个范围；每键 ≥ 76 px |
| 第二阶段 | 两个八度（G3–G5 或 C3–C5）做成**窗口**：一次显示一个八度多一点，整八度切换（两个小箭头）或"镜头跟着歌走"（`KEYBOARD_WINDOW = 'follow'`） | 两只老虎结尾 5̣、生日快乐、新年好要低音；15 个白键塞进 667 px 只有 42 px / 键 |
| 不做 | 88 键 | 手机上 8 px 一键；没有儿歌需要；真钢琴 app 也靠捏合缩放 |

工程上第一天就按这个做：键用绝对音编号（MIDI 60–72，或 `{ degree, octave }`），`range` 是 prop，谱条支持上下点（5̣ 5 5̇），`music-core` 音高表覆盖 G3–G5。扩容 = 数据 + 一个窗口组件，不重写判定、不升存档。

### 6.5 竖屏卡、地图、收尾页、作品册、自由弹琴

- 竖屏卡：天色底，Amber、转动的手机图标（2.4 s 循环，减少动效时静止 + 箭头）、"把手机横过来 / 横着弹琴"、左上回地图；在 `MusicPlay` / `PianoScreen` 内部渲染，不卸载琴。Android：卡上的第一次触摸里 `requestFullscreen` + `lock('landscape')`，失败静默；离开页面 `release()`。
- 地图 `MAP_LOOKS.ch7`：地面淡紫 `#E6DDF6` / 深 `#C3B6E6`；牌子图 `'note'`；装饰 `'stage'`（音符、小鼓、谱架）；路 `'keys'`（白黑交替小木板）；地标 `'piano'`（小舞台帷幕 + 三角钢琴）。站点标签 `MAP_MUSIC_LABEL = 'intro'`：引入新音的站写那个音（1 2 3 ★ 5 ♪ ♪ ★ ♪ 6 ♪ ★ 7 1̇ ♪ ♪ ★）。位置：造型岛后、合体岛前，旁岛。
- 收尾页：**不画数字角色**（`IslandDoneScreen` 每站一个 `Buddy` 是数字岛的事；`ISLAND_CROWD = 'keys'`）：一台迷你琴，八个键按哆来咪的顺序依次亮起 + 飘起的 ♪，Amber 在旁；展示 ★17 的作品。`labelOf` 的 `melody` 分支 → `{ label: 引入的音或 '♪', number: range }`，`number` 只给地图站点上色。
- 作品册 / 作品：一站的"作品"= 这首歌用到的音去重后站成**一排单块**（≤ 8 列 × 1 行，`hueFor(d)`，1̇ 用 1 的色），上面叠一层 `MelodyPicture` 画数字和高音点（照 `PictureSign` 叠在作品上的做法）；140 px 的作品册卡片 → 15 px 一格（8 行小塔只有 8 px 一格还带脸，评审 #6）。
- 自由弹琴 `/piano`：同一台琴、无任务、无谱；入口在地图沙盒 ▶ 旁（`PIANO_ENTRY = 'map'`）。**Phase 25-0 先做它**，让琴先到孩子手里。

---

## 7. 陪玩指南（play guide）

### 7.1 给家长的一页（进家长区"帮助"，可跳过）

- 怎么坐：手机横放桌上或家长手里，孩子用**一根食指**按，不教指法、不纠正用哪根手指。
- 怎么说：念唱名（哆 来 咪）不念"一二三"；孩子按对了说"对，这是咪"，按错了什么都不用说——琴会亮给她看。夸过程（"你自己找到了"），不夸聪明。
- 多久：一站 2–3 分钟，一次 10–15 分钟；过关卡出现就是自然的停点，不要"再来一站"。
- 回放时跟着唱词（面包歌 / Mary / 一闪一闪亮晶晶 / Doe, a deer），四岁靠歌词认歌。
- 她乱按、滑奏、按黑键都正常，琴照响；歌进行中按到别的键只是不前进。
- 第一次要先在家长区确认声音：静音键、音量；横屏卡出现时把手机横过来。

### 7.2 游戏里的引导（不靠识字）

| 时刻 | 引导 |
|---|---|
| 第一次进岛 | 竖屏卡（图标说清"横过来"）；横屏后 n1 的键自动亮、Amber 先弹、5 秒没动示范手按一下 |
| 新音引入站（n1 n2 n3 n5 n10 n13） | `cue: 'glow'`：要按的键自动亮，孩子只要按亮的 |
| 其他站 | 只看谱；错 1 次键就亮；8 秒没动谱条上的数字落到键上 |
| 一句 / 整首弹完 | 回放 = 奖励，也是示范（她听见自己弹的）|
| 求助 | 灯泡三级（§4.3），永远可以按 |
| Boss | ★ 弹起 + 登场音；过关 `fanfare` + 纸屑 + 回放整首 |

### 7.3 儿童实测观察表（Phase 25b 交付，`docs/review-assets/p25-observation.md`）

记录：每站用时、求助次数与级别、错键数、是否等回放、是否跟唱、主动重玩次数、说出的唱名、横屏卡的反应、放弃点。对照 §1 的 M1–M7。

---

## 8. 文案（zh / en，`content/copy.ts` 新 key）

| key | zh | en |
|---|---|---|
| `chapter.ch7.title` | 音乐岛 | Music Island |
| `tune.hotcrossbuns` | 面包歌 | Hot Cross Buns |
| `tune.mary` | 玛丽的小羊 | Mary Had a Little Lamb |
| `tune.painter` | 粉刷匠 | The Painter |
| `tune.twinkle` | 小星星 | Twinkle, Twinkle |
| `tune.doremi` | 哆来咪 | Do-Re-Mi |
| `stop.ch7.n1` … | 哆 来 咪 / 两个音 / 三个音 / 发 唆 / 上楼梯 / 跳一跳 / 哆来咪 · 开头 / 拉 / 西 / 大楼梯 / 哆来咪 · 上半 / 哆来咪 · 下半 | Do re mi / Two notes / Three notes / Fa so / Up the stairs / Skips / Do-Re-Mi, the start / La / Ti / The big stairs / Do-Re-Mi, part 1 / part 2 |
| `syllable.1` … `syllable.8` | 哆 来 咪 发 唆 拉 西 高音哆 | do re mi fa so la ti high do |
| `prompt.melody.glow` | 按亮的键 | Press the glowing key |
| `prompt.melody.digit` | 看谱，按同一个数字 | Press the number on the score |
| `hint.melody.press` | 按 {syllable} | Press {syllable} |
| `hint.melody.like` | 像这样 | Like this |
| `hint.melody.listen` | 听我弹一遍 | Listen |
| `feedback.melody.phrase` | 这一句好了，听 | That line's done. Listen |
| `feedback.melody.pass` | {tune}弹好了！ | You played {tune}! |
| `feedback.melody.pass.sub` | 听，这是你弹的 | Listen: you played this |
| `feedback.melody.resume` | 接着上次弹 | Carry on from last time |
| `turn.title` / `turn.sub` | 把手机横过来 / 横着弹琴 | Turn your phone / to play the piano |
| `button.listenAgain` / `button.playAgain` | 再听一遍 / 再弹一次 | Hear it again / Play again |
| `map.piano` | 弹琴 | Piano |
| `credit.salamander`（只在 `'samples'` 时，家长区） | 钢琴采样：Salamander Grand Piano，CC-BY 3.0 | Piano samples: Salamander Grand Piano, CC-BY 3.0 |

规则：一 key 一句、两种语言同义（AC-17）；曲名不进 `{name}` 占位，每首一个 key（同 Shape Island 的 `picture.<id>` 做法）。

---

## 9. 数据与工程（建议；实现会话可调整，但要记进决策日志）

### 9.1 模块

| 模块 | 新 / 改 | 内容 |
|---|---|---|
| `src/music-core/` | 新（纯 TS） | `pitch.ts`（简谱 `{ degree 1–7, octave }` ↔ MIDI ↔ Hz，第一期只用 C4–C5 但表覆盖 G3–G5）、`melody.ts`（跟弹状态机：`MelodyState { phrase, note, wrong, help }`，`press(state, key) → { state, event: 'hit' \| 'miss' \| 'phrase-done' \| 'done' }`、`resume(state, phrasesDone)`）、`voice.ts`（`renderNote(f0, sampleRate, voice) → Float32Array`，配方来自音色调研）。加进 `lint:purity` 的目录列表与 95% 四项覆盖门禁；`CAPABILITY-MAP.md` 加一行 |
| `src/audio-i18n/piano.ts` | 新 | 钢琴播放器：**用 `sfx` 的同一个 `AudioContext`**（`Sfx` 加 `context()`，`AudioLike` 补 `createBuffer / createBufferSource / sampleRate`）；缓冲**懒算**：按下的键先算、其余 `requestIdleCallback` / `setTimeout` 补齐；`strike(key, gain)` 先看 `state === 'running'`，不是就 `resume().then(start)`；复音、`AudioBufferSourceNode`；native 静音；假 context 可测，断言"没有第二个 `new AudioContext`" |
| `src/screens/sound.ts` | 改 | 解锁事件加 `pointerdown / touchstart`，一次叫醒 sfx 和钢琴；`visibilitychange` / `pageshow` 后 resume；进岛先响一声 |
| `src/blocks-ui/Keyboard.tsx` | 新 | props `{ range, glow, pressed, label, onDown(key), onUp(key) }`；一个 `Gesture.Manual` 盖整排，x → 键（白键按 8 分区，黑键按其矩形优先）；黑键可按（响）；底部 `WRIST_STRIP` 12 px 内起始的触点忽略；按下 / 亮 / 晃的动效用 shared value；备胎 `Keyboard.web.tsx` |
| `src/blocks-ui/ScoreLine.tsx` | 新 | 谱条：数字状态（弹过 / 现在 / 未到）、琥珀线、曲名、★、句点；跳 / 歪的动效 |
| `src/blocks-ui/chrome.ts` | 改 | `MUSIC_CHROME`；`devices.ts` 横屏用例已有 |
| `src/screens/MusicPlay.tsx` | 新 | 宿主（照 `SignHost` 契约：`finished / boss / onSolved(work) / onReplay / actions / exit` + `phrasesDone / onPhraseDone`）；状态 `useState` 在这里；竖屏时在同一棵树里渲染 `TurnCard` 并暂停计时；先听（含唱名）、回放、过关卡（自画 [再听一遍]）、求助、示范手、Amber；判定：第一根手指、黑键忽略 |
| `src/screens/melody-hints.ts` | 新 | 常量（§11）与文案选择，不进 `hints.ts` |
| `src/screens/TurnCard.tsx` + `src/web-shell/orientation.ts` | 新 | 方向判定（`width > height`）、Android 触摸里 `requestFullscreen` + `lock('landscape')`、失败回卡；`release()`（`exitFullscreen` + `unlock`）在页面卸载时调 |
| `src/screens/LevelScreen.tsx` | 改 | `puzzle.melody !== undefined` → `MusicPlay`（同 `sign` 的分派）；host 读 `state.melody.get(nodeId)` 给 `phrasesDone`、`onPhraseDone` 派 reducer 动作；"再弹一次"走 `newVariant` 式的重挂（`melodyReplays` 计数进 `key`，`replay` 不换 ref） |
| `src/app/piano.tsx` + `screens/PianoScreen.tsx` | 新 | 自由弹琴（Phase 25-0），`tools/serve-dist.mjs` + `vercel.json` 加路由，typed routes 重生成 |

### 9.2 内容

- `schema.ts`：`QuestionSpec` 加 `{ kind: 'melody'; range: 3–8; cue: 'glow' | 'digit'; phrases: ReadonlyArray<ReadonlyArray<Jianpu>>; tune?: TuneId }`，`Jianpu = 1 … 8`；`Puzzle.melody?: { range; cue; phrases; tune }`。
- `generate.ts`：`question = { kind: 'quantity', target: 材料块数 }`（平凡问题，同 `sign`），材料 = 用到的音去重后**一排单块**（每音一块、`hueFor(数字)`，1̇ 用 1 的色），全部预置在台上；`fitBench`：列 = 去重音数、行 = 1；`WorkPicture` 叠 `MelodyPicture`。
- `validate.ts`：每句 1–8 个音、每音 1 ≤ d ≤ range ≤ 8、句数 ≥ 1、Boss 句数 ≥ 4、`resume` 只给句数 ≥ 4 的站、`puzzle.melody` 与 spec 一致、材料与音集一致。`challenge.ts numberOf`：`case 'melody': return 0`（否则弹过 8 个键骰子上限跳到 8；`nextChallenge` 本来只抽数 / 形 / 和）。`fingerprint.test describePuzzle` 要哈希 `puzzle.melody`（材料只由音集决定，n6 和 n7 材料相同、句子不同）。
- `catalog/chapter-7.ts`：§5 的 17 站；`catalog.test`：每句 ≤ 8、range 内、每个 ★ 的 twist 断言（★4 cue digit 且是第一个 tune、★17 range 8 且 8 句）；`fingerprint.test` 新指纹。
- `index.ts`：`CONTENT_VERSION = 13`、`CONTENT_CHANGES[13] = []`、`CHAPTERS` 改成插入式（`insertAfter(base, 'ch5', CHAPTER_7)`，和 `SHAPE_ISLAND_POSITION` 组合）、`MUSIC_ISLAND_POSITION`、`SIDE_ISLANDS` 加 ch7。解锁：`openerOf` 跳过旁岛，所以 **ch7-n1 由 `ch1-n12`（数字岛 Boss，那个 17）开**，ch2-n1 仍由 ch1-n12 开；`'append'` 时 ch7 在比一比岛后，opener 变成 ch6-n10。`unlock.test` 三条断言。`MapScreen.labelOf` 分支（§6.5）；`map-looks.ts` 新 glyph / decor / trail / landmark 种类与 ch7 一行；`IslandDoneScreen` `ISLAND_CROWD` + 展示站；`copy.ts` §8。造型岛收尾页的"下一岛"变成音乐岛（D-213 起是合体岛、音乐岛两个去处）、音乐岛的变成合体岛（孩子多半早打完了，说一句即可）。
- 先用 v12 代码冻结三份种子 `archive-v12-phase23d-*.json`（命名按做出该版本的 Phase，v12 是 23d 做的；全通、数字岛一半、造型岛一半），升级测试 v12 → v13：全通存档 `current` 落到 ch7-n1（`firstOpen`，`UPGRADE_CURRENT = 'first-open'`），完成记录全保留；`upgrade.test` 加 `beforeV13()` 过滤（v11 → v12 组的 `mapOrder().every(...)` 与 `album.size === 56` 会因多了 ch7 变假）。

### 9.3 存档与进度

- 完成：最后一句弹完 → `host.onSolved(work)`（作品 = 演唱者小塔），`completedNodeIds` 照旧；`schemaVersion` 不动。
- 续弹（`NodeSpec.resume: true` 的四站）：`ProgressState.melody?: ReadonlyMap<NodeId, number>`（已弹完的句数，1 ≤ k < 句数；D-047 的可选顶层字段做法）；`codec.ts` 序列化 / 解码放在 `sandbox` 之后（旧版本读不到就忽略）；`sanitize.ts`：未知站 id、越界值、非 `resume` 站的记录全丢；`migrate.ts` 两条分支（`changed === null` 重置 `nodes` 时也重置 `melody`；退役站的记录丢）；reducer 新动作 `phraseDone(nodeId, k)`，`complete` 与 `replay`（再弹一次）里清掉；`LevelScreen` host 给 `phrasesDone / onPhraseDone`；测试：codec 往返、store、reliability、upgrade "v12 存档没有这个字段 → 空表"。

### 9.4 测试

- `music-core`：状态机的样例 + fast-check（任意按键序列不会跳句、`done` 只在最后一句最后一个音后出现）；`renderNote` 数值验音高（零交叉 / 自相关）、峰值 ≤ 0.9、衰减单调。
- `piano.test.ts`：假 context 记 `createBufferSource / start / stop`、13 个缓冲、复音。
- `Keyboard.test.web.tsx`：jsdom pointer 事件 → `onDown` 键号；黑键矩形优先；`glow` 的样式。
- `MusicPlay.test.web.tsx` + `.sound.test.web.tsx`（mock `./sound` 与 `./piano`）：先听可打断、hit / miss、错 1 次亮键、句回放、整首回放 + `fanfare`、续弹、竖屏卡。
- `MapScreen.test.web.tsx` "Phase 25"：ch7 外观、标签、旁岛解锁、三道门；`map-looks.test` 对比度。
- **会打红的现有测试**（写死五岛顺序或总数，Phase 25a 的 brief 带着）：`catalog.test.ts:28`、`map-looks.test.ts:38,42,100`、`MapScreen.test.web.tsx:261`、`upgrade.test.ts:946-947`、`IslandDoneScreen.test.web.tsx`（造型岛完成后的下一岛）、`layout.test.ts:282,298`（`kind !== 'sign'` 过滤加 `'melody'`）、`challenge.test`（音乐岛全通，上限不变）、`unlock.test`。
- `layout.test`：`melody` 站的工作台"只存不玩"，排除 ≥ 32 px 断言。
- Playwright：667 × 331、874 × 370、640 × 304 三视口 + 375 × 812 竖屏卡；CDP 触摸两指与滑奏；拦 `AudioContext` 数 `start` 次数；截图 `docs/review-assets/p25-*.jpg`。
- 只有真机能答：延迟、音色、静音键、横屏下 Safari 的栏、Android lock。

### 9.5 门禁（每个 Phase 退出前全绿）

`pnpm lint`、`pnpm typecheck`、`pnpm test:gate`（含 `music-core` 95%）、`pnpm lint:purity`（目录列表已加 `src/music-core`）、`pnpm build:web`；Playwright 走查截图齐；`tasks/todo.md` 本 Phase 勾完；决策日志 D-142 起逐条；README "当前实现"更新。

---

## 10. 实施切分、门禁与自动执行

### 10.1 Phase 25-0 琴先到手（≈ 1.5 天，不升内容版本、不动存档）

- 三个 spike（各 ≤ 半天，可并行）：① RNW + RNGH Manual 手势的两指与滑奏（备胎 `Keyboard.web.tsx`）；② Ted 在手机上听 [piano-timbre-lab.html](mockups/piano-timbre-lab.html)（状态行打印 `baseLatency / outputLatency` 与解锁时刻）；③ Android 全屏 + lock、iOS Safari 横屏栏实测。注意概念稿里响的是 `toy` 配方，不是推荐的 `grand`。
- 做：`music-core/pitch + voices`、`audio-i18n/piano.ts`（共用 context、懒算）、`sound.ts` 解锁改动、`Keyboard`（含 `WRIST_STRIP`）、`MUSIC_CHROME`、`TurnCard` + `orientation.ts`（含 `release()`）、`/piano` 自由弹琴页 + 地图入口。
- 退出门禁：§9.5 全绿；Playwright 三视口截图 + 两指 / 滑奏 + 断言只有一个 `AudioContext`；**Ted 真机**：延迟、音色、静音键、横屏卡、手腕压底边（T1、T2）→ 定 `PIANO_VOICE`。真机结论可以晚于 25a 开工，但 25b 之前要有。

### 10.2 Phase 25a 曲子引擎 + 内容 v13 + 岛（≈ 3–4 天）

- 先冻结 v12 种子。做：`music-core/melody`、`kind: 'melody'` 全链（schema / generate / validate / bench / challenge / fingerprint）、`chapter-7.ts` 17 站、`ScoreLine`、`MusicPlay` + `melody-hints`（先听 + 唱名、回放、过关卡、求助三级与时间轴、示范手、Amber、竖屏暂停）、续弹（§9.3 全清单）、地图外观 / 标签 / 旁岛 / 三道门 / 收尾页 `'keys'` / 作品册一排、文案、升级测试、§9.4 列出的会打红的测试。
- 退出门禁：§9.5 全绿（≥ 1567 + 新增用例）；Playwright 走查 n1 / ★4 / n10 / ★17（含续弹、竖屏卡往返）；决策 D-142+ 记完；`tasks/todo.md` Phase 25a 勾完。

### 10.3 Phase 25b 打磨与实测准备（≈ 1 天）

- Boss 登场、纸屑与回放的节奏、Amber 的点头 / 探身 / 摇头、减少动效分支、家长区开关（`KEY_LABEL`、琴音量；`'samples'` 时的署名行）、观察表、README / todo / 决策日志收尾。
- 退出门禁：§9.5 全绿；Ted 看一遍走查截图；儿童实测（M1–M7）。

### 10.4 后续（不在本轮）：Phase 26

节奏 / 时值（按住 = 长音）、两个八度窗口 + 低音曲目（两只老虎、生日快乐、新年好）、采样音色、听辨站（先听再亮）、`/piano` 作曲（把数字拖上谱）、原生音频（react-native-audio-api）。

### 10.5 自动执行的约定（Ted 不在电脑前时）

- 每个 Phase 一份 brief（`tasks/brief-phase-25-0.md` 起），由一个后台开发 agent（opus、high effort）执行；它不做 git 操作、不加依赖、不动 `src/core`、不升 `schemaVersion`。
- 做完交回：门禁输出、改动文件清单、它自己定的默认值、没做的和不确定的；主会话**独立**重跑门禁 + Playwright 走查 + 一轮冷读代码评审，过了才派下一个 Phase。
- 停下来等 Ted 的条件：同一门禁连红两次、需要新依赖、需要动存档格式、真机问题。
- git：Ted 的规矩是不碰。多个 Phase 连做没有存档点，Ted 二选一（§11 #24）：授权在本地分支 `music-island` 提交（不推送）当存档点，或全部留在工作树。

---

## 11. 需要 Ted 拍板（每项一个常量或一行；没说就按默认）

| # | 常量 / 决定 | 选项 | 默认 | 实现取值（25b 时代码里的值） |
|---|---|---|---|---|
| 1 | `PIANO_VOICE` / `PIANO_VELOCITY` | `'toy'` / `'grand'` / `'epiano'` / `'samples'`（在试听页上听）；力度 0.2–1 | **grand / 0.75**（Ted 听了可改） | `PIANO_VOICE = 'grand'`、`PIANO_VELOCITY = 0.75`（`music-core/voices.ts`）；`PIANO_LEVEL` 0.6、`PIANO_PEAK` 0.85、软限幅总线 `PIANO_LIMITER = 'soft-clip'`（`audio-i18n/piano.ts`）；家长区音量 `PIANO_GAIN` 1（0.5 / 0.75 / 1，`amber-blocks/piano-gain`） |
| 2 | `KEY_LABEL` | `'jianpu'` 灰色小数字 / `'both'` 加唱名 / `'none'` | **jianpu** | `KEY_LABEL = 'jianpu'`（`blocks-ui/Keyboard.tsx`）；家长区可改，存 `amber-blocks/piano-labels`（25b） |
| 3 | `BLACK_KEYS` / `BLACK_KEY_MISS` | `'sounding'` 画且响 / `'inert'` / `'hidden'`；响时 `'ignore'` 不判 / `'miss'` 算错 | **sounding / ignore**（Ted：贴近真琴；评审 #3） | `BLACK_KEYS = 'sounding'`、`BLACK_KEY_MISS = 'ignore'` |
| 4 | `MUSIC_PORTRAIT` | 只有 `'turn-card'`（`'narrow-keys'` 删：375 宽 42 px 一键） | **turn-card** | 没有常量：只有竖屏卡（`TurnCard`） |
| 5 | `LISTEN_FIRST` | `'phrase'` 每句先听 / `'stop'` 只开站听一次 / `'off'` | **phrase** | `LISTEN_FIRST = 'phrase'` |
| 6 | `GLOW_AFTER_WRONG` | 1 / 2 / 关 | **1** | `GLOW_AFTER_WRONG = 1` |
| 7 | `NodeSpec.resume` | 逐站标记：n12、n15、n16、n17 / 也给 n8 n11 / 不存 | **n12 n15 n16 n17** | n12 n15 n16 n17（`catalog/chapter-7.ts`） |
| 8 | `BOSS_TUNE_LENGTH` | ★12 小星星 `'full'` 42 音 / `'half'` 14 音 | **full** | `BOSS_TUNE_LENGTH = 'full'` |
| 9 | `SAY_SYLLABLE` | `'listen'` 先听与新音站说 / `'help'` / `'always'` / `'never'` | **listen**（评审 #1） | `SAY_SYLLABLE = 'listen'`；家长区可改为 `'help'`，存 `amber-blocks/piano-syllables`（25b；存着的 `'always'` / `'never'` 亮最近的药丸，D-173）；`SYLLABLE_DELAY_MS` 150；英文语音单独说唱名时用 `SPOKEN_SYLLABLES_EN`（doe ray me fah so la tea high doe），求助第 1 级说 "Press mi"（D-170）；`WARM_SPEECH = true`，在第一次 `touchend / click / keydown` 里（D-170） |
| 10 | `MAP_MUSIC_LABEL` | `'intro'` 新音 / `'note'` 全 ♪ | **intro** | `MAP_MUSIC_LABEL = 'intro'`；另加 `MAP_MUSIC_COLOUR = 'intro'`（D-162） |
| 11 | `MUSIC_ISLAND_POSITION` | `'after-ch5'` 第三岛 / `'append'` 最后 | **after-ch5**（旁岛，数字岛通关即开） | `MUSIC_ISLAND_POSITION = 'after-ch5'` |
| 12 | `PIANO_ENTRY` | 自由弹琴入口 `'map'` / `'island-page'` / `'none'` | **map** | `PIANO_ENTRY = 'map'`（浮在沙盒钮上方，D-145） |
| 13 | `MULTI_TOUCH` / `GLISSANDO` | 第一根手指判定、其余只响；滑奏只响 / `'off'` | **如是** | **与默认不同**：`MULTI_TOUCH = 'every-press'`（`'first-of-chord'` + `CHORD_MS` 60 已实现）、`GLISSANDO = 'sound-only'`（D-158） |
| 14 | `LISTEN_STEP_MS` / `PLAYBACK_STEP_MS` | 500 / 420 | 如是 | 500 / 420（回放的 420 是一拍，粉刷匠 300，`tune-beats.ts`，D-215）；另 `LISTEN_LEAD_MS` 500、开站 `OPEN_LISTEN_LEAD_MS` 900、`SCHEDULE_AHEAD_MS` 150（音频时钟排程，D-167） |
| 15 | `NUDGE_AFTER_MS` / `DEMO_AFTER_MS` / `PLAYBACK_MIN_NOTES` | 8000 / 5000（n1 直接示范，其他站轻推后再 5 s；都从先听结束起算）/ 3 | 如是 | 8000 / 5000 / 3 |
| 16 | 岛名 | 音乐岛 / 钢琴岛 | **音乐岛 / Music Island** | 音乐岛 / Music Island |
| 17 | ★4 曲目与中文名 | Hot Cross Buns "面包歌" / 换小蜜蜂（1–5，13 音）| **面包歌** | 面包歌 / Hot Cross Buns |
| 17b | 《哆来咪》版权 | 接受公开非商业部署的风险 / 换欢乐颂 A 段 | **接受**（Ted 确认） | 接受（《哆来咪》在题库里） |
| 18 | 17 站的句子与顺序 | §5（n7 = 14 音、n14 `glow`） | 如表 | 如表（内容版本 13） |
| 19 | `KEYBOARD_RANGE` | 第一阶段 `'C4-C5'`；第二阶段窗口 `'G3-G5'` + `KEYBOARD_WINDOW` | **C4-C5** | `KEYBOARD_RANGE` = C4–C5（`music-core/pitch.ts`，音高表 G3–G5） |
| 20 | 地图外观 `MAP_LOOKS.ch7` | §6.5 | 如是 | 如是（`map-looks.ts`） |
| 21 | 作品 | 一排单块 + 叠数字（去重）/ 去重小塔（格 < 12 不画脸）/ 逐音阶梯 | **一排**（评审 #6） | 一排单块 + `MelodyPicture` |
| 21b | `ISLAND_CROWD` | ch7 收尾页 `'keys'` 迷你琴亮起 / `'buddies'` 数字角色 | **keys**（评审 #7） | `ISLAND_CROWD = { ch7: 'keys' }` |
| 21c | `WRIST_STRIP` | 12 px 底边死区 / 0 | **12**（真机看） | `WRIST_STRIP = 12` |
| 22 | Phase 25-0 的 `/piano` 单独先发布给孩子摸几天 | 是 / 否 | **是** | 代码里入口已在；发布（推 main）是 Ted 的事，未做 |
| 23 | 真机验证时点 | 25-0 后立刻 / 25b 前 | **25b 前** | 还没做（本轮只到 25b） |
| 24 | 自动执行时的 git | 本地分支 `music-island` 提交（不推送）/ 不提交 | **不提交**（Ted 没说就不碰） | 不提交，全部在工作树 |

---

## 12. 边界、风险与不做

- 边界：`src/core` 一字不动；`schemaVersion` 不动；不加依赖；不自动语音；每个待定取舍一个带注释的命名常量；旧岛材料不改；native 仍静音。
- 风险：真机音频（第一个音丢、静音键、打断后不恢复）→ 共用 context + `pointerdown` 解锁 + 懒算 + 进岛先响一声 + Ted 真机；web 多指 → spike ① 先于 UI；方向 → 状态在 `MusicPlay`、卡在树内、暂停计时、离岛 `release()`；音色接受度 → `PIANO_VOICE` 一字切换；《哆来咪》版权 → 公开非商业部署，Ted 接受或换欢乐颂，商业发布前授权；56 音的耐心 → 续弹 + 分句 + 三次坐下（A4）；手腕压底边 → `WRIST_STRIP`。
- 不做：§3 的清单；骰子不出旋律题；沙盒不加谱；不做排行榜 / 计时 / 失败态（PRD v0.10 §5）。
