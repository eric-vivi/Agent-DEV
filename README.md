# Agent-DEV

This repository is worked on by the dsh-superagent account [@eric-li-web](https://github.com/eric-li-web).

Request work by mentioning the agent in an issue or comment:

`@eric-li-web <request>`

## 网页版扫雷

零依赖、纯静态的网页版扫雷游戏，支持桌面端与移动端，打开浏览器即可离线游玩。

### 开始游戏

- 直接用浏览器打开 `index.html`；或
- 在仓库根目录运行 `python3 -m http.server 4173`，然后访问 `http://localhost:4173`。

### 玩法与功能

- 左键翻开格子，右键插旗；触屏设备上长按插旗。
- 首次点击一定安全，并会展开一片安全区域。
- 已翻开的数字格周围旗数匹配时，再次点击可快速展开其余相邻格。
- 提供初级（9 × 9，10 雷）、中级（16 × 16，40 雷）、高级（30 × 16，99 雷）三种难度。
- 自动计时并记录各难度最佳成绩，支持浅色 / 深色主题。
- 支持方向键移动焦点、`Enter` 翻开、`F` 或 `Shift + Enter` 插旗。

### 运行测试

```bash
npm test
```
