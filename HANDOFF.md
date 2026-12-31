# 午后书房真实感交接

## 1. 当前总目标与验收标准

按 `REALISM.md` 逐项提升单文件离线书房的真实感。**05 热场与轨迹已实施并通过数值复核，下一项为 06 表面材质。** 06 要分离印刷颜色与微表面响应，按木纹、帘布纤维与书脊金箔控制细节，在同机位同曝光下量化掠视高光和远景稳定性，保持几何、物理、粒子及无关材质无预期外漂移。05 的浏览器画面未验证。

## 2. 已完成改动清单

- 本轮核对时，`main` 与本地 `origin/main` 同指 `96b7acd`，已含 01–04，`src/lamp.js` 已跟踪。05 的四个文件仍在工作区，未提交、未推送。本轮复核未再改动这四个文件，补齐了 `REALISM.md` 的 05 标记、量化结果与复测说明，并更新本文。
- `src/physics.js` 的 `thermalGrid(world,fn,interpolate=false)` 保持默认读数，绘制时可同时取当前和上一步超过 ±0.39 °C 的格点，阈内显示端点置零。未改动 `World.solve()` 或 `World.advance()`。
- `src/effects.js` 的 `draw()` 分开统计当前超阈格点和实际提交点。热场顶点着色器用已有 `lag` 插值，单端退入阈内时保留非零端的圆片范围，避免过早裁掉。
- `src/paths.js` 的 `pathSystem().advance()` 在 `append()` 对应的槽位记录热迹起点与后续中点温度映射色值。`strokeBatch().push()` 逐点写入两侧 `style.w`，−2 表示中性热样本，0 留给风迹。`checkpoint()` 深拷贝热迹历史。选中浮尘仍走原有按 ID 记录的位置历史。
- `particles-check.mjs` 新增冷暖双向跨阈与插帧缓存、热迹逐点颜色与隐藏推进、回绕、重生、撤销、重置回归。05 的运行时改动与测试已一起复核。

## 3. 已运行验证与真实结果

改前取 `96b7acd`，改后取含 05 的工作区。两者在独立临时副本中运行。完整前后表、取样条件和浏览器复测命令见 `REALISM.md` 第 05 节及文末。

- 两版 `npm test` 六项通过，05 含 11 组粒子回归。两组新断言在 04 上分别报 `Thermal threshold interpolation` 和 `Thermal history at tick 92`，05 通过。四个 JS/MJS 文件的 `node --check` 和 `git diff --check` 通过。
- 两种符号、9 组端点、每组 101 个插帧进度，合计 1,818 次。温差绝对值从 0.38 到 0.40 °C 时，五档中心 α 由 04 的恒定 0.00113633 变为 0、0.00028408、0.00056816、0.00085225、0.00113633。退出时由全零变为逆序。此为 CPU 公式估算。匀速冷热交替试验第 120 步，5,337 点由全暖变为冷 1,692、中性 1,784、暖 1,861。
- 临时 `combined` 对照 192 步 266 帧。877,512 个热场样本与 973,532 个热迹中心点符合独立参考，六层无预期外漂移，含选中浮尘 4,953 段。另测中途隐藏、切换世界、撤销后继续，129 次有效属性和索引一致。
- `node solver-check.mjs ../before/src/physics.js` 720 步 10 个检查点逐位一致，JS/Wasm 960 步 12 个检查点一致。`node stress-check.mjs` 通过 120 模拟秒。`node sash-check.mjs` 五档错判合计仍为浮尘 27、光束 213、帘面 254。
- Node 模拟图片与 Canvas。两版均为 234 个网格、245,752 个三角形、178,823 个顶点、1,209 份属性。展开属性和世界矩阵摘要、122 组固定与播放材质程序源码相同。图集签名 1259347111，场景指纹与网格内核摘要通过。
- 临时副本 `npm run build`、`ROUNDS=9 node baseline-check.mjs dist/Invisible-Air-3D.html ../before/src/effects.js`，交换加载顺序复测。HTML 7,379,232 → 7,379,843 B（+611 B），gzip-9 5,169,093 → 5,169,369 B（+276 B）。单内联脚本语法、8 张 WebP、唯一 Wasm 通过。含物理、历史与几何的 CPU 中位数 6.465 → 6.606、6.668 → 6.737 ms/步。
- 热迹历史数组增加 39,688 B，每份检查点另增同量。第 96 步读数 3,289 个温度点，绘制 3,301 点。首次更新标记 1,631,516 B（+336 B），同一步仅插帧 0 B，后续 96 步均值 1,728,198.42 B/步（+357.875 B/步）。
- 临时副本 `npm ci` 报 `EPERM`。本轮用 Node 24.22.1、项目离线页内的 Three.js r180 和缓存 esbuild 0.28.2。锁定版 esbuild 0.25.10 正式构建未复测。Playwright Core 1.55.1 运行 Chromium 的 `geometry-check.cjs`、`playback-check.cjs`、`pixel-check.cjs` 及 Chromium/WebKit 的 `browser-check.cjs`，均报 `browserType.launch: Executable doesn't exist`，缺 Chromium headless shell 1193 和 WebKit 2203。另试本地 Chrome headless shell 报 `shutdown: Operation not permitted (1)`。**浏览器画面未验证**，未测真实离线启动、WebGL 编译、FPS 或 GPU 耗时。

## 4. 未完成事项与下一步第一条指令

1. 先运行 `git status --short --branch` 和 `git diff --stat`，确认 05 是否仍在工作区。将含 01–05 的实际源码、测试和构建输入复制到独立临时目录，留作 06 改前基线。若仍指向 `96b7acd`，直接导出 HEAD 会漏掉 05。
2. 阅读 `src/model.js` 的 `createRoom()`、`src/finishes.js` 的 `detailMap()`、`finishType()`、`layers`，以及 `src/transport.js` 的 `installTransport()`、`customProgramCacheKey` 和 `onBeforeCompile`。先记录木材、书脊、帘布与无关材质的固定和播放程序差异，确认凹凸贴图、UV、粗糙度与金箔掩码的实际来源。优先在运行时着色器内实施 06。
3. 用同机位、同曝光量化近景高光与远景闪烁，检查图鉴、热染色和 GLB 导出。复跑物理、粒子、几何、播放及单页基线，区分预期材质变化与其他漂移。更新两个文档，交接 07 曝光与色调。

**06 可复制开场白**

> 请先读项目根目录 HANDOFF.md 和 REALISM.md，保留已实施的 01–05，以含 05 热场与轨迹的实际工作区副本为基线。本轮实施第 06 项表面材质，分离印刷颜色与微表面响应，按木纹、帘布纤维、书脊金箔限定凹凸和粗糙度扰动。固定桌面与风扇机位的曝光，量化掠视高光和远景稳定性，核对图鉴、热染色、GLB 导出及无关材质，复跑几何、物理、粒子、播放与离线单页基线，记录体积与耗时。更新 REALISM.md 和 HANDOFF.md，写好 07 开场白。浏览器画面未验证请明确标注，区分 CPU 估算与实测。合并命令控制轮数，不派子代理、不提交、不推送、不改发布资产与 docs/。

## 5. 关键约束与已排雷结论

- 不派子代理，不提交、不推送，不改 `docs/`、发布资产或锁文件。不运行 `npm run pages`，不重烘焙。不要绕过 `bake/config.mjs` 和网格内核校验。`src/model.js`、`src/charts.js` 和 `package-lock.json` 等均在烘焙指纹内。
- 木材为 `walnut`，贴图书脊为 `embossed`，皮革使用 `binding`，帘布为 `damask`。避免把书脊的金箔逻辑套到皮革。注意固定与播放着色器缓存、共享材质和图鉴模式，GLB 不携带运行时自定义着色器。
- `model.js` 随机种子在模块级。渲染几何按启动顺序调用 `indexRigid()`，独立导出烘焙几何要用新模块实例。重复调用同一实例的 `createRoom()` 会消耗前次的随机序列。
- 优先用锁定依赖。`ANALYSIS.md` 第 7 节的最小 r180 类集可运行粒子检查，整室材质、几何和构建还需其他类及附加模块。临时验证脚本和产物未纳入仓库。现有 `docs/index.html` 仅供读取依赖，不能代表含 05 的改前包。
