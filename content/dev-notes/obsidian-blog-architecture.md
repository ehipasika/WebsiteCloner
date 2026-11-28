---
title: "Obsidian 本地笔记驱动博客架构记录"
slug: "obsidian-blog-architecture"
date: "2026-11-28"
tags: ["架构", "Next.js", "Obsidian"]
summary: "记录如何直接读取本机 Obsidian Vault，并在现有 Homunculus 编辑纸面美学下完成双链、Callout、LaTeX 与 Mermaid 渲染。"
---

> [!note] 接入说明
> 当前展示的是内置示例笔记。只要在项目根目录创建 `.env.local` 并设置 `OBSIDIAN_VAULT_PATH`，`#03 开发笔记` 就会自动直接读取你本机 Obsidian Vault 中的 Markdown 文件与图片附件。

## 为什么直接读取本地 Vault

写作体验与发布体验往往存在割裂。通过在 Next.js 16 服务端直接扫描 `OBSIDIAN_VAULT_PATH`，我们在本地开发与私有部署时可以做到 ==零导出、零同步延迟==，在 Obsidian 中按下保存后刷新页面即可看到最新渲染效果。

关于视觉排版与数学公式的细节，可以继续阅读 [[latex-and-mermaid-guide|LaTeX 与 Mermaid 渲染指南]]。

## 渲染管线一览

```mermaid
flowchart LR
    Vault["Obsidian Vault (.md)"] --> Matter["gray-matter\nFrontmatter"]
    Matter --> Remark["remark-gfm + remark-math\n+ remark-obsidian"]
    Remark --> Rehype["rehype-slug + rehype-katex\n+ rehype-pretty-code"]
    Rehype --> Paper["#03 DetailPanel\n#e0e0e0 纸面渲染"]
```

## 核心代码片段

```ts
export async function getNoteDetailBySlug(slug: string) {
  const note = snapshot.bySlug.get(slug.toLowerCase());
  if (!note) return null;
  return renderObsidianMarkdown(note.body, context);
}
```

> [!tip] 快捷键支持
> 在阅读文章时按下 `Esc` 会先返回笔记列表，再次按下 `Esc` 会关闭 `#03 开发笔记` 详情层。
