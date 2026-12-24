# Amber Blocks：烟花岛 PRD（对面放一样多）

版本：v1.2（按做完的样子改过；和 v1.1 的出入记在 D-199）。决定见 [discussion-and-decisions.md](discussion-and-decisions.md) D-187 – D-201。
日期：2026-12-25
状态：给 Ted 的惊喜，内容、数字和文案都是默认值，等 Ted 改；每个没定的选择是一个带说明的常量（第 9 节）。章 id `ch9`，内容版本 15，地图第八座（圣诞岛后面）。

关联：[christmas-island-prd.md](christmas-island-prd.md)（第一座节日岛）、[compare-island-prd.md](compare-island-prd.md)（"一站几轮"的样板）、[shape-island-and-header-prd.md](shape-island-and-header-prd.md)（影子拼图；当时把"对称 = 翻倍"留作候选）。

## 0 一页摘要

- **一句话**：夜里的悉尼港，中间一条光线，左边已经亮着一半，她把右边补成一样多，点火，天上开出一整朵。
- **新动作只有一个**：对面放一样多。数学落点：一样多的两半，n 和 n 是 2n，n 从 2 到 5，合起来到 10。
- **9 站，两个 Boss**：7 站用新题型 `firework`，2 站是熟动作（比一比的"="、影子拼图）。
- **她自己的烟花**：第 3、7 站她在左边随便摆，右边自己长出来。烟花存进作品册，跨年夜会放出来。
- **跨年夜**：桥上十盏灯都暗着，她一下一下按亮，天上的数从 10 数到 1。数完放《友谊地久天长》，整座岛的烟花跟着音乐开，最大的一朵是她设计的。之后点哪里，她的烟花就开在哪里。
- **Boss 过关后再进这一站，直接从倒数开始**。12 月 31 日晚上一家人可以拿它一起数。
- **不动的**：没有新依赖、没有图片、存档格式不变、老岛指纹不变。

## 1 为什么是它，"平移 / 镜像"怎么化解

旧判断（[shape-island-and-header-prd.md](shape-island-and-header-prd.md) §4 的"镜子岛"）：对称岛数学强，但四岁会平移复制，不会镜像复制，所以一直没做。

这里用三条规则让两种摆法得到同一个结果：

1. **每一排从光线往外长。** 排里没有空格，靠光线的一头永远贴着光线。她只选"几个"，不选"第几格"。
2. **整条朋友一次放下。** 一条 3 是同一个颜色，平移过来和翻过来看不出区别；笑脸由程序放在靠光线的那一格。
3. **放在哪里都算。** 松手时在天空里，就落到最近的、还没补好的那一排，自动贴住光线。放到左半边也算（平移的孩子会叠到左边那条上面）。

真正的左右翻转只出现在她自己设计的站：她摆左边，程序翻好右边。她看得到镜像，但不会因为镜像答错。

## 2 站点表

写法：`左边的排（上→下） ← 托盘`。粗体是答案。诱饵都算过（`stuckStates` 穷举她能摆出的每一种样子，死局 0；`firework.test.ts`）；没有一条诱饵等于整边的总数。

| 站 | 题型 | 确切内容 | 诱饵 | 为什么在这里 |
|---|---|---|---|---|
| n1 第一朵 | firework | ① 3 ← **3** 1；② 2 ← **2** 4；③ 4 ← 2 **4** 5 | 1 短；4 长；2 短、5 长 | 学新动作。只有一排。第一轮用 3，第一朵就有 6 颗，够好看 |
| n2 两圈 | firework | ① 1/3 ← **1 3** 5；② 2/1 ← **1 2** 4；③ 3/2 ← **2 3** 4 | 每轮一条太长。不用 4 和 3，因为那正好是整边的总数 | 两排 = 两圈颜色；第三轮 5 和 5 是 10 |
| n3 我的烟花 | firework free | 三排空，托盘 1 2 3 4 5 | 没有对错 | 最好玩的玩具早点给；接在两排后面，正好多一排空着让她发现 |
| n4 ★ 大桥亮灯 | firework boss | ① 2/1/2 ← **1 2 2** 3；② 1/3/1 ← **1 1 3** 4 | 3 太长；4 太长 | 只多一个变化：三排。做完桥上十盏灯左右成对亮起，以后一直亮着 |
| n5 一样多吗 | sign（熟） | 3 ? 3；2+2 ? 4；3+3 ? 5 | 三个符号都在 | 换手；把"两边一样多"接到"="。答案 = = > |
| n6 两个拼 | firework | ① 3 ← **1 2** 4；② 4 ← **2 2** 3；③ 5 ← **2 3** 4 | 4 长；3 短一格、没有 1 可接；4 短一格、没有 1 可接 | 托盘里没有一样的，要两个拼。"短了留下"的规则从 n1 就有，这里第一次非用不可 |
| n7 我的大烟花 | firework free | 三排空，托盘 5 3 2 2 1 1 1 | 没有对错 | 小条多，一圈能混颜色。给跨年夜准备主角 |
| n8 搭大桥 | quantity_shape（熟） | 大桥影子 10 = **3 1 1 5**，影子一直在 | 2（5+3+2 也是 10，但搭不成桥） | 桥是倒数的舞台，先亲手搭一次；它自己就左右对称 |
| n9 ★ 跨年夜 | firework boss + 倒数 | ① 2/3 ← **1 1 3** 4；② 1/2/2 ← **1 1 1 2** 3；然后 10 → 1 | 4 长；3 长 | 三排和"两个拼"合在一起，都教过；倒数没有对错 |

锯齿：每边的数 3-2-4，4-3-5，自由，5-5，熟，3-4-5，自由，熟，5-5。

"再玩一次"：数字和托盘不变，**亮着的那一半换到另一边**（`VARIANT_FLIPS`）。诱饵关系不变，所以不用重算。

`firework.test.ts` 对每一轮、每一种能摆出的状态都走一遍 `nextMove`：不拖回任何一条也都走得到终点；`catalog.test.ts` 查大桥 10 格连成一块、左右对称。

## 3 怎么玩

### 3.1 一轮（毫秒）

| 时刻 | 看到 / 听到 |
|---|---|
| 0 | 夜空已在。光线从上往下亮，400 |
| 200 起 | 左边每一排从光线滑出，一排 180；笑脸睁开 |
| ≤ 900 | 可以动手。托盘在水上的驳船里。云朵里是一朵小烟花：左半有颜色，右半虚线 |
| 拿起 | `pickup`；放大到 1.06；最近的空排，导轨变金色。点一下托盘里的条，它自己飞到第一个没补好的排（先点一排，就飞到那一排）；同一条 350 内再点不算 |
| 放下、一样多 | 120 贴住光线；`drop`；80 后从光线往外一对一对亮，每对 70，铃 1、2、3…；两边一起笑 |
| 放下、短了 | **一律留下。** 缺的格子亮成虚线框。卡片"还差 2 个" |
| 再放一条、放得下 | 接在后面；正好补满就走"一样多" |
| 再放一条、放不下 | 新的坐下，原来的飘回托盘，300 |
| 放下、比整排还长 | 贴住光线，多出来的格子伸在外面轻晃 900，再飘回。卡片"多了 1 个 / 两边要一样多" |
| 最后一排补好 +500 | 火柴按钮从船后升起，220。卡片"点火！" |
| 她按火柴，记为 0 | 按钮缩 80；火星沿光线往上爬 450，爬到烟花的圆心；声音 `whoosh` |
| 350 – 700 | 左右两半一起收进那个圆心，变成一颗小亮球。烟花的 View 这时已经挂好，透明 |
| 700 – 1600 | **开花**：每一圈从 0.08 倍放到 1 倍，900，ease-out；外圈先开，内圈晚 140。不透明度 0 → 1 用 250 |
| 700 起 | 铃：左边的数、右边的数，各圈两遍，间隔 90，gain 0.5 |
| 1000 | 云朵里的小烟花变成 2n 的数字（该数的颜色）。卡片"3 和 3 是 6 / 两边一样多！" |
| 1100 起 | "下一朵"按钮出现，**只有它能走**。她可以慢慢数：点一颗大火花，它跳一下、说一个数（和数积木同一套） |
| 点"下一朵" | 旧烟花下落 30 px、淡出 600；做好的小烟花（28 px）停在天空左上角，兼作轮次圆点 |

- 点火和"这一站完成"是同一刻：最后一轮按下火柴就调用 `onSolved`，之后离开也不会丢。普通站响完铃再响过关音，两个不撞；n4 是号角；n9 没有，留给结尾。
- 已经补好的排锁住；没补满的那几条可以拖回去，也可以被换下来。所以规则只有一句：**短了留下，放不下就换，太长才回去。**
- 火柴 4 秒没人按，手指示范一次。它不会自己点着：最好的那一秒由她触发。第一轮没动手时，n1 过 3 秒、别的站过 5 秒示范一次拖条。

### 3.2 帮助三级（点卡片、灯泡或 Amber）

| 次 | 画面 | 说（点了才说） |
|---|---|---|
| 1 | 第一个没补好的排，左边的格子一个一个跳出 1、2、3 | "对面放一样多的。""这一排是 3。" |
| 2 | 右边亮出 3 个虚线格 | "这一排是 3。" |
| 3 | 手拖 `nextMove` 给的那一条过去再放回。它从现在的摆法往终点搜最短的一步，所以任何时候都有一步可指 | "把 3 放到对面。" / "用 1 和 2 拼。" |

自由站只有一级：手拖一条到第一排，再点火柴。倒数时：手点按钮，说"按一下，数一个。"

### 3.3 场景布局（纯函数 `fireworkGeometry(stage, spec)`）

整屏都是夜空：`FireworkPlay` 有自己的根 View（和 `SignPlay` 一样），不用改 `LevelScreen` 的背景。`stage` 是量出来的舞台（375×532、360×444、499×375 …，见 `chrome.ts`）。

```
FUSE = 64         火柴按钮直径     LINE = 8  光线总宽
maxN              这一站所有轮最长的一排（自由站 5）；rows 最多的排数
long              max(maxN, 所有托盘里最长的一条)：太长的条伸出来也要看得见
beside = H < 340  舞台很矮：火柴放在船的右端，不占天空

从 min(44, floor((W/2 - 9) / long)) 往下逐个试 cell，取第一个满足的：
  room  = W - 36 - (beside ? 76 : 0)
  槽宽   = max(48, n·cell + 8)，槽与槽隔 4；槽高 slot = max(48, cell + 8)
  托盘   每轮的条从大到小排，一行放不下 room 就换行；每轮 ≤ 2 行；lines = 各轮行数的最大值
  tray  = lines·slot + 12
  barge = H - tray - 14                船的上沿
  gapY  = max(8, round(cell·0.3), 48 - cell)      行距不小于 48，天上的条也抓得准
  need  = 14 + rows·cell + (rows-1)·gapY + 8 + (beside ? 0 : FUSE + 8)
  need ≤ barge
top   = 14 + 0.42·(barge - need)
行 i 的上沿 = top + i·(cell + gapY)；左条右端 = W/2 - 5，右条左端 = W/2 + 5
火柴中心 = beside ? (船右端 - 38, 船中) : (W/2, barge - 40)
水面线 = barge - 6；桥在水面线上，宽 min(0.66W, 330)
烟花半径 R = min(0.42W, 0.3H, 170, 水面线/2.3)，尽量整朵在桥上方；天空太矮时最多缩到九成，画在桥前面
```

布局在 `blocks-ui/firework-layout.ts`，`firework-layout.test.ts` 用 `devices.ts` 的机型逐站查：都放得下，格子不小于 30，抓取区是整个槽，≥ 48 × 48。

一轮之间格子大小不变：`cell` 按全站最难的一轮算。

### 3.4 一朵烟花怎么画（`Bloom.tsx`，全岛共用）

- 输入 `rows: 每排的数字列表`（自由站一排可以有几条，从光线往外）。上面的排 = 外圈。
- 圈半径：1 圈 0.82R；2 圈 1、0.56；3 圈 1、0.68、0.37。
- 一排 m 格：第 j 格（从 0 数）的角度 = (j + 0.5) / m × 180°，从正上方量；右边一颗，左边镜像一颗。所以一圈正好 2m 颗，左右对称。
- 每颗 = 光晕 + 头（该数字的 `fill`，`pale` 描边）+ 尾巴（两条短线、四个小圆点朝中心）+ 六个小点。头不小于 28 px 时画笑脸。
- 圈与圈之间的淡黄小点只是光，和"几颗"无关，颜色统一 `#FFF3C4`、不到头的 1/5 大。
- 半径 R 的算法在 3.3。烟花画在桥前面，每一颗都数得清。

开花一律用 `openBloom(at)`：减少动效时 Reanimated 的 `withTiming` 会直接跳到终点，烟花会突然亮起来。

**性能**：火花都不单独动。一圈是一个容器，动的只有容器的 scale、opacity、translateY。

| 场面 | 会动的 View | 静止的子 View |
|---|---|---|
| 普通站一朵 | ≤ 4 | ≤ 240 |
| 自己设计的一朵（30 颗） | ≤ 5 | ≤ 240（尾巴减到一线一点） |
| 结尾同屏三朵 | ≤ 14 | ≤ 480 |

超过 12 颗就用轻版（没有六个小点、没有笑脸）。升空那 350 ms 里先挂好再显示，开花那一帧不建 View。

### 3.5 自己设计（n3、n7）

- 她在左边摆，右边同时长出半透明的一样的。三排，每排最多 5 格；一排可以接几条。
- 托盘全部 15 格，左边正好 15 格，全放得下（满足 `holdsMaterial`）。
- 放到满的排：落到最近的、放得下的排；都放不下就回托盘。已放的条可以拖走、换排。
- 放了一条，火柴就出现。按下去：开花、`onSolved`、"下一站"出现。
- 完全开了以后停 2200（`OWN_STAYS_MS`），积木回到原位，**不锁**；她每数一颗，重新算 2200。改一改再点，作品和相册都换成新的。
- 重开时从 `host.work` 读回**上次点火时**的摆法；没点过火就是空的。

### 3.6 Boss

两个 Boss 的开场：桥上的灯从两头跑一遍（`BossOpening` `'night'`），减少动效时不跑。

**n4**：第二朵开完，桥上十盏灯从两头往桥顶成对亮，每对 180，铃 1 – 5，共 900。之后 n6、n7、n9 的夜景和地图地标里的桥都是亮的（看 `ch9-n4` 是否完成）。n5、n8 是熟题型，用它们原来的白天界面。

**n9**：两轮照常，第二朵也要她按"下一朵"。落下后：

1. 700：排和船退场，桥放大到近处，歌剧院从左边滑进来，桥灯慢慢熄（400）。
2. 天上一个大大的 10，桥上十盏灯都暗着。水面上一个 88 px 的大按钮，画着一盏灯，**没有数字**。她按一下：说"十"，亮一盏（左右轮流），天上的数变成 9。**屏幕上只有一个数，它永远等于还没亮的灯数。**
3. 没有时间压力，最快 350 一下。铃：1 1 2 2 3 4 5 6 7 8。
4. 按完 1，灯全亮，大数字和按钮一起淡出。静 600。
   倒数时右上角菜单、左上角 Amber 都在，提示卡缩成 56 px 高放在它们下面，点了说"按一下，数一个。"。手机横过来时按钮放在水面右侧。
5. 放音乐（13.4 秒），同时放 8 朵。

水面线 `sky = 窗高 - max(100, 0.2·窗高)`；基准 `B = min(窗宽, 0.85·sky)`；`atMs = 拍 × 420`（第 0 拍是弱起）。

| 拍 | 第几朵 | 中心（窗宽、sky 的比例） | R / B | 375×812 | 667×375 |
|---|---|---|---|---|---|
| 1 | n1 的 4 | .28、.30 | .165 | 62 | 39 |
| 5 | n2 的 3/2 | .72、.24 | .176 | 66 | 41 |
| 9 | **她的 n3** | .50、.36 | .28 | 105 | 65 |
| 13 | n4 的 1/3/1 | .24、.22 | .176 | 66 | 41 |
| 17 | n6 的 5 | .76、.30 | .176 | 66 | 41 |
| 21 | n9 的 2/3 | .38、.24 | .187 | 70 | 44 |
| 25 | n9 的 1/2/2 | .68、.20 | .176 | 66 | 41 |
| 29 | **她的 n7**，最大，一圈小金星 | .50、.44 | .35 | 131 | 82 |

竖屏上最后三朵换个位置：第 6 朵 (.22、.37)、第 7 朵 (.79、.31)、第 8 朵 (.50、.57)，不然会压住"新年快乐！"和署名；横屏照表，那行字在左边。`firework-show.test.ts` 查没有一朵出界。

- 最后一朵开的时候，天上写"新年快乐！"，下面一行"这一朵是你设计的"。
- 从第一朵起，**点天空哪里，她的烟花就开在哪里**（n3、n7 轮流）。离上一朵**或下一朵节目**不到 700 时，手指下只亮一个小光点。同屏最多三朵，满了先让最老的淡出；最后那朵大的不参与淘汰，它和那行字一直留着。
- 音乐放完就安静下来，点天空还能放。菜单一直在右上角。两朵离得太近时晚开，不丢（手机醒来时积压的也一样）。底部两个按钮：左边"再放一次"（从倒数重来），右边是 `host.actions` 给的下一步（全岛做完时写"烟花岛完成了"，去岛完成页）；从最后一朵开始才出现；竖屏英文放不下时"再放一次"是一个圆图标按钮。
- 每朵在水里有倒影：六条横线，和那朵同一个淡入淡出。
- **已经过关再进来，直接从第 2 步开始。** 菜单里"再玩一次"才回到两轮题。
- `onSolved` 在第二轮点火时就调用，倒数和烟花是奖励。

### 3.7 安全和减少动效

- 任何一秒里新开的烟花 ≤ 2 朵（`ONSET_GAP_MS = 700`，她点的和节目放的算在一起）；淡入不短于 250；闪烁周期 1600，只在 1 和 0.7 之间。
- 天空底色从头到尾不变，没有整屏变亮。烟花是分散的小圆，不是大块亮面。
- 没有爆炸声，`whoosh` 是一条 0.5 秒的软滑音，没有噪声成分。
- 减少动效：没有升空、缩放、下落。积木淡出、整朵烟花 600 淡入，停住。结尾是一张静止的画：三朵依次淡入，隔 700（中间是她的）、桥灯全亮；点天空时她的两朵交换淡入。倒数照样能按。

### 3.8 不变的规矩

没有红叉、计时、分数、失败音。不自动说话；例外是倒数时每按一下说一个数字，这和数积木一样（`AUTO_SPEECH.countNumbers`）。颜色之外都有别的线索：长短、角标数字、虚线格、光线两边的位置。台面上能抓能按的 ≥ 48 px；小屏的紧凑按钮高 44，和全站一样。

## 4 地图上的样子

- **地面** `#D9E0F5`、深色 `#A6B3DE`（月光蓝）。按 `map-looks.test.ts` 的约束算过，八座都算在内：睡着的站数字 3.25 / 2.94、描边 2.59 / 2.37、深色对地面 1.57、招牌绿对地面 2.65（要加进 `SIGN_GREEN_BELOW_3`）、和最近的岛色相差 31°。
- **路**：一串亮点 `sparks`，五个圆由小到大再到小，中间一颗金色；相位 2.8、幅度 0.66。前四站和别的岛最少差 16.18 px，测试下限写 16。
- **地标** `harbour`，150×176，左移 22：一个夜空圆顶，里面是大桥、歌剧院和水。白天的地图上只有它是夜色，一眼认得出。桥抬到第 8、9 站之间的空隙里，不然灯会被这两站挡住。n4 过关桥灯亮，n9 过关里面开一朵烟花。合体岛的地标是木桥（平桥、浅色），两者不像。
- **装饰** `harbour`：绿白渡轮（大）、红浮标（小，在第 3 站旁边，`HARBOUR_SMALL_AT`）、野餐毯（丛）、戴黄冠的凤头鹦鹉（客人，第 5 站旁边）。
- **站标签**：夜色小窗，里面是那一站**第一轮**的半朵烟花（左实右虚）；自由站两边都实。积木颜色用第一轮每边的数：n1 是 3、n2 是 4、n4 是 5、n6 是 3、n9 是 5；自由站用 6 的颜色，写字的地方是 ★ 不是 6（她拼的不一定是 6）。作品册卡片上的数是图里那朵（最后一轮）每边的数。n8 自动画小桥（`mapPictureOf`），n5 写 3=3。
- **招牌** `firework`：一朵两圈的小烟花。
- **不下雪**，没有天气。
- **入口按钮**：右下角圣诞树按钮上面再放一个 58 px 的圆按钮（夜空加小烟花），间隔 10。两个按钮从"开始"上沿往上共 132 px，360×640 放得下。手机横屏（高不到 560，`ENTRY_APART_BELOW`）时它改到右上角，不然会压住地图打开时居中的那一站。点了之后和树按钮一样：滚过去，"开始"改为打开那一站。按钮上的烟花不随过关数变化，做完一站飞过来的小光只让它弹一下。

## 5 岛完成页

- 一扇大夜窗：桥灯全亮，n7 的烟花在中间，n3 的在左上，小一号，相隔 1200 先后开。两朵都开完以后点窗，再放一遍。页面切到后台时不放也不响，回来从头放。
- 标题"新年快乐！"。Amber 不戴圣诞帽。音乐是同一段，放一次，离开就停。
- 按钮"再倒数一次" → `ch9-n9`（直接进倒数）；"回地图"。小屏英文上下排。
- 作品册：每一站的卡片是夜色底加静止的烟花；两张自己设计的写 ★，点开才念出"我的烟花"。

## 6 接口（TypeScript）

### 6.1 内容

```ts
// schema.ts
export interface FireworkRoundSpec {
  readonly rows: ReadonlyArray<number>;   // 亮着的那一半，上→下；自由站 []
  readonly tray: ReadonlyArray<number>;   // 每个数一条
}
// QuestionSpec 新增一种
| { readonly kind: 'firework'; readonly rounds: ReadonlyArray<FireworkRoundSpec>;
    readonly free?: true; readonly ending?: 'bridge' | 'newyear' }
// PictureId 新增 'bridge'
// Puzzle 新增可选字段；别的题没有它，老指纹不变
readonly firework?: {
  readonly rounds: ReadonlyArray<FireworkRoundSpec>;
  readonly lit: 'left' | 'right';
  readonly free: boolean;
  readonly ending: 'bridge' | 'newyear' | null;
};

// content/firework.ts（纯函数）
export const FIREWORK_FREE = { cols: 5, rows: 3 } as const;
export const FIREWORK_MAX = { n: 5, rows: 3, side: 5 } as const;       // side：非自由站每边最多 5
export function fireworkBounds(spec): Bounds;
export function fireworkMaterial(spec, bounds, prefix): BenchState;
export function fireworkSolution(spec, prefix): ReadonlyArray<Command>;
export function fireworkFullRows(tray): ReadonlyArray<ReadonlyArray<number>>;   // 自由站的参考摆法，托盘里的序号
export interface RoundState { readonly rows: ReadonlyArray<ReadonlyArray<number>>; readonly tray: ReadonlyArray<number> }
export function startOf(round): RoundState;
export type DropResult = 'full' | 'short' | 'swapped' | 'too-long';
// back：被换回托盘的条，排在新托盘的最后；'full' 时也可能有
export interface Drop { readonly state: RoundState; readonly result: DropResult; readonly back: ReadonlyArray<number> }
export function dropBar(goal, state, bar, row): Drop;                 // bar 是它在 state.tray 里的位置
// 最短的一步，帮助用；fill 是这一排还要放的数。放满了、自由站：null
export interface NextMove { readonly bar: number; readonly row: number; readonly fill: ReadonlyArray<number> }
export function nextMove(goal, state): NextMove | null;
export function stuckStates(round: FireworkRoundSpec): number;        // 必须是 0
// 自由站：每排放了哪几条（托盘里的序号），从光线往外；空的、超过 5 格、重复用一条都抛错
export function fireworkWork(puzzle: Puzzle, rows: ReadonlyArray<ReadonlyArray<number>>): BenchState;
// 存档 → 每排的数字，从光线往外；不是烟花返回 null。自由站永远三排，空排是 []
export interface PicturedFirework {
  readonly rows: ReadonlyArray<ReadonlyArray<number>>;
  readonly bars: ReadonlyArray<ReadonlyArray<number>>;   // 自由站的序号，重开时用；别的站 []
}
export function picturedFirework(work: BenchState): PicturedFirework | null;
export function fireworkTitleKey({ free, ending }): CopyKey;
```

**材料**（和 `garland` 同一个做法：材料就是成品图，存档不变）

- 普通站：最后一轮的整朵，两半都在台上，托盘空。`cols = 2·max(rows)`，`rows = rows.length`。单位 id `${prefix}-f${排}-${l|r}${i}`，i 从光线数起；左边 x = M-1-i，右边 x = M+i。颜色是这一排的数字；两个拼成的也用合起来的颜色（1 和 2 补好后变成一条 3，和合体岛一样）。
- 自由站：台 5×3，15 个单位都在托盘，id `${prefix}-b${条}-n${数}-${k}`。`solution`：n3 为 5｜4 1｜3 2，n7 为 5｜3 2｜2 1 1 1。
- `question = { kind: 'quantity', target: 单位总数 }`；`display.target = null`；普通站 `solution = []`。
- 自由站可以少放。`onSigned`（`LevelScreen.tsx`）固定报 `matched: true`、`benchCount` 用实际数，不会再判一次。唯一拿作品和 `target` 比的是 `IslandDoneScreen.tsx`，它先取相册，过关后走不到。
- 变体：`lit = attemptVariant % 2 === 0 ? 'left' : 'right'`；自由站永远 `'left'`。

**章节**：`catalog/chapter-9.ts`，就是第 2 节的表；大桥的模板是 `catalog/shapes.ts` 的 `BRIDGE_10`（桥顶 3，两根桥柱各 1，桥面 5）。

`validate`（`assertFireworkRound`、`assertFirework`）查：每个数 1 – 5；每边合计 ≤ 5（自由站除外）；排 ≤ 3；`stuckStates` 为 0；每轮托盘合计大于每边合计（至少一条诱饵）；两排以上时没有一条等于整边合计；自由站托盘合计 = 15 且每条 ≤ 5；最后一轮就是材料。

### 6.2 播放界面

```ts
// screens/FireworkPlay.tsx（画面在 blocks-ui/FireworkStage.tsx），骨架照 SignPlay.tsx
export interface FireworkHost extends SignHost {
  readonly work: BenchState | null;        // 自由站重开时读回
  readonly bridgeLit: boolean;             // ch9-n4 是否完成
  readonly show: ReadonlyArray<Shell>;     // 结尾放的八朵，由 LevelScreen 从相册取
}
// screens/firework-show.ts（纯函数）
export interface Shell {
  readonly rows: ReadonlyArray<ReadonlyArray<number>>;
  readonly mine: boolean;
}
export function showOf(album: ReadonlyMap<NodeId, BenchState>, chapter: Chapter): ReadonlyArray<Shell>;
export interface Shot { readonly atMs: number; readonly shell: number; readonly x: number; readonly y: number; readonly r: number }
export function program(win): ReadonlyArray<Shot>;
export function stillProgram(win): ReadonlyArray<Shot>;               // 减少动效时的三朵
export function mayLaunch(nowMs: number, lastMs: number, nextShotMs: number | null): boolean;   // 两边都要 ≥ 700
export function makeRoom(sky): ReadonlyArray<number>;                 // 同屏最多三朵，先让最老的走
// screens/firework-hints.ts（纯函数）：条放到哪、卡片说什么、帮助指哪里
// blocks-ui
// x、y = 圆心；at = 开花后的毫秒（< 0 挂着但透明，不给就是静止的整朵）；gone 0→1 退场
export function Bloom(p: { rows; size; x?; y?; lite?; mine?; still?; at?; gone?; counts?; hop?; testID? });
export function openBloom(at: SharedValue<number>): void;
export function bloomHeads(rows, size): ReadonlyArray<BloomHead>;     // 每颗大火花在哪，数的时候用
export function Rosette(p);                                            // 云朵、小窗、轮次点用的小烟花
export function Harbour(p: { width; height; waterline; bridge; lamps; bridgeX?; opera?; still?; children? });
export function fireworkGeometry(stage, stop): FireworkGeometry;
```

相册里没有她的作品时（家长跳着开），`showOf` 用那一站的参考摆法，`mine: false`，不写"这一朵是你设计的"。

歌剧院的帆是四分之一圆再用 `scaleY` 压扁；桥拱是只露上半的圆环，外面套 `overflow: hidden`。都只用 View。

### 6.3 声音

```ts
// sound.ts：和 ring 同一路，但直接给键，低音 so 要用
export function ringKey(key: Key, gain?: number, when?: number): CancelStrike;
// sfx.ts 新名 'whoosh'：正弦 220 → 660 Hz，0.5 秒，峰值 0.12，淡入 80 毫秒。没有噪声
// screens/auld.ts，照 carol.ts 的调度方式；半音数从 do 量，low so = -5
AULD_BEAT_MS = 420; AULD_GAIN = 0.7;
[-5,1]
[0,1.5][0,.5][0,1][4,1]   [2,1.5][0,.5][2,1][4,1]
[0,1.5][0,.5][4,1][7,1]   [9,3][9,1]
[7,1.5][4,.5][4,1][0,1]   [2,1.5][0,.5][2,1][4,1]
[0,1.5][-3,.5][-3,1][-5,1] [0,3]
```

32 拍，13.4 秒。《Auld Lang Syne》是传统曲调，词 1788 年，公版。`chimes` 的预热范围下限是 `BELL_DO - 5`，低音 so 和 la 不用等第一次敲才现做。

### 6.4 节日配置

```ts
// screens/holidays.ts
export interface Holiday {
  readonly greeting: CopyKey; readonly entry: CopyKey;
  readonly hat: boolean; readonly snow: boolean;
  readonly music: () => { readonly cancel: () => void };
  readonly button: 'tree' | 'firework';
  readonly entrySound: SfxName;            // ch8 'sleigh'，ch9 'whoosh'
  readonly guestAt: number;                // 客人站在第几站旁边，从 0 数：ch8 5，ch9 4
}
export const HOLIDAYS: Readonly<Partial<Record<ChapterId, Holiday>>>;
```

ch8：帽子、雪、`playCarol`、树。ch9：都没有，`playAuld`、烟花。

### 6.5 文案

| key | 中文 | 英文 | 参数 |
|---|---|---|---|
| `chapter.ch9.title` | 烟花岛 | Fireworks Island | |
| `stop.firework` | 烟花 | Firework | |
| `stop.firework.free` | 我的烟花 | My firework | |
| `stop.firework.newyear` | 跨年夜 | New Year's Eve | |
| `prompt.firework` | 对面放一样多的。 | Put the same on the other side. | |
| `prompt.firework.free` | 做一朵你自己的烟花。 | Make your own firework. | |
| `prompt.firework.count` | 按一下，数一个。 | Tap to count down. | |
| `hint.firework.drag` | 拖一个朋友过去 | Drag a friend across | |
| `hint.firework.free` | 你摆一边，另一边自己长出来 | Build one side. The other side grows | |
| `hint.firework.row` | 这一排是 {n} | This row has {n} | n |
| `hint.firework.use` | 把 {n} 放到对面 | Put the {n} on the other side | n |
| `hint.firework.use.two` | 用 {a} 和 {b} 拼 | Use {a} and {b} | a b |
| `hint.firework.same` | 两边要一样多 | Make both sides the same | |
| `hint.firework.light` | 点火！ | Light it! | |
| `feedback.firework.long` | 多了 {k} 个 | {k} too many | k |
| `feedback.firework.more` | 还差 {k} 个 | {k} more | k |
| `feedback.firework.double` | {n} 和 {n} 是 {t} | {n} and {n} make {t} | n t |
| `feedback.firework.same` | 两边一样多！ | Both sides match! | |
| `feedback.firework.bridge` | 大桥亮灯啦！ | The bridge is lit! | |
| `feedback.firework.free` | 这是你设计的！ | You made this! | |
| `feedback.firework.mine` | 这一朵是你设计的 | You made this one | |
| `firework.light` | 点火 | Light the firework | |
| `firework.next` | 下一朵 | Next one | |
| `firework.again` | 再放一次 | Once more | |
| `firework.sky` | 点天空，放烟花 | Tap the sky | |
| `firework.lamp` | 亮一盏灯 | Light a lamp | |
| `newyear.greeting` | 新年快乐！ | Happy New Year! | |
| `newyear.entry` | 去烟花岛 | Go to Fireworks Island | |
| `newyear.again` | 再倒数一次 | Count down again | |
| `PICTURES.bridge` | 大桥 | Bridge | |

"还差 {k} 个""多了 {k} 个"里的 2 要读"两"：`MEASURE_ZH` 已经管"个"。

## 7 接线

- **内容**：`content/firework.ts`、`catalog/chapter-9.ts` 是新文件；`schema.ts`（`firework` 题型、`Puzzle.firework`、`PictureId 'bridge'`）、`generate.ts`、`bench.ts`、`validate.ts`、`challenge.ts`（`numberOf`；节日岛不进随机题是原有规矩）、`copy.ts`、`catalog/index.ts`（`CONTENT_VERSION = 15`、`CONTENT_CHANGES[15] = []`、`CHAPTERS`、`HOLIDAY_ISLANDS`、`SIDE_ISLANDS`、`ISLAND_SHOWCASE[ch9] = ch9-n7`）。
- **存档**：格式不变。`openerOf`、`nextNodeOf`、`migrate.ts` 本来就按集合写，两座节日岛也成立，没改。`defaultCurrent`（`unlock.ts`）：节日岛做完、或者它的最后一站过了关，先找主路上的站，主路没有了再去另一座没做完的节日岛；家长刚选的站优先（`ProgressState.chosen`，只在内存里，D-200）。
- **节日配置**：`screens/holidays.ts` 一张表，一座岛一行。
- **必须原样通过**：`nextNodeOf('ch6-n10') === null`、奖杯、"所有的岛都完成了！"、ch1 – ch8 的全部指纹、圣诞岛的帽子、雪和歌。

## 8 验收

1. 九站都能在 375×812、360×640、667×375 玩完；没有东西被切掉或叠住；格子 ≥ 30，抓取区 ≥ 48。
2. 每一轮：先放短、先放长、放不下时换、放到左半边、放到空处、两根手指，都不会卡住。
3. 任何时刻离开再回来：没过关从头开始；自由站读回上次点火时的摆法；Boss 过关后直接到倒数。
4. 自由站改三次、点三次火，相册里是第三次的。
5. 结尾放的确实是相册里 n3、n7 的样子；相册缺一张也能放完。
6. 逐帧看：任何一秒新开 ≤ 2 朵，包括她一直快点天空时；天空底色不变。
7. 静音时没有声音；页面切到后台，音乐停；回来以后声音一恢复，从烟花当时的位置接上。没点帮助时，除了倒数的数字不说话。
8. 减少动效下，每一屏静止、完整、好看。
9. 4 倍 CPU 降速：开花和结尾不低于 40 帧；动的 View 不超过 §3.4 的表。
10. 用圣诞岛版本的存档升级：一条不丢；`ch9-n1` 是开的；奖杯和"下一站"不变。例外：别处全部做完的存档，当前站会移到第一座没做完的节日岛（`migrate.ts` `onwardFrom`，原有设计）。
11. 地图：第八座一眼和别的分得开；两个节日按钮在 360×640 不碰"开始"和 ♪。
12. 圣诞岛没有变：帽子、雪、歌、祝福语。

## 9 等 Ted 定的常量

| 常量 | 默认 | 另一个选择 | 在哪里 |
|---|---|---|---|
| `NEW_YEAR_ISLAND_POSITION` | `'append'` 地图最后 | `'after-ch1'` | `catalog/index.ts` |
| `HOLIDAY_ISLANDS` 含 ch9 | 是：第一站一直开，不算奖杯 | 否：像音乐岛 | `catalog/index.ts` |
| `COUNTDOWN_FROM` | 10，一下亮一盏 | 5（拿走岛火箭数过的），桥上要改成 5 盏 | `firework-show.ts` |
| `FINISHED_BOSS_OPENS_AT` | `'countdown'` | `'rounds'` | `FireworkPlay.tsx` |
| `SHORT_BAR` | `'stay'` | `'back'` 短了飘回（非两条不可的那一排仍留下） | `firework-hints.ts` |
| `VARIANT_FLIPS` | true | false 永远补右边 | `content/firework.ts` |
| `BRIDGE_STAYS_LIT` | true | false | `FireworkPlay.tsx` |
| `NEXT_BLOOM_MS` | `null` 只等她点 | 6000 自己走，碰一下重新计时 | `FireworkPlay.tsx` |
| `OWN_STAYS_MS` | 2200 | 自己的烟花停多久 | `FireworkPlay.tsx` |
| `TAP_SKY_LAUNCHES` | true | false 只看不点 | `NewYearShow.tsx` |
| `HEADS_HAVE_FACES` | true | false 只要圆点 | `Bloom.tsx` |
| `ONSET_GAP_MS` | 700 | 只许更大 | `firework-show.ts` |
| `BLOOM_TRAILS` | `'full'` | `'lite'` 低端机 | `Bloom.tsx` |
| `ISLAND_CROWD.ch9` | `'window'` 夜窗 | `'buddies'` | `IslandDoneScreen.tsx` |

## 10 最担心的两件事

1. **烟花太好看，数学没了。** 她可能只等着点火。做法：不补成一样多就没有火柴；开出来的大火花正好 2n 颗，数得清；开花后云朵换成 2n 的数字，卡片说"3 和 3 是 6"；烟花不会自己走，可以一颗一颗点着数。如果她数的时候把淡黄小点也算进去，把 `BLOOM_TRAILS` 改成 `'lite'`。
2. **第二座节日岛弄坏第一座。** 做法：帽子、雪、歌、祝福语、地图按钮先收进 `holidays.ts`，圣诞岛那一行照抄原来的值。
