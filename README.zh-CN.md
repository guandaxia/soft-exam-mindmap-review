# 软考思维导图复习工具

[English README](README.md)

这是一个由软考思维导图 JSON 数据生成的交互式复习网页。

项目会把 `data/mind.json` 转成可搜索、可折叠的知识大纲，并提供复习卡片、收藏、掌握状态记录和图片预览等功能。它更偏向日常复习使用，而不是单纯展示静态思维导图。

## 功能特性

- 按知识点层级展示可折叠大纲
- 支持一级主题导航
- 支持关键词搜索，并自动展开命中路径
- 支持全部、重点、收藏、未掌握筛选
- 支持收藏知识点
- 支持标记已掌握，状态保存在当前浏览器
- 支持随机复习卡片，适合快速自测
- 支持图片节点内联预览，并保留原图链接
- 适配桌面端和移动端

## 快速开始

在项目根目录启动一个本地静态服务：

```bash
python3 -m http.server 5173
```

然后在浏览器中打开：

```text
http://127.0.0.1:5173/index.html
```

不建议直接双击打开 `index.html`，因为浏览器通常会限制本地文件通过 `fetch` 读取 `data/mind.json`。

## 目录结构

```text
.
├── README.md
├── README.zh-CN.md
├── index.html
├── src/
│   ├── app.js                 # 思维导图解析与页面交互逻辑
│   └── styles.css             # 页面布局与样式
├── data/
│   └── mind.json              # 原始思维导图数据
├── scripts/
│   └── generate_mind_outputs.js
└── docs/
    ├── soft-exam-mindmap.md   # Mermaid 思维导图导出
    └── soft-exam-notes.md     # Markdown 笔记导出
```

## 重新生成 Markdown 文件

如果修改了 `data/mind.json`，可以运行：

```bash
node scripts/generate_mind_outputs.js
```

脚本会更新：

- `docs/soft-exam-mindmap.md`
- `docs/soft-exam-notes.md`

## 数据说明

当前数据来源类似 ProcessOn 思维导图导出的 JSON。页面和脚本会处理：

- `leftChildren`、`children`、`rightChildren`
- 节点标题中的 HTML 片段
- 公式节点
- 代码块
- 图片节点
- 重点标记图标

收藏和掌握状态会保存在浏览器的 `localStorage` 中，不会写回 `data/mind.json`。
