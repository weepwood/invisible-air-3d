# 空气中的世界 · 午后书房 3D

在一间有阳光、窗帘和老式风扇的书房里，观察空气怎样带走热量和尘埃。

**[进入书房](https://weepwood.github.io/invisible-air-3d/) · [摇头、开窗与多热源同时运行](https://weepwood.github.io/invisible-air-3d/#demo-combined) · [下载离线版](https://github.com/weepwood/invisible-air-3d/releases/latest)**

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

`src/field/grid.c` 的 WebAssembly 模块已内嵌，浏览器禁用 WebAssembly 时可使用 JavaScript 实现。仅修改网格内核后需要用 Zig 或 Clang 运行 `node build-grid.mjs` 重建模块。光照贴图随项目提供，若变更模型或烘焙输入，可用 `sh bake/run.sh` 重新烘焙。

本项目使用 [Three.js](https://threejs.org/)，许可声明见 [THREE-LICENSE.txt](THREE-LICENSE.txt)。
