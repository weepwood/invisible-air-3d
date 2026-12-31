# 空气中的世界 · 午后书房 3D

在一间有阳光、窗帘和老式风扇的书房里，观察空气怎样带走热量和尘埃。

**[进入书房](https://weepwood.github.io/invisible-air-3d/) · [摇头、开窗与多热源同时运行](https://weepwood.github.io/invisible-air-3d/#demo-combined) · [下载离线版](https://github.com/weepwood/invisible-air-3d/releases/latest)**

[![书房实际界面，三档风扇摇头、开窗和多热源同时运行](screenshots/combined.jpg)](https://weepwood.github.io/invisible-air-3d/#demo-combined)

## 项目截图

以下画面均截自运行中的网页。点击图片进入对应场景，按 F 进入沉浸模式。

| 风扇摇头与送风轨迹 · 按 4 看近景 | 开窗与冷热对流 · 按 5 看窗边 |
| :---: | :---: |
| [![风扇近景，青色气流沿扇头方向移动](screenshots/fan.jpg)](https://weepwood.github.io/invisible-air-3d/#demo-sweep) | [![窗帘之间的上推窗与室外光线](screenshots/window.jpg)](https://weepwood.github.io/invisible-air-3d/#demo-heat) |
| **台灯散热** | **热饮与杯口白雾** |
| [![灯罩上方的暖色气流](screenshots/lamp.jpg)](https://weepwood.github.io/invisible-air-3d/#demo-lamp) | [![木桌上的热咖啡和随气流上升的白雾](screenshots/cup.jpg)](https://weepwood.github.io/invisible-air-3d/#demo-cup) |

## 试一试

- 点风扇旁的「摇头」，观察青色尾迹如何随扇头移动。点风扇可调节档位、仰角和摇头范围。
- 点窗户，拖动开度或改变室外温度。叠加「热量」图层，观察不同温度的空气从哪里进出。
- 在「物件」里开启暖气、点亮台灯、给杯子续热饮或模拟有人就坐。用「探针」测量局部风速和气温。
- 点「实验」查看五个对照实验。空格暂停或继续，句号单步前进，数字键 1–5 切换机位。

本项目使用简化的教学模型，用于观察趋势。读数仅代表模拟条件。

## 运行

使用支持 WebGL 2 的浏览器。可直接打开 [docs/index.html](docs/index.html)，页面内嵌模型、光照贴图和程序，离线使用无需服务器。系统开启减少动态效果时页面默认暂停。

使用 Node.js 和 npm 从源码构建。

```sh
npm ci
npm run build
npm test
```

单文件位于 `dist/Invisible-Air-3D.html`。GitHub Pages 从 `main` 分支的 `/docs` 发布。更新页面时，运行 `npm run pages` 并将源码和生成的 `docs/index.html` 一起提交。

## 运行原理

空气网格为 40 × 24 × 32，每个模拟秒计算 24 步。流畅播放使用相邻两步的状态绘制连续运动，探针和实验读数取完整模拟步。暂停、单步或保存图片时显示精确的模拟时刻。播放时画布保持原有静帧像素密度，不随负载降低分辨率和粒子显示比例。

`src/field/grid.c` 的 WebAssembly 模块已内嵌，浏览器禁用 WebAssembly 时可使用 JavaScript 实现。仅修改网格内核后需要用 Zig 或 Clang 运行 `node build-grid.mjs` 重建模块。

### 重新烘焙光照

普通构建沿用仓库内的贴图。变更模型或烘焙输入后，除了 `npm ci`，还需准备 Playwright Core 及配套 Chromium、C++17 编译器和 `cwebp`。若 Playwright Core 单独安装，可将 `PW_PATH` 指向其包目录。

```sh
sh bake/run.sh
```

默认与[发布清单](assets/scene.json)一致，三轮漫反射分别采样 512、128、42 次，台灯采样上限为 48 次。发布前若需重烘焙，可用 `SAMPLES=512 sh bake/run.sh` 明确覆盖环境中的设置。用 `node -p "require('./assets/scene.json')"` 核对 `firstBounce`、`secondBounce`、`thirdBounce`、`lampSamples` 四项。

**烘焙成功会覆盖 `assets/` 中的四张光照贴图和 `scene.json`。** 若要用较快的 `SAMPLES=192 sh bake/run.sh` 预览，请在独立副本中运行。预览的三轮采样为 192、48、16 次，台灯上限仍为 48 次。

本项目使用 [Three.js](https://threejs.org/)，许可声明见 [THREE-LICENSE.txt](THREE-LICENSE.txt)。
