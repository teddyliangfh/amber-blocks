# Brief · Phase 25a 音乐岛：曲子引擎 + 内容 v13 + 岛（给开发 agent）

> 来源：PRD [docs/music-island-prd.md](../docs/music-island-prd.md) v0.2 §10.2；前置 Phase 25-0（琴、播放器、键盘、横屏壳、`/piano`）已完成并经冷读代码评审修正——先读 `tasks/todo.md` 的 "Phase 25-0" 一节（含"评审修正""与 PRD 的出入"）和 [code-review-25-0.md](../docs/research/music-island-2026-10-31/code-review-25-0.md)，接口以那里落地的为准：`Keyboard` 有 `glow`（要按的键）和 `lit`（外部点亮，先听 / 回放用）两个 prop；`strike()` 走 `screens/sound.ts`；同键再按会掐掉上一个音（`SAME_KEY_RESTRIKE = 'choke'`）；钢琴有一条总线限幅，回放整首不会削波。本 Phase 做 **题型 `melody`、`ch7` 17 站、谱条、`MusicPlay` 宿主、续弹、地图 / 收尾页 / 作品册、文案、升级**。

## 你的角色与目标

你是 Amber Blocks 的开发 agent。本 Phase 做完后：地图上第三个岛"音乐岛"（旁岛，数字岛 Boss `ch1-n12` 完成即开），17 站按 PRD §5 的表出题；每站横屏一条谱 + 25-0 的琴；先听（含唱名）→ 弹 → 一句回放 → 整首回放 + 过关卡；求助三级；黑键响但不判；四个 `resume` 站句子进度存档；旧存档升到 v13 时记录全保留、`current` 落到 ch7-n1。

## 开工前必读（按顺序）

1. PRD §0、§1、§4（全部）、§5、§6（全部）、§7.2、§8、§9（全部）、§10.2、§11、§12。
2. 评审稿 [prd-review.md](../docs/research/music-island-2026-10-31/prd-review.md) **全文**——#1 #2 #3 #5 #6 #7 #8 #9 #10 #11 #12–#16 #19 #20 都在本 Phase 落地，里面写了每一处会打红的测试和 `path:line`。
3. 玩法稿 [game-design.md](../docs/research/music-island-2026-10-31/game-design.md) §2.4–§2.7（含顶部勘误）、教学法 [pedagogy-music.md](../docs/research/music-island-2026-10-31/pedagogy-music.md) §6–§8、技术 [tech-feasibility.md](../docs/research/music-island-2026-10-31/tech-feasibility.md) §5–§6。
4. 概念稿 [music-island-piano.html](../docs/mockups/music-island-piano.html)：谱条、过关卡、先听 / 回放 / 求助的节奏（JS 里的 `listenFirst / phraseDone / playback / help / demoHand`）。
5. 代码——比一比岛是你的样板：`src/content/schema.ts`（`sign` 分支、`Puzzle.sign`）、`src/content/sign.ts`（`signMaterial`：预置材料的做法）、`src/content/generate.ts`、`validate.ts`、`bench.ts`、`challenge.ts`（`numberOf` 穷尽 switch）、`catalog/chapter-6.ts`、`catalog/index.ts`（`CHAPTERS` 三元、`SIDE_ISLANDS`、`CONTENT_CHANGES`、`RETIRED_STOPS`）、`fingerprint.test.ts`（`describePuzzle`）、`src/screens/SignPlay.tsx`（宿主契约、状态、求助、示范手、过关两拍）、`sign-hints.ts`（常量风格）、`LevelScreen.tsx`（`puzzle.sign` 分派处、`PlayHost / PlayActionParts`、`newVariant` 重挂）、`src/progress/`（`schema.ts`、`codec.ts` 的 `album / sandbox` 可选字段、`sanitize.ts`、`migrate.ts` 的 `firstOpen / UPGRADE_CURRENT / changed === null`、`reducer.ts`、`unlock.ts openerOf`、`__fixtures__` 与 `upgrade.test.ts` 的 `beforeV11()` 式过滤）、`src/screens/MapScreen.tsx`（`labelOf` 穷尽 switch）、`map-looks.ts`（每岛一行 + `bossesOf`）、`IslandDoneScreen.tsx`（`Buddy` 欢呼、展示站）、`AlbumScreen.tsx` + `blocks-ui/WorkPicture.tsx`（`PictureSign` 叠层的做法）、`BossOpening.tsx`、`Cloud.tsx`（`usePop` 开站仪式）、`AmberGuide.tsx`、`DemoHand.tsx`、`audio-i18n/speak.ts` + `screens/voice.ts`（`say()`）、`speech-policy.ts`、`content/copy.ts`。
6. `tasks/todo.md` Phase 23d 与 25-0 两节（种子存档流程 22-3 / 23d 的做法、走查方法）。

## 硬约束

- **不执行任何 git 操作**；不加依赖；`src/core` 一字不动；`schemaVersion` 不动；`lint:purity` 零命中；不加自动语音（`SAY_SYLLABLE = 'listen'` 是本岛的规则，不改 `AUTO_SPEECH`）；每个待定取舍一个带注释的命名常量（PRD §11 的名字）；旧岛材料一字不改。
- 五道门禁全绿：`pnpm lint`、`pnpm typecheck`、`pnpm test:gate`、`pnpm lint:purity`、`pnpm build:web`。
- **先冻结 v12 种子再改题库**：用现在的（v12）代码生成 `src/progress/__fixtures__/archive-v12-phase23d-{all,ch1-half,ch5-half}.json`（照 23d 的做法：临时 jest 测试写到 scratchpad 再拷进去，之后删除临时测试）。
- Playwright 走查路径与 25-0 相同；截图 `docs/review-assets/p25a-*.jpg`。

## 任务（按顺序，各自跑完门禁再下一步）

### 25a-1 `src/music-core/melody.ts`

- `MelodySpec { range; cue; phrases; tune?; resume? }`、`MelodyState { phrase; note; wrong; help; listened }`、`press(spec, state, key) → { state; event: 'hit' | 'miss' | 'phrase-done' | 'done' | 'ignored' }`（黑键 / 底边死区 → `'ignored'`；回放 / 先听中不判由宿主决定，core 只判）、`resume(spec, phrasesDone)`、`notesOf(spec)`、`degreesUsed(spec)`（去重排序）。fast-check：任意按键序列不会跳句、`done` 只在最后一句最后一个音后出现、`wrong` 在 hit 后归零。

### 25a-2 内容 v13

- `schema.ts` 加 `kind: 'melody'`（`range: 3–8; cue: 'glow' | 'digit'; phrases; tune?: TuneId; resume?: true`）、`Jianpu = 1 … 8`、`Puzzle.melody`；`melodyMaterial()`（仿 `signMaterial`）：用到的音去重后**一排单块**，`hueFor(d)`，1̇ 用 1 的色，全部预置在台上；`generate.ts` 平凡 `quantity` 问题 + 材料；`fitBench` 列 = 去重音数、行 = 1；`validate.ts` 规则（PRD §9.2）；`challenge.ts numberOf` → 0；`fingerprint.test describePuzzle` 哈希 `melody`。
- `catalog/chapter-7.ts`：PRD §5 的 17 站原样（n7 14 音、n14 `glow`、n9 "哆来咪 · 开头"、n12 n15 n16 n17 `resume: true`）；`tune` id：`hotcrossbuns / mary / painter / twinkle / doremi`。`catalog.test`：每句 ≤ 8、range 内、音数由 `flat().length` 得出、四个 ★ 各自的 twist 断言、`resume` 只在句数 ≥ 4 的站。
- `index.ts`：`CONTENT_VERSION = 13`、`CONTENT_CHANGES[13] = []`、`CHAPTERS` 改成插入式（`MUSIC_ISLAND_POSITION: 'after-ch5' | 'append' = 'after-ch5'`，与 `SHAPE_ISLAND_POSITION` 组合）、`SIDE_ISLANDS` 加 ch7。`unlock.test`：`openerOf('ch7-n1') === 'ch1-n12'`、`openerOf('ch7-n2') === 'ch7-n1'`、`openerOf('ch2-n1') === 'ch1-n12'` 不变。
- 文案 `copy.ts`：PRD §8 全部 key（`chapter.ch7.title`、`tune.*`、`stop.ch7.*`、`syllable.1–8`、`prompt.melody.*`、`hint.melody.*`、`feedback.melody.*`、`button.listenAgain`）。
- 升级：`upgrade.test` 加 v12 → v13 组（全通 → `current` = ch7-n1、完成记录全保留、`melody` 字段为空表）与 `beforeV13()` 过滤；评审 #10 列出的七处会打红的测试逐一改；指纹表更新。

### 25a-3 续弹字段（PRD §9.3 的全清单）

- `ProgressState.melody?: ReadonlyMap<NodeId, number>`；`codec.ts` 放在 `sandbox` 之后；`sanitize.ts`（未知站 / 越界 / 非 `resume` 站丢）；`migrate.ts` 两条分支；reducer `phraseDone(nodeId, k)`，`complete` 与 `replay` 清；store / reliability / codec 往返测试。

### 25a-4 `blocks-ui/ScoreLine.tsx` + `screens/MusicPlay.tsx` + `melody-hints.ts`

- 谱条：PRD §6.1–§6.2（纸色条、墨色数字 26 px、弹过灰 / 现在黑 + 琥珀线 + 放大 1.2 / 未到淡、曲名、★、句点；1̇ 头顶一点；跳 / 歪动效；点数字 = 响 + 跳 + 唱名）。
- 宿主：照 `SignHost` 契约 + `phrasesDone / onPhraseDone`；状态 `useState` 在 `MusicPlay`；`width <= height` 时在同一棵树里渲染 `TurnCard`（25-0 的组件）并清计时器，转回来从当前音重新先听；卸载时 `orientation.release()`。流程照 PRD §4.1 的 8 条：开站仪式（`look` / Boss `boss-arrive` + ★）、先听（`LISTEN_STEP_MS` 500，琴音先响、150 ms 后 `say()` 唱名 `interrupt: false`，按键打断）、判定（第一根手指；黑键 / 死区 `ignored`；错 1 次亮键）、句回放（`PLAYBACK_MIN_NOTES = 3`，`PLAYBACK_STEP_MS` 420）、整首回放 + 纸屑 + `fanfare` / `success`、过关卡（自画 [再听一遍]，`host.actions` 给再弹一次 / 下一站；SE 上次按钮圆图标；标题可折两行）、求助三级与时间轴（计时器从先听结束起算；n1 5 s 示范手不轻推；其他站 8 s 轻推 → 5 s 示范手）、续弹（`resume` 站打开接着上一句，卡片 "接着上次弹"）。
- `LevelScreen.tsx`：`puzzle.melody` 分派；host 读 `state.melody`、派 `phraseDone`；"再弹一次"用 `melodyReplays` 计数进 `key` 重挂并清续弹。
- 测试：`MusicPlay.test.web.tsx`（mock `./sound` / `./piano` / `./voice`）覆盖 PRD §9.4 的清单；`ScoreLine.test.web.tsx`；`LevelScreen` 分派一例。

### 25a-5 地图、收尾页、作品册

- `map-looks.ts`：新 glyph `'note'`、decor `'stage'`、trail `'keys'`、landmark `'piano'` + ch7 一行（地面 `#E6DDF6` / `#C3B6E6`）；对比度测试同其他岛；`MapScreen`：`labelOf` 的 `melody` 分支 `{ label: 引入的音或 '♪', number: range }`（`MAP_MUSIC_LABEL = 'intro'`）、三道门（`bossesOf` 自动）、Phase 25 用例。
- `IslandDoneScreen`：`ISLAND_CROWD: 'buddies' | 'keys'`，ch7 = 迷你琴八键按哆来咪顺序亮起 + ♪，展示 ★17 作品；造型岛"下一岛"文案改成音乐岛。
- 作品册：`MelodyPicture` 叠在一排单块上画数字与高音点（照 `PictureSign`）；`AlbumScreen` 岛标题不画 `Buddy`。

### 25a-5b 音效与钢琴叠加

- 评审修正后钢琴走一条软削波总线（≤ 0.95），音效 `sfx` 不走它（峰值 0.22）：整首回放最后一个琴音与 `fanfare` / `success` 叠加可能过满幅。做法二选一并记决策：回放结束后 `SOLVE_AFTER` 再响音效（先例 `sfx.ts` 的 drop → success 错开），或把 `sfx` 也接进总线。Playwright 拦 `AudioContext` 看叠加时刻的源数量即可，听感留真机。

### 25a-6 门禁、走查、文档

- 五道门禁；Playwright 667 × 331 / 874 × 370 / 640 × 304：n1 开站 + 先听、★4 过关卡、n10 亮键、★17 续弹（竖屏卡往返、离开再进接着弹）；375 × 812 竖屏卡；两指 / 黑键不判；`p25a-01` 起。
- `tasks/todo.md` "Phase 25a"（含"需要 Ted 决定""与 PRD 的出入""只能真机确认""已知遗留"）；决策日志接着 25-0 的编号；README "当前实现"（站数 56 → 73、岛顺序）；`spec/SPEC-content.md` / `SPEC-progress.md` 加 `melody` 与续弹字段一段。

## 不做

- 采样音色、两个八度、节奏、听辨站、`/piano` 作曲、原生音频、`CheerMove` 新动作、骰子出旋律题、家长区新开关（25b）。

## 默认值（PRD §11）

`SAY_SYLLABLE = 'listen'`、`BLACK_KEY_MISS = 'ignore'`、`GLOW_AFTER_WRONG = 1`、`LISTEN_FIRST = 'phrase'`、`PLAYBACK_MIN_NOTES = 3`、`LISTEN_STEP_MS = 500`、`PLAYBACK_STEP_MS = 420`、`NUDGE_AFTER_MS = 8000`、`DEMO_AFTER_MS = 5000`、`BOSS_TUNE_LENGTH = 'full'`、`MAP_MUSIC_LABEL = 'intro'`、`MUSIC_ISLAND_POSITION = 'after-ch5'`、`ISLAND_CROWD`（ch7 `'keys'`）、`resume` 站 n12 n15 n16 n17。

## 交回时写清楚

门禁输出与测试数（≥ 25-0 的数 + 新增）、改动文件清单、种子存档三份的路径、升级测试的组、你自己定的默认值、与 PRD 的出入、没做的、只能真机确认的。
