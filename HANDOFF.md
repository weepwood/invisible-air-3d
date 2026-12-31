# 午后书房真实感交接

## 1. 当前总目标与验收标准

按 `REALISM.md` 逐项提升单文件离线书房的真实感。**07 色调映射与高光已在工作区实施，下一项为 08 阴影过渡。** 08 要量化跨软影与 PCF 边界的影宽、接触偏移和帧耗，核对静帧、播放及上下文恢复，保持几何、物理和粒子基线无预期外漂移。07 的浏览器画面未验证。

## 2. 已完成改动清单

- 本轮开始时工作区干净，`main` 与本地 `origin/main` 均指向 `02cfb65`，已含 01–06。07 未提交、未推送。
- `src/lens.js` 的 `highPass`、`develop` 和 `lens()` 收紧显示空间辉光门限和扩散步距，降低暗部抬升与暖色增益，以预乘白点余量限制辉光和颗粒。四遍绘制、曝光、ACES、图鉴和缓存路径保留。
- `sash-check.mjs` 使用 `light()` 的实际曝光和 `lens()` 交给模拟渲染器的程序，核对曝光、模糊步距、黑位、高光滚降、α 和深度。
- `REALISM.md` 更新 07 状态、四组直方图、白纸和冷热色对照、成本与实机复测步骤。`HANDOFF.md` 更新为本轮进展与 08 开场白。

## 3. 已运行验证与真实结果

改前取 `02cfb65`，两版均在独立临时副本验证。方法和限制详见 `REALISM.md` 第 07 节。

- 运行 `node sash-check.mjs`，新断言套用到 06 在横向模糊步距处失败（0.00347222，预期 0.00297619），07 通过。五档窗扇错判总数仍为浮尘 27、光束 213、帘面 254。两版开帘、半开、闭帘、图鉴曝光分别为 1.078、1.2255、1.373、1.05。
- CPU 估算，桌面机位 960 × 600，固定曝光 1.078。单灯任一通道截断率 0.42205% → 0.00035%，实际闭帘曝光 1.373 下 0.44149% → 0.00330%，整页截断 30 → 0。日光、闭帘关灯和零光黑底均未发生最终通道截断。暗部相对对比上升，整幅均值降低。冷暖探针的红蓝次序无反转。线性空间对照的黑底扩散偏强，未引入 HDR 缓冲。
- 临时 CPU 程序复核预乘边缘和渐变合成，Pillow PNG 编解码通过。Node 模拟渲染器与 Canvas，两版 `render()`、`snapshot()`、图鉴及播放切换顺序一致，均捕获 3 次、复用 2 次。
- 两版 `npm test` 六项通过，含 11 组粒子和 JS/Wasm 960 步 12 个检查点。`node solver-check.mjs ../before/src/physics.js` 720 步 10 个检查点逐位相同，`node stress-check.mjs` 通过 120 模拟秒。临时 `combined` 192 步 266 帧对照，六层属性和索引逐字节相同，版本、范围、着色器、可见性和计数一致。
- 模拟图片和 Canvas。两版 234 个网格、245,752 个三角形、178,823 个顶点、1,209 份属性的展开摘要与世界矩阵一致，122 组固定与播放标准材质源码一致，图集签名 1259347111。
- `npm run build`、`ROUNDS=9 node baseline-check.mjs dist/Invisible-Air-3D.html ../before/src/effects.js` 并交换两版加载顺序。HTML 7,380,467 → 7,380,512 B（+45 B），gzip-9 5,169,551 → 5,169,570 B（+19 B）。单脚本、8 张 WebP、唯一 Wasm、场景指纹与内核摘要通过。初次标记 1,631,516 B，同一步仅插帧 0 B，后 96 步平均 1,728,198.42 B/步。
- 双开场景 CPU 镜头模拟两组中位数 73.552 → 71.729、73.492 → 71.560 ms/帧。物理、历史与几何准备合计 6.567 → 6.687、6.570 → 6.560 ms/步。CPU 模拟不能推算 GPU 帧率。
- 临时副本 `npm ci` 下载 three 时返回 `EPERM`。用 Node 24.22.1、项目离线页内的 Three.js r180 与缓存 esbuild 0.28.2，锁定版 0.25.10 未复测。Playwright Core 1.55.1 运行 Chromium 的 `geometry-check.cjs`、`pixel-check.cjs`、`playback-check.cjs` 及 Chromium/WebKit 的 `browser-check.cjs`，均报 `browserType.launch: Executable doesn't exist`。系统 Chromium 报 `Hatch WebGL domain policy is required for browser startup`。**浏览器画面未验证**，真实 WebGL 编译、离线启动、PNG 下载、帧率和 GPU 耗时未测。

## 4. 未完成事项与下一步第一条指令

1. 先执行 `git status --short --branch && git diff --stat && git log -1 --oneline`，再将实际含 01–07 的源码、测试和构建输入复制到独立临时目录。若 HEAD 仍是 `02cfb65`，只导出 HEAD 会漏掉 07。
2. 读 `src/penumbra.js` 的 `kernel()`、`src/shadows.js` 的 `shadowCasters()`、`src/transport.js` 的 `installTransport()`、`src/lighting.js` 的 `light()`、`src/playback.js` 和 `src/backdrop.js`。先测 y = 0.885 m、x = −2.26 m 两处切换带，固定光照、机位路径与曝光，记录桌沿、椅脚和细网丝的影宽、接触偏移及采样成本。
3. 按 08 校准过渡，检查固定循环和播放展开两条路径，运行 `node surface-check.mjs`、`playback-check.cjs` 和 `context-check.cjs`，对比帧耗。复跑几何、物理、粒子、窗扇与离线单页基线，更新两个文档，交接 09 窗玻璃与庭院。

**08 可复制开场白**

> 请先完整阅读项目根目录 HANDOFF.md 和 REALISM.md，核对并保留已实施的 01–07，以含 07 色调映射与高光的实际工作区副本为基线。本轮实施第 08 项阴影过渡，按 REALISM.md 做最小完整改动。沿桌沿和窗边移动机位，跨 y = 0.885 m 与 x = −2.26 m 分界量化影宽和接触偏移，对照桌沿、椅脚与细网丝，保证固定和播放路径等价。运行 surface-check.mjs、playback-check.cjs、context-check.cjs，复核几何、物理、粒子基线零预期外漂移，量化离线单页增量和耗时。更新 REALISM.md、HANDOFF.md，写好 09 窗玻璃与庭院的开场白。区分 CPU 估算与实测，浏览器画面未验证请明确标注。合并命令控制轮数，不派子代理、不提交、不推送、不改发布资产与 docs/。

## 5. 关键约束与已排雷结论

- 不派子代理，不提交、不推送，不改 `docs/`、发布资产或锁文件。不运行 `npm run pages`，不重烘焙，不绕过场景指纹和网格内核校验。临时对照脚本与构建物未纳入仓库。
- 07 的镜头在 ACES 和粒子混合后执行。08 量影宽时优先隔离阴影因子，再看合成图，避免把辉光或颗粒当成半影。图鉴绕过镜头，闭帘关灯有透帘光、夜间底光和补光。真正的零光黑底只用于 07 的隔离试验。
- 当前太阳阴影为 2048²，范围 7.4 × 6.3 m，投影深度跨度 15.5 m。原软影搜索 8 次、过滤 24 次，半径 3.5–36 mm。08 修改阴影时标准材质片元源码可能按预期变化，需要与几何、顶点程序和其他通道分别核对。
- `model.js` 的随机种子在模块级。几何对照按启动顺序调用 `indexRigid()`，独立烘焙几何导出需新模块实例。优先使用锁定依赖，`ANALYSIS.md` 第 7 节的最小类集不足以构建整室。`docs/index.html` 不能直接充当 07 改前包。
