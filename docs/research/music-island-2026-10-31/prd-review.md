# 《音乐岛 PRD》评审（2026-11-01，只读）

评审对象：`docs/music-island-prd.md` v0.1。方法：逐条核对五份调研（市场 / 教学法 / 技术 / 玩法 / 音色）、可试玩稿 `docs/mockups/music-island-piano.html` 和 `src/`；把 17 站每句的音数重新数了一遍；用现有的 `openerOf` / `firstOpen`（`src/progress/unlock.ts`、`migrate.ts`）推演"ch7 放在 ch5 之后、两者都是旁岛"的解锁与升级；把 §9 列的每个改动点对到实际的 switch / 测试 / 常量。五首曲子的简谱按公开的 C 大调字母谱逐音对照（Do-Re-Mi 八句、Hot Cross Buns、Mary、Twinkle、粉刷匠），**全部正确**，与教学法报告 §6 曲目表一致；网页抓取只拿到图片谱或超时，所以这一条没有可贴的原文链接。`piano-timbre.md` **不是**半截稿：它写到 §7 验证记录（2026-11-01 headless Chromium），是 PRD §2.4 没跟上它。没有改仓库里任何文件。

严重度：**阻塞** = 按 PRD 写出来的站 / 测试不成立或孩子会学错；**重要** = 两个工程师会做出不同的东西、或 PRD 依赖的代码事实不对；**建议** = 数字 / 措辞。

---

## 阻塞

### 1. `SAY_SYLLABLE = 'help'` 把"三重编码"砍成两重，而 A1 的隔离靠的正是那一重
- **位置**：§4.4 L157-158（唱名只在求助 1 级和点谱条时说）、§11 #9 L404；对照 §2.1 L68"数字 + 唱名语音 + 键亮，口中永远不念一二三"、§3 A1 L112、§1 M6 L54。
- **证据**：教学法 §0 #5（L15）与 §3（L68 缓解 1、L70 缓解 3）把唱名语音当三条线索之一、§9（L171）把"不念唱名"列为反模式；市场 §5 #1（L135）同样是"数字 + 键亮 + 角色指"三重冗余。按默认值，正常游玩（n1：先听 → 键亮 → 按对）孩子从头到尾听不到一个"咪"——屏幕上是 3、键上是 3、声音是 E4，唯一的语音通道只在她按灯泡时打开。M6"能说出哆来咪发唆拉西里至少三个"没有输入源；A1 的缓解（"说唱名不说数量"）默认关着。仓库先例：`speech-policy.ts:7-20` 把自动语音几乎全关，却留着 `countNumbers: true`，因为报数就是那一课；这里唱名就是那一课。试玩稿里 `tVoice` 默认也是关的（L177、`S.tts: false` L270），所以还没有人听过带唱名的流程。
- **修改**：`SAY_SYLLABLE: 'never' | 'help' | 'listen' | 'always'`，默认 **`'listen'`**：Amber 先听时每个音亮键的同时说唱名；`cue: 'glow'` 的六站（n1 n2 n3 n5 n10 n13）孩子按对也说；`digit` 站只在求助 / 点谱条说。实现口径写进 §4.4："琴音先响，唱名用 `say()`（Web Speech，`screens/voice.ts:10`）`interrupt: false` 跟在 150 ms 后，不盖琴音"。M6 加前提"默认 `'listen'`"。

### 2. `MELODY_RESUME` 的"≥ 4 句"把 17 站里的 14 站都变成存档站，和"短站离开重来"直接矛盾；"LevelScreen 改一处"也不成立
- **位置**：§4.1 #8 L133（"≥ 4 句的站句子进度存档……短站离开重来"）、§9.3 L342、§11 #7 L402、§9.1 L327（"`LevelScreen.tsx` 改一处"）。
- **证据**：按 §5 的表数句子：n1 6、n2 5、n3 4、n4 4、n5 5、n7 6、n8 4、n10 5、n11 4、n12 6、n13 5、n15 4、n16 4、n17 8 → **14 站 ≥ 4 句**；只有 n6（2）、n9（2）、n14（3）是"短站"。n1 的 6 句各 1 个音、总共 6 个音，会被存半截；n14 的 23 个音、八个一句的站反而不存。这条规则本来是为 A4（56 音，L115）和 ★12（42 音）写的。另外一旦有续弹，LevelScreen 不止"改一处"：要把 `state.melody.get(nodeId)` 读进 host、`onPhraseDone` 派一个新的 reducer 动作、`complete`（`reducer.ts:76-92`）与"再弹一次"时清掉；`replay`（`reducer.ts:94-98`）不换 ref，`MusicPlay` 不会像 `SignPlay` 那样靠 `key` 重挂（`LevelScreen.tsx:1088-1095` 比一比用的是 `newVariant`）；`codec.ts:46-59` 的序列化字段表、`:214-246` 的 album / sandbox 解码式样、`sanitize.ts:102-114`（未知站 id、越界值）、`migrate.ts:114-117` 的 `changed === null` 分支（重置 `nodes` 时也要重置 `melody`）都要碰。
- **修改**：规则按音数或逐站标记，不按句数：`MELODY_RESUME_MIN_NOTES = 24`（n8 26、n11 24、n12 42、n15 / n16 28、n17 56 存；其余不存）或 `NodeSpec.resume?: true` 只给 n12 n15 n16 n17。§9.3 写成完整清单：`ProgressState.melody?: ReadonlyMap<NodeId, number>`（已弹完的句数，1 ≤ k < 句数）、codec 序列化 / 解码（放在 `sandbox` 之后）、sanitize、migrate 两条分支、reducer `phraseDone` + 在 `complete` / `replay` 里清、LevelScreen host 加 `phrasesDone / onPhraseDone` + 一个 `melodyReplays` 计数进 `key`；测试：codec 往返、store、reliability、upgrade"v12 存档没有这个字段 → 空表"。

---

## 重要

### 3. 黑键"算一次没按对" + `GLOW_AFTER_WRONG = 1`：digit 站擦到一个黑键就把答案亮出来，还打断先听
- **位置**：§2.5 L99 裁决、§4.1 #4 L129、#5 L130、§11 #3 L398（`BLACK_KEYS` 三个取值里没有"响但不判"）、§5 ★4 / ★8 的 twist"键不再自己亮"。
- **证据**：试玩稿 `pressBlack`（L347-351）→ `miss(null)`；`miss`（L352-358）`clearTimers()`（取消 Amber 的先听）+ `S.wrong += 1` → `glowOn`（L296）→ 目标键亮。黑键占键高 61 %、键宽 58 %，骑在 1-2、2-3、4-5、5-6、6-7 的缝上（L102、L301）——四岁的手指瞄着 2 的上半截落下去就是 C♯ / D♯。教学法 §0 #6（L16）/ §4（L81）："黑键显示但不发声（课内）"；技术 §2（L84）默认 `'hidden' | 'inert'`。后果：★4"只看谱"的 twist 在第一次擦到黑键时就没了，孩子学到的是"摸黑键 → 灯亮 → 按亮的"。
- **修改**：照 Ted 的意思黑键照响，但判定分开：新常量 `BLACK_KEY_MISS: 'ignore' | 'miss' = 'ignore'`——响、沉 3 px，不晃、不摇头、不计 `wrong`、不清计时器。§9.1 的"黑键按其矩形优先"保留（一指骑在黑白键之间算黑键，`'ignore'` 下无害）。进 §11。

### 4. 两个 AudioContext：钢琴播放器是新文件，解锁只叫醒 `sfx`；"加 pointerdown"修不好第一个音
- **位置**：§9.1 L319-320（`audio-i18n/piano.ts` 新；`sound.ts` 加 `pointerdown / touchstart`）、§2.3 L82、§12 L426。
- **证据**：`sfx.ts:217-235` 把 context 关在闭包里（`ctx`），对外只有 `play / unlock / setMuted / isMuted`；`createWebSfx`（`:293-300`）自己 `new Ctor()`；`sound.ts:19` 单例；`installSoundUnlock`（`sound.ts:51-55`）只调 `sfx.unlock()`。技术 §1 草图（L42）的 `createPianoPlayer(make, render)` 会再开一个 context，`pointerdown` 加进事件表也不会叫醒它——除非键盘自己在手势里调 `piano.unlock()`，PRD 没写。另外 §9.1"解锁时渲染 13 个缓冲"与音色 §0（L7）/ §6（L85）"按键时只算按下的那个键，其余后台补"相反：`grand` 13 键桌面 27–79 ms、手机估 3–5×（§7 L152），放在第一次触摸里算完就是第一个音晚 ~0.3 s。
- **修改**：一个 context：`Sfx` 加 `context(): AudioLike | null`（或把 `sfx` 传给 `createPianoPlayer(() => sfx.context())`），`AudioLike` 补 `createBuffer / createBufferSource`（已计划）；`installSoundUnlock` 叫醒一次管两边；`noteOn` 先看 `state === 'running'`，不是就 `resume().then(start)`；按键懒算 + `requestIdleCallback` 补齐。`piano.test` 断言"没有第二个 `new AudioContext`"。保留"进岛先响一声"。

### 5. 横屏卡：状态放哪、计时器怎么办、"就这样弹"是什么布局、Android 全屏怎么退——四件都没写
- **位置**：§4.1 #1 L126（"曲子状态在 music-core 里不丢"）、§6.5 L247、§9.1 L326、§11 #4 L399（`'narrow-keys'`）、§1 T2 L57。
- **证据**：`music-core` 是纯函数（§9.1 L318），状态只能住在渲染它的组件里；若 `LevelScreen` 在 `<TurnCard>` 与 `<MusicPlay>` 之间切换，琴的组件就卸载，句 / 音 / 错次 / 求助级和所有计时器一起没了（`SignPlay.tsx:100-105` 的状态就是 `useState`）。计时器：先听（0.5 s + 0.5 s/音）、回放、`NUDGE_AFTER_MS` 8 s、`DEMO_AFTER_MS` 5 s 在卡片底下照跑，示范手会去按一个看不见的键。"就这样弹"：试玩稿 P 卡的按钮没有任何 handler（L441）；竖屏 375 宽 → (375 − 20 − 14) / 8 = **42 px** 一键（技术 §3 L122 40–50；教学法 §2 L47 ≥ 56–60），8 位数的谱条 + Amber + 两个 42 px 钮也塞不进 375。Android：卡上的触摸里 `requestFullscreen` + `lock('landscape')`（技术 §3 L120），离开回地图时谁 `exitFullscreen` / `unlock` 没写——地图是竖屏页（`SPEC-web-shell` D-066"不锁"）。
- **修改**：(a) `MusicPlay` 自己持状态，`width <= height` 时在同一棵树里渲染 `<TurnCard>`，不卸载；(b) 竖屏 = `paused`：进卡清计时器，回来从当前音重新先听；(c) `'narrow-keys'` 要么写清布局（42 px 键、谱条两行各 4 个、家长区开关），要么删掉后门只留 `'turn-card'`；(d) `orientation.ts` 给 `release()`，`MusicPlay` 卸载时 `screen.orientation.unlock()` + `document.exitFullscreen()`；T2 加一条"回地图后地图是竖的"。

### 6. 作品 = 8 列 × 8 行的小塔，在作品册卡片上是 8 px 一格，还带脸
- **位置**：§6.5 L250（"`WorkPicture` 画得了"）、§9.2 L333（`fitBench` 列 = 去重音数、行 = 最大数字）、§11 #21 L416。
- **证据**：`AlbumScreen.tsx:33` `MIN_CARD = 140`、`:82` 图高 = 内宽 × 0.62 ≈ 80 px；`WorkPicture.tsx:24-25` `cell = max(4, min(40, ⌊(w − 8) / (cols + 0.8)⌋, ⌊(h − 8) / (rows + 0.8)⌋))` → 8 行在 80 px 里是 **8 px** 一格；`BlockBody` 不管格多小都画 `Face`（`Block.tsx:94-96`），地图那边才有 `unit >= 12` 的门槛（`MapScreen.tsx:101`）。比一比岛 10 高的塔已经是作品册最挤的一张，音乐岛这张 8 × 8 是格最多的。而且"演唱者小塔"本身和玩法报告 §0（L22）"音乐岛上不画积木、不画伙伴的脸"相反：一首歌的作品册卡片是一排带脸的数字积木塔。
- **修改**：材料改成**一排**：每个用到的音一块单块（`hueFor(d)`，1̇ 用 `hueFor(1)`），≤ 8 列 × 1 行，上面叠一个 `MelodyPicture` 画数字和高音点（照 `PictureSign` 叠在作品上的做法，`WorkPicture.tsx:45`）——140 px 卡片 → 15 px 一格；收尾页的 `showcaseGeometry` 两种都放得下。要保留小塔就给 `WorkPicture` 加"格 < 12 不画脸"。§11 #21 加选项 `'row'`。

### 7. 收尾页"角色欢呼照旧"= 17 个带脸的数字积木在音乐岛上欢呼；`labelOf` 的 number / 颜色没定
- **位置**：§6.5 L249、§9.2 L336（"`MapScreen.labelOf` 分支"）、§3 A1 L112。
- **证据**：`IslandDoneScreen.tsx:136,170` 每站画一个 `Buddy`（数字角色），颜色 `colorsFor(hueFor(labelOf(n).number))`、标签 `labelOf(n).label`；`labelOf`（`MapScreen.tsx:108-132`）是穷尽 switch，要加 `case 'melody'`，PRD 没说 number 是什么（试玩稿用 `PAL[min(7, range)]`，L450）。于是音乐岛的收尾页是 17 个写着 ♪ 的数字积木在跳——正是玩法 §0（L22）和 A1 要隔开的东西。`AlbumScreen.tsx:7` 的岛标题 `Buddy` 同理。
- **修改**：§6.5 写明 ch7 的收尾页不画 `Buddy`：欢呼 = 一台迷你琴八个键按哆来咪的顺序亮起（或 Amber + 飘起的 ♪）；`labelOf` 的 melody 分支 → `{ label: 引入的音或 '♪', number: range }`，只给地图站点上色；加常量 `ISLAND_CROWD: 'buddies' | 'keys'`（按岛）。进 §11。

### 8. `challenge.ts numberOf` 对 `melody` 要返回 0，否则弹过 ★14 后骰子的上限跳到 8
- **位置**：§9.2 L336（"`challenge.ts` 不出旋律题"）、§12 L427。
- **证据**：`challenge.ts:55-76` `numberOf` 是穷尽 switch，`challengeCap`（`:83-85`）取**所有已完成站**的最大值。最顺手的实现 `return spec.range` 会让一个只在琴上按过 8 个键、还没在任何数学站拼过 8 的孩子，在骰子里抽到"拼出 8 块"。技术 §5（L151）早写了"`numberOf` 返回 0"，PRD 漏了。
- **修改**：`case 'melody': return 0`；`challenge.test` 加一条"音乐岛全通，上限不变"；并说明 `nextChallenge` 本来就只从数 / 形 / 和里抽（`:167-171`），不会出旋律题。

### 9. 指纹测试看不见 `puzzle.melody`：改句子不升版本也会绿
- **位置**：§9.2 L335（"`fingerprint.test` 新指纹"）。
- **证据**：`fingerprint.test.ts:98-125` `describePuzzle` 只哈希它列出的字段，`sign` 是显式加的（`:123`）。旋律站的材料只由音集决定：n6 `[1 2 3 4 5][5 4 3 2 1]` 与 n7 `[1 3 5]…` 材料一样、句子不同——不哈希 `melody` 就是同一个指纹，这道专门抓"改内容不升版本"的门就形同虚设。
- **修改**：`describePuzzle` 加 `...(p.melody === undefined ? [] : [p.melody])`；§9.2 写上。

### 10. 第六个岛会打红的现有测试，§9.4 只列了两个
- **位置**：§9.4 L346-353、§10.2 L372（"≥ 1567 + 新增用例"）、§10.5 L387（后台 agent"同一门禁连红两次"就停）。
- **证据**：写死五岛顺序的：`catalog.test.ts:28`、`map-looks.test.ts:38,42,100`、`MapScreen.test.web.tsx:261`；`upgrade.test.ts:946-947`（v11 → v12 组：打完 ch6 后 `mapOrder().every(...)` 为真、`album.size` 56——地图上多了 ch7 就是假，先例是每个版本都把这类断言改成 `beforeV11()` 式的过滤，`:76-79`）；`IslandDoneScreen.test.web.tsx:111` 没事，但任何"造型岛完成"用例的下一岛变成音乐岛；`layout.test.ts:282,298` 的 `kind !== 'sign'` 过滤（PRD 写了这一条）。种子命名：仓库惯例是"做出这个版本的 Phase"（`archive-v11-phase23c-*`、`archive-v10-phase23b-*`，`upgrade.test.ts:60-67`），v12 是 23d 做的，所以是 `archive-v12-phase23d-*`，不是 `phase24`。
- **修改**：把这七处写进 §9.4，让 Phase 25a 的 brief 带着它们；种子改名；`upgrade.test` 加 `beforeV13()`。

### 11. 旁岛解锁：id 写错（ch1-n17 不是数字岛 Boss）；`'append'` 会让"数字岛通关即开"不成立
- **位置**：玩法 §2.3 L119（"ch7-n1 由 ch1-n17 开，合体岛仍由 ch1-n17 开"）；PRD §0 L31、§9.2 L336-337、§11 #11 L406。
- **证据**：数字岛最后一站是 **`ch1-n12`**（那个 17），`catalog.test.ts:32-33`、`unlock.test.ts:99`（`openerOf('ch5-n1') === 'ch1-n12'`）；`ch1-n17` 是 Phase 23a 插在中间的画图站。照 `openerOf`（`unlock.ts:28-37`）推演 CHAPTERS = ch1 ch5 **ch7** ch2 ch3 ch6、`SIDE_ISLANDS = {ch5, ch7}`：ch7-n1 ← 跳过 ch5-n8…n1 → **ch1-n12** ✓；ch2-n1 ← 跳过 ch7、ch5 → ch1-n12 ✓（合体岛照旧不等）；`firstOpen`（`migrate.ts:152-158`）对全通的 v12 存档 → ch7-n1 ✓，§9.2 这句成立。但 `MUSIC_ISLAND_POSITION = 'append'` 时 ch7 在 ch6 之后，opener 变成 ch6-n10（比一比 Boss），§0 的"数字岛通关即开"就是假的；而且 `CHAPTERS` 的三元（`index.ts:94-95`）要变成和 `SHAPE_ISLAND_POSITION` 的四种组合。顺带：ch5 的收尾页下一岛变成音乐岛，ch7 的下一岛是合体岛——孩子多半已经打完了（今天 ch5 → ch2 已是如此），说一句即可。
- **修改**：§9.2 写"ch7-n1 由 ch1-n12 开"；`unlock.test` 三条断言（ch7-n1 ← ch1-n12、ch7-n2 ← ch7-n1、ch2-n1 仍 ← ch1-n12）；§11 #11 注明"`'append'` = 比一比岛 Boss 开"；`CHAPTERS` 改成插入式（`insertAfter(base, 'ch5', CHAPTER_7)`）。

---

## 建议

### 12. n7 音数 15 → 14
- §5 L173：`[1 3 5] [5 3 1] [1 3] [3 5] [5 1] [1 5]` = 3 + 3 + 2 + 2 + 2 + 2 = **14**；试玩稿的表是 `flat().length` 算的（L459），显示 14。其余 16 站的总数（6 10 12 17 9 10 · 26 14 19 24 42 15 23 28 28 56）都对。改表；`catalog.test` 里音数不要手抄，由 `phrases.flat().length` 得出。

### 13. "四个 ★ 落在 4 / 8 / 12 / 17，和数字岛一样"不对：数字岛是 4 / 8 / 17 三个
- §5 L185、§2.5 L103。`catalog.test.ts:32-33`：ch1 的 Boss 是 `ch1-n4, ch1-n8, ch1-n12`，`ch1-n12` 排第 17。音乐岛会是第一个四 Boss 的岛 → 路上三道门（`bossesOf`，`map-looks.ts:116-120`：每个非岛尾 Boss 之后一道），可以，但要写出来，`MapScreen.test` Phase 24 的门用例要加这一岛。改措辞。

### 14. n14 引入高音 1̇ 却是 `digit`，地图 `'intro'` 标签又把它当新音站；n5 一站引入两个音
- §5 L180、§6.5 L248 标签表"… 7 **1̇** ♪ ♪ ★"、§7.2 L271（新音站 = n1 n2 n3 n5 n10 n13）、§2.1 L71"每站只加一个新动作"。1̇ 是第 8 个键、第一次出现"头顶一点"（市场 §4b L121：只作第 8 键，不教点），n14 第一句就是八个音、不亮键。改：n14 `cue: 'glow'`（这样 ★17 是唯一冷读 1̇ 的地方），或在它前面加一站"高音哆 `[1̇] [7 1̇] [1̇ 7]`"；n5 的 4 和 5 同站可以，但在 L71 注明例外。

### 15. 一个音一句的站：每个音听三遍
- §4.1 #3 L128、#6 L131；试玩稿 `listenFirst`（L392-396）和 `phraseDone`（L373-382）对 1 音句照跑：n1 = 6 ×（等 0.5 s → Amber 弹 → 孩子按 → 0.32 s → 回放同一个音 0.67 s → 下一句滑入）。教学法 §7 #5（L149）"每个正确音只亮一下；每句结束才回放"默认一句是好几个音。改：`PLAYBACK_MIN_NOTES = 3`（≥ 3 音的句才回放；整首回放照旧）；n1–n2 的"听"= 先听 + 唱名（#1）。

### 16. 第一站 5 s 示范手在 8 s 轻推之前，两个计时器又都和先听重叠
- §4.3 L149-150：1 级 `NUDGE_AFTER_MS` 8 s，2 级 `DEMO_AFTER_MS` 5 s（第一站）→ n1 上示范手（2 级）先于轻推（1 级），3 s 后再来一个 1 级，阶梯倒着走；与造型岛评审 #8 同款。先听本身占 0.5 + 0.5 × n s，计时器从开站起算就会撞上。改成一条时间轴写进 §4.3：计时器在先听结束（或被打断）时起算；第一站 5 s 示范手并取消轻推；其他站 8 s 轻推 → 再 5 s 示范手；`DEMO_AFTER_MS` 只给 n1（`SignPlay.tsx:50` `SIGN_DEMO_AFTER_MS` 同式）。

### 17. §2.4 还写着"进行中"，但音色报告已交付到 §7；§2.3 和 §11 #1 的 `PIANO_VOICE` 取值不一致
- §2.4 L87-89 vs `piano-timbre.md` L1-11、§6 L85-142、§7 L148-155（2026-11-01 headless 验证：`ks` 只留实验页、`PIANO_VELOCITY = 0.75`、按键懒算、Pianobook 许可禁止打包、**四个音色没人用耳朵听过**）。§2.3 L85 / 技术 §9 L257 是 `'synth' | 'samples'`，§11 #1 L396 是 `'toy' | 'grand' | 'epiano' | 'samples'`。试玩稿的琴是 `toy` 配方（L252-266），"琴真的会响"响的不是推荐的音色。改：§2.4 按音色报告 §0 / §6 重写（grand 默认、懒算、`PIANO_VELOCITY`、自切 3 文件 ≈ 90 KB、Pianobook 不能用、CC-BY 署名），删 §2.3 的旧联合，§10.1 spike ② = "Ted 在手机上听 `piano-timbre-lab.html` 四个音色"作为 #1 的门。

### 18. 版权："家庭自用"不成立——这个游戏已经公开部署；站名里还引用了歌词
- §5 L188、§12 L426。web 产物每次推 main 就上 Vercel（公开 URL，`vercel.json` 只加了 `noindex`），所以是**公开的非商业分发**，不是家庭自用；《Do-Re-Mi》美国到 2054，澳洲（这个家庭所在地）按最后在世作者 Rodgers 逝后 70 年到 2049。另外 `stop.ch7.n9`"哆，一只小鹿 / Doe, a deer"（§8 L293）直接引了歌词；家长"跟着唱词"（§7.1）是家长的事，无妨。采样路线：Salamander CC-BY 要在家长区署名一行（技术 §1 L60、音色 §4）。改：§12 风险写成"公开非商业部署，Ted 接受风险或换曲；候补欢乐颂 A 段（公有领域、全级进、双语都熟）"；n9 改名"哆来咪 · 前两句"；`PIANO_VOICE = 'samples'` 时家长区加 `ATTRIBUTION`。

### 19. 三处小矛盾：多指、`cheer 'sing'`、过关卡的第三个按钮
- §4.1 #4 L129"判定只看先落下的" vs §11 #13 L408 `'sound-only'`"响不判"：改成"第一根手指判定，同时落下的其余只响"。§10.3 L376 / 玩法 §2.7 L159 的 `cheer 'sing'`：`CheerMove`（`cheer.ts:9`）是 `Stage` / `PartnerView` 的动画联合（`juice.ts`），加一个动作 = 动 `Stage.tsx` + `cheer.test`；谱条数字依次跳是 `MusicPlay` 自己的事，不要叫它 cheer。§4.1 #7 L132 三个按钮 vs `PlayActionParts`（`LevelScreen.tsx:101-110`：只有 `again` 和 host 的 next）：写明 [再听一遍] 由 `MusicPlay` 自画，`host.actions` 给另两个。

### 20. 尺寸：16 Pro 键宽 91 实为 ≈ 90、Pixel 94 实为 93；过关卡盖住灯泡；英文曲名在 SE 上必省略
- §6.1 L210：按试玩稿的式子 `(w − il − ir − 20 − 14) / 8`（L317）：874 − 124 − 34 = 716 / 8 = 89.5；780 − 34 = 746 / 8 = 93.25；SE 79、Android 76、键高 215 / 227 / 188 都对。`.pass`（L111）`left / right: 66px`：SE 上卡片横跨 x 66–601，灯泡在 ≈ 563–605、菜单 615–657（42 px + 10 间距 + 10 内边距，L52、L79）→ 过关态灯泡被盖住一半。三个药丸（"Hear it again / Play again / Next ▶" ≈ 130 + 110 + 75 + 间距 40 + 勾 38 ≈ 395 px，共 535）→ 标题"Mary Had a Little Lamb!"（18 px 粗体 ≈ 230 px）必省略号，L212 自己承认了——给孩子看的过关句不该省略。改：卡片 `right` 让开按钮列（或过关时隐藏灯泡 / 菜单）；标题只放曲名，"弹好了！"放副标题；数字改 90 / 93。

### 21. 手腕压底边：琴键一直贴到屏幕底边，整排一个手势
- 教学法 §2 L47"不在屏幕底边放其它按钮（学前儿童手腕压底边）"；§6.1 键高 = 屏高 − 顶栏 − 26，直到底边；§9.1 一个 `Gesture.Manual` 盖整排。手掌 / 手腕搭在下缘 = 多出来的触点 = 多响的音，#3 不改还是一次"没按对"。改：落在底部 `WRIST_STRIP = 12` px 内起始的触点不判不响，或键底留 12 px（16 Pro 的 21 px 底条已经等于这个）；列进 25-0 的真机项。

### 22. §11 漏掉的决定（本评审新增，各一行）
- `BLACK_KEY_MISS`（#3）；`SAY_SYLLABLE` 加 `'listen'` 并改默认（#1）；`MELODY_RESUME_MIN_NOTES` 或逐站 `resume`（#2）；`ISLAND_CROWD` / ch7 收尾页不画 `Buddy`（#7）；#21 作品加 `'row'`（#6）；`MUSIC_PORTRAIT` 的 `'narrow-keys'` 定布局或删（#5）；一个共享 `AudioContext`（#4，工程默认，记 D-14x 即可）；`PLAYBACK_MIN_NOTES`（#15）；求助计时轴（#16）；`labelOf` 给 ♪ 站的颜色（#7）；n14 的 `cue`（#14）；版权口径（#18）。#18"17 站的句子与顺序——如表"要带上订正后的 n7。"从 D-142 起"没错：`discussion-and-decisions.md` 最后一行是 D-141（L366）。

---

## v0.2 之前必须改的（五行）

1. 唱名语音默认要在先听和新音站响（`SAY_SYLLABLE = 'listen'`）——否则三重编码只剩两重、M6 没有来源、A1 的隔离默认关着。
2. 续弹规则改按音数或逐站标记（"≥ 4 句"命中 14 站，连 n1 都存），并把存档字段、reducer、LevelScreen 接线、测试清单写全——不是"改一处"。
3. 黑键响但不判不亮；横屏卡在 `MusicPlay` 内部渲染、竖屏暂停计时、离岛退全屏；"就这样弹"要么定布局要么删。
4. 工程事实订正：一个共享 `AudioContext` 一起解锁、懒算缓冲；`challenge.numberOf` 返回 0；指纹哈希 `melody`；补上七处会打红的测试与 `phase23d` 种子命名；opener 是 `ch1-n12` 不是 ch1-n17。
5. 内容与表述：n7 = 14 音；数字岛 Boss 是 4 / 8 / 17；n14 改 `glow`；§2.4 按已完成的音色报告重写；版权按"公开非商业部署"重述、n9 站名去掉歌词；收尾页与作品册不画带脸的数字积木。
