---
title: "LaTeX 公式与 Mermaid 图表渲染指南"
slug: "latex-and-mermaid-guide"
date: "2026-11-26"
tags: ["排版", "LaTeX", "Mermaid"]
summary: "验证 KaTeX 数学公式、Mermaid 流程图、GFM 表格以及 Obsidian 双链与反向链接在 #e0e0e0 纸面中的视觉表现。"
---

本文配合 [[obsidian-blog-architecture|Obsidian 本地笔记驱动博客架构记录]]，用于验证复杂技术笔记在现有编辑纸面中的排版细节。

## 数学公式（KaTeX）

行内公式示例：欧拉恒等式 $e^{i\pi} + 1 = 0$，以及时间复杂度 $O(n \log n)$。

块级公式示例（高斯积分与注意力权重）：

$$
\text{Attention}(Q, K, V) = \text{softmax}\left(\frac{QK^T}{\sqrt{d_k}}\right)V
$$

## 时序图（Mermaid）

```mermaid
sequenceDiagram
    participant User as 读者
    participant Panel as DetailPanel (#03)
    participant API as /api/notes/[slug]
    participant Vault as 本机 Obsidian Vault

    User->>Panel: 点击文章条目
    Panel->>API: GET /api/notes/slug
    API->>Vault: 实时读取并编译 Markdown
    Vault-->>API: HTML + TOC + Backlinks
    API-->>Panel: 返回渲染数据
    Panel-->>User: 纸面渲染 + Mermaid SVG
```

## 语法支持清单

| 特性 | Obsidian 语法 | 渲染状态 |
| :--- | :--- | :--- |
| 双链与反链 | `[[note\|alias]]` | 已支持 |
| 荧光高亮 | `==highlight==` | 已支持 |
| 提示块 | `> [!note]` / `> [!warning]` | 已支持 |
| 数学公式 | `$...$` / `$$...$$` | KaTeX 服务端渲染 |
| 图表 | ```` ```mermaid ```` | 单色编辑风 SVG |

> [!warning] 未公开双链降级
> 如果笔记中引用了未发布的私有笔记，例如 [[私有草稿笔记]]，系统会自动降级为柔和虚线标注，避免产生死链。
