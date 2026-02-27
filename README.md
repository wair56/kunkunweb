# 🐔 KunKun Web - ASCII 字符动画网页播放器

在浏览器中播放 ASCII 字符动画，支持 14 种颜色主题和多种趣味功能。

## ✨ 功能特性

- 🎬 **1772 帧 ASCII 动画** — 完整还原原版动画
- 🔊 **音画同步** — WAV 音频精确同步播放
- 🎨 **14 种颜色主题** — 经典绿屏、彩虹渐变、火焰熔岩、赛博朋克等
- 🎚️ **变速播放** — 0.25x ~ 3x 速度随心调
- 🪞 **镜像模式** — 水平翻转
- ⏪ **倒放模式** — 倒着看也很有趣
- 🎉 **派对模式** — 屏幕抖动 + 疯狂变色 + emoji 粒子雨
- 🧊 **字符集替换** — 方块 / 盲文 / 点阵 三种特殊字符集
- 📋 **一键复制** — 复制当前帧 ASCII 艺术到剪贴板
- 🖥️ **CRT 复古效果** — 扫描线 + 辉光 + 开机动画
- 🔁 **自动循环** — 播完自动重头开始

## 🚀 部署到 Vercel

### 方法一：一键部署（推荐）

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https://github.com/wair56/kunkunweb&root-directory=web)

### 方法二：手动部署

1. **Fork 本仓库**

2. **登录 [Vercel](https://vercel.com)**

3. **导入项目**
   - 点击 "Add New..." → "Project"
   - 选择你 Fork 的 `kunkunweb` 仓库

4. **配置构建设置**
   - **Framework Preset**: `Other`
   - **Root Directory**: `web`
   - **Build Command**: 留空（纯静态项目，无需构建）
   - **Output Directory**: `.`

5. **点击 Deploy** 等待部署完成即可 🎉

### 方法三：Vercel CLI

```bash
# 安装 Vercel CLI
npm i -g vercel

# 进入 web 目录
cd web

# 部署
vercel --prod
```

## 🏠 本地运行

```bash
cd web
python -m http.server 3456
# 浏览器打开 http://localhost:3456
```

## ⌨️ 快捷键

| 按键 | 功能 |
|------|------|
| `空格` / `K` | 播放/暂停 |
| `R` | 重新播放 |
| `F` | 全屏 |
| `←` `→` | 后退/前进 30 帧 |
| `[` `]` | 减速/加速 |
| `M` | 镜像翻转 |
| `B` | 倒放模式 |
| `P` | 派对模式 |
| `C` | 复制当前帧 |
| `1-4` | 切换字符集 |
| `H` | 快捷键帮助 |

## 📁 项目结构

```
web/
├── index.html          # 主页面
├── style.css           # 样式和 14 种主题
├── main.js             # 播放器核心逻辑
├── build_frames.js     # 帧数据预处理脚本
├── frames/
│   └── frames.json     # 1772 帧动画数据
└── audio/
    └── chicken_music.mp3  # 背景音乐
```

## 📝 License

MIT
