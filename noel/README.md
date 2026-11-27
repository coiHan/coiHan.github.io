# Noël · 粒子圣诞树

一棵由两万多颗粒子织成的 3D 圣诞树，点击后整棵树会像丝绸一样散开，重组成**运转的太阳系**：树顶星化作太阳，枝叶变成八大行星（含土星环）、小行星带和柯伊伯带，星尘带变成行星轨道，挂饰变成月球、木卫、拖着冰蓝尾巴的彗星，地面变成黄道刻度盘。背景有银河带、冷暖色星空和不定时划过的流星，带泛光（Bloom）后期。纯静态、零依赖、零构建，所有资源都用相对路径，放在任何子路径下都能直接运行。

## 本地预览

```bash
cd christmas-tree
python3 -m http.server 8765
# 打开 http://127.0.0.1:8765/
```

也可以直接双击 `index.html`（脚本是普通 `<script defer>`，`file://` 下同样可用）。

## 挂载到 coihan.github.io（和 /philome/ 一样）

**方式一：作为 `coiHan.github.io` 仓库里的子目录（最贴近 /philome/）**

```bash
# 在你的 coiHan.github.io 仓库根目录
mkdir christmas && cp -R /path/to/christmas-tree/* christmas/
git add christmas && git commit -m "add christmas tree" && git push
```

约 1 分钟后访问：`https://coihan.github.io/christmas/`（目录名可随意，如 `noel`）。

**方式二：独立仓库**

新建仓库 `coiHan/noel`，把本目录内容放在仓库根目录，Settings → Pages 选 `main` / root，访问 `https://coihan.github.io/noel/`。

## 在主页「一些项目」里加入口

主页的 `启动 philome` 链接是 `<a href="/philome/" target="_blank">`，照着加一条即可：

```html
<a href="/christmas/" target="_blank">启动 Noël 圣诞树</a>
```

## 玩法

| 操作 | 效果 |
| --- | --- |
| 拖拽 / 单指滑动 | 旋转视角（带惯性，静止 3 秒后自动旋转） |
| 滚轮 / 双指捏合 | 缩放 |
| 点击画布 / `Space` | 圣诞树 ⇄ 太阳系 |
| 在太阳系中点击**地球** | 彩蛋：近景 3D 粒子蓝星 + 极光幕布 + 环绕地球的法式插画记忆星环（点明信片可放大） |
| `1` `2` `3` `4` | 经典 / 冰雪 / 黑金 / 粉金 主题 |
| `M` 或左上角音量键 | 开启 / 关闭背景音乐（默认关闭） |
| `R` | 重置视角 |
| `H` | 隐藏 / 显示界面（适合录屏） |

URL 参数：`?theme=noel|aurora|champagne|rosequartz`，`?morph=1`（直接进入太阳系），`?mode=earth`（直接进入地球星环彩蛋），`?zen=1`（隐藏界面）。

## 背景音乐说明

内置了零依赖的 Web Audio 暖冬八音盒与 80s 合成器伴奏（默认关闭，点左上角音量图标开启）。如果你想播放自己本地的霉霉版《Last Christmas》MP3：

1. 把本地音频放到 `assets/last-christmas.mp3`（如果你手头只有本地视频，可用 `ffmpeg -i video.mp4 -vn -ss 00:00:15 -t 00:00:45 -af "afade=t=in:st=0:d=2,afade=t=out:st=43:d=2" assets/last-christmas.mp3` 提取一段循环副歌）；
2. 通过 `?bgm=./assets/last-christmas.mp3` 打开，或在 `index.html` 加载 `app.js` 前加一行 `window.NoelApp.BGM_SRC = './assets/last-christmas.mp3'` 即可。

## 文件

- `index.html` / `styles.css`：页面与界面
- `themes.js`：四套主题色
- `geometry.js`：粒子几何（树身、星尘带、挂饰、树顶星、地面、雪、星空、星云）
- `shaders.js` / `renderer.js`：WebGL 着色器与渲染管线（粒子 + 泛光 + ACES 调色）
- `app.js`：交互
