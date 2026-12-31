# invisible-air-3d 任务交接单

## 1. 当前总目标与验收标准

按 `ANALYSIS.md` 推进首版打磨。A2 已消除浮尘亮度变化对四组无关缓冲区的更新标记，A3 已使默认烘焙的清单和求解器实参与发布配置 512/128/42/48 一致。A4 已按缺少浏览器时的验收口径完成发布页体积拆分、可重复的 Node 计时与缓冲区统计，并验证轨迹优化前后数据相同。A5 已完成启动兼容与键盘冲突修复。Node 下缺失 API 时排布签名保持 1259347111，原生控件空格不会触发播放。真实浏览器启动、原生键盘行为、帧率、GPU 成本和完整书房烘焙仍待验证。

## 2. 已完成改动清单

- 本地基线为 `main` 的 `e9b69f4`。以下工作均保留在工作区，未提交或推送。
- A2（第一轮）在 `particles-check.mjs` 加入组合场景单参数回归。`src/effects.js` 的 `draw()`、`drawDust()`、`burst()` 和 `checkpoint()` 分开处理浮尘、白雾、热场刷新与恢复。`src/paths.js` 的 `display()`、`lift()` 分开处理轨迹、亮点和选中路径。`src/mist.js` 的 `draw()` 去掉尺寸参数，缩放改为独立更新着色器参数。
- A3（第二轮）在 `bake/scene.mjs` 将首轮采样唯一默认值改为 512，限制在 C++ 有符号 32 位整数可表示的范围内，保留最小值 6。`bake/run.sh` 读取本次 `cache/scene.json` 的 `firstBounce` 传给 `cache/baker`。保留 `SAMPLES` 与 `THREADS` 覆盖。未改变 C++ 公式和场景指纹算法。
- `README.md` 新增烘焙工具、发布核对、低采样预览与资产覆盖说明。本轮未改这些烘焙文件。
- A4（2027-01-01）新增 `baseline-check.mjs` 和 `package.json` 的 `baseline` 入口。`inventory()` 核对 HTML、WebP 和内核，`monitor()` 统计版本改变的属性与索引，`measure()` 测 `combined` 预跑、暂停调尾迹和连续步。支持另一份效果模块交替对照，缺 Three.js 时自动退到纯物理。
- A4 在 `src/paths.js` 的 `strokeBatch()` 增加 `pair()`，`push()` 对轨迹两边共享位置和切线计算。未改变顶点布局、样本、索引、绘制顺序或 A2 缓存条件。`particles-check.mjs` 验证历史回绕后左右边的当前及前一步位置和切线。`ANALYSIS.md` 第 4 节为数据及 Top 3 热点，第 7 节含复测步骤。
- A5（2027-01-01）在 `src/start.js` 最先引入 `src/compat.js`。后者为缺少的 `findLast`、`Object.fromEntries`、图片 `decode()` 及媒体查询补回退。`watchMotion()` 兼容旧式监听，`watchPanels()` 在缺 `ResizeObserver` 时捕获详情展开。`startupFailure()`、`src/index.html`、`src/style.css` 增加静态提示、分类错误和重试按钮。没有修改烘焙指纹覆盖的模型和排布文件。
- `src/keyboard.js` 的 `nativeKey()` 供 `src/ui.js` 和 `src/popups.js` 共用，避免控件按键、浏览器组合键和输入法触发快捷键。`src/trend.js` 的 `drawChart()` 用下标取末项。`compat-check.mjs` 加到 `package.json` 的默认测试首项，`map-check.cjs` 和 `interact-check.cjs` 增加浏览器端回归。`ANALYSIS.md` 第 4、5、6、7 节已记录状态和复测方法。

## 3. 已运行验证与真实结果

### A5

- 改前缺失 API 复现 `TypeError: i.decode is not a function` 和 `TypeError: shelves.findLast is not a function`。临时加载发布页 r180 类及 RoundedBoxGeometry，使用当前源码和模拟的图片、2D 画布，禁用这两个方法后仍生成 2560 × 2264、5,196 块、签名 1259347111，与原生查找结果、发布清单一致。没有运行发布页应用逻辑或测真实解码。
- 临时隔离 `keys()` 验证，`SUMMARY` 和 `INPUT` 空格的阻止默认操作次数和播放点击次数均从 1 降为 0。场景空格仍各 1 次。无依赖的 `node compat-check.mjs`、`check.mjs`、`sources-check.mjs`、`surface-check.mjs`、`grid-check.mjs` 和 `npm run --silent baseline` 通过。9 个 JS/MJS/CJS 文件的语法、`git diff --check`、场景指纹和采样核对通过。
- 临时副本 `npm ci` 受 `EPERM` 限制。标准 `npm run build` 报 `Cannot find package 'esbuild'`，标准 `npm test` 通过前两项后在第三项报 `Cannot find package 'three'`。按 `ANALYSIS.md` 第 7 节临时加载 Three.js r180 核心类后 `npm test` 6 项通过，包含粒子 6 组及 JS/Wasm 960 步。
- Playwright Core 1.55.1 的 Chromium `browser-check.cjs`、`map-check.cjs`、`interact-check.cjs` 及 WebKit `interact-check.cjs` 均在启动阶段报 `browserType.launch: Executable doesn't exist`，分别缺少 headless shell 1193 和 webkit-2203。真实 `window.ready`、按键默认行为、画面和重新加载未测。

### A4

- `docs/index.html` 为 7,374,784 B（7.03 MiB），完整 WebP URL 共 6,536,384 B（88.63%）。独立网格文件 0 B，生成模型的 JS 主体 29,168 B，其余 JS 756,016 B，Wasm 编码 3,328 B，CSS 44,316 B，HTML 5,572 B。该页面仍为发布版，不能用于验证当前源码的画面。
- `npm run --silent baseline` 在缺依赖环境通过。5 轮纯物理预跑 96 步中位 391.050 ms，单步均值的中位数 3.826 ms。对临时 HTML 改写贴图、设置 `ROUNDS=0` 均按预期失败。
- 在 Node 24.22.1 加载第 7 节所述的发布页 r180 核心类，用本轮改前的源码副本作对照，预热后交替测 7 轮。第 96 步 5,053 粒浮尘、132 粒白雾、3,289 个热场点、548 个亮点、8,437 段轨迹。标记 1,631,180 B，轨迹占 76.7%。同一步插值新增 0 B，后续 96 步平均 1,727,840.54 B/步。该计数未测 GPU 传输。
- 优先排查贴图体积、物理推进和轨迹准备。本轮优化第三项。每轮暂停调尾迹 120 次，重绘均值的中位数 0.791 → 0.572 ms（−27.7%）。动态几何准备 2.224 → 2.099 ms，物理、历史和几何合计 6.702 → 6.593 ms，后两项范围重叠。未测 FPS，不可用 CPU 时间换算。
- 临时加载 r180 后 `npm test` 5 项通过，含粒子 6 组与 JS/Wasm 960 步。另与改前副本对照 256 帧，所有图层属性及索引逐字节一致，版本、更新范围、绘制范围、可见性、计数、插值量一致。`node --check` 验证本轮 3 个 JS/MJS 文件，`git diff --check`、烘焙指纹和资产未改检查通过。
- 临时副本 `npm ci` 下载 three 返回 `EPERM`。标准构建和测试仍分别报 `Cannot find package 'esbuild'` 和 `Cannot find package 'three'`。Playwright Core 1.55.1 运行 `startup-check.cjs`、`smoothness-check.cjs`、`frame-cost.cjs` 均报 `browserType.launch: Executable doesn't exist`，缺少 Chromium headless shell 1193。系统浏览器报 `Hatch WebGL domain policy is required for browser startup`。

### A2 / A3

- A3 的 `node --check bake/scene.mjs`、`sh -n bake/run.sh`、`sh -n bake/build.sh`、`git diff --check` 通过。`bake/config.mjs` 的 `fingerprint()` 仍匹配 `assets/scene.json`。现有发布资产、锁文件、`docs/` 无改动。
- 临时副本用测试替身隔离场景导出并截取求解器实参，修复前复现 192/48/16/48，修复后 11 组默认值、覆盖值和非法输入检查通过。未设或空值均为 512/128/42/48，显式 192 仍为 192/48/16/48。
- 临时副本执行 `sh bake/build.sh`、`cache/baker 512 3`，真实 C++17 求解器在 4 × 4 合成场景上完成计算，四份 PPM 的尺寸和长度正确。另在临时副本记录 `hemisphere()` 实参，512、192、6、35 四档均与清单计算一致。
- 无替身的 `sh bake/run.sh` 报 `ERR_MODULE_NOT_FOUND: Cannot find package 'esbuild'`。项目缺少 `three`、`playwright-core`，系统未找到 `cwebp`。未执行完整书房烘焙、WebP 编码与成图对比。
- A2 的 `combined` 第 96 步只调亮度 100 → 110，四组无关标记从 1,368,424 B 降至 0 B，浮尘仍刷新。与基线对照 52 帧一致。`node surface-check.mjs` 通过。标准 `npm test` 在第二项报 `ERR_MODULE_NOT_FOUND: Cannot find package 'three'`。临时加载 `docs/index.html` 中 Three.js r180 核心类后，当前源码的粒子 6 组和默认测试 5 项通过。临时测试工具未加入项目。
- A2 浏览器检查通过 `PW_PATH` 找到 Playwright Core 1.55.1，但 `input-check.cjs` 和 `cadence-check.cjs` 启动时报 `browserType.launch: Executable doesn't exist`，缺少 Chromium headless shell 1193。标准构建也缺少 `esbuild`。

## 4. 未完成事项与下一步第一条指令

1. 先执行 `git status --short --branch` 和 `node compat-check.mjs`。按 `ANALYSIS.md` 第 7 节检查依赖。保留 A2–A5 的工作区改动。当前 `docs/index.html` 仍为原发布版，不能验证 A5。
2. 浏览器可用时，对含工作区改动的独立副本运行 `npm ci`、`npm run build`、`npm test`。使用项目外 Playwright 和 `PW_PATH` 对新构建的 dist 跑 Chromium 和 WebKit 的 `map-check.cjs`、`interact-check.cjs`。核对无 findLast 和 decode 时启动成功、排布签名不变、损坏图片提示重试，滑杆和摘要空格不切换播放，场景空格正常。随后补 A4 的浏览器性能数据。
3. 下一项建议 A6。先看 `src/start.js` 的 `frame()` 图鉴分支和 `src/gallery.js` 的 `sample()`，补连续相机重绘时风扇动画回归。再按 `ANALYSIS.md` 给小开度通风补冷暖边界检查和教学说明，保持求解参数不变。

## 5. 关键约束与已排雷结论

- 不派子代理，不提交、不推送。不覆盖已有工作区改动，不重复已完成的 A2/A3/A4/A5，不顺手改动无关模块。
- `bake/run.sh` 成功后会把四张 WebP 和清单复制到 `assets/`，显式低采样同样会覆盖。默认采样只在 `bake/scene.mjs` 定义，直接无参运行 C++ 二进制的 64 次回退不属于脚本路径。
- `bake/config.mjs` 将整个 `package-lock.json`、`bake/bake.cpp` 等纳入输入指纹。不要为补测试工具改根锁文件。自动校验采样和贴图、解除锁文件耦合另属 B2。
- A5 在浏览器入口补缺失 API，未改动 `src/charts.js` 和 `src/model.js`。不要因补兼容而重写资产或绕过烘焙指纹校验。ES2021 与 WebGL 2 仍是运行条件。
- 先前 `npm ci` 受沙箱网络限制出现 `EPERM`。本轮未修改依赖。继续遵守用户的会话上限、交接及保密要求。
