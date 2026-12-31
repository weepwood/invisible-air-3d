# 午后书房真实感交接

## 1. 当前总目标与验收标准

保持单文件离线交付，按 `REALISM.md` 提升建模、光影与物理真实感。01 浮尘窗格遮挡、02 光束与帘面遮挡已在工作区实施。三者应按实际上下窗扇统一投影，五档开度的射线误差受控，02 相对 01 的几何、物理及粒子数据无预期外漂移。下一项为 03 台灯散射。

## 2. 已完成改动清单

- `main` 基线 `0c0e1b4` 已包含推送的 A2–A5。01、02 均未提交，保留整个工作区，包括未跟踪的 `REALISM.md`、`src/sash.js`、`sash-check.mjs`。
- 01 在 `src/start.js` 的 `boot()` 把 `room.sash` 交给 `src/effects.js` 的 `effects()`，仅读取显示高度。单独移动窗扇时只标记浮尘样式。`particles-check.mjs` 已有暂停、上下扇、半影和缓冲版本回归。
- 02 新增 `src/sash.js`，集中窗扇平面、横竖杆宽厚、日光方向与软边参数。`src/effects.js` 的 `drawDust()` 使用 `windowLight()`。体积光与帘面共用 `windowLightGLSL`。
- `src/lighting.js` 的 `light()` 与 `adjust()` 让光束和帘布共用 `sashY`，从实际下扇位置刷新。`src/transport.js` 的 `installTransport()` 只给帘布注入遮挡函数及高度。`src/finishes.js` 的 `backlight` 用世界位置求透射权重。普通表面保留原实时阴影。
- `sash-check.mjs` 新增独立的五档三角形射线、着色器拼接与状态检查。`REALISM.md` 更新 02 结果和正式复测步骤。`HANDOFF.md` 更新交接。

## 3. 已运行验证与真实结果

- 对照为含 01 的工作区副本。Node 24.22.1 临时使用项目离线页内的 Three.js r180 类。`node sash-check.mjs` 五档共 37,195 条射线，光束错判 3,325 → 213，帘面 3,691 → 254，浮尘保持 27。旧公式和单精度着色器函数对照为临时实验，非 WebGL 画面。直边与圆角、五金仍有误差，规则采样会放大横档边缘偏差。
- 模拟图片和 Canvas，234 个网格、245,752 个三角形的展开属性和世界矩阵摘要一致。图集签名 1259347111，场景指纹匹配。192 步 266 帧的六个粒子图层，属性与索引逐字节一致，更新及绘制范围不变。
- 临时加载 r180 后 `npm test` 六项通过，含 JS/Wasm 960 步与七组粒子测试。`node solver-check.mjs` 传入 01 副本的 `src/physics.js` 后，720 步 10 个检查点一致。`node stress-check.mjs` 通过 120 模拟秒。`node --check` 与 `git diff --check` 通过。
- 临时 esbuild 0.28.2 和项目内 r180 对照，单页 7,378,133 → 7,378,770 B（+637 B），gzip-9 增加 398 B。`baseline-check.mjs` 核对内嵌资源与标记量。9 轮动态几何中位 1.940 → 2.112 ms，交换加载顺序后 2.068 → 2.006 ms，无法确认稳定增减。
- 临时副本 `npm ci` 报 `EPERM`。标准 `npm run build` 报 `Cannot find package 'esbuild'`，标准 `npm test` 过前两项后报 `Cannot find package 'three'`。Playwright Core 1.55.1 的 Chromium `geometry-check.cjs`、`playback-check.cjs` 和双引擎 `browser-check.cjs` 报 `browserType.launch: Executable doesn't exist`，缺 Chromium headless shell 1193 和 WebKit 2203。未测正式构建、实际离线启动、WebGL 编译、画面、FPS 或 GPU 耗时。

## 4. 未完成事项与下一步第一条指令

1. 先执行 `git status --short --branch`。完整阅读 `REALISM.md` 及 03 涉及的 `src/effects.js`、`src/lighting.js`、`src/transport.js`、`particles-check.mjs`。保留含 01 和 02 的改前副本作为增量基线。可用正式依赖时按路线图末尾复测。
2. 03 聚焦 `drawDust()` 的 `spill`。现有球心与台灯位置不同，y=1.244 m 处硬切。复用实际灯位及 `pointMask` 的倾斜光锥，软化罩口边界，避免改变发热量实验、太阳遮挡和物理状态。
3. 用固定样本扫描罩口，检查开关灯、发热量独立性、关帘、暂停与插帧。复跑粒子、窗扇、几何、求解器和单页体积对照。更新两份文档并标明实测限制。

**03 可复制开场白**

> 请先读 HANDOFF.md 和 REALISM.md，实施第 03 项台灯散射，让浮尘使用实际灯位和倾斜光锥，验证穿过罩口时亮度连续、关灯后灯光贡献归零、仅调灯泡发热量时照明不变。以含 01、02 的工作区为基线，核对几何、物理、粒子和五档窗扇遮挡，量化离线单页体积与动态几何耗时，更新两份文档并注明未测项。不要派子代理、提交、推送或修改发布资产与 docs/。

## 5. 关键约束与已排雷结论

- 不派子代理，不提交、不推送，不改 `docs/`、发布资产与锁文件。不要运行 `npm run pages`。临时比较包只作度量。01 与 02 的历史体积基线不同，直接对比 HEAD 会混入前两轮改动。
- `model.js`、`charts.js`、`package-lock.json` 等列入 `bake/config.mjs` 指纹。不要绕过校验。`sh bake/run.sh` 成功后会覆盖四张 WebP 及清单。
- 保持 `beam()` 的统计与筛选口径。上推动画期间 `room.sash.position.y` 不一定等于目标值。02 的直接遮挡不包括静态烘焙与日晒热输入。闭帘后光束隐藏，原有弱透帘光保留。`sash-check.mjs` 需支持 `node:module.registerHooks` 的 Node 和完整 three，独立于 `npm test`。只加载 `ANALYSIS.md` 第 7 节的最小类集不足以运行这个几何检查。
