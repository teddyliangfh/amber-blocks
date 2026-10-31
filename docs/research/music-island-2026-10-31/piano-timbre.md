# 音乐岛：钢琴音色怎么从"玩具"走到"像钢琴"（2026-10-31）

范围：接着 [tech-feasibility.md](tech-feasibility.md) §1 的结论（第一期 = 纯 TS 离线合成进 `AudioBuffer`，`renderNote(f0, sampleRate) → Float32Array`，与采样同一播放路径），回答 Ted 的问题"怎么优化钢琴音，让其更接近真实钢琴或电子琴"。没有改任何现有文件；交付两样：本文 + 可听的 A/B 页 [docs/mockups/piano-timbre-lab.html](../../mockups/piano-timbre-lab.html)（四个音色全部在页内离线算出，无外部文件，iPhone Safari 可开）。现稿音色（`music-island-piano.html` 的 `strikeHz`：三角波基音 + 2×/3×/4.02× 正弦、各自指数衰减、低通 f×7 → f×2.2、12 ms 噪声）之所以像玩具钢琴 / 钟琴，是四件事：只有 4 个整数倍部分音、没有非谐拉伸、一段式快速衰减（实测每 0.1 s 掉 8 dB，0.6 s 就没了）、起音没有锤子。下面标 **未核实** 的是没找到一手来源或只有论坛 / 专利的说法；标 **设计值** 的是我定的参数，不是测量。

## 0. 一页结论

- **第一期用 `grand`：加性 / 模态合成**——每个部分音 = 两个阻尼正弦（主音 + 略失谐的余音），频率按 f_n = n·f0·√(1 + B n²) 拉伸，幅度 = 锤击点梳状 × n^-倾斜(力度) × 锤毡低通，用二阶谐振递推算（每样本每部分音每段 2 乘 1 加，不调 `Math.sin`）。C4–C5 13 个键 × 2.6 s 在桌面 Chromium 60 ms（4.6 ms/键），手机估 3–5×（**未核实**），按键时只算按下的那个键，其余后台补。它是四个里唯一同时有"非谐 + 两段衰减 + 锤击"的，实测谱：C4 的 1 – 5 次部分音 0 / −2.7 / −8.1 / −13.6 / −19.4 dB，比率 1.001 / 2.003 / 3.007 / 4.015 / 5.028（拉伸可见），包络 0.5 s −10 dB、1 s −15 dB、2 s −18 dB（先快后慢）。
- **四个音色听起来**（按谱和包络推断，没人用耳朵听过——这是最大的未验证项）：`toy` 清脆、短、像八音盒；`grand` 有"敲"的起音、厚一点、尾音慢慢变暗；`ks` 像竖琴 / 大键琴，基音弱（C4 基音比第 3 次部分音低 16 dB 以上）、带慢慢的涨落；`epiano` 圆、软、带 5 Hz 颤音、重按有"叮"。
- **电钢是备选而不是替代**：DX7 E.PIANO 1 的结构（三对 2 算子 FM，调制器 1 / 1 / 14）在纯 TS 里一样便宜（13 键 110 ms），对 4 岁半孩子未必比三角钢琴差——由 Ted 在手机上听了定。
- **第二期采样**：Salamander（CC-BY 3.0）6 个 mp3 ≈ 425 KB 是现成的；一个八度最省是 3 个文件（C4 / F#4 / C5，变调 ≤ 3 半音）≈ 90 KB @ 96 kbps。Pianobook 的许可**明确禁止**打包进软件 / 采样器，不能用；Iowa 没有正式许可证但写了"任何项目、无限制"；VSCO2 CE 是 CC0 但没有钢琴。
- **常量**：`PIANO_VOICE: 'toy' | 'grand' | 'epiano' | 'samples' = 'grand'`（§6）；`ks` 只留在实验页。

## 1. 钢琴为什么像钢琴：C4–C5 能用的数字

| 特征 | 物理 | 可用数字 | 本页 `grand` 的取值 |
|---|---|---|---|
| 非谐部分音 | 弦有刚度，波速随频率升，部分音"逐次偏高"：f_n = n f0 √(1 + B n²)（Fletcher 1964 的形式，[Edinburgh 学生论文 / Chumnantas 等](https://concept.lib.ed.ac.uk/esjs/article/view/9815) 与 [IOA](https://www.ioa.org.uk/system/files/publications/P%20CHUMNANTAS%20CA%20GREATED%20DM%20CAMPBELL%20INHARMONICITY%20OF%20STEPPED%20STIFF%20STRINGS.pdf) 都用它）。Fletcher/Blackham/Stratton 1962 发现没有非谐性的合成音缺"温暖"（[Wikipedia: Inharmonicity](https://en.wikipedia.org/wiki/Inharmonicity)） | 中音区 B 的量级 10⁻⁴，最高音到 10⁻²（搜索摘要，**未核实**原文页码）。一张按 Steinway D 测量约束插值的表：C3 2.3e-4、**C4 3.1e-4**、A4 6.0e-4、C5 7.5e-4（[Pianoteq 论坛](https://forum.modartt.com/viewtopic.php?id=12942)，**未核实**；同帖另一张纯公式表给 C4 2.7e-3，两者差 8 倍，取小的那张，因为与"中音区 10⁻⁴"一致） | `B(f0) = 3.2e-4 · (f0/C4)^1.2` → C4 3.2e-4、C5 7.4e-4。效果：C4 第 10 次部分音 +1.6 %（≈ +27 音分），第 5 次 +0.4 % |
| 一键 2–3 根弦、微失谐 | 两根弦同相 → 对码桥的力翻倍 → 衰减率翻倍（主音 prompt sound）；反相 → 码桥几乎不动 → 衰得很慢（余音 aftersound）。调音师把同音弦调得略不一样来塑形包络（[Weinreich, KTH 五讲：Two or more strings](https://www.speech.kth.se/music/5_lectures/weinreic/strings.html)） | 失谐 > 约 0.3 Hz 才出"拍"；0.06 – 0.22 Hz 时两弦锁到同一频率、失谐量只决定余音的电平；0.64 Hz 时拍周期略大于 1.6 s（[Mistuned strings](https://www.speech.kth.se/music/5_lectures/weinreic/mistuned.html)）。用毡楔按住第二根弦，声级立刻升近 20 dB（Fig. 6）——余音很"轻" | 余音份额 0.3，相对主音失谐 0.35 Hz × n（**设计值**，落在上面 0.06 – 0.64 Hz 的区间）|
| 两段衰减 | 开头响且快、随后弱且慢——Weinreich 的"钢琴的奇迹"：听感既响又持续（[Loud and sustained](https://www.speech.kth.se/music/5_lectures/weinreic/weinreic.html)） | 我找到的来源都没给 dB/s（JOS 的 [Coupled Strings](https://ccrma.stanford.edu/~jos/pasp/Coupled_Strings.html) 也是定性）。**设计值**：C4 基音主音 τ 0.5 s（1.5 s 内 −26 dB）、余音 τ 3 s；τ_n = τ_1 · n^-0.75（高次先暗）；τ ∝ (C4/f0)^0.6（高音更短） | 实测 C4 包络（每 0.1 s 的 RMS，相对起点）：0 −2 −5 −7 −9 −10 −11 −13 −14 −14 −15 −16 … −19 dB @2.3 s |
| 锤击起音 | 锤毡与弦接触 **4 ms（低音）→ < 1 ms（高音）**；C4 在 p – ff 之间变 ±20 %；接触越短高次部分音越多（[Askenfelt & Jansson, KTH: string contact](https://www.speech.kth.se/music/5_lectures/askenflt/stricont.html)）。锤头本身还有 ~50 Hz 的"回摆"与 ~250 Hz 的"涟漪"振动，C4 forte 测得（[hammer resonances](https://www.speech.kth.se/music/5_lectures/askenflt/hammres.html)） | 没找到"敲击噪声"的频谱数字（**未核实**）；Salamander V3 把锤噪声单独按半音采了一层（[sfzinstruments/SalamanderGrandPiano](https://github.com/sfzinstruments/SalamanderGrandPiano)），说明它可闻且独立 | 7 ms 一阶差分（高通）白噪声 × 0.1 × 力度；1.5 ms 线性起音防咔嗒。250 Hz 以下的"咚"在手机喇叭上听不到，没做 |
| 频谱倾斜随力度 | 线性理论预测 p 与 f 的谱形一样；实测 pp 的谱陡得多——原因是锤毡非线性：越快越硬、接触越短（Hall & Askenfelt 1988，[KTH: compare](https://www.speech.kth.se/music/5_lectures/hall/compare.html)、[nonlinear](https://www.speech.kth.se/music/5_lectures/askenflt/nonlinea.html)） | 没找到 dB/倍频程 数字（**未核实**） | 幅度 ∝ n^-(1.75 − 1.05 v) × 1/(1 + (f/fc)²)，fc = 800 + 1800 v Hz（**设计值**）。C4 部分音数：v 0.2 → 6 个，0.75 → 16，1.0 → 23 |
| 锤击点 | 锤击在弦长的 1/7 – 1/9 处，第 7 – 9 次部分音被压（击在节点）；现代琴 1/7 压掉最不协和的第 7 次，低音区略小于 1/8（[KTH Conklin: where should the hammer strike](https://www.speech.kth.se/music/5_lectures/conklin/whereshould.html)） | 幅度 × \|sin(n π d/L)\| | d/L = 1/7.6 → 第 7、8 次 −33 / −39 dB，第 9 次回到 −31 dB |
| 音板 / 共鸣 | 衰减主要由弦—码桥—音板耦合决定；音板是上千极点零点的线性滤波器，换向合成把它的脉冲响应当激励表（[JOS: Commuted Piano Synthesis](https://www.dsprelated.com/freebooks/pasp/Commuted_Piano_Synthesis.html)）。Salamander 还单独采了"弦共鸣"释放样本 3 层——可闻 | 第一期不做（§2.4 是可选的下一步） | 无 |
| 释放 / 制音 | 抬键制音器压弦，Salamander 的释放噪声按半音采 | 制音时间没找到数字（**未核实**） | 播放端 `gain.setTargetAtTime(0, now, 0.033)`（≈ 100 ms），缓冲区尾 0.25 s 淡出 |

## 2. 纯 TS 离线配方（都在实验页 `RECIPES START … END` 之间，可整段搬进 `src/music-core`）

**2.1 加性 + 非谐 + 两段衰减（推荐，= 模态合成的实现）。** 一个部分音两个"模态"：`y[i] = 2 r cos(w) · y[i−1] − r² · y[i−2]` 生成 `a · r^i · sin(w i)`，r = e^(−1/(τ·sr))，初值取 i = −1、−2 使 y[0] = 0。C4、力度 0.75、48 kHz 的部分音表（由 `grandPartials()` 算出，文档与测试共用同一函数）：

| n | f (Hz) | f/f0 | 幅度 | dB | τ 主音 (s) | τ 余音 (s) |
|---|---|---|---|---|---|---|
| 1 | 261.7 | 1.0002 | 0.396 | −8.0 | 0.50 | 3.00 |
| 2 | 523.6 | 2.0013 | 0.356 | −9.0 | 0.30 | 1.78 |
| 3 | 786.0 | 3.0043 | 0.290 | −10.8 | 0.22 | 1.32 |
| 4 | 1049.2 | 4.0102 | 0.212 | −13.5 | 0.18 | 1.06 |
| 5 | 1313.4 | 5.0200 | 0.136 | −17.3 | 0.15 | 0.90 |
| 6 | 1578.8 | 6.0345 | 0.071 | −23.0 | 0.13 | 0.78 |
| 7 | 1845.7 | 7.0547 | 0.022 | −33.3 | 0.12 | 0.70 |
| 8 | 2114.4 | 8.0815 | 0.011 | −38.9 | 0.11 | 0.63 |
| 9 – 13 | 2385 – 3492 | 9.12 – 13.35 | 0.030 → 0.018 | −30.6 → −34.7 | 0.10 → 0.07 | 0.58 → 0.44 |
| 14, 18, 19 | 3776 – 5250 | 14.4 – 20.1 | ≈ 0.009 | ≈ −41 | 0.07 – 0.05 | 0.41 – 0.33 |

C5 同一力度只剩 11 个部分音（第 7 次 −40 dB，第 8 次低于门限 −42 dB 被丢掉）。成本：16 部分音 × 2 段 × 2.6 s × 48 k ≈ 4 M 次乘加 / 键，桌面 Chromium 实测 4.6 ms/键。

**2.2 模态合成（Adrien 1991 "The missing link"，[Modalys](https://support.ircam.fr/docs/Modalys/3.3/co/Introduction.html)）。** 数学和 2.1 一模一样——一组指数衰减的正弦——区别只在模态表来自测量（频率、衰减、幅度逐个抄自真琴分析）而不是公式。所以升级路径是：拿 Salamander 的 C4 做一次谱分析（§5 的方法）把 `grandPartials` 的表换成测出来的值，代码不变。

**2.3 扩展 Karplus-Strong 离线（Jaffe & Smith 1983，[JOS: Extended Karplus-Strong](https://ccrma.stanford.edu/~jos/pasp/Extended_Karplus_Strong_Algorithm.html)）。** 环路 = 整数延迟 N + 两点平均 `(1−S) y[n−N] + S y[n−N−1]`（S = 0.5 经典；偏离 0.5 拉伸衰减）+ 环路增益 ρ = e^(−1/(τ f)) + 一阶全通调音 `H(z) = (η + z⁻¹)/(1 + η z⁻¹)`，低频相位延迟 (1−η)/(1+η) = Δ，Δ ∈ [0.2, 1.2) 对应 η ∈ (−1/11, 2/3]；激励 = 一个周期的白噪声经动态低通 `H_L(z) = (1−R)/(1−R z⁻¹)`，R = e^(−π L T)（L = 带宽 Hz，600 + 5400 v）和拨点梳状 `1 − z^-(βN)`（β = 1/8）。**离线时延迟线就是数组下标，没有 Web Audio 反馈环里 DelayNode 被钳到 128 帧的限制**（[规范](https://webaudio.github.io/web-audio-api/#DelayNode)）：C5 的环路 91.73 个样本照算，13 个键实测音高误差 ≤ 0.2 音分（48 k 与 44.1 k）。它仍不像钢琴：缺刚度全通链（色散 → 非谐）和锤模型，基音被 1/8 梳状压 8 dB、第 3 – 4 次最响，听感偏竖琴 / 大键琴。做刚度全通链会把调音公式变复杂（延迟随频率变），不值得在第一期做。

**2.4 换向合成（Smith & Van Duyne, ICMC 1995，[JOS 摘要页](https://ccrma.stanford.edu/~jos/Mohonk05/Commuted_Piano_Synthesis_1995.html)）。** 固定力度下整个系统线性时不变，于是把音板 / 箱体 / 房间的大滤波器"换向"到最前面，变成一张激励表（它的脉冲响应），锤子 = 几个随力度变的低通脉冲，弦 = 每个锤 2 – 3 条延迟环。离线最便宜的近似：一段 30 – 60 ms 的带通噪声衰减（假"音板脉冲响应"）与 2.1 或 2.3 的弦卷积——多半天，第一期不做；真要做，用一个 ≈ 10 KB 的真音板 IR 文件（**未核实**是否有可用许可的 IR）比假的好。

## 3. 电钢配方

**Rhodes 的物理。** 音叉式发声体：细钢条 tine + 粗音条 tone bar 组成不对称音叉，电磁拾音器在 tine 对面；tine 靠近拾音器 → "钟"感更重（[Wikipedia: Rhodes piano](https://en.wikipedia.org/wiki/Rhodes_piano)）。tine 是悬臂梁，模态比 1 : 6.27 : 17.5（(4.694/1.875)²、(7.855/1.875)²，[Euler–Bernoulli](https://en.wikipedia.org/wiki/Euler%E2%80%93Bernoulli_beam_theory) 的 β_n L）。tine 端点越靠近拾音器轴线，基音与奇次谐波减少、二次谐波上升（[Shear 2011, UCSB 硕士论文](https://www.mat.ucsb.edu/Masters/GregShearMasters2011_12_5.pdf)；SOS 的评测认为是角度而非距离决定二次谐波——两说并存，**未核实**）。Suitcase 型的"vibrato"其实是左右喇叭交替的颤音 / 自动声像。

**DX7 E.PIANO 1（ROM1A #11）的结构**（[dx7-patches 的 JSON 转储](https://github.com/itsjoesullivan/dx7-patches)；1983 年评测确认算法 5、op2 比率 14 是"叮"的来源，[muzines](https://www.muzines.co.uk/articles/yamaha-dx7/4733)）：算法 5 = 三对独立的 2 算子（2→1、4→3、6→5），反馈 6。op1 载波比率 1、detune +3、输出 99、力度 2；**op2 调制比率 14、输出 58、力度灵敏 7**（越重"叮"越多，EG 速率 95/50/35/78 → 比身体衰得快）；op3 载波 1、输出 99；op4 调制比率 1、输出 89、力度 6；op5 载波 1、detune −7；op6 调制比率 1、detune +7、输出 79、力度 6、键位缩放从 D3 起右侧 −19（高音更纯）。载波 EG 95/20/20/50、电平 99/95/0/0——长而慢的衰减。LFO 正弦速度 15、AM 深度 0（颤音默认关，靠踏板 / 轮）。

**本页 `epiano` 的移植（设计值）**：两对 1:1 身体（载波 ±0.06 % 失谐），调制指数 0.35 + 1.65 v 在 0.5 s 内衰到 12 %（起音亮、尾巴纯）；一对 1:14"叮"，指数 0.8 v²、τ 0.28 s；加 6.27× 的 tine 第二模态（0.06 v、τ 0.2 s）；拾音器不对称 `y = x + 0.25 x²` 后直流阻隔；5.2 Hz、20 % 幅度颤音；电平 0.4 (0.55 + 0.45 v)（FM 自己不会随力度变响）。实测 C4 谱：1× 0 dB、2× −8.6、3× −17.3、13× / 15×（14× 调制的边带）−25 dB；v = 1 时 2× −5.6、边带 −18。另一条 1988 年的 SOS 配方（算法 12、Wurlitzer 式，建议 tine 比率 11 或 13，[muzines: Practically FM](https://www.muzines.co.uk/articles/practically-fm/3945)）可作备选。

## 4. 采样：Salamander 之外

| 库 | 许可 | 钢琴 / 规格 | 一个八度要多大 | 结论 |
|---|---|---|---|---|
| Salamander Grand V3（Alexander Holm） | **CC BY 3.0**（[sfz 仓库](https://github.com/sfzinstruments/SalamanderGrandPiano)；一个第三方仓库称作者站 2022-03-04 起改为公有领域，**未核实**） | Yamaha C5，48 k / 24 bit，16 力度层，小三度一个，锤噪 + 弦共鸣释放样本（原始 1.9 GB，[archive.org](https://archive.org/details/SalamanderGrandPianoV3)） | Tone.js 切片 6 个 mp3 ≈ 425 KB（feasibility §1 表）；自切 3 个 ≈ 90 KB | **第二期首选**；家长区署名一行 |
| University of Iowa MIS | 无正式许可证；页面原话"may be downloaded and used for any projects, without restrictions"，1997 年起免费（[MIS](https://theremin.music.uiowa.edu/MIS.html)） | 型号未写、非消声室录音；pp / mf / ff；2011 前 16/44.1 半音阶，2011 后 24/96 单音 | 自切 3 – 13 个文件，同上 | 可用，但录音是"实验室"味、无释放样本；法务上比 CC 弱 |
| VSCO 2 Community Edition | **CC0**（[Versilian](https://versilian-studios.com/vsco-community/)） | ≈ 3 GB，**没有钢琴**；键盘乐器在另一个 CC0 库 VCSL（[sgossner/VCSL](https://github.com/sgossner/VCSL)），其分类里也没列钢琴（**未核实**是否有 upright） | — | 不做 |
| Pianobook | 自家条款：只能用在"你的音乐作品"里，**明确禁止** 作为 sampler / 芯片 / 软件里的音色集，禁止再分发（[terms-conditions](https://www.pianobook.co.uk/terms-conditions/)） | 很多好钢琴 | — | **不能用**（打包进 app 就是违约） |
| FluidR3_GM（Frank Wen） | MIT（[Debian copyright](https://people.debian.org/~tg/sf/FluidR3Mono_GM/copyright)） | GM 音色 0 的钢琴，sf2 要自己解析或抽出 wav | 抽出来几十 KB | 音质平平、工具链多一环；不做（MusyngKite / FatBoy 是 CC-BY-SA，避开，见 feasibility §1） |

**最小可用集**：3 个文件（C4、F#4、C5，其余键 `playbackRate = 2^(半音/12)` 变调 ≤ 3 半音）→ 6 个（小三度，≤ 1.5 半音，Tone.js 的做法）→ 13 个（不变调）。变调的代价：衰减时间、锤噪声与非谐拉伸一起按比例缩放（3 半音 = 19 % 的时间压缩），给孩子的一个八度 ±1.5 半音几乎听不出，±3 半音能听出但可接受（**未核实**，Ted 在实验页 `samples` 音色里拖一个 C4 文件、把"文件是哪个音"设成 A3 / D#4 就能听变调 ±3 的效果）。**体积**：单声道 96 kbps 2.0 s ≈ 24 KB、64 kbps ≈ 16 KB；13 × 2 s @ 96 k ≈ 312 KB，3 × 2.5 s ≈ 90 KB；AAC-LC m4a 同码率略小（**未核实**），iOS / Android 都解。内存：解码后每键 2.5 s × 48 k × 4 B = 480 KB，13 键 6.2 MB，和合成一样。

**iOS `decodeAudioData` 注意**：用 Promise 形式（MDN 把回调列为 legacy，[BaseAudioContext.decodeAudioData](https://developer.mozilla.org/en-US/docs/Web/API/BaseAudioContext/decodeAudioData)）；传入的 `ArrayBuffer` 用完即被分离，别复用；输出会重采样到 `ctx.sampleRate`。WebKit 历史问题：mp3 的编码器延迟 / 尾部填充导致帧数不对（[bug 228215](https://bugs.webkit.org/show_bug.cgi?id=228215)，报告称 macOS Monterey 修了，iOS 版本 **未核实**）、iOS 10 上某些 mp3 时长翻倍（[bug 157362](https://bugs.webkit.org/show_bug.cgi?id=157362)）、紧接着连续两次解码失败、隔 100 ms 可以（[bug 227636](https://bugs.webkit.org/show_bug.cgi?id=227636)，疑似内存压力）。做法：进岛后串行解码、每个间隔一帧；解码后核对 `buffer.length` 与预期采样数；单音样本前后各留 5 ms 静音再切。

## 5. 怎么评

**手机喇叭先说清楚。** 电话带宽下限 300 Hz，男声基频 150 Hz 丢了仍能听出音高——"缺失基音"效应（[Wikipedia: Missing fundamental](https://en.wikipedia.org/wiki/Missing_fundamental)）；一份 2011 年前后的专利测试称 iPhone 4S 喇叭有效带宽约 300 Hz – 2.4 kHz、最低能出声的约 125 Hz（[USPTO](https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/9033099)，老机型，**未核实**现代机型；没找到独立的测量曲线）。所以 **C4 的 262 Hz 基音在手机上几乎没有，D4 294 Hz 勉强，音高靠 2 – 6 次部分音（523 – 1570 Hz）撑**。评估时看这些：2 – 3 次部分音要强（`grand` 的 2× 只比 1× 低 2.7 dB，`toy` 低 6.8，`epiano` 低 8.6）、起音要有"敲"、尾音先快后慢、不能出"拍"的凹陷（`ks` 的两弦失谐已从 0.3 Hz 收到 0.12 Hz，避免 2 s 内 −20 dB 的零点）、4 kHz 以上别刺（`epiano` 重按时 13× / 15× 边带 −18 dB，要听）。

**家长的 8 条（每条 1 – 5 分，两位家长各在自己手机上、外放、横屏）：** 像钢琴吗 / 不像玩具吗 / 按下去有"敲"的感觉 / 尾音自然变暗 / 快速连按不糊 / 高音不刺耳 / 小星星好听 / 孩子愿意再按一次。实验页的"▶ 小星星"和"等峰值"开关就是给这个用的：等峰值开着时四个音色峰值一样，比的是音色不是音量。

**快速声谱图法。** 实验页自带当前音色 C4 的声谱图（STFT 2048 / 跳 512，0 – 5 kHz，−60 … 0 dB）。把 Salamander 的 `C4.mp3`（[Tonejs/audio](https://github.com/Tonejs/audio/tree/master/salamander)，Ted 自己下载）拖进页面，看三样：部分音的条数与亮度分布（真琴 C4 至少 10 条可见）、高次条暗下去的速度（两段衰减：高次 0.3 s 内暗、低次拖到 2 s）、起音处那道竖线（锤击噪声）。本页 `grand` 的 C4 实测：前 6 条明显，7 – 8 条被梳状压掉，9 – 13 条弱，竖线有。电脑上也可以用 Audacity 的声谱图视图做同一件事。

**决定规则。** 两位家长的"像钢琴"平均 ≥ 4 → `PIANO_VOICE = 'grand'`，第二期不急；`samples`（拖进的 Salamander）比 `grand` 高 ≥ 1 分 → 第二期上 6 个 mp3（+425 KB、署名）；`epiano` 的"孩子愿意再按"更高 → 把 `epiano` 做成音乐岛的第二种琴（一个常量）。都 ≤ 3 → 先调 §2.1 的 `tilt` / `hammerFc` / `after` 三个旋钮再评，不要换方案。

## 6. 建议

**第一期（≈ 1 天纯 TS）：`grand`。** 把实验页 `RECIPES START … END` 里的 `GRAND` / `grandPartials` / `renderGrand`（下面是 TS 版）搬进 `src/music-core/voices.ts`，纯函数，进 `lint:purity`；测试：无 NaN、原始峰值 < 1（v = 1 时 0.90）、自相关测音高 ±2 音分、`grandPartials(C4)` 快照；播放端照 feasibility §1 的 `createPianoPlayer` 草图，解锁后按键懒算（4.6 ms/键）+ 后台补齐，归一化在装载时做（每键峰值 → 0.85 (0.3 + 0.7 v)）。力度：触屏没有力度，先用常量 `PIANO_VELOCITY = 0.75`；以后可按触点面积 / 按键时长映射。

```ts
// src/music-core/voices.ts（草图，与实验页 renderGrand 同一算法）
const TAU = Math.PI * 2;
const C4_HZ = 261.63;
export const GRAND = {
  seconds: 2.6, bC4: 3.2e-4, bSlope: 1.2, strike: 1 / 7.6, floorDb: -42,
  tilt: (v: number) => 1.75 - 1.05 * v, hammerFc: (v: number) => 800 + 1800 * v,
  tauFastC4: 0.5, tauSlowC4: 3.0, tauPartial: 0.75, tauPitch: 0.6, after: 0.3, afterDetune: 0.35,
  attack: 0.0015, noise: 0.007, noiseGain: 0.1, fade: 0.25, gain: 0.5,
} as const;
export interface Partial { readonly n: number; readonly f: number; readonly amp: number; readonly tauF: number; readonly tauS: number }
export function grandPartials(f0: number, sr: number, v = 0.75): ReadonlyArray<Partial> {
  const B = GRAND.bC4 * (f0 / C4_HZ) ** GRAND.bSlope, tilt = GRAND.tilt(v), fc = GRAND.hammerFc(v);
  const floor = 10 ** (GRAND.floorDb / 20), pitch = (C4_HZ / f0) ** GRAND.tauPitch, ps: Partial[] = [];
  for (let k = 1; k <= 40; k += 1) {
    const f = k * f0 * Math.sqrt(1 + B * k * k);
    if (f > sr * 0.45) break;
    const amp = Math.abs(Math.sin(k * Math.PI * GRAND.strike)) * k ** -tilt / (1 + (f / fc) ** 2);
    if (amp < floor) continue; // 梳状零点后面还有响的
    ps.push({ n: k, f, amp, tauF: GRAND.tauFastC4 * pitch * k ** -GRAND.tauPartial, tauS: GRAND.tauSlowC4 * pitch * k ** -GRAND.tauPartial });
  }
  return ps;
}
function noise(seed: number): () => number { // xorshift32，确定性
  let s = seed >>> 0 || 0x9e3779b9;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 2147483648 - 1; };
}
export function renderGrand(f0: number, sr: number, v = 0.75): Float32Array {
  const n = Math.round(GRAND.seconds * sr), out = new Float32Array(n), ps = grandPartials(f0, sr, v), K = ps.length * 2;
  const c1 = new Float64Array(K), c2 = new Float64Array(K), y1 = new Float64Array(K), y2 = new Float64Array(K);
  ps.forEach((p, j) => {
    const stages: ReadonlyArray<readonly [number, number, number]> = [[p.f, p.tauF, p.amp * (1 - GRAND.after)], [p.f + GRAND.afterDetune * p.n, p.tauS, p.amp * GRAND.after]];
    stages.forEach(([f, tau, a], s) => { // y[i] = 2 r cos w · y[i−1] − r² y[i−2]；初值使 y[0] = 0
      const k = j * 2 + s, r = Math.exp(-1 / (tau * sr)), w = TAU * f / sr;
      c1[k] = 2 * r * Math.cos(w); c2[k] = r * r; y1[k] = a * Math.sin(-w) / r; y2[k] = a * Math.sin(-2 * w) / (r * r);
    });
  });
  for (let i = 0; i < n; i += 1) {
    let x = 0;
    for (let k = 0; k < K; k += 1) { const y = c1[k] * y1[k] - c2[k] * y2[k]; y2[k] = y1[k]; y1[k] = y; x += y; }
    out[i] = x * GRAND.gain;
  }
  const na = Math.round(GRAND.attack * sr); for (let i = 0; i < na; i += 1) out[i] *= i / na;
  const rnd = noise(3), nn = Math.round(GRAND.noise * sr); let prev = 0;
  for (let j = 0; j < nn; j += 1) { const w = rnd(); out[j] += GRAND.noiseGain * v * (w - prev) * (1 - j / nn); prev = w; }
  const nf = Math.round(GRAND.fade * sr); for (let i = n - nf; i < n; i += 1) out[i] *= (n - i) / nf;
  return out;
}
```

**常量（Ted 定，各一行）：**

```ts
export const PIANO_VOICE: 'toy' | 'grand' | 'epiano' | 'samples' = 'grand'; // 'samples' = 第二期 Salamander，同一播放路径
export const PIANO_VELOCITY = 0.75; // 触屏没有力度；0.2 – 1，决定亮度与部分音数
```

**第二期：`samples`。** 6 个 Salamander mp3（或自切 3 个）经 `decodeAudioData`，`bufferFor` 换来源 + `playbackRate`，其余不动（feasibility §1）。如果 §5 的决定规则选了合成，第二期改成"把 Salamander C4 测出来的模态表灌回 `grandPartials`"（§2.2），零文件。

**风险 / 未决**：① 没人听过——四个音色的"听起来像什么"是从谱推的；② iOS 是否在 `pointerdown` 里就算用户手势、还是要等 `touchend`（实验页两个都挂了，状态行会显示 `ctx running` 的时刻）；③ 低端 Android 的渲染时间（桌面 `toy` / `epiano` 每 13 键 100 – 130 ms，`grand` 60，`ks` 12；手机 3 – 5× 未核实）；④ 等峰值归一化不等于等响度，评估时注意；⑤ `ks` 基音弱、`epiano` 边带可能刺，都只作对照；⑥ B 的 C4 数值来源是论坛插值，差 8 倍的另一张表意味着"非谐多少才像"要靠耳朵微调（`bC4` 一个常量）。

## 7. 验证记录（2026-11-01，headless Chromium）

- 工具：Playwright 1.64.0-alpha + `chrome-headless-shell` 1223，`--autoplay-policy=no-user-gesture-required`，`file://` 打开实验页，视口 844 × 390（横屏）与 390 × 844。脚本：`scratchpad/verify-lab.js`、`node-recipes.js`、`ks-debug.js`（不在仓库）。
- 控制台错误 0、`pageerror` 0。`AudioContext` 在第一次 `pointerdown` 后 `running`，48 kHz，`baseLatency` 5.3 ms、`outputLatency` 24 – 32 ms。按住 C4 → 正在响 1，抬起 → 0；从 C4 拖到 E4 → 滑奏换键；四个音色按钮与"▶ 小星星"都能触发、14 个音按时间表调度；按键后 0.7 s 内后台补齐 13/13 键。
- `window.__lab.selfTest(sr, v)` 四组（48 k / 44.1 k × v 0.75；48 k × v 0.2 / 1.0）：全部 **无 NaN**；原始峰值（未归一）`toy` 0.06 – 0.31、`grand` 0.23 – 0.90、`ks` 0.21 – 0.84、`epiano` 0.50 – 0.88——都 < 1，不削波；每键缓冲区 `toy` 1.3 s 250 KB、`grand` 2.6 s 488 KB、`ks` 2.0 s 375 KB、`epiano` 2.2 s 413 KB（48 k 单声道 float32）；13 键渲染 `toy` 104 – 126 ms、`grand` 27 – 79 ms（部分音数随力度 6 → 23）、`ks` 11 – 17 ms、`epiano` 102 – 117 ms。
- 谱峰（16384 点 FFT，0.05 s 起）：`grand` C4 1.001× / 2.003× / 3.007× / 4.015× / 5.028×（0 / −2.7 / −8.1 / −13.6 / −19.4 dB），C5 同样拉伸；`toy` 1× / 2× (−6.8) / 3× (−22) / 4.02× (−23)；`epiano` 1× / 2× (−8.6) / 3× (−17) / 13× / 15× (−25)；`ks` C4 3× 最响、1× 不在前五（基音弱，§2.3）。
- 修过的一个 bug：`ks` 的一阶全通写成了 `y = −η x + x[n−1] + η y[n−1]`，低频延迟变成 (1+η)/(1−η)，C5 偏低 69 音分（测得 502.9 Hz）；改为 `y = η x + x[n−1] − η y[n−1]` 后 13 键 × 两种采样率音高误差 ≤ 0.2 音分（自相关法）。
- **没验证**：真机（iPhone Safari / Android Chrome）的解锁时机、喇叭上的听感、低端机渲染时间；`samples` 文件路径只在代码层面走通（没有文件可拖）。
