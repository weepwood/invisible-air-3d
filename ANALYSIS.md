# invisible-air-3d 开发与优化分析

2027-01-01 更新，发布基线为本地 `main` 的 `e9b69f4`（`v1.0.0`）。**A2 图层缓存修复、A3 烘焙默认采样对齐、A4 性能基线和轨迹优化、A5 启动与键盘兼容均已在工作区实施**。第 4 节记录结果，第 7 节给出复测方法。浏览器和真机数据仍缺。

## 1. 阶段判定与决策摘要

**已发布可用版，处在首版发布后的打磨期。** 下一版最值得投入的是让新环境能验证发布、消除已复现的多余计算，并改善首次进入和键盘操作。暂时保留网格尺度、物理样本数和默认画质。

| 判断依据 | 仓库证据 |
| --- | --- |
| 用户能独立完成一轮探索 | 5 个机位、8 种交互物件、浮尘/气流/热量三层、追踪与探针、暂停/单步/变速、撤销重置、无界面 PNG、10 类图鉴模型与 GLB 导出。9 个菜单示例外加直达的 `#demo-combined`，5 个对照实验中第一个冻结同一批样本，其余按时间推进。 |
| 已形成可交付版本 | [README](README.md) 提供 [Pages 入口](https://weepwood.github.io/invisible-air-3d/)、[离线版入口](https://github.com/weepwood/invisible-air-3d/releases/latest) 和 5 张实机截图。用户确认已发布。本地 `origin/main`、标签和 HEAD 同指一版，`docs/` 已有完整发布文件。没有独立确认线上响应或 Release 附件内容。 |
| 实现已有一定深度 | `src/` 共 47 个文件。按 `wc -l`，排除生成的 `field/grid-code.js` 后，42 个 JS 文件 5,334 行，C 内核 70 行，CSS 716 行，HTML 93 行，共 6,213 行。另有独立烘焙工具链 708 行。 |
| 有回归体系，维护流程尚未闭合 | 28 个 `*-check.*` 脚本，另有基础测试、浏览器总入口和性能工具。默认 npm 测试运行 6 项。当前本地历史可见两次提交，分别为首发和补充截图，尚无仓库内 CI 工作流，A4 已提供本地性能对照入口。仅凭这段历史不足以判断已进入稳定维护期。 |

### 优先处理的五件事

按影响范围、对下一次发布的影响和证据强度排序。这里没有已证实的全量启动故障或数值崩溃。

| 顺位 | 主要问题 | 首选措施 | 验收信号 |
| --- | --- | --- | --- |
| 1 | 浏览器检查缺少可复现的依赖环境，发布依赖人工同步 | 固定测试工具版本，接入浏览器冒烟和 `docs` 一致性检查 | 干净检出能验收离线页面，过期产物会阻止发布 |
| 2 | 基线中同一步调浮尘亮度会连带更新白雾、热场、轨迹和亮点 | **A2 已实施**，按图层拆分几何缓存失效条件 | 复现用例中四组无关缓冲区的版本增量均为 0 |
| 3 | 基线中重烘焙默认参数与发布资产不同，锁文件又与烘焙强绑定 | **A3 已对齐默认采样**。锁文件耦合和自动校验留给 B2 | 默认值与发布清单一致。显式覆盖后的发布检查仍需人工核对 |
| 4 | 贴图占单文件 88.63%，首次加载与动态场景成本缺少设备基线 | **A4 已建立体积与 CPU 基线**。继续测浏览器启动和真实运动帧 | 桌面和手机均有可比较的启动、帧间隔、模拟步速和画质记录 |
| 5 | 原版本在缺少 `findLast` 时中断加载，空格键会抢占原生控件 | **A5 已补回退、错误提示及按键过滤**，待真实浏览器复测 | 关闭该 API 仍能启动，键盘展开微调时播放状态不变 |

## 2. 架构与数据流

项目是浏览器端 ES 模块应用。运行时没有服务端计算或资源接口。主线程负责输入、仿真、准备几何数据和提交 WebGL 绘制，WebAssembly 加速其中两段网格计算。离线烘焙与浏览器内的空气仿真是两条独立流程。

| 路径 | 职责与关键约束 |
| --- | --- |
| [start.js](src/start.js) 与 [ui.js](src/ui.js) | `boot()` 建立 Three.js、相机、轨道控制、房间和共享状态。UI 通过回调触发 `advance`、机位、重置、截图和失效重绘。地址片段支持 `#view-0` 至 `#view-4`、`#demo-*`、`#lab-1` 至 `#lab-5`。测试借助 `window.ready` 和 `window.air` 观测内部状态。 |
| [physics.js](src/physics.js)、[field/](src/field/)、[fan.js](src/fan.js)、[thermal.js](src/thermal.js) | `World.advance()` 每步推进 1/24 模拟秒。5 × 3 × 4 米空间按 x/y/z 划成 40 × 24 × 32，共 30,720 格，含边界和障碍。速度与温度输运后加入风扇、12 个等效热源/蓄热体和开窗交换，再做 6 轮压力迭代、粒子更新和采样。Wasm 模块复用编译结果，每个世界独占内存，JS 直接读写数组视图。禁用 Wasm 时走 JS 路径。 |
| [measurements.js](src/measurements.js)、[experiments.js](src/experiments.js)、[examples.js](src/examples.js) | 9 个预设测点含随扇头、电机移动的点，12 秒历史最多 289 个采样。自由测点移动后重新累计。对照房间可独立推进，5 秒或 10 秒结束。示例通过相同求解器预跑，组合场景预跑 96 步，期间按耗时让出主线程。 |
| [presentation.js](src/presentation.js)、[playback.js](src/playback.js)、[resolution.js](src/resolution.js) | `frame()` 累积经过时间，按固定步推进，显示层在两个已完成步之间插值。暂停、单步、截图取完整步。流畅播放开关 `autoScale` 控制插帧和阴影程序，像素比一直是 `min(1.55, devicePixelRatio, 2050 / 视口宽度)`。24 步/模拟秒与屏幕 FPS 应分别统计。 |
| [effects.js](src/effects.js)、[paths.js](src/paths.js)、[mist.js](src/mist.js)、[fades.js](src/fades.js) | 初始悬浮 5,100 粒，另有 1,000 个储备，每次拍地毯最多扬起 250 粒。显示密度只筛选可见 ID。气流与热示踪共 320 + 242 条，环形历史支持暂停后回看。普通插帧共享 `lag`，透明度渐变也可只更新着色器参数。 |
| [model.js](src/model.js)、[charts.js](src/charts.js)、[indices.js](src/indices.js)、[lighting.js](src/lighting.js)、[transport.js](src/transport.js) | 程序生成房间、按材质合批、排布光照 UV、压缩刚体重复顶点。这里的 `charts` 处理贴图排布，`transport` 负责烘焙光照与着色器。动态部分还有布料、阴影代理、静态背景复用和镜头后处理。 |
| [index.html](src/index.html)、两份 CSS、[controls.js](src/controls.js)、[picking.js](src/picking.js)、[probe.js](src/probe.js)、[trend.js](src/trend.js) | 原生 DOM、弹层和画布拾取共同处理鼠标、触控、键盘和读数。探针可吸附轨迹或沿视线调整深度。`gallery.js`、`export-model.js`、`fan-clip.js` 处理图鉴、初始房间与带风扇动画的导出。 |

已有的节流值得保留。暂停画面稳定后可以停止请求动画帧，页面隐藏时清空时间积累，静态机位能复用房间颜色与深度。读数常规刷新间隔为 150 ms，滑杆和单步会强制同步。恢复 WebGL 上下文时会重新生成环境光并预热程序。

## 3. 构建、发布与检查覆盖

### 交付链路

1. [package.json](package.json) 定义 `build`、`pages`、`test`、`baseline`。锁文件解析为 Three.js 0.180.0 和 esbuild 0.25.10。常规开发流程为 `npm ci`、`npm run build`、`npm test`。
2. [build.mjs](build.mjs) 先校验 C 源文件摘要和场景输入指纹，再以 `src/start.js` 为入口生成压缩的 ES2021 IIFE。WebP 转为数据 URL，按 `style.css`、`chrome.css` 的顺序注入样式，和脚本一起写入 `dist/Invisible-Air-3D.html`。普通构建可沿用已提交的 Wasm 和贴图。
3. 仅网格内核变化时，[build-grid.mjs](build-grid.mjs) 用 Zig 或由 `CLANG` 指定的编译器重建无外部导入的 Wasm，生成 `src/field/grid-code.js`。场景变化时，[bake/run.sh](bake/run.sh) 通过 Playwright Chromium 导出场景，C++17 多线程程序求解光照，`cwebp` 编码后回写四张贴图和 `assets/scene.json`。
4. `npm run pages` 重新构建并复制单文件、Three.js 许可、空的 `.nojekyll` 至 [docs/](docs/)。README 指定 Pages 来源为 `main /docs`，维护者需把生成文件与源码一起提交。脚本本身不发布 GitHub Release。当前 `dist/`、`cache/`、`test-output/` 均被忽略。

### 脚本清单与缺口

根目录的 28 个后缀检查分为 8 个 MJS 和 20 个 CJS。下表还列出不符合这一命名的入口和工具。脚本数不能代替语句、分支或设备覆盖率。

| 入口 | 实际覆盖 |
| --- | --- |
| `npm test`，6 项串行，失败即停 | `compat-check.mjs` 覆盖运行时降级、启动失败反馈及快捷键。 `check.mjs` 检查基本趋势和极端组合。`particles-check.mjs` 检查显示筛选、历史、控制隔离和几何合法性。`sources-check.mjs` 检查热源、风向、排尘与测点。`surface-check.mjs` 检查插值、分辨率和阴影采样。`grid-check.mjs` 检查 JS/Wasm 一致性、内存隔离与降级。均不启动浏览器。 |
| `node tests.cjs`，每个引擎 15 套 | 默认依次跑 WebKit、Chromium，读取构建后的 HTML。`test.cjs` 贯穿五个实验、控制、图鉴和下载。其余 14 个 `-check.cjs` 中，`browser`、`motion`、`interact`、`probe`、`journey`、`coupling`、`direct` 覆盖离线光照、操作、测点、撤销、联动和触控。另有 `resolution`、`idle`、`playback`、`cadence`、`input`、`context`、`resources` 覆盖画质、休眠、节奏、输入、上下文恢复和资源稳定性。 |
| `npm run baseline` | [baseline-check.mjs](baseline-check.mjs) 核对所选 HTML 内的贴图和 Wasm，分项报告体积。独立计时当前源码的组合场景，支持与另一份效果模块交替对照。缺少 Three.js 时仍运行物理检查。 |
| 单独运行的计算检查 | `stress-check.mjs` 跑 120 模拟秒。`solver-check.mjs` 需要旧版 `physics.js`，对比 720 步。 |
| 未纳入浏览器总入口的 6 项及帧成本工具 | `map-check.cjs` 验证贴图解码回退。`grid-browser-check.cjs` 对比浏览器内两条计算路径。`geometry-check.cjs`、`pixel-check.cjs` 要求旧版 HTML，分别比较几何及 22 组画面。`startup-check.cjs` 测到首次渲染提交，`smoothness-check.cjs` 测实际运动帧间隔，`frame-cost.cjs` 强制刷新阴影并读回像素以单独测绘制成本。 |

`cadence-check.cjs` 使用可控时间戳验证 60/120 Hz 下的连续性。它无法证明设备实际跑到 60/120 FPS。`smoothness-check.cjs` 输出 FPS、p95、p99、每秒步数和绘制量，断言主要约束画质与正确性，没有统一的低帧率失败阈值。`context-check.cjs` 在缺少扩展时会输出 SKIP 并正常退出，汇总应单列跳过项。

## 4. 真实验证结果

### 基线 `e9b69f4`

使用 Node.js 24.22.1、npm 10.9.4。开始时工作树干净，未安装依赖。构建、测试和临时编译使用从 HEAD 导出的独立副本，没有覆盖项目源码、`docs` 或资产。

| 命令或核查方法 | 结果及边界 |
| --- | --- |
| `npm ci --no-audit --no-fund --fetch-retries=0` | **环境阻塞**。获取 `three-0.180.0.tgz` 时沙箱返回 `EPERM`。提权重试的审批请求失败，未完成安装。无法由此认定镜像或锁文件失效。 |
| `npm run build`、`npm test` | **未通过完整流程**。构建报 `ERR_MODULE_NOT_FOUND: Cannot find package 'esbuild'`。测试通过首项后在 `particles-check.mjs` 报 `Cannot find package 'three'`，后续三项另行执行。未运行写入发布目录的 `npm run pages`。 |
| `node check.mjs`、`node sources-check.mjs`、`node surface-check.mjs` | **均通过**。含极端仰角、冷热源、蓄热、探针、插值与像素比等断言。台灯对照中，送风和未送风的局部气温分别约 27.74°C、33.33°C，仅代表测试条件下的模型输出。 |
| `node grid-check.mjs` | **通过**。960 步、12 个检查点，10 组场数组逐字节一致，状态及独立内存和禁用 Wasm 的回退断言通过。交替运行、去掉首轮后，11 组每步均值的中位数为 JS **5.23 ms**、Wasm **4.05 ms**。测的是本机 Node 下整个 `World.advance()`，不含可视化、DOM 或 GPU，不能换算成浏览器 FPS。 |
| `node stress-check.mjs` | **通过**。2,880 步、6,100 个样本槽位，累计扬起 1,423 粒次，排出 221 粒。检查的场值、热源和有界测点历史正常。 |
| `node tests.cjs chromium docs/index.html` | **环境阻塞**。15 套均在加载 `playwright-core` 时停止。另用环境自带的 Playwright 探测 Chromium，浏览器因缺少所需 WebGL 域策略而未启动。未获得 WebGL、WebKit、真机、FPS 或首屏耗时结果。 |
| 语法与内核复核 | 78 个 JS/MJS/CJS 文件通过 `node --check`，两个 shell 脚本通过 `sh -n`，烘焙入口通过 `c++ -std=c++17 -pthread -Wall -Wextra -fsyntax-only bake/bake.cpp`。用 Clang 23.1.8 按构建参数在临时目录生成 Wasm，3,432 字节，仓库内为 2,495 字节。通过内存加载钩子将新模块交给 `grid-check.mjs`，也通过 960 步比对。二进制大小差异本身不说明数值回归。 |
| 发布物静态核对 | 用模板和两份 CSS 重建 HTML 外壳，与 `docs/index.html` 去除脚本后的内容一致。8 张 WebP 各自的完整 Base64 均只出现一次。C 源摘要和场景指纹均匹配，页面包含当前内核及场景指纹，两份 Three.js 许可相同。这些核对无法证明打包后的全部 JS 与当前源码逐字节一致。 |

**补充实验使用已提交的单文件。** 在 Node `vm` 内存中跳过浏览器启动调用，仅为图标初始化提供空 DOM 接口，取出页面内已有的 Three.js 场景类、`World` 和粒子模块。把 `particles-check.mjs` 的导入换成这些内存引用后，原断言主体的五组检查均通过，包括 192 步对照、渐变、轨迹回看和白雾恢复。此结果只覆盖发布包中相应的 CPU 逻辑，不能替代标准源码测试或实际 WebGL 绘制。

未执行完整烘焙、旧版差分和线上部署。访问 README 中的公开地址时，当前访问工具返回通用 404，无法据此判断站点是否可用。发布判断采用用户确认和本地版本证据。

### A2 本轮源码验证（2026-12-31）

先在 [particles-check.mjs](particles-check.mjs#L200-L246) 加入暂停组合场景的回归断言。修复前，预期仅浮尘刷新，实际多出白雾、热场、轨迹和亮点，断言失败。修复后同一断言通过，浮尘 `effect.version` 增加 1，首粒亮度变为原来的 1.1 倍。测试还检查了尾迹长度、热量强度、杯温、台灯、追踪、缩放、推进模拟和隐藏热场后重新显示。

| 命令或核查方法 | 本轮结果 |
| --- | --- |
| `npm test`、`npm run build` | **标准环境阻塞**。`check.mjs` 通过，接着 `particles-check.mjs` 报 `ERR_MODULE_NOT_FOUND: Cannot find package 'three'`。构建缺少 `esbuild`，未生成新版 HTML。 |
| 临时加载 Three.js r180 后运行 `node particles-check.mjs` 和 `npm test` | **粒子 6 组、默认测试 5 项全部通过**，包括插值和 JS/Wasm 960 步对照。用 Node `--import` 加载临时解析钩子，仅将 `three` 指向从 `docs/index.html` 提取的 r180 核心类及常量。应用和测试均使用本轮源码，未修改依赖或发布文件。 |
| 与 `e9b69f4` 源码对照 | **52 帧一致**。包含调参、照度变化、追踪、缩放、插帧、扬尘和撤销。属性和索引逐字节相同，绘制范围、可见性、计数及着色器参数一致。另行验证同一 tick 换世界时热场正确刷新。 |
| `node surface-check.mjs`、改动的 4 个脚本分别执行 `node --check`、`git diff --check` | **均通过**，不需要临时加载钩子。 |
| `node input-check.cjs chromium`、`node cadence-check.cjs chromium` | **浏览器启动受阻**。通过 `PW_PATH` 使用环境提供的 Playwright Core 1.55.1，缺少其要求的 Chromium headless shell 1193。未验证真实滑杆事件与 WebGL 绘制。 |

### A3 烘焙采样验证（2026-12-31）

所有会生成文件的烘焙试验均在临时副本内执行。仓库内的 `assets/`、`docs/`、`package-lock.json` 和 C++ 源码保持原样。

| 检查 | 本轮结果 |
| --- | --- |
| `node --check bake/scene.mjs`、`sh -n bake/run.sh`、`sh -n bake/build.sh`、`git diff --check` | **通过**。`fingerprint()` 仍匹配 `assets/scene.json` 的 `inputs`，发布清单四项仍为 512/128/42/48。 |
| 在临时副本执行 `sh bake/run.sh`，用测试替身提供场景并截取求解器实参 | **修复前复现，修复后 11 组通过**。原默认清单为 192/48/16/48，传入 192。修复后未设、空值、显式 512 和 `5.12e2` 都写入并传入 512。192、6、35 按指定值生效。5、6.5、非法文本和 2147483648 在调用求解器前被拒绝。 |
| `sh bake/build.sh` 后在 4 × 4 合成场景上执行 `cache/baker 512 3` | **通过**。未修改的 C++17 求解器完成三轮反弹和反射探针计算，三份 4 × 4 光照 PPM 和一份 1542 × 3072 探针 PPM 的文件头与数据长度正确。另在临时副本记录 `hemisphere()` 的四次入参，512、192、6、35 四档均与清单公式一致。 |
| 无测试替身的 `sh bake/run.sh` | **环境阻塞**。场景导出时报 `ERR_MODULE_NOT_FOUND: Cannot find package 'esbuild'`。本地项目还缺少 `three`、`playwright-core`，系统未找到 `cwebp`。未完成真实书房导出、整室烘焙、WebP 编码或成图对比。 |

### A4 体积与性能基线（2027-01-01）

#### 单文件构成

本次盘点已发布的 [docs/index.html](docs/index.html)。本地 gzip 级别 9 为 5,167,094 B（4.93 MiB）。原文件按 UTF-8 字节拆分，表中各行互斥，百分比有舍入。

| 内容 | 字节 | MiB | 占原文件 |
| --- | ---: | ---: | ---: |
| 房间材质与窗外场景，patina、atelier、garden、study | 3,750,432 | 3.5767 | 50.855% |
| 烘焙光照与反射探针，day、shade、filtered、probes | 2,785,952 | 2.6569 | 37.777% |
| 独立网格文件（GLB 等） | 0 | 0 | 0% |
| 生成模型的 JS（`src/model.js` 主体） | 29,168 | 0.0278 | 0.396% |
| 其余 JS、Three.js、着色器及内联清单 | 756,016 | 0.7210 | 10.251% |
| Wasm 的 Base64 正文 | 3,328 | 0.0032 | 0.045% |
| CSS 正文 | 44,316 | 0.0423 | 0.601% |
| HTML 外壳，含标签 | 5,572 | 0.0053 | 0.076% |
| **合计** | **7,374,784** | **7.0331** | **100%** |

- 8 张 WebP 原始 4,902,142 B。两行图片按完整数据 URL 统计，正文 6,536,200 B，另有 8 × 23 B 前缀，共 **6,536,384 B（88.63%）**。脚本还输出单张原始和嵌入大小。模型由 [model.js](src/model.js) 创建，GLB 在用户导出时生成。
- 脚本稳定统计 JS 共 785,184 B。上表进一步人工核对这一版的 `model.js` 主体，取 HTML 的字节区间 `[4402678,4431846)`，从最后一张材质 URL 后的 `var ae=Math.PI` 到环境类 `var ll=class extends Wn` 之前。共享几何库、UV 排布、索引压缩和导出器留在其余 JS。重新打包会改变边界，不能套用旧偏移。Wasm 原始 2,495 B，已从 JS 行扣除其编码正文。

#### Node 计时与更新范围

Linux x64，AMD EPYC 9D25，Node 24.22.1，Wasm 内核。计时使用工作区源码，改前对照为本轮开始时含 A2/A3 的独立副本。缺少 npm 依赖，按第 7 节临时加载发布页中 Three.js r180 的核心类。未加载发布页的物理、效果或启动逻辑。每版各预热 1 轮，再交替顺序测 7 轮。以下单位均为 ms，给出各轮指标的中位数和最小至最大值。

| 指标 | 改前 | 改后 |
| --- | ---: | ---: |
| 新建 `World`，已预热 | 4.205（4.053–7.738） | 5.134（4.143–13.657） |
| `combined` 预跑 96 步，物理和粒子历史 | 435.742（419.103–499.864） | 442.094（419.557–470.041） |
| 暂停调尾迹，每次重绘均值 | 0.791（0.721–0.867） | **0.572（0.544–0.695）** |
| `World.advance()` 每步均值 | 3.888（3.812–4.114） | 3.906（3.850–4.087） |
| `World.advance()` 每步 p95 | 4.268（4.162–4.948） | 4.431（4.233–5.031） |
| `fx.advance()` 每步均值 | 0.581（0.565–0.626） | 0.605（0.572–0.667） |
| `fx.draw()` 几何准备均值 | 2.224（2.109–2.635） | **2.099（2.027–2.266）** |
| 物理、历史和几何合计均值 | 6.702（6.486–7.376） | **6.593（6.449–6.997）** |
| 三项合计 p95 | 7.547（6.931–8.914） | 7.404（7.053–10.239） |

固定三层、密度 100%、1440 × 900。第 96 步暂停，在 0.85 和 1.16 间交替调尾迹长度 120 次，取完整步位置。随后第 97–192 步每步推进一次、准备一次几何，插值系数 0.5。使用每轮 96 个样本的第 92 个顺序统计量计算 p95。初始化与预跑分开计时，未涵盖导入、房间生成、解码、让出主线程、DOM 或 WebGL。各行分别取中位数，分项之和可与合计不同。

| 第 96 步首次准备的图层 | 数量 | 两版标记范围 |
| --- | ---: | ---: |
| 气流及热轨迹 | 8,437 段 | 1,251,324 B |
| 浮尘 | 5,053 粒，池容量 6,100 | 262,756 B |
| 热场 | 3,289 点 | 92,092 B |
| 轨迹亮点 | 548 个 | 19,728 B |
| 杯口白雾 | 132 粒 | 5,280 B |
| **合计** | | **1,631,180 B** |

[baseline-check.mjs](baseline-check.mjs) 只计版本增加的属性和索引，按 `updateRanges` 的元素数乘单元素字节数，无指定范围则计整数组。两版同一步插帧均新增 **0 B**，之后 96 步均值均为 **1,727,840.54 B/步**。这是 CPU 请求更新的范围，首次分配、实际总线传输和显存占用未测。

#### 三个优先排查点与本轮选择

1. **单文件贴图。** 两组图片占 88.63%，其中 `shade.webp` 单个数据 URL 达 1,285,451 B。下一步可对照复访缓存和解码，在获得画质证据前保留离线资源与当前编码。
2. **物理推进。** 改前单步 3.888 ms，约占此次 CPU 合计的 58%。组合示例启动还要预跑 96 步。尚未调整网格、压力迭代或粒子数。
3. **轨迹准备。** 轨迹占第 96 步更新范围的 76.7%。[src/paths.js](src/paths.js) 的 `strokeBatch.push()` 原来对左右边重复读取位置并计算切线。本次用 `pair()` 将同一组三维分量写到两个相邻顶点，保留展开符号、索引、着色器和插值。暂停调尾迹的耗时降低 **27.7%**，动态几何准备降低 **5.6%**，合计均值降低 **1.6%**。后两项范围有重叠，p95 的最高值也有上升。效果限于本机 CPU 测试，不能据此声称帧率提高或启动加快。

#### 验证边界

- `npm run --silent baseline` 无依赖路径通过。另测 5 轮纯物理，初始化 9.560 ms，预跑 391.050 ms，每步均值 3.826 ms、p95 4.197 ms。不含粒子历史和绘制准备，与上表分开。临时篡改一张内嵌贴图、传入 `ROUNDS=0` 均触发预期断言。
- 临时加载 r180 后，`npm test` 5 项通过，含粒子 6 组、JS/Wasm 960 步。[particles-check.mjs](particles-check.mjs) 新增历史回绕后左右边位置、切线、前一步数据和方向的断言。另用临时程序对比 192 步共 256 帧，覆盖改尾迹、扬尘、选中、开关图层和插帧。属性和索引数组逐字节一致，版本、更新范围、绘制范围、可见性、计数与插值量一致。语法、`git diff --check` 和烘焙输入指纹核对通过。
- 临时副本的 `npm ci --no-audit --no-fund --fetch-retries=0 --fetch-timeout=10000` 获取 three 时返回 `EPERM`。标准 `npm run build` 缺少 esbuild，标准 `npm test` 在第二项缺少 three。未生成新的 `dist`，未改 `docs/`、`assets/` 或锁文件。
- Playwright Core 1.55.1 下 `startup-check.cjs`、`smoothness-check.cjs`、`frame-cost.cjs` 对发布页的尝试均在启动阶段报 `browserType.launch: Executable doesn't exist`，缺少 Chromium headless shell 1193。另一个系统浏览器报 `Hatch WebGL domain policy is required for browser startup`。**浏览器启动至首次提交、运动 FPS、帧间隔、强制绘制和 GPU 耗时均未测**，不能由 Node 的模拟步耗时换算。

### A5 启动兼容与键盘冲突（2027-01-01）

**复现与修复。** 在改前源码上分别移除图片 `decode()` 和数组 `findLast()`，整室生成先后可复现 `TypeError: i.decode is not a function` 和 `TypeError: shelves.findLast is not a function`。单独执行原 `keys()` 时，焦点在 `SUMMARY` 或 `INPUT` 上按空格，均调用一次 `preventDefault()` 并点击一次播放。修复后两者均为 0，焦点在场景时仍各为 1。

| 路径 | 处理及边界 |
| --- | --- |
| 模块求值和房间生成 | [start.js](src/start.js) 首先引入 [compat.js](src/compat.js)。缺少方法时才以不可枚举属性补齐 `Object.fromEntries`、`Array.prototype.findLast` 和 `HTMLImageElement.prototype.decode`。反向匹配顺序与原排布一致。图片用完成状态和自然宽度判断缓存命中，未完成时监听加载与错误。保留 `model.js`、`charts.js` 原文和烘焙输入摘要。 |
| 交互初始化 | 缺 `ResizeObserver` 时沿用已有窗口缩放、开关面板、折叠重排，并捕获原生 `details` 的 `toggle`。该回退不能观测任意 CSS 尺寸变化。媒体查询支持旧的 `addListener`，缺 `matchMedia` 时按未匹配处理。趋势图按下标读末项，保留测点和向量自身的 `at()`。 |
| 失败反馈 | [index.html](src/index.html) 的加载层在脚本无法执行时仍有启用脚本、更新浏览器与刷新提示。`boot()` 开始后显示加载状态，异常时区分渲染器、场景资源、光照布局和其他错误，保留诊断日志并提供重新加载按钮。ES2021 语法和 WebGL 2 要求不变。 |
| 快捷键 | [keyboard.js](src/keyboard.js) 供 [ui.js](src/ui.js) 与 [popups.js](src/popups.js) 共用。输入、滑杆、可编辑区、选择框、组合输入、已处理事件和浏览器组合键优先。按钮、链接、微调摘要自行处理空格，无需先按 Tab。保留滑杆 Escape 关闭面板、场景空格和 Shift+? 帮助。 |

未发现应用调用 `structuredClone` 或直接创建 `OffscreenCanvas`。发布页内 Three.js 对离屏画布已有能力判断。位图解码和 Wasm 的现有回退保持不变。此次没有给整个第三方库补齐旧运行环境。例如 Three.js 初始化时仍会构造 `AbortController`，在进入 `boot()` 之前就失败时只能看到模板中的静态提示。

**验证结果**

- `node compat-check.mjs` 无需安装依赖。实际移除方法后测试反向查找、首步物理、趋势图末点、图片成功及失败、尺寸和媒体监听、四类错误提示、重试及快捷键过滤。已加入 `npm test` 首项。
- 临时测试用发布页的 r180 核心类和 RoundedBoxGeometry，导入工作区的 `model.js`、`charts.js`，模拟图片与 2D 画布。原生反向查找和缺 `findLast`、`decode` 时的整室排布结果一致。两次均为 **2560 × 2264，5,196 块，签名 1259347111**，其余排布字段也匹配清单。该实验覆盖几何排布，未解码实际 WebP 或绘制像素。
- 临时副本的 `npm ci` 下载 three 仍遇 `EPERM`。标准 `npm run build` 缺少 esbuild。标准 `npm test` 通过兼容检查和基本检查后，在第三项 `particles-check.mjs` 报 `ERR_MODULE_NOT_FOUND: Cannot find package 'three'`。独立执行 `sources-check.mjs`、`surface-check.mjs`、`grid-check.mjs`、`npm run --silent baseline` 均通过。按第 7 节临时加载 r180 后，默认 **6 项全部通过**，含粒子 6 组和 JS/Wasm 960 步。9 个 JS/MJS/CJS 文件的语法、`git diff --check`、场景指纹和采样核对通过。
- [map-check.cjs](map-check.cjs) 新增移除 API 后的启动、签名与像素比较，另模拟图片失败并检查提示和重试按钮。[interact-check.cjs](interact-check.cjs) 新增滑杆、微调摘要与场景空格操作。Playwright Core 1.55.1 运行这两项和 `browser-check.cjs` 时缺少 Chromium headless shell 1193，WebKit 交互测试缺少 webkit-2203，均报 `browserType.launch: Executable doesn't exist`。**未验证真实浏览器的 `window.ready`、键盘默认行为、图片像素与重试加载。** 没有修改 `docs/`、`assets/`、锁文件或烘焙输入。

## 5. 按影响排序的问题与复现依据

### 1　浏览器验收与发布容易脱节

[tests.cjs](tests.cjs) 已能串行调度双引擎，但 `package.json` 和锁文件均未声明 `playwright-core`，README 没有解释如何准备浏览器、设置 `PW_PATH` 或运行完整套件。即使普通 `npm ci` 成功，也不会提供这些额外依赖。`npm test` 可以在没有生成 HTML 的情况下运行，无法发现模板、WebGL、导出或 Pages 文件过期。另一方面，锁文件的 28 个下载地址全部指向同一个镜像，跨网络环境复现依赖这条下载路径。

根目录只见第三方 `THREE-LICENSE.txt`，没有明确项目自身代码、贴图和可导出模型的授权范围。独立 HTML 中能找到 Three.js 的 MIT 标识，完整许可另存于 `docs/`，普通构建只写 HTML。离线包需要核实随附声明，不能从第三方许可推断项目资产的再利用范围。

### 2　浮尘参数变化导致其他图层重复准备数据（A2 已实施）

[ui.js 的 stylePanel()](src/ui.js#L330-L340) 写入 `look.brightness`、开启浮尘并通过 `sliderSync()` 请求重绘。基线用同一串键缓存所有图层，亮度变化会重建轨迹和亮点、重写白雾，即使热场没有重算也会调用 `heat.done()` 标记更新。UI 和物理求解器保持原样。

- [src/effects.js](src/effects.js#L201-L230) 分开判断浮尘、白雾和热场的数据依赖。热场只在可见且世界、模拟步或热量强度变化时重算并标记更新。换世界、清空和撤销会使缓存失效。
- [src/paths.js](src/paths.js#L346-L385) 分开更新轨迹、亮点和选中粒子的路径。改尾迹长度只刷新轨迹，改追踪对象会刷新选中路径和亮点中的时间标记。
- [src/mist.js](src/mist.js#L46-L57) 移除提交雾滴时的尺寸参数。点云共享尺寸参数，轨迹和亮点也独立设置屏幕尺寸与缩放，调整画布无需重传几何数据。

基线与本轮源码均按 `combined` 预设推进到第 96 步，开启三层并固定 1440 × 900，实际有 5,053 粒浮尘、132 个雾滴和 3,289 个热场点。相同参数重复画一次，属性版本不变。仅把亮度从 100 调到 110，按版本增加的属性和索引统计更新范围。浮尘两版均标记 262,756 B，其余四组结果如下。

| 未变的图层 | 基线更新范围 | 修复后更新范围 | 修复后版本增加的属性及索引数 |
| --- | ---: | ---: | ---: |
| 气流与热轨迹 | 1,251,324 B | 0 B | 0 |
| 热场 | 92,092 B | 0 B | 0 |
| 轨迹亮点 | 19,728 B | 0 B | 0 |
| 杯口白雾 | 5,280 B | 0 B | 0 |
| **合计** | **1,368,424 B，约 1.31 MiB** | **0 B** | **0** |

这里统计的是 Three.js 更新范围，未测总线传输量或 GPU 耗时。复测时可开启减少动态效果，进入 `#demo-combined`，确认暂停且 `tick === 96`，在调节面板只拖浮尘亮度，比较 `air.fx.root.children` 中各几何体的属性版本。`cadence-check` 已覆盖普通插帧，`input-check` 会连续更改多项参数，均未隔离这一操作。

### 3　重烘焙默认采样与发布资产不一致（A3 已实施）

[发布清单](assets/scene.json#L12-L15) 的三轮漫反射采样为 512、128、42，台灯采样上限为 48。基线的 `bake/scene.mjs` 和 `bake/run.sh` 各自默认首轮 192。[C++ 求解器](bake/bake.cpp#L217-L239) 读取首个参数，第二、三轮分别除以 4 和 12 后向下取整，至少 6 次。台灯采样上限按首轮采样数除以 3 后向下取整，限制在 6 至 48。直接运行二进制且不传参数时另有 64 的回退值，脚本始终显式传参。

原命令每个有效纹素的三轮漫反射合计采样 256 次，发布配置为 682 次。台灯上限两者均为 48。低采样重烘焙成功后会覆盖四张 WebP 和清单，可能改变间接光、遮蔽与反射噪点。默认对齐后离线计算量增加，具体耗时和成图差异未实测。普通构建直接使用现有贴图。

**实施选择。** [bake/scene.mjs](bake/scene.mjs#L6-L8) 统一默认首轮为 512，校验结果适配 C++ 有符号 32 位整数。[bake/run.sh](bake/run.sh#L5-L9) 从本次生成的 `cache/scene.json` 读取 `firstBounce` 传给求解器。这样清单和实参共用一个值，避免两处默认值漂移，也避免 JS 与 C++ 对原始字符串解析不同。[README.md](README.md#重新烘焙光照) 说明前置工具、发布核对方法、预览命令及覆盖风险。保留显式 `SAMPLES` 和 `THREADS`，低采样预览仍应在独立副本运行。

[bake/config.mjs](bake/config.mjs) 把整个 `package-lock.json` 纳入输入摘要，单加测试依赖也会令构建要求重新烘焙。反过来，采样数、编码命令和结果贴图摘要没有被纳入现有输入校验。运行时 [transport.js](src/transport.js#L164-L172) 会检查布局签名和尺寸，无法识别同尺寸贴图混版。直接往根依赖中加 Playwright 前应先处理这个耦合。

### 4　首次下载、解码和动态绘制有不同的成本（A4 已测体积与 Node CPU）

- **下载与缓存。** `docs/index.html` 为 7,374,784 B（7.03 MiB），本地 gzip 级别 9 为 5,167,094 B（4.93 MiB），线上实际传输量未知。8 张 WebP 原始共 4,902,142 B，Base64 正文占 6,536,200 B，即 HTML 的 **88.6%**。单文件支持双击离线运行，但小幅 JS 更新也会让新版 HTML 再携带全套图片。仅压缩脚本的收益有限。
- **启动与内存。** `boot()` 并行准备房间和光照图，随后预编译两套阴影程序，直达示例还要预跑模拟。三张 2560 × 2264 光照图和一张 1542 × 3072 探针图按每像素 4 字节、每图单份估算约 **84.4 MiB**。这个估算不含材质、深度、帧缓冲和解码副本，也不代表实测显存峰值。将图片外置主要改善缓存，无法单独解决解码占用。
- **动态渲染。** [start.js 第 221–263 行](src/start.js#L221-L263) 中风扇运动、开窗、暖气、可见热层等会阻止房间缓存复用。布料变化会更新两片窗帘的法线，投影物变化会刷新 2048² 阴影。日光散射用 36 个切片，接触阴影部分片元执行 8 次遮挡采样和最多 24 次滤波采样。即使背景复用，[lens.js](src/lens.js#L73-L95) 仍在每次书房绘制时复制整帧，再进行三次宽高各 1/4 的处理和一次全屏合成。烘焙清单的 213,998 个三角面是导出统计，不能当作每帧实际提交量。
- **主线程。** [start.js 第 285–319 行](src/start.js#L285-L319) 把单帧经过时间限制到 170 ms，2× 播放遇到长帧时，连同上次余量，一帧最多可补 9 步。计时实验还可能同步推进对照房间。隐藏图层后物理粒子和轨迹历史仍会推进，才能保留即时回看。降低尘埃显示比例不能消除这些成本。以上是排查顺序的依据，尚未确定哪一项限制真机帧率。

### 5　旧浏览器启动与原生键盘操作（A5 已实施）

- [model.js](src/model.js#L215) 在生成房间时调用 [charts.js](src/charts.js#L92) 的 `layout()`。`findLast()` 的选择方向影响 UV 位置，改成正向匹配会有贴图错位风险。这两个文件均纳入场景输入指纹，本轮在浏览器入口兼容缺失能力。验证结果见第 4 节。
- [controls.js](src/controls.js#L48) 使用原生 `details/summary`。打开风扇面板后，用 Tab 聚焦“朝向与仰角”，按空格应展开微调并保持当前播放状态。滑杆方向键和 Home/End 应继续调值，点击场景移出焦点后空格应恢复播放与暂停功能。
- 页面已有可见焦点、ARIA 状态、减少动态效果和多尺寸触控检查。但自由测点依赖 [picking.js](src/picking.js) 的指针拾取，键盘只能直接选预设点和操作已有深度控件。对照实验虽有双方当前读数，[trend.js](src/trend.js#L36-L38) 的图表文本只概括主线极值。横屏时顶栏考虑左右安全区，侧面板与 [popups.js](src/popups.js#L16-L29) 主要依赖固定边距或窗口宽度。缺口屏遮挡仍需真机验证。

### 6　跨模块修改容易破坏既有行为

`model.js` 817 行，`ui.js` 574 行，`paths.js` 413 行，`start.js` 371 行。最易出错的是模块间存在隐含约定。例如模型的命名节点被烘焙、图鉴和动画共同引用，DOM ID 被模板、事件绑定和测试共同引用，`window.air` 暴露可变内部对象。改名或拆分时需要保留这些调用关系。

网格尺寸、步长和数组排列分散于 `physics.js`、`field/grid.c`、`field/grid.js`、`effects.js`。实验第 120 步的切换、曲线的 288 个间隔也依赖 24 Hz。[transport.js 第 190–216 行](src/transport.js#L190-L216) 用字符串替换注入 Three.js 着色器，未断言每个替换点存在。[shadows.js](src/shadows.js#L68-L85) 包装 `shadowMap.render`。升级依赖时，即使打包成功，画面仍可能悄然变化。

另一个可单独修复的例子是 [start.js 第 319 行](src/start.js#L319)。图鉴分支的逻辑或表达式在 `dirty` 为真时跳过 `gallery3.sample(dt)`。拖动相机连续触发重绘时，风扇动画可能停顿。短路行为可由代码确认，肉眼影响待浏览器验证。

### 7　小开度通风的教学边界需要说明

[thermal.js 第 121–139 行](src/thermal.js#L121-L139) 按窗口上下半段在格内的覆盖量之差计算水平驱动。开度 5%、10% 对应约 4.02、8.03 cm，都落在同一个 12.5 cm 高的网格层内，上下动量近乎相消，换热仍然发生。

用真实 `heatMap` 做单步局部试验，固定 x = −2.205、z = −0.32，沿 24 个格心取样，初速为零，室内 22°C、室外 14°C，步长 1/24 秒。5%、10%、25% 开度下，最大水平驱动增量绝对值约为 6.5 × 10⁻¹⁷、0、0.06455，下部首格温度变化约为 −0.142、−0.284、−0.710°C。这里仅隔离开窗附近的源项，整室仍有压力投影、浮力和其他运动。现有 `sources-check.mjs` 主要对 25% 与 100% 开度验收，适合先补边界说明和测试，谨慎改动模型。

## 6. 可执行的迭代计划

以下验收条件是建议值。先保留当前默认画质、教学结论、双击离线运行和可撤销操作，逐项比较改动前后的结果。

### 立刻可做（小改动高收益）

| 改什么 | 为什么与预期收益 | 风险与验收 |
| --- | --- | --- |
| **A1　补齐测试入口与发布核对。** 在 README 给出已验证的 Node、Playwright 和浏览器版本，先用独立测试工具目录及 `PW_PATH`，增加下方冒烟命令和产物比对。记录镜像可达性及失败排查方法。 | 现有工具已经够做核心验收，可立即降低漏跑浏览器检查和发旧 HTML 的概率。独立安装可避开根锁文件触发重烘焙。 | 独立工具也会漂移，需锁定版本。验收为干净环境能加载离线页面，任意改动生成文件后比对失败。 |
| **A2　已实施图层缓存拆分及粒子回归断言。** | 第 5 节用例中四组无关更新标记从 1,368,424 B 降至 0 B。 | 源码验证通过，真实浏览器验证仍受环境限制，详见第 4 节。 |
| **A3　已对齐默认采样并说明预览方式。** | 默认清单和求解器参数均与现有发布配置 512/128/42/48 一致，详见第 4、5 节。 | 低采样预览仍会覆盖所在副本的资产。发布前按 README 核对四项参数，完整成图对比待具备环境后执行。 |
| **A4　已建立体积和 Node 性能基线，优化轨迹顶点写入。** | 7 轮交替对照中，单改尾迹长度的重绘均值中位数降低 27.7%。第 4 节列出全部结果。 | 浏览器启动、实时时钟和强制绘制检查均受阻。按第 7 节在相同设备至少测 3 轮，记录波动，暂不按绝对 FPS 阻塞发布。 |
| **A5　已补启动兼容和快捷键过滤。** | 缺失 API 时模型排布仍匹配签名 1259347111，滑杆及摘要空格不再触发播放。 | Node 检查通过。需在新构建上用 `map-check.cjs`、`interact-check.cjs` 验证实际启动、错误提示、键盘展开、播放状态及画面。 |
| **A6　补两个小回归。** 图鉴动画先独立采样再判断是否绘制。给开窗增加 0/5/10/15/25/100% 的冷暖测试并标注细缝限制。 | 避免拖动时丢动画时间，也让教学读数边界清晰。 | 保持暂停和弹窗静止。验证连续拖动时扇头四元数变化，书房 tick 不变。小开度先记录源项与换热行为，不改现有物理参数。 |

### 中期迭代

| 改什么 | 为什么与预期收益 | 风险与验收 |
| --- | --- | --- |
| **B1　将检查分层接入 CI。** 每次变更运行构建、默认测试、Chromium 离线冒烟及 `docs` 比对。发布前串行跑双引擎、压力、贴图回退，按变更选择旧版像素、几何或求解器对照。 | 让现有检查真正保护发布。记录 PASS、FAIL、SKIP，保存失败截图和环境信息。 | WebGL 环境和时序会波动。固定浏览器版本，逻辑断言与性能趋势分开。用故意过期的 HTML 验证发布能被拦下。 |
| **B2　拆开烘焙输入和输出校验。** 摘要只覆盖确实影响布局、材质和求解的源文件与相关依赖版本，另存采样、编码参数、工具版本及四张结果图摘要。 | 测试依赖或镜像地址变化不再迫使重烘焙，同时能查出同尺寸贴图混版。 | 遗漏输入会误用旧结果。用三组变更验收，测试工具升级放行，几何变化阻止构建，替换任一输出图阻止发布。 |
| **B3　按实测热点做渲染对照。** 对同一运动时间线分别测关闭镜头效果、减少散射切片、调整阴影成本的实验版本。仅在有效时提供用户主动选择的节能档。 | 区分填充率、阴影与 CPU 负载，给低功耗设备可控的选择。 | 可能改变光束可见性和画面。默认模式通过 `resolution`、`playback`、`pixel` 对照，所有模式保持求解步、粒子池和探针一致，保留高质量截图。 |
| **B4　补齐移动和无障碍路径。** 统一侧栏和弹窗安全区，增加键盘定位测点、对照曲线文字摘要及启动期间不可操作状态。 | 减少横屏遮挡，允许不使用精确指针的用户完成测量与对照。 | 避免焦点被困或频繁播报。用小屏横竖向、带缺口真机、键盘和读屏分别完成选点、调深度、读两条曲线和退出。 |
| **B5　逐步明确模块接口。** 先把机位与快捷键从主流程抽离，为共享状态和动作写 JSDoc。给着色器替换点、模型节点、Wasm 布局及 24 Hz 派生常量加断言。 | 将高风险的隐式依赖变成可在测试中发现的错误，缩小单次改动影响。 | 大规模重排容易影响随机序列、UV 和测试选择器。每次只抽一处，保留现有测试接口，用 `grid-check`、`geometry-check`、`pixel-check` 对照。 |

### 长期方向

| 改什么 | 为什么与预期收益 | 风险与验收 |
| --- | --- | --- |
| **C1　按需增加在线构建。** 从同一入口额外输出带内容摘要的外置资源，离线包继续内联。可先做一次仅改 JS 的两版缓存实验。 | 旧访客可复用未变贴图，线上可单独衡量下载和解码。 | 多入口易分叉，外置增加请求数。只有复访传输明显下降且首访不退化才采用，验证 Pages 子路径、断网离线版和画面一致性。 |
| **C2　仅在主线程实测受限时试验 Worker。** 保持每个房间独立的固定步求解，先试双房对照，用带 tick 的快照同步读数和绘制。 | 可能降低长帧时的输入等待，尤其是 2× 实验。 | 复制数组和线程同步可能抵消收益，离线启动也需验证。先比较输入延迟、p95 帧间隔，再核对同 tick 读数、单步、截图和撤销，可随时退回当前实现。 |
| **C3　围绕教学复现实验扩展。** 导出预设、种子、步数、测点和对照曲线，附模型版本与简化说明。若要讲解细缝双向流，再试相邻层分配动量。 | 便于复现课堂对照，扩展价值可由相同条件是否得到相同结果衡量。 | 模型变化会改变旧曲线和排尘结果。版本化实验格式，保留旧用例，并由项目作者明确代码、素材及导出模型的使用许可。 |

## 7. 下一版的验证命令

### A5 兼容检查

无需依赖即可执行 `node compat-check.mjs`。具备锁定依赖、Playwright 和浏览器后，使用含当前工作区改动的独立副本，按下方配置 `PW_PATH`，对新构建运行以下检查。旧 Pages 没有本轮变更。

```sh
npm run build
npm test
for engine in chromium webkit; do
  node map-check.cjs "$engine"
  node interact-check.cjs "$engine"
done
```

### A4 本地基线

在项目根目录运行。体积检查默认读 `docs/index.html`，会逐一匹配当前 8 张 WebP 和内核。发布候选版传入新 HTML。物理与几何计时始终导入工作区源码，测试不启动浏览器。缺少 `three` 时仍有体积、物理初始化、纯物理预跑、单步、浮尘和热场计数，JSON 的 `markedBytes` 为 `null`，`skipped` 列出未测项。

```sh
npm run --silent baseline
# 构建后核对候选包。默认预热 1 轮，正式测 5 轮，ROUNDS 可覆盖正式轮数
ROUNDS=7 node baseline-check.mjs dist/Invisible-Air-3D.html
```

对照效果模块时，再传一份改前的 `src/effects.js` 路径。保留其同目录依赖、ES 模块配置及所需的 Three.js。两版共用当前物理时钟，每轮调换先后顺序，结果中 `node` 为当前源码、`reference` 为对照。为隔离 A4，旧副本必须包含 A2。直接使用 `e9b69f4` 还会把缓存拆分混入差异。

<details>
<summary>本次离线复测方法（仅限 e9b69f4 发布页和 Node 24）</summary>

沙箱无法安装依赖时，以下临时脚本仅导出已核对的 r180 核心类和常量。字节区间及压缩符号只适用于这一版，摘要不符就停止。它不运行页面的应用代码，不写入依赖目录。常规环境优先使用锁定依赖，发布页更新后无需维护这段临时脚本。

```sh
set -eu
work=$(mktemp -d)
cat > "$work/pages-core.mjs" <<'CORE'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {registerHooks} from 'node:module'
import assert from 'node:assert/strict'
const core=readFileSync('docs/index.html').subarray(49869,272444)
assert.equal(createHash('sha256').update(core).digest('hex'),
 'd3dbd20b966ac03f5e12a2a6c1371de22f64ce5f9b1621c9354fa41d8cb4ef78')
const source=core.toString()+`
export {Xt as BufferAttribute,me as BufferGeometry,Le as ShaderMaterial,
 un as Group,Wn as Scene,re as Mesh,ws as Points,F as Vector3,gt as Vector2,
 oi as DynamicDrawUsage,Pi as NormalBlending,yi as AdditiveBlending,xi as DoubleSide}
export const REVISION="180"`
registerHooks({
 resolve(s,c,next){return s==='three'?{url:'pages:three',shortCircuit:true}:next(s,c)},
 load(u,c,next){return u==='pages:three'?{format:'module',source,shortCircuit:true}:next(u,c)}
})
CORE
# 可选对照。仅在本轮工作区使用，保留 finish() 起的 A2 缓存改动。
# 已用 cmp 确认重建的 paths.js 与本轮改前副本一致。
cp -R src package.json "$work/"
git show e9b69f4:src/paths.js > "$work/release.js"
{
 sed '/^ function finish(/,$d' "$work/release.js"
 sed -n '/^ function finish(/,$p' src/paths.js
} > "$work/src/paths.js"
ROUNDS=7 node --import "$work/pages-core.mjs" baseline-check.mjs docs/index.html "$work/src/effects.js"
NODE_OPTIONS="--import=$work/pages-core.mjs" npm test
```

</details>

### 候选版本和浏览器

以下是后续执行方案，实际执行结果以第 4 节为准。适用于可联网、具备浏览器系统依赖和 WebGL 2 的 POSIX 环境。优先在干净副本执行。示例使用本次环境可识别的 Playwright Core 1.55.1 演示独立安装方式，该版本与本项目的完整组合尚待验证。已有对应工具和浏览器时可直接设置 `PW_PATH`。

```sh
set -eu
npm ci
npm run build
npm test

# 发布前比对已有 Pages 文件，不回写 docs
cmp dist/Invisible-Air-3D.html docs/index.html
cmp THREE-LICENSE.txt docs/THREE-LICENSE.txt
test -f docs/.nojekyll

# 将测试工具放到项目之外，保持根锁文件不变
pw_tools=$(mktemp -d)
npm install --prefix "$pw_tools" --no-save playwright-core@1.55.1
export PW_PATH="$pw_tools/node_modules/playwright-core"
node "$PW_PATH/cli.js" install chromium webkit

# 日常冒烟
node browser-check.cjs chromium docs/index.html
node direct-check.cjs chromium docs/index.html

# 发布前扩展检查，默认读取刚构建的 dist 单文件
node tests.cjs
node stress-check.mjs
node map-check.cjs chromium
node map-check.cjs webkit
node grid-browser-check.cjs chromium webkit
```

下方性能命令默认读取 `dist/Invisible-Air-3D.html`。开发分支尚未同步 Pages 时，`cmp` 失败说明源码构建与待发页面有差异。先用 `dist` 验证候选版本，确认需要发布时再按 README 执行 `npm run pages`，重跑比对。对旧版差分时可从 `v1.0.0` 取基线，向 `geometry-check.cjs` 和 `pixel-check.cjs` 依次传入引擎、旧 HTML、新 HTML。只在预期图像不变时使用严格像素比较。

```sh
RUNS=5 node startup-check.cjs chromium
ROUNDS=3 CASES=sweep,window,combined,stress,scrub node smoothness-check.cjs chromium
W=390 H=844 DPR=3 ROUNDS=3 CASES=combined,stress node smoothness-check.cjs chromium
N=21 node frame-cost.cjs chromium
```

记录浏览器版本、实际渲染后端、画布尺寸、启动中位数、运动 FPS、p95/p99 帧间隔、超过 50 ms 的帧数、模拟步/秒、绘制调用和三角面数。1× 播放应检查能否接近每秒 24 个完整步。60 Hz 的单帧参考预算为 16.7 ms。建议同设备三轮 p95 的中位数相对基线恶化超过 10% 时先复测，积累波动数据后再决定是否阻塞发布。

[launch-options.cjs](launch-options.cjs) 在部分环境允许 Chromium 使用软件渲染。窄视口只是布局和像素负载近似，无法代表手机 GPU。首轮应补一台 Android 和一台 iOS 真机，用同一条组合场景链接检查冷启动、横竖屏切换、持续播放、后台恢复与导出。在线首屏还需单独记录网络传输和首次可见画面，避免把本地 `window.ready` 当作用户等待总时间。
