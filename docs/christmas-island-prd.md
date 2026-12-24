# Amber Blocks：圣诞岛 PRD（挂彩灯，找规律）

版本：v1.2（按做完的样子改过：实际做法、最终接线；v1.1 按工程评审改了第 5、6、7 节的接口）。决定见 [discussion-and-decisions.md](discussion-and-decisions.md) D-174 – D-186。
日期：2026-12-25
状态：Ted 要"一个新的岛，有圣诞元素"。岛的内容、数字和文案是默认值，等 Ted 改；每个没定的选择是一个带说明的常量（第 9 节）。

关联：[compare-island-prd.md](compare-island-prd.md)（"一站几轮"的样板）、[music-island-prd.md](music-island-prd.md)（旋律站）、[shape-island-and-header-prd.md](shape-island-and-header-prd.md)（影子拼图）、[prd.md](prd.md) §4.5（AC-23：规律题必须有明确的重复单元，自由摆放不判错）。

## 0. 一页摘要

- **新动作只有一个：找规律。** 夜晚的窗前挂着一串彩灯，彩灯就是数字伙伴（1 是一格，3 是三格，竖着挂），按"1、3、1、3……"重复；有的灯座空着，孩子把对的灯拖上去，灯就亮、唱出自己的音。整串挂满，从头唱一遍，规律看得见也听得见。
- **其余都是熟动作换圣诞装**：影子拼图 3 站（圣诞树、小驯鹿、礼物），敲铃铛 1 站（《铃儿响叮当》，竖屏，跟着亮的铃铛敲）。
- **自由创作 1 站**："我的彩灯"，想怎么挂就怎么挂，没有对错，随时能唱出来，挂满存进相册。
- **Boss 是一棵大圣诞树**：15 盏灯从树顶绕到树脚，规律接到下一排也不断；最后她自己把星星放上树顶，整棵树亮起来，下雪。
- **12 站**。侧岛（和造型岛、音乐岛一样不挡主路），**一开始就能进**，不算进奖杯。地图上有一棵小圣诞树按钮，一点就到；它身上的灯 = 做完的站数。
- 内容版本 13 → 14，章 id `ch8`，存档格式不变。

## 1. 为什么是"找规律"

- 游戏里还没有。prd.md §4.5 早就排了，历次评审也提过。
- 重复规律是学前数学的一条主线：补上缺的一个 → 照样摆 → 接着往下一整组 → 换材料还是同一个规律 → 说出哪一段在重复（最难，所以只在帮助和回放里用彩带说，不考）。
- 课程：澳洲课程 Foundation AC9MFA01（v9：recognise, copy and continue repeating patterns represented in different ways；[修订后的 F–2 版](https://www.australiancurriculum.edu.au/curriculum-information/revised-f-2-australian-curriculum-mathematics/revised-f-2-mathematics-content)：identify, copy, continue and create repeating patterns）；[新州 Early Stage 1](https://curriculum.nsw.edu.au/learning-areas/mathematics/mathematics-k-10-2022?tab=outcomes) MAE-FG-01：recognises, describes and continues repeating patterns。两个都是上学第一年的内容，她四岁，早一点，所以每站都能靠帮助走完。
- 和圣诞是天生一对：彩灯本来就是重复的。和这个游戏也合：每个数字有颜色、高矮和音高；色弱的孩子靠高矮和数字牌也能分。

## 2. 站点

规则（校验照这个写）：每轮至少看得见两个**完整**的单元；线和花环的长度是单元的整数倍；线最多 9 盏，花环 8 或 9 盏，树 15 盏；花环和树只用 1、2、3 号灯；灯盒里有哪几种每轮都写出来，每种用不完。`gaps` 从 0 数，按从小到大的顺序补。

| 站 | 玩法 | 内容 | 为什么在这里 |
|---|---|---|---|
| n1 | 挂彩灯 AB | ① `[1,3]` 长 6 空 `5` 盒 1 3 ② `[5,2]` 长 6 空 `4,5` 盒 2 5 ③ `[3,1]` 长 8 空 `5,6,7` 盒 1 3 | 新动作第一次：先只差一盏，颜色、高矮、音高差得最开的一对 |
| n2 | 影子拼图 圣诞树 | 从上到下 1、3、5、1（10 格），诱饵 2，影子一直在 | 熟动作，喘口气 |
| n3 | AB，盒里多一种 | ① `[2,4]` 长 8 空 `3` 盒 2 4 ② `[5,3]` 长 6 空 `4,5` 盒 1 3 5 ③ `[4,1]` 长 8 空 `4,5,6,7` 盒 1 2 4 | 要挑：不是盒里的都用；①先轻轻见一次"缺在中间" |
| n4 | 敲铃铛 | 《铃儿响叮当》副歌后半 4 句 25 个音，亮哪个敲哪个 | 最有圣诞味的玩具，早点给她 |
| n5 | ABB / AAB | ① `[1,3,3]` 长 9 空 `6,7,8` 盒 1 3 ② `[4,4,2]` 长 9 空 `6,7,8` 盒 2 4 ③ `[5,2,2]` 长 9 空 `6,7,8` 盒 2 5 | 单元变长，两个一样的挨着；接整整一组 |
| n6 ★ | 花环（小 Boss） | ① 8 盏 `[1,3]` 空 `7` 盒 1 3 ② 8 盏 `[3,2]` 空 `5,6,7` 盒 1 2 3 ③ 9 盏 `[1,3,3]` 空 `7,8` 盒 1 2 3 | 熟规律 + 一个变化：圈接回起点 |
| n7 | 哪盏灯不见了 | ① `[2,5,5]` 长 9 空 `3` 盒 2 5 ② `[4,4,1]` 长 9 空 `5` 盒 1 2 4 ③ `[3,3,5]` 长 9 空 `3,4` 盒 1 3 5 | 三个一组的规律，缺的在中间，两边各有一组完整的 |
| n8 | 影子拼图 小驯鹿 | 两只角 1、1，脸 3，红鼻子 1（6 格），诱饵 2，头朝上不能倒，影子一直在 | 小而可爱 |
| n9 | ABC | ① `[1,3,5]` 长 9 空 `6,7,8` 盒 1 3 5（do mi sol） ② `[1,2,3]` 长 9 空 `6,7,8` 盒 1 2 3 ③ `[2,5,1]` 长 9 空 `3,4` 盒 1 2 5 | 三种一组；③不是楼梯，数数数不出来 |
| n10 | 影子拼图 礼物 | 蝴蝶结 1、1，盖子 5，盒身 3、3（13 格），诱饵 2，影子一直在 | 五块，最大的一张 |
| n11 | 我的彩灯 | 8 个空灯座，灯盒 1–5，不判对错 | 自己出一个规律（或者不出） |
| n12 ★ | 大圣诞树（Boss） | 3 + 5 + 7 = 15 盏，从上往下、每排从左往右：① `[1,3]` 空 `7,8` ② `[3,1,1]` 空 `3,8,12` ③ `[1,2,3]` 空 `6,7,8,9`；盒都是 1 2 3 | 熟规律 + 一个变化：一排到头，规律接到下一排 |

"再玩一次"：规律的样子不变，换一批数字。每轮取一个一一对应的换数表，同时用在 `unit` 和 `bulbs` 上；`length`、`gaps`、盒里的种数不变。线上从 1–5 里取，两种数的单元里两个数至少差 2；树上从 1–3 里取，不用 1 和 2 这一对；花环 8 盏只用 `[1,3] [3,1] [2,3] [3,2]`，9 盏只用 `[1,3,3] [3,1,1]`（2 和 3 挨着在 9 盏的圈上放不下）。同一站的几轮单元不重复，也不和上一次的同一轮相同。第一次来永远是上表的数字。

铃铛的谱（范围 5；拍子只在回放时用，一拍 `CAROL_BEAT_MS = 300`）：

| 句 | 音 | 拍 |
|---|---|---|
| 1 | 3 3 3 3 3 3 | 1 1 2 1 1 2 |
| 2 | 3 5 1 2 3 | 1 1 1.5 0.5 4 |
| 3 | 4 4 4 4 4 3 3 | 1 1 1.5 0.5 1 1 1 |
| 4 | 3 3 5 5 4 2 1 | 0.5 0.5 1 1 1 1 4 |

四句 8 + 8 + 7 + 9 = 32 拍，第 4 句开头两个半拍是弱起。岛完成页自动放完整副歌（64 拍，19.2 秒）：1、2、3、4a、1、2、3、4，其中 4a = `3 3 3 2 2 3 2 5`，拍 `0.5 0.5 1 1 1 1 2 2`。《Jingle Bells》1857 年，公有领域。

## 3. 挂彩灯怎么玩

时间都是命名常量（`garland-hints.ts` / `GarlandPlay.tsx`）。`GARLAND_SONG = { listen: { step: 260, unitGap: 0 }, teach: { step: 260, unitGap: 140 }, whole: { step: 200, unitGap: 120 }, tree: { step: 140, unitGap: 100 } }`（ms）：listen 是线和花环的开场（匀速，不提前把分组说破）；teach 是帮助；whole 是线和花环挂满；tree 是树上所有的唱（开场时 unitGap 也是 0）。

### 3.1 一轮

1. **开场**：灯从第一盏起一盏盏亮、各唱自己的音。空座都在末尾：唱到第一个空座停住，光圈亮。第一个空座后面还有灯：整串唱完，空座那一拍不出声、光圈闪一下，像少了一颗牙，唱完光圈回到第一个空座。孩子一动手就停，手里的灯照常能放。
2. **拿灯**：从灯盒拖一盏；落点离哪个空座最近就判那个，落在场景里别处进光圈那个。点一下灯盒里的灯，它自己飞进光圈那个座。点空灯座，光圈移过去。点挂着的灯，它唱自己的音、蹦一下。
3. **对了**（t = 松手）：0–120 ms 吸进灯座（`drop`）；120 睁眼、变亮、光晕 160 ms 长出来、放大 1 → 1.25 → 1、`ring(n)`；120–700 电线荡一下（≤ 6 px），左右两盏跟着晃；420 光圈到下一个空座，这时已经能拖下一盏。
4. **不对**：吸进去，保持没亮、闭着眼，`adjust`；120–500 左右晃 6°；650 飘回灯盒（`return`，220 ms），650 起就能再拖。点对一盏后，350 ms 内再点同一盏算误触双击，不收（`TAP_AGAIN_MS`）；点别的灯马上飞去下一个光圈座。卡片标题"{n} 号灯还没亮"，说明"听一遍，再换一盏"。900 起唱空座前面的两个单元（不从头唱）。没有红叉，没有失败音。
5. **整串挂满**（t = 最后一盏落座）：300 从头唱（whole），唱到哪盏哪盏跳 8 px、放大 1.18；每唱完一组长出一段彩带；唱完 + 300 下一轮进来（380 ms）。t ≥ 300 以后点画面、云朵或卡片马上进下一轮（别处点了没反应），声音一起收。中间几轮不放 `success`，歌就是奖励。
6. **最后一轮挂满**：马上保存（Boss 的星星不影响过关），"继续"按钮在唱的时候就出来，不等唱完；唱完放 `success` 和纸屑。
7. **线上的站**：挂满的线缩小升到窗户顶上，变成一条一直亮着的小灯线（高 14 px，灯 8 px，颜色照旧），第二轮挂在它下面；第三轮挂满时三条一起亮。它同时就是轮次的进度。花环和树不缩，换下一轮时灯灭、重新挂，用普通的轮次圆点。

### 3.2 帮助（三级）

按帮助按钮走；同一个空座错两次自动给第 2 级，错三次给第 3 级。**自动给的只有画面和唱，不说话**，按帮助或点卡片才说那一句。

1. 整串再唱一遍，这次一组一停（teach）；光圈跳一下。"跟着唱，下一盏是谁？" / "跟着唱，少了谁？"
2. 每一组都长出彩带，空座所在的那一组也有，空座的位置在彩带上留缺口；先唱一组完整的，马上唱缺的那一组，唱到缺口停一拍。"1、3 是一组，一组接一组。"
3. 对的灯在盒里蹦，小手拖过去。"把 3 挂到这里。"

小手示范：n1 第一轮在开场唱完后 3000 ms，其余各站 5000 ms，每次来只示范一次，只在第一轮。

### 3.3 三种场景和布局

样子在代码里：台面 `blocks-ui/GarlandStage.tsx`、灯 `Bulb.tsx`、排布 `garland-layout.ts`、颜色 `garland-look.ts`、成品图 `PictureGarland.tsx`。

- 三种场景都画在一扇**夜晚的窗**里：`GARLAND_NIGHT = '#26375F'`，木框 `THEME.wood`，圆角 18。灯盒还是沙色，页面其余不变。今天的奶油色台面上看不出灯亮（光晕 1.04:1），夜色上是 10.5:1。
- **灯** = 竖着的一摞方块，宽一格 `cell`、高 n × cell，上面 10 px 灯帽，最下面一格右下角有数字圆牌（直径 max(14, 0.42 × cell)，底色用数字的 `deep`）。三个样子不只靠颜色分：没亮 = `deep` 色 + 2 px `pale` 描边、闭眼、没有光；亮 = `fill` 色、笑脸、外圈 4 px `#FFF3C4` 加柔光；挂错 = 没亮的样子 + `puzzled` 脸。灯盒里 = `fill` 色、睁眼、无光。
- **空灯座永远一样大**，不管答案是几：灯帽 + 一格虚线圆角框（`#FFF3C4`）+ "?"；轮到的那个实线、外圈 `THEME.amber`、呼吸（1200 ms）。不按答案留高低（测试断言）。
- `string`：电线在两个挂钩之间垂下来（垂度约 14 px）。两端各留 12 px。短的一轮灯距放宽到最多 1.35 × cell（不到 48 px 时放到 48 px），居中。
- `wreath`：绿色花环，正上方一个红蝴蝶结，在最后一盏和第一盏之间；从它右边第一盏开始顺时针。灯都竖着，以圈上的点为中心，左右对称但不是等角度（`WREATH_ANGLES`：两侧上下挨着，要留出整盏灯的高度；等角度要大三分之一的圈，灯就小了）；半径从 2 × cell 往上试，直到这一站所有轮、所有变体的灯都不重叠。挂满后唱完一圈，再接着唱头两盏，听见它接上了。
- `tree`：三层，每排 3 / 5 / 7 盏，每层上沿一道浅色灯线；上一排最右接下一排最左，画出绕到树后的线头。树顶一颗星的空位。
- **布局** `garlandGeometry(width, height, scene, rounds)`（纯函数）：整站一个 `cell`，灯盒里的灯和场景里一样大。从 48 往下试，试灯盒在下 / 在右、一行 / 两行 / 一列，取 `cell` 最大的；花环和树的灯盒一律在右边（竖屏一列，横屏一行）。灯盒每格触控 ≥ 48 × 48。参考值：线（1–5 都在盒里）375 × 812 约 35–39，360 × 640 约 32–35；花环 34–37；树 29–35；最小的机型 ≥ 20。
- **彩带**：线 = 最高的灯下面一条红带（`#D94A4A`、白边），从单元第一盏到最后一盏；花环和树 = 同一单元相邻两盏的灯帽之间一段同色带，树上跨排时分两段。最后不完整的单元画到最后一盏为止、末端开口。

### 3.4 自由站（n11）

- 每挂一盏就亮、唱自己的音。灯能拖下来回灯盒，也能直接拖到有灯的座上换掉。
- 窗边一个 56 px 的音符按钮，挂了 2 盏就出现：从头唱现在这一串，空座停一拍。
- 挂满 8 盏：唱两遍，Amber 点头；过关、存进相册，"继续"在第一遍开始时就出现。
- 过关后不锁：继续换灯，停手 800 ms 又唱一遍。
- 只有整串真的一组一组重复时，唱的时候才长出彩带；不是就什么也不说。

### 3.5 Boss 的结尾（n12，第三轮）

最后一盏挂上就保存，300 ms 后开始唱；同时一颗 56 px 的金星滑进灯盒、蹦一下。她拖或点，星星飞到树顶；唱完 4 秒没动，它自己飞上去。星星落到树顶 = 0：0–120 ms 压扁弹起、`tree-lit`（代替 `fanfare`，不同时放）；120–1020 光从树顶往下走，一盏 60 ms；1020 窗户变暖（夜蓝变暖紫 `GARLAND_DUSK`、树顶一圈光 `GARLAND_HALO`，400 ms；不盖琥珀，琥珀在夜蓝上发灰）、下雪（8 片）、纸屑；之后灯三盏一组慢慢呼吸（1200 ms），不闪。

### 3.6 不变的规矩

拖动在 UI 线程；计时器和排好的音离开就清；不自动说话；减少动效：不摇、不放大、不飘雪、没有纸屑，灯 120 ms 淡入，唱的时候描边跟着走，彩带直接出现，星星淡入（Reanimated 在减少动效时会跳过等待，彩灯台上要留的等待用 `ReduceMotion.Never` 保住）；静音时光照样走。

## 4. 敲铃铛（n4）

- 横梁上挂 5 个铃铛（1–5，低音大、高音小，颜色和数字同积木）。亮的那个是下一个。竖屏横屏都能玩，不要求转手机。
- 敲对：响、荡一下（左右 12°，400 ms），光灭 140 ms 再亮下一个；下一个是同一个铃，也要灭了再亮。敲别的：也响（这是乐器），光留在原处，什么也不说。
- 铃铛上方一串小灯，一个音一盏（直径 14 px，颜色跟数字），这一句几个音就几盏，敲对一下亮一盏。
- 一句敲完，按拍子把这一句回放一遍，小灯跟着跳；孩子一敲就停，那一敲算下一句的第一个音。
- 最后一句敲完马上过关保存，整首按拍子回放，按钮不等。过关后铃铛不锁，随便敲，不判；这时敲铃不打断整首回放（和音乐岛一样）。
- 5 秒没动，小手点一下亮的铃铛。帮助按钮：第 1 级光跳一下并说"亮的铃铛，敲它"，第 2 级小手示范。
- 音色是新的钢片琴，比钢琴亮，像音乐盒；静音开关、琴音量同样管它。
- 工程上是旋律站（`kind: 'melody'`）换一个乐器：`instrument: 'bells'`。不锁横屏、不全屏、不存句子进度。

## 5. 影子拼图三站

- 三站都是 `kind: 'quantity_shape'`，都带 `extra: 1, decoys: [2], symmetry: { rotation: false, mirror: true }, shadow: 'always'`（头朝上，不能倒过来拼）。模板（`catalog/shapes.ts`）：`XMASTREE_10` = `..#.. / .###. / ##### / ..#..`，handles `[1, 3, 5, 1]`；`REINDEER_6` = `#.# / ### / .#.`，handles `[1, 1, 3, 1]`；`PRESENT_13` = `.#.#. / ##### / .###. / .###.`，handles `[1, 1, 5, 3, 3]`。小于 40 px 的机型照 `blocks-ui/layout.test.ts` 的 `SMALL` 表写明。
- 做对以后每条保持自己数字的颜色，不合成一个大数的颜色（不然红鼻子会变紫）：常量 `KEEP_PART_COLOURS: ReadonlySet<PictureId>`（`level-session.ts`，默认这三张），`waysApart` / `workWaysApart` 对它们返回台上每个伙伴各自一组。
- 小驯鹿做对后叠两只眼睛和鼻子上的一点白光（`PictureReindeer`，仿 `PictureSign`，台上和相册都画），各条不画脸。
- 过关各做自己的事（`cheer.ts` 的 `BY_PICTURE`）：圣诞树 `wiggle`；小驯鹿 `hop` 加 `sleigh`；礼物 `stack`。

## 6. 地图和世界

- 位置：地图最后，比一比岛后面（`CHRISTMAS_ISLAND_POSITION`）。第一站一开始就开着（`HOLIDAY_ISLANDS`），岛内仍然一站开一站。
- **小圣诞树按钮**：58 px 圆钮，在"开始"正上方，和 ♪ 按钮同一排。树上 12 盏小灯 = 做完的站数，Boss 过了星星亮。没进过圣诞岛之前轻轻闪。点一下：放 `sleigh`，地图滚到圣诞岛第一个没做完的站（都做完了就是第 1 站），琥珀标记落在那一站，这时"开始"打开的就是它：`MapScreen` 里一个本地的 `aim: NodeId | null`，不写存档，离开地图就忘。做完一站回到地图、标记落地后，一颗小灯从那一站飞到树按钮上亮起来（450 ms）；进下一站的时间不变。
- **样子**（`screens/map-looks.ts` 的 `ch8` 和 `screens/XmasTree.tsx`）：`ch8: { ground: '#FBE4E6', groundDeep: '#E9B0B6', sign: 'xmastree', decor: 'xmas', trail: { style: 'canes', phase: 4.9, amplitude: 0.6 }, landmark: 'xmastree' }`；拐杖糖条纹的路（两站之间 2 根，3 根会从没开的站里透出来）；松树、礼物、雪人；一只戴圣诞帽的红螃蟹（悉尼的夏天圣诞，真的圣诞岛也有红蟹），不动。岛脚的大圣诞树 150 × 176、向左移 20，12 盏灯做完一站亮一盏，星星就是旗。雪只在圣诞岛范围里下，最多 8 片，岛不在屏幕上就停；雪在站和文字后面。
- **站的标签**：彩灯站画第一轮的一个单元（每盏灯一列小方块，画在一小块夜色里，不写数字，"13"会读成十三），站的颜色 = 单元里最大的数；自由站画 1、2、3 三列，用 5 的颜色；铃铛站写 ♪，用 5 的颜色。
- **Amber 的圣诞帽**：圣诞岛的站里和岛完成页都戴，头像加载好才出现。
- **岛完成页**：Boss 的树、"圣诞快乐！"、下雪，放整首副歌（离开就停）。
- **奖杯**不等圣诞岛：另外六座岛（`ROAD_CHAPTERS` = 不是节日岛的岛）做完就有，做没做圣诞岛都不影响；奖杯放在比一比岛后、圣诞岛前（用 `Fragment`，不要包一层 `View`，`Island` 的 `onTop` 的 y 是相对滚动内容的），点它进的还是比一比岛的岛页。
- **"下一座岛"不算圣诞岛**：做完比一比岛，岛页仍然说"所有的岛都完成了！"、按钮回地图，小人不会自己跳去圣诞岛（`nextNodeOf('ch6-n10')` 仍是 `null`）；圣诞岛自己的岛页说 `xmas.greeting`，按钮回地图。
- **骰子和随机题不算圣诞岛**：它一开始就开着，做完 10 块、13 块的拼图不说明孩子认得这些数（`challenge.ts` 的 `finished` 去掉节日岛）。
- 圣诞岛做完后，地图回到主路上她该玩的那一站：先找有前置站、已经打开的站，没有才是数字岛第 1 站（家长让她从中间岛开始的，回她自己的站，不回第 1 站）；都做完了就停在圣诞岛。"开始"不会卡在圣诞树上。
- 升级：地图停在没做完的站，就留在那里；停在做完的站，移到第一个开着没做完的站（和以前一样）；别的岛都做完了，才移到圣诞岛第 1 站。新玩家第一次打开还是数字岛第 1 站。

## 7. 接口（实现的约定）

### 7.1 内容（`src/content`）

```ts
// schema.ts
export type GarlandScene = 'string' | 'wreath' | 'tree';
export interface GarlandRoundSpec {
  readonly unit: ReadonlyArray<number>;   // 重复单元，2 或 3 个数；自由站是 []
  readonly length: number;                // 灯座数
  readonly gaps: ReadonlyArray<number>;   // 空灯座，从 0 数，升序；自由站是全部
  readonly bulbs: ReadonlyArray<number>;  // 灯盒里的种类，升序不重复
}
// QuestionSpec 加：
{ readonly kind: 'garland'; readonly scene: GarlandScene; readonly rounds: ReadonlyArray<GarlandRoundSpec>; readonly free?: true }
// melody spec 加两个可选字段：
readonly instrument?: 'bells';
readonly beats?: ReadonlyArray<ReadonlyArray<number>>;   // 和 phrases 一一对应，1 = 一拍

export interface GarlandRound extends GarlandRoundSpec { readonly answer: ReadonlyArray<number> } // answer[i] = unit[i % unit.length]；自由站是 []
// Puzzle 加：
readonly garland?: { readonly scene: GarlandScene; readonly rounds: ReadonlyArray<GarlandRound>; readonly free: boolean };
// Puzzle.melody 加同样两个可选字段，spec 写了才有（不写 'piano' / null，不然音乐岛 17 站的指纹全变）
// PictureId 加 'xmastree' | 'reindeer' | 'present'；TuneId 加 'jinglebells'
```

`content/garland.ts`（纯函数，仿 `sign.ts`；另导出 `garlandAsk`、`garlandTitleKey`、`garlandBounds`、`garlandSolution`、`GARLAND_TOP`、`GARLAND_WHOLE_UNITS`）：

- `GARLAND_MAX = { string: 9, wreath: 9, tree: 15 }`，`GARLAND_TREE_ROWS = [3, 5, 7]`。
- `garlandRounds(ref, spec)`：变体按第 2 节的规则；`free` 或变体 0 原样返回加 `answer`。
- `garlandCells(scene, length)`：每盏灯在成品图里的格子。线是一排；8 盏花环是 3 × 3 的圈，从上中顺时针 `(1,0)(2,0)(2,1)(2,2)(1,2)(0,2)(0,1)(0,0)`；9 盏是 5 × 5 里的点圈 `(2,0)(3,0)(4,2)(4,3)(3,4)(1,4)(0,3)(0,2)(1,0)`；树是 3 / 5 / 7 三排居中。
- `garlandMaterial(...)`：成品图，每盏灯一格，颜色跟数字，全部已在台上；单位 id = `…-b<座位>-g<数字>`（不能用旋律的 `-d<n>`：会重复，也会被 `picturedDigits` 认成曲子）。`question = { kind: 'quantity', target: 灯数 }`，`solution = []`，`display.target = null`。
- 自由站的材料：40 格 `-b<0–7>-g<1–5>`，全在托盘，台面 8 × 5（校验要求全部放得下；灯只挂第 0 行）；`question` 目标 8；`solution` 明写八步，不走 `buildSolution`。没挂满就离开不存；挂满后每换一盏再调一次 `onSolved`，存档和相册换成新的一串。
- `garlandWork(puzzle, bulbs)`：孩子挂的那一串（自由站），作为存档的 `work`；每次从 `puzzle.initial` 从头算。
- `picturedGarland(work)`：读回 `{ id, seat, n, x, y }[]`，按座位排好（存档按 id 字符串排，b10 在 b2 前），不是彩灯图就是 `null`。
- `wholeUnits(round)`：0 … floor(length / u) − 1 里没有空座的单元个数。
- 校验：`wholeUnits ≥ 2`；单元长 2 或 3、至少两种数字；`string` 和 `wreath` 的 `length % u === 0`；从 1 到 4 的每个周期（≤ length / 2，花环上还要整除 length），只要和所有亮着的灯一致，就必须给出一样的答案；空座不为空、在范围里、升序；`bulbs` 包含单元里的每个数；长度不超过 `GARLAND_MAX`；花环和树只用 1–3。规则写在 `content/garland.ts` 的 `wholeUnits` / `settled` 和 `content/validate.ts` 的 `assertGarlandRound`，`content/garland.test.ts` 里有会失败的反例。

`catalog/index.ts`：`CHRISTMAS_ISLAND_POSITION: 'append' | 'after-ch1' = 'append'`、`HOLIDAY_ISLANDS: ReadonlySet<ChapterId>`（一开始就开、不算奖杯）、`ROAD_CHAPTERS`（其余的岛）、`SIDE_ISLANDS` 加 ch8、`CONTENT_VERSION = 14`、`CONTENT_CHANGES[14] = []`。

`progress/unlock.ts`：`openerOf` 对节日岛第一站返回 `undefined`；`nextNodeOf` 不从别的岛走进节日岛，节日岛做完后面也没有；`defaultCurrent` 在当前站属于已做完的节日岛、而别处还有能玩的没做完的站时，返回那一站，有前置站的优先（`current === null` 那条路不变）。`progress/migrate.ts`：`onwardFrom` 在别处没有可去的站时，才去节日岛第一个没做完的站。

### 7.2 播放界面

- `src/screens/GarlandPlay.tsx`：`GarlandPlay({ puzzle, lang, host }: { puzzle: Puzzle; lang: Lang; host: GarlandHost })`，`GarlandHost` = `SignHost` 加 `hat: boolean` 和 `work: BenchState | null`（自由站上次那一串，别的站 `null`；再玩一次以后 `work` 是空的，就从八个空灯座开始）。
- `src/screens/BellsPlay.tsx`：`BellsPlay({ puzzle, lang, host }: { puzzle: Puzzle; lang: Lang; host: BellsHost })`，`BellsHost` = `SignHost` 加 `hat: boolean`。
- `LevelScreen` 按 `puzzle.garland`、`puzzle.melody.instrument` 分派，铃铛要在 `puzzle.melody !== undefined` 那一支之前；横屏锁只给钢琴。`PlayHost` 也加 `hat?: boolean`（三站影子拼图走 `LevelPlay`）。再玩一次：彩灯用 `newVariant`（换数字、`work` 清空），铃铛用 `replay`。`BossOpening.tsx` 加 `'lights'`，不然彩灯 Boss 的开场是外框。
- 纯逻辑：`screens/garland-hints.ts`（唱法、卡片、三级帮助）、`screens/garland-song.ts`（把歌交给音频时钟）。
- `blocks-ui`：`Bulb`、`GarlandStage`、`garland-layout`、`garland-look`、`PictureGarland({ work, scene, cell, x, y, sing })`、`PictureReindeer`、`Snow`、`Bells`、`bells-layout`。圣诞帽在 `screens/AmberGuide.tsx`，地图的树、松树、雪人、螃蟹在 `screens/XmasTree.tsx`。`WorkPicture` 加 `garland?: GarlandScene`：有它就不画 `BlockBody`（会按连成的一片合并变色），只画 `PictureGarland`（灯、灯帽、电线 / 花环 / 树）。相册两处和岛页按 `spec.kind === 'garland'` 传 `spec.scene`；岛页看 Boss 那一站的 `kind`，不看整座岛（`melody`、`sign` 那两处也一起改成看 Boss）；相册点开彩灯图不念数字。
- `AmberGuide` 加 `hat?: boolean`（位置：外框左 0.20z、上 −0.17z、宽 0.60z、高 0.42z、转 −7°，在摆动和点头那层里面；横屏别被裁掉）。

### 7.3 声音

- `screens/sound.ts`：`ring(n: 1 | … | 8, gain?: number, when?: number): CancelStrike`，n 是 do = 1 的级数，钢片琴音色，比钢琴高一个八度。另起一个播放器 `chimes = createPiano(() => sfx.context(), 'celesta', { muted, range: { low: C5, high: C5 + 12 } })`（一个播放器只有一种音色、一套缓存），和钢琴共用限幅总线，静音和琴音量一起管；钢片琴听着比钢琴响 3 dB，`ring` 乘 `RING_LEVEL = 0.7`。
- 音效加：`sleigh`（雪橇铃，约 0.6 秒）、`tree-lit`（Boss 树亮，约 2 秒）。
- `screens/carol.ts`：`CAROL_BEAT_MS`、`JINGLE_BELLS`（整首副歌的音和拍）、`playCarol(): { readonly cancel: () => void; readonly durationMs: number }`，按音频时钟排，每 100 ms 只交后面 300 ms 的音，离开就停、页面不可见时自己停；声音还没开（没碰过屏幕）时返回 `durationMs: 0`。

### 7.4 文案（一句一个 key，中 / 英）

| key | 中 | 英 |
|---|---|---|
| `chapter.ch8.title` | 圣诞岛 | Christmas Island |
| `prompt.garland.next` | 下一盏是谁？ | Who comes next? |
| `prompt.garland.missing` | 少了哪盏灯？ | Which light is missing? |
| `prompt.garland.free` | 挂你喜欢的灯。 | Hang any lights you like. |
| `prompt.bells` | 哪个铃铛亮了，就敲它。 | Ring the bell that lights up. |
| `hint.garland.sing.next` | 跟着唱，下一盏是谁？ | Sing along. Who comes next? |
| `hint.garland.sing.missing` | 跟着唱，少了谁？ | Sing along. Who is missing? |
| `hint.garland.unit.2` [a,b] | {a}、{b} 是一组，一组接一组 | {a}, {b}. Then {a}, {b} again |
| `hint.garland.unit.3` [a,b,c] | {a}、{b}、{c} 是一组，一组接一组 | {a}, {b}, {c}. Then {a}, {b}, {c} again |
| `hint.garland.hang` [n] | 把 {n} 挂到这里 | Hang the {n} here |
| `feedback.garland.dark` [n] | {n} 号灯还没亮 | The {n} did not light up |
| `hint.garland.listen` | 听一遍，再换一盏 | Listen, then try another |
| `feedback.garland.lit` | 都亮啦！ | All lit up! |
| `feedback.garland.next` | 下一串！ | Next lights! |
| `feedback.garland.tree` | 圣诞树亮啦！ | The tree is lit! |
| `feedback.garland.free` | 这是你挂的彩灯！ | You made this! |
| `hint.garland.star` | 把星星放上树顶 | Put the star on top |
| `hint.bells.ring` | 亮的铃铛，敲它 | Ring the bright bell |
| `feedback.bells.done` | 铃儿响叮当！ | Jingle all the way! |
| `picture.xmastree` 等 | 圣诞树、小驯鹿、礼物 | Christmas tree, reindeer, present |
| `tune.jinglebells` | 铃儿响叮当 | Jingle Bells |
| `stop.garland.string/wreath/tree/free` | 彩灯、花环、大圣诞树、我的彩灯 | String of lights, Wreath, Big Christmas tree, My lights |
| `xmas.greeting` | 圣诞快乐！ | Merry Christmas! |
| `xmas.entry` | 去圣诞岛 | Go to Christmas Island |

花环上、以及空座后面还有亮着的灯时用 `missing`，否则用 `next`。标题在 360 px 的卡片上不能换行溢出。中文"灯"不写成"{n} 盏灯"（`MEASURE_ZH` 只管"块 / 个"）。

### 7.5 最终的接线

| 层 | 文件 | 接了什么 |
|---|---|---|
| 内容 | `content/schema.ts` | `garland` 题型、`Puzzle.garland`、旋律站的 `instrument / beats`、新的 `PictureId` 和 `TuneId` |
| 内容 | `content/{garland,bench,generate,validate}.ts` | 出题、成品图、台面大小、校验 |
| 内容 | `content/catalog/{index,shapes,chapter-8}.ts` | 岛的位置、`HOLIDAY_ISLANDS`、`ROAD_CHAPTERS`、版本 14、三张影子图、12 站 |
| 内容 | `content/{challenge,copy,index}.ts` | 随机题不看节日岛、文案、导出 |
| 存档 | `progress/{unlock,migrate}.ts` | `openerOf`、`nextNodeOf`、`defaultCurrent`、`onwardFrom`；reducer、sanitize、codec 没改 |
| 声音 | `music-core/voices.ts`、`audio-i18n/{piano,sfx}.ts`、`screens/{sound,carol}.ts` | `celesta`、`chimes / ring / warmBells`、`sleigh`、`tree-lit`、副歌 |
| 关卡 | `screens/LevelScreen.tsx` | 先看 `puzzle.garland`，再看 `melody.instrument === 'bells'`，然后才是钢琴；横屏锁只给钢琴；`hat`；小驯鹿过关放 `sleigh` |
| 关卡 | `screens/{BossOpening,level-session}.ts(x)`、`blocks-ui/cheer.ts` | `'lights'` 开场、`KEEP_PART_COLOURS`、三张图的过关动作 |
| 成品图 | `blocks-ui/WorkPicture.tsx`、`screens/{AlbumScreen,IslandDoneScreen}.tsx` | `garland`、`reindeer`、作品册里会唱的那一串、岛完成页按 Boss 那一站的题型画 |
| 地图 | `screens/{MapScreen,map-looks,XmasTree,AmberGuide}.ts(x)` | 岛的样子、小圣诞树钮、雪、奖杯看 `ROAD_CHAPTERS`、圣诞帽 |

测试：新文件 `content/garland.test.ts`、`blocks-ui/{garland-layout,bells-layout}.test.ts`、`blocks-ui/{GarlandStage,PictureGarland,PictureReindeer,Bells,Snow}.test.web.tsx`、`screens/garland-hints.test.ts`、`screens/{GarlandPlay,BellsPlay,LevelScreen.garland,AmberGuide,carol}.test.web.tsx`；`progress/upgrade.test.ts` 加 v13 → v14 一节。`blocks-ui/layout.test.ts` 不量彩灯站（它们有自己的 `garland-layout.test.ts`），三张影子图在小屏上不到 40 px 的写进 `SMALL`。

没改断言的旧测试：`unlock.test.ts` 的 `nextNodeOf('ch6-n10')` 是 `null`、`progress/demo.test.ts`、`MapScreen.test.web.tsx` 的奖杯、`IslandDoneScreen.test.web.tsx` 的"所有的岛都完成了！"、旧 73 站（含音乐岛 17 站）的指纹。

## 8. 验收

1. 12 站都能走完，中英文；`garland-layout.test.ts` 对 `devices.ts` 的全部机型加 375 × 667、667 × 375、812 × 375，逐站逐轮（含变体）断言：灯、灯座、灯盒都在台面里，互不重叠，灯盒每格 ≥ 48 × 48，`cell` ≥ 20。
2. v13 存档（全部做完、数字岛一半、音乐岛一半）升级后记录一条不少，地图停在第 6 节说的地方。
3. 新玩家第一次打开还是数字岛第 1 站；圣诞岛第 1 站点得开。
4. 减少动效、静音、切后台都走得通；离开站点没有残留的声音和计时器。
5. 门禁全绿：lint、typecheck、purity、test:gate（覆盖率 ≥ 95 %）、build:web。
6. 真机、听感、孩子试玩：没有做。

结果记在 [tasks/todo.md](../tasks/todo.md) Phase 26。

## 9. 等 Ted 定的（默认值都在一个常量里）

| # | 选择 | 默认 | 在哪里 |
|---|---|---|---|
| 1 | 岛放哪里 | 地图最后 | `CHRISTMAS_ISLAND_POSITION` |
| 2 | 一开始就能进、不算奖杯 | 是 | `HOLIDAY_ISLANDS` |
| 3 | 每站的数字、空座、灯盒、顺序 | 第 2 节的表 | `catalog/chapter-8.ts` |
| 4 | 过了圣诞要不要收起来 | 一直在 | 没有做日期开关 |
| 5 | 岛名（真有一个叫 Christmas Island 的地方，是澳洲领地） | 圣诞岛 / Christmas Island | `chapter.ch8.title` |
| 6 | 夜晚的颜色 | 深蓝 | `GARLAND_NIGHT`、`BELLS_NIGHT`、`LIGHTS_NIGHT`（同值，一起改） |
| 7 | 三张影子拼图做对后保留各块颜色 | 是 | `KEEP_PART_COLOURS` |
| 8 | 钢片琴的响度 | 0.7 | `RING_LEVEL` |
