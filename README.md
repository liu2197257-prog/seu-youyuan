# 六朝松 · 最后一排

东南大学四牌楼校史题材的 3D 纸艺风解谜游戏。玩家带着一枚「年轮珀」穿过五个时期，
替留在六朝松里的记忆，找回他一生都没看懂的位置。

- 完整版：**1.16**（五章 + 尾声，连续推进）
- 形态：**单文件** `dist/index.html`（HTML/CSS/SVG/three.js/贴图/音频全部内嵌，无外部请求）
- 在线试玩：**https://liu2197257-prog.github.io/seu-youyuan/**

## 怎么玩

1. 解压后**双击 `开始游戏.cmd`**（或直接打开 `dist/index.html`）；
2. 推荐 Chrome / Edge，无需安装、无需联网；
3. 手机建议横屏；开场用摇杆移动，电脑可用 WASD / 方向键；
4. 解谜时先在物品栏点选道具，再点目标使用；
5. **声音默认关闭**：点左上角齿轮菜单 →「声音」开启；
6. 当前版本关闭页面后不保存进度。

更细的说明见 [`docs/游玩说明.txt`](docs/游玩说明.txt)。

## 目录

```
开始游戏.cmd            双击启动（打开 dist/index.html）
dist/
  index.html            完整游戏（单文件，内嵌全部资源）
  licenses/             papercraft / three.js 的许可证
screenshots/            游戏截图（1.16）
docs/
  游玩说明.txt
  音效试听.wav
legacy-2d/              旧版 2D SVG 版（含源码、测试与说明，保留备查）
.github/workflows/      GitHub Pages 自动部署（发布 dist/）
```

## 来源与致谢

- 开场与纸艺风格移植自「立体纸艺风格」项目（见 `dist/licenses/papercraft-LICENSE.txt`）；
- 地图轮廓来自 OpenStreetMap（© OpenStreetMap contributors），建筑高度与树木位置有简化，**不是实地导航地图**；
- 3D 渲染使用 three.js（见 `dist/licenses/three-LICENSE.txt`）；
- 故事人物与事件含虚构创作。

## 部署

推送到 `main` 后，GitHub Actions 会自动把 `dist/` 发布到 GitHub Pages。
`dist/` 是纯静态文件，也可以直接放到任意静态服务器。

## 旧版（2D SVG）

`legacy-2d/` 保留了此前的 2D 版本（`dist/` 源码、`tests/` 回归、`STATE_API.md`），
不影响当前页面。要跑旧版测试：

```bash
cd legacy-2d
node --test tests/state.test.cjs tests/puzzles.test.cjs tests/playthrough.test.cjs tests/render.test.cjs tests/constraints.test.cjs
node tests/browser.cjs
node tests/play_ui.cjs
node tests/play_ui_extra.cjs
```
