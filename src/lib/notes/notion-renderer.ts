import katex from "katex";
import { codeToHtml } from "shiki";

import type {
  NotionBlockNode,
  NotionRichTextItem,
  TocItem,
} from "./types";

export interface NotionRenderOptions {
  resolvePageMention?: (pageId: string) => { slug: string; title: string } | null;
  resolveMediaUrl?: (block: NotionBlockNode) => string | null;
  resolveWikiPage?: (
    pageId: string,
  ) => { slug: string; title: string; icon?: string; summary?: string; readingTime?: number } | null;
  resolveWikiDatabase?: (databaseId: string) => {
    title: string;
    pages: Array<{
      slug: string;
      title: string;
      icon?: string;
      summary?: string;
      readingTime?: number;
    }>;
  } | null;
}

export interface NotionRenderResult {
  html: string;
  toc: TocItem[];
}

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function escapeAttr(input: string): string {
  return escapeHtml(input).replace(/\n/g, "&#10;");
}

function slugifyHeading(text: string, usedIds: Map<string, number>): string {
  const base =
    text
      .trim()
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s-]/gu, "")
      .replace(/\s+/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "") || "section";

  const count = usedIds.get(base) ?? 0;
  usedIds.set(base, count + 1);
  return count === 0 ? base : `${base}-${count}`;
}

export function richTextToPlain(items?: NotionRichTextItem[]): string {
  if (!items || items.length === 0) return "";
  return items.map((item) => item.plain_text).join("");
}

function colorClassFor(color?: string): string {
  if (!color || color === "default") return "";
  const safe = color.replace(/[^a-z0-9_]/gi, "");
  if (!safe) return "";
  return safe.endsWith("_background") ? `notion-bg-${safe}` : `notion-color-${safe}`;
}

function renderKatexInline(expression: string): string {
  try {
    return katex.renderToString(expression, {
      displayMode: false,
      throwOnError: false,
      strict: false,
    });
  } catch {
    return `<code>${escapeHtml(expression)}</code>`;
  }
}

function renderKatexBlock(expression: string): string {
  try {
    return katex.renderToString(expression, {
      displayMode: true,
      throwOnError: false,
      strict: false,
    });
  } catch {
    return `<pre><code>${escapeHtml(expression)}</code></pre>`;
  }
}

function renderRichText(
  items: NotionRichTextItem[] | undefined,
  options: NotionRenderOptions,
): string {
  if (!items || items.length === 0) return "";

  return items
    .map((item) => {
      let content: string;

      if (item.type === "equation" && item.equation?.expression) {
        content = renderKatexInline(item.equation.expression);
      } else if (item.type === "mention" && item.mention?.type === "page" && item.mention.pageId) {
        const target = options.resolvePageMention?.(item.mention.pageId);
        const label = escapeHtml(item.plain_text || target?.title || "Untitled");
        if (target) {
          return `<a class="obsidian-wikilink notion-page-mention" href="/notes/${encodeURIComponent(target.slug)}" data-note-slug="${escapeAttr(target.slug)}">${label}</a>`;
        }
        return `<span class="obsidian-wikilink-unresolved">${label}</span>`;
      } else {
        content = escapeHtml(item.plain_text).replace(/\n/g, "<br />");
      }

      const ann = item.annotations;
      if (ann.code) {
        content = `<code>${content}</code>`;
      }
      if (ann.bold) {
        content = `<strong>${content}</strong>`;
      }
      if (ann.italic) {
        content = `<em>${content}</em>`;
      }
      if (ann.strikethrough) {
        content = `<del>${content}</del>`;
      }
      if (ann.underline) {
        content = `<span class="notion-underline">${content}</span>`;
      }

      const colorClass = colorClassFor(ann.color);
      if (colorClass) {
        content = `<span class="${colorClass}">${content}</span>`;
      }

      if (item.href) {
        const isExternal = /^https?:\/\//i.test(item.href);
        const extra = isExternal ? ' target="_blank" rel="noreferrer noopener"' : "";
        content = `<a href="${escapeAttr(item.href)}"${extra}>${content}</a>`;
      }

      return content;
    })
    .join("");
}

const SHIKI_LANG_MAP: Record<string, string> = {
  "plain text": "text",
  plaintext: "text",
  "c++": "cpp",
  "c#": "csharp",
  "f#": "fsharp",
  "objective-c": "objective-c",
  shell: "bash",
  sh: "bash",
  zsh: "bash",
  typescript: "ts",
  javascript: "js",
  python: "py",
  markdown: "md",
};

async function highlightCodeBlock(code: string, rawLanguage?: string): Promise<string> {
  const normalizedLang = (rawLanguage ?? "text").trim().toLowerCase();

  if (normalizedLang === "mermaid") {
    return `<div class="obsidian-mermaid" data-mermaid-code="${escapeAttr(code)}"><pre class="obsidian-mermaid-fallback"><code>${escapeHtml(code)}</code></pre></div>`;
  }

  const shikiLang = SHIKI_LANG_MAP[normalizedLang] ?? normalizedLang;
  try {
    return await codeToHtml(code, {
      lang: shikiLang || "text",
      theme: "vitesse-dark",
    });
  } catch {
    try {
      return await codeToHtml(code, {
        lang: "text",
        theme: "vitesse-dark",
      });
    } catch {
      return `<pre><code>${escapeHtml(code)}</code></pre>`;
    }
  }
}

function getEmbedIframeUrl(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.replace(/^www\./, "").toLowerCase();

    if (host === "youtube.com" || host === "m.youtube.com") {
      const videoId = parsed.searchParams.get("v");
      if (videoId) return `https://www.youtube.com/embed/${encodeURIComponent(videoId)}`;
      if (parsed.pathname.startsWith("/embed/")) return rawUrl;
    }
    if (host === "youtu.be") {
      const videoId = parsed.pathname.slice(1).split("/")[0];
      if (videoId) return `https://www.youtube.com/embed/${encodeURIComponent(videoId)}`;
    }
    if (host === "vimeo.com") {
      const videoId = parsed.pathname.slice(1).split("/")[0];
      if (videoId && /^\d+$/.test(videoId)) {
        return `https://player.vimeo.com/video/${videoId}`;
      }
    }
    if (host === "bilibili.com") {
      const bvMatch = /\/video\/(BV[0-9A-Za-z]+)/i.exec(parsed.pathname);
      if (bvMatch?.[1]) {
        return `https://player.bilibili.com/player.html?bvid=${encodeURIComponent(bvMatch[1])}&high_quality=1&danmaku=0`;
      }
    }
    if (host === "figma.com") {
      return `https://www.figma.com/embed?embed_host=share&url=${encodeURIComponent(rawUrl)}`;
    }
  } catch {
    return null;
  }
  return null;
}

function formatHostname(rawUrl: string): string {
  try {
    return new URL(rawUrl).hostname.replace(/^www\./, "");
  } catch {
    return rawUrl;
  }
}

async function renderBlockList(
  blocks: NotionBlockNode[],
  options: NotionRenderOptions,
  toc: TocItem[],
  usedIds: Map<string, number>,
): Promise<string> {
  const parts: string[] = [];
  let index = 0;

  while (index < blocks.length) {
    const block = blocks[index];
    if (!block) {
      index += 1;
      continue;
    }

    // Group consecutive bulleted_list_item, numbered_list_item, or to_do blocks
    if (
      block.type === "bulleted_list_item" ||
      block.type === "numbered_list_item" ||
      block.type === "to_do"
    ) {
      const listType = block.type;
      const itemsHtml: string[] = [];

      while (index < blocks.length && blocks[index]?.type === listType) {
        const item = blocks[index]!;
        const inner = renderRichText(item.richText, options);
        const childHtml =
          item.children && item.children.length > 0
            ? await renderBlockList(item.children, options, toc, usedIds)
            : "";
        const colorClass = colorClassFor(item.color);
        const classAttr = colorClass ? ` class="${colorClass}"` : "";

        if (listType === "to_do") {
          const checkedAttr = item.checked ? " checked" : "";
          const doneClass = item.checked ? " notion-todo-checked" : "";
          itemsHtml.push(
            `<li class="notion-todo-item${doneClass}${colorClass ? ` ${colorClass}` : ""}"><label class="notion-todo-label"><input type="checkbox" disabled${checkedAttr} /><span>${inner}</span></label>${childHtml}</li>`,
          );
        } else {
          itemsHtml.push(`<li${classAttr}>${inner}${childHtml}</li>`);
        }

        index += 1;
      }

      if (listType === "numbered_list_item") {
        parts.push(`<ol class="notion-list notion-numbered-list">${itemsHtml.join("")}</ol>`);
      } else if (listType === "to_do") {
        parts.push(`<ul class="notion-todo-list">${itemsHtml.join("")}</ul>`);
      } else {
        parts.push(`<ul class="notion-list notion-bulleted-list">${itemsHtml.join("")}</ul>`);
      }
      continue;
    }

    parts.push(await renderSingleBlock(block, options, toc, usedIds));
    index += 1;
  }

  return parts.join("\n");
}

async function renderSingleBlock(
  block: NotionBlockNode,
  options: NotionRenderOptions,
  toc: TocItem[],
  usedIds: Map<string, number>,
): Promise<string> {
  const colorClass = colorClassFor(block.color);
  const childrenHtml =
    block.children && block.children.length > 0
      ? await renderBlockList(block.children, options, toc, usedIds)
      : "";

  switch (block.type) {
    case "paragraph": {
      const inner = renderRichText(block.richText, options);
      if (!inner && !childrenHtml) {
        return `<p class="notion-empty-paragraph" aria-hidden="true">&nbsp;</p>`;
      }
      const cls = colorClass ? ` class="${colorClass}"` : "";
      if (childrenHtml) {
        return `<div class="notion-nested-block"><p${cls}>${inner}</p><div class="notion-indent">${childrenHtml}</div></div>`;
      }
      return `<p${cls}>${inner}</p>`;
    }

    case "heading_1":
    case "heading_2":
    case "heading_3": {
      const level = block.type === "heading_1" ? 1 : block.type === "heading_2" ? 2 : 3;
      const plain = richTextToPlain(block.richText);
      const id = slugifyHeading(plain, usedIds);
      if ((level === 2 || level === 3) && plain.trim()) {
        toc.push({ id, text: plain.trim(), level });
      }
      const inner = renderRichText(block.richText, options);
      const cls = colorClass ? ` class="${colorClass}"` : "";

      if (block.isToggleable || childrenHtml) {
        return `<details class="notion-toggle notion-toggle-heading" open><summary><h${level} id="${escapeAttr(id)}"${cls}>${inner}</h${level}></summary><div class="notion-toggle-body">${childrenHtml}</div></details>`;
      }
      return `<h${level} id="${escapeAttr(id)}"${cls}>${inner}</h${level}>`;
    }

    case "quote": {
      const inner = renderRichText(block.richText, options);
      const cls = colorClass ? ` class="notion-quote ${colorClass}"` : ` class="notion-quote"`;
      return `<blockquote${cls}><p>${inner}</p>${childrenHtml}</blockquote>`;
    }

    case "callout": {
      const inner = renderRichText(block.richText, options);
      const iconHtml = block.icon
        ? block.icon.type === "emoji"
          ? `<span class="notion-callout-icon" aria-hidden="true">${escapeHtml(block.icon.value)}</span>`
          : `<img class="notion-callout-icon-img" src="${escapeAttr(block.icon.value)}" alt="" loading="lazy" />`
        : `<span class="notion-callout-icon" aria-hidden="true">❖</span>`;
      const cls = `notion-callout${colorClass ? ` ${colorClass}` : ""}`;
      return `<aside class="${cls}">${iconHtml}<div class="notion-callout-content">${inner ? `<p>${inner}</p>` : ""}${childrenHtml}</div></aside>`;
    }

    case "toggle": {
      const summary = renderRichText(block.richText, options);
      const cls = `notion-toggle${colorClass ? ` ${colorClass}` : ""}`;
      return `<details class="${cls}"><summary class="notion-toggle-summary">${summary}</summary><div class="notion-toggle-body">${childrenHtml}</div></details>`;
    }

    case "code": {
      const codeText = richTextToPlain(block.richText);
      const lang = (block.language ?? "plain text").trim();
      const highlighted = await highlightCodeBlock(codeText, lang);
      const caption = renderRichText(block.caption, options);

      if (lang.toLowerCase() === "mermaid") {
        return caption
          ? `<figure class="notion-code-figure">${highlighted}<figcaption class="notion-caption">${caption}</figcaption></figure>`
          : highlighted;
      }

      const langBadge =
        lang && lang.toLowerCase() !== "plain text"
          ? `<div class="notion-code-header"><span class="notion-code-lang">${escapeHtml(lang)}</span></div>`
          : "";

      return `<figure class="notion-code-figure">${langBadge}${highlighted}${caption ? `<figcaption class="notion-caption">${caption}</figcaption>` : ""}</figure>`;
    }

    case "equation": {
      const expr = block.expression ?? "";
      return `<div class="notion-equation">${renderKatexBlock(expr)}</div>`;
    }

    case "divider":
      return "<hr />";

    case "image": {
      const resolvedUrl = options.resolveMediaUrl?.(block) ?? block.media?.localPath ?? block.media?.url ?? null;
      const caption = renderRichText(block.caption, options);
      const alt = richTextToPlain(block.caption);
      if (!resolvedUrl) {
        return `<figure class="notion-figure"><span class="obsidian-unresolved-asset">Image unavailable</span></figure>`;
      }
      return `<figure class="notion-figure"><img src="${escapeAttr(resolvedUrl)}" alt="${escapeAttr(alt)}" decoding="async" referrerpolicy="no-referrer" />${caption ? `<figcaption class="notion-caption">${caption}</figcaption>` : ""}</figure>`;
    }

    case "video": {
      const resolvedUrl = options.resolveMediaUrl?.(block) ?? block.media?.localPath ?? block.media?.url ?? null;
      const caption = renderRichText(block.caption, options);
      if (!resolvedUrl) return "";

      const iframeUrl = getEmbedIframeUrl(resolvedUrl);
      const playerHtml = iframeUrl
        ? `<div class="notion-embed-frame"><iframe src="${escapeAttr(iframeUrl)}" title="Embedded video" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen loading="lazy"></iframe></div>`
        : `<video class="notion-video" src="${escapeAttr(resolvedUrl)}" controls preload="metadata"></video>`;

      return `<figure class="notion-figure">${playerHtml}${caption ? `<figcaption class="notion-caption">${caption}</figcaption>` : ""}</figure>`;
    }

    case "audio": {
      const resolvedUrl = options.resolveMediaUrl?.(block) ?? block.media?.localPath ?? block.media?.url ?? null;
      if (!resolvedUrl) return "";
      const caption = renderRichText(block.caption, options);
      return `<figure class="notion-figure"><audio class="notion-audio" src="${escapeAttr(resolvedUrl)}" controls preload="metadata"></audio>${caption ? `<figcaption class="notion-caption">${caption}</figcaption>` : ""}</figure>`;
    }

    case "file":
    case "pdf": {
      const resolvedUrl = options.resolveMediaUrl?.(block) ?? block.media?.localPath ?? block.media?.url ?? null;
      if (!resolvedUrl) return "";
      const captionText = richTextToPlain(block.caption) || block.title || "Attachment";
      return `<div class="notion-bookmark"><a class="notion-bookmark-link" href="${escapeAttr(resolvedUrl)}" target="_blank" rel="noreferrer noopener"><span class="notion-bookmark-title">${escapeHtml(captionText)}</span><span class="notion-bookmark-host">${block.type.toUpperCase()} ↗</span></a></div>`;
    }

    case "bookmark":
    case "link_preview": {
      const url = block.url ?? "";
      if (!url) return "";
      const caption = richTextToPlain(block.caption);
      const host = formatHostname(url);
      return `<div class="notion-bookmark"><a class="notion-bookmark-link" href="${escapeAttr(url)}" target="_blank" rel="noreferrer noopener"><span class="notion-bookmark-title">${escapeHtml(caption || host)}</span><span class="notion-bookmark-host">${escapeHtml(url)}</span></a></div>`;
    }

    case "embed": {
      const url = block.url ?? "";
      if (!url) return "";
      const iframeUrl = getEmbedIframeUrl(url);
      const caption = renderRichText(block.caption, options);
      if (iframeUrl) {
        return `<figure class="notion-figure"><div class="notion-embed-frame"><iframe src="${escapeAttr(iframeUrl)}" title="Embedded content" loading="lazy" allowfullscreen></iframe></div>${caption ? `<figcaption class="notion-caption">${caption}</figcaption>` : ""}</figure>`;
      }
      return `<div class="notion-bookmark"><a class="notion-bookmark-link" href="${escapeAttr(url)}" target="_blank" rel="noreferrer noopener"><span class="notion-bookmark-title">${escapeHtml(richTextToPlain(block.caption) || formatHostname(url))}</span><span class="notion-bookmark-host">${escapeHtml(url)}</span></a></div>`;
    }

    case "table": {
      const rows = (block.children ?? []).filter((child) => child.type === "table_row");
      if (rows.length === 0) return "";

      const hasColHeader = Boolean(block.hasColumnHeader);
      const hasRowHeader = Boolean(block.hasRowHeader);

      const renderRow = (row: NotionBlockNode, isHeaderRow: boolean) => {
        const cells = row.cells ?? [];
        const renderedCells = cells
          .map((cell, cellIndex) => {
            const tag = isHeaderRow || (hasRowHeader && cellIndex === 0) ? "th" : "td";
            return `<${tag}>${renderRichText(cell, options)}</${tag}>`;
          })
          .join("");
        return `<tr>${renderedCells}</tr>`;
      };

      const thead = hasColHeader && rows[0] ? `<thead>${renderRow(rows[0], true)}</thead>` : "";
      const bodyRows = hasColHeader ? rows.slice(1) : rows;
      const tbody =
        bodyRows.length > 0
          ? `<tbody>${bodyRows.map((row) => renderRow(row, false)).join("")}</tbody>`
          : "";

      return `<div class="notion-table-wrap"><table>${thead}${tbody}</table></div>`;
    }

    case "column_list": {
      const columns = (block.children ?? []).filter((child) => child.type === "column");
      if (columns.length === 0) return "";
      const colHtml = await Promise.all(
        columns.map(async (col) => {
          const inner = col.children
            ? await renderBlockList(col.children, options, toc, usedIds)
            : "";
          const flexStyle =
            typeof col.columnRatio === "number" && col.columnRatio > 0
              ? ` style="flex: ${col.columnRatio}"`
              : "";
          return `<div class="notion-column"${flexStyle}>${inner}</div>`;
        }),
      );
      return `<div class="notion-columns" style="--notion-cols: ${columns.length}">${colHtml.join("")}</div>`;
    }

    case "synced_block":
    case "column":
      return childrenHtml;

    case "child_page": {
      const wikiSub = options.resolveWikiPage?.(block.id);
      if (wikiSub) {
        const iconHtml = wikiSub.icon
          ? `<span class="notion-wiki-card-icon" aria-hidden="true">${escapeHtml(wikiSub.icon)}</span>`
          : "";
        const summaryHtml = wikiSub.summary
          ? `<span class="notion-wiki-card-summary">${escapeHtml(wikiSub.summary.slice(0, 72))}${wikiSub.summary.length > 72 ? "…" : ""}</span>`
          : "";
        return `<div class="notion-wiki-inline-card"><a class="notion-wiki-card-link" href="#wiki-${encodeURIComponent(wikiSub.slug)}" data-wiki-page="${escapeAttr(wikiSub.slug)}"><span class="notion-wiki-card-head">${iconHtml}<span class="notion-wiki-card-title">${escapeHtml(wikiSub.title)}</span><span class="notion-wiki-card-arrow" aria-hidden="true">→</span></span>${summaryHtml}</a></div>`;
      }

      const target = options.resolvePageMention?.(block.id);
      const label = escapeHtml(block.title || target?.title || "Untitled");
      if (target) {
        return `<div class="notion-bookmark"><a class="notion-bookmark-link obsidian-wikilink" href="/notes/${encodeURIComponent(target.slug)}" data-note-slug="${escapeAttr(target.slug)}"><span class="notion-bookmark-title">${label}</span><span class="notion-bookmark-host">PAGE →</span></a></div>`;
      }
      return "";
    }

    case "child_database": {
      const wikiDb = options.resolveWikiDatabase?.(block.id);
      if (!wikiDb || wikiDb.pages.length === 0) return "";

      const cardsHtml = wikiDb.pages
        .map((page) => {
          const iconHtml = page.icon
            ? `<span class="notion-wiki-card-icon" aria-hidden="true">${escapeHtml(page.icon)}</span>`
            : "";
          const summaryHtml = page.summary
            ? `<span class="notion-wiki-card-summary">${escapeHtml(page.summary.slice(0, 76))}${page.summary.length > 76 ? "…" : ""}</span>`
            : "";
          const metaHtml = page.readingTime
            ? `<span class="notion-wiki-card-meta">${page.readingTime} min read</span>`
            : "";
          return `<a class="notion-wiki-card-link" href="#wiki-${encodeURIComponent(page.slug)}" data-wiki-page="${escapeAttr(page.slug)}"><span class="notion-wiki-card-head">${iconHtml}<span class="notion-wiki-card-title">${escapeHtml(page.title)}</span><span class="notion-wiki-card-arrow" aria-hidden="true">→</span></span>${summaryHtml}${metaHtml}</a>`;
        })
        .join("");

      return `<section class="notion-wiki-db-section"><div class="notion-wiki-db-header"><h3 class="notion-wiki-db-title">${escapeHtml(wikiDb.title)}</h3><span class="notion-wiki-db-count">${wikiDb.pages.length} 篇</span></div><div class="notion-wiki-card-grid">${cardsHtml}</div></section>`;
    }

    case "table_of_contents":
      // The reader already renders a styled editorial TOC at the top of the article
      return "";

    default:
      if (block.richText && block.richText.length > 0) {
        return `<p>${renderRichText(block.richText, options)}</p>${childrenHtml}`;
      }
      return childrenHtml;
  }
}

export async function renderNotionBlocks(
  blocks: NotionBlockNode[],
  options: NotionRenderOptions = {},
): Promise<NotionRenderResult> {
  const toc: TocItem[] = [];
  const usedIds = new Map<string, number>();
  const html = await renderBlockList(blocks, options, toc, usedIds);
  return { html, toc };
}

export function extractPlainTextFromBlocks(blocks: NotionBlockNode[]): string {
  const segments: string[] = [];

  function walk(nodes: NotionBlockNode[]) {
    for (const node of nodes) {
      if (node.type === "code") continue;
      const text = richTextToPlain(node.richText).trim();
      if (text) segments.push(text);
      if (node.cells) {
        for (const cell of node.cells) {
          const cellText = richTextToPlain(cell).trim();
          if (cellText) segments.push(cellText);
        }
      }
      if (node.children && node.children.length > 0) {
        walk(node.children);
      }
    }
  }

  walk(blocks);
  return segments.join(" ").replace(/\s+/g, " ").trim();
}

export function extractOutboundPageIds(blocks: NotionBlockNode[]): string[] {
  const ids = new Set<string>();

  function walk(nodes: NotionBlockNode[]) {
    for (const node of nodes) {
      for (const item of node.richText ?? []) {
        if (item.type === "mention" && item.mention?.type === "page" && item.mention.pageId) {
          ids.add(item.mention.pageId.toLowerCase());
        }
      }
      if (node.type === "child_page" && node.id) {
        ids.add(node.id.toLowerCase());
      }
      if (node.children && node.children.length > 0) {
        walk(node.children);
      }
    }
  }

  walk(blocks);
  return [...ids];
}

function richTextToMarkdown(items?: NotionRichTextItem[]): string {
  if (!items || items.length === 0) return "";
  return items
    .map((item) => {
      let text =
        item.type === "equation" && item.equation?.expression
          ? `$${item.equation.expression}$`
          : item.plain_text;
      if (item.annotations.code) text = `\`${text}\``;
      if (item.annotations.bold) text = `**${text}**`;
      if (item.annotations.italic) text = `*${text}*`;
      if (item.annotations.strikethrough) text = `~~${text}~~`;
      if (item.href) text = `[${text}](${item.href})`;
      return text;
    })
    .join("");
}

/**
 * Generates a readable Markdown snapshot of a Notion post so GitHub PR diffs
 * are easy to review alongside the structured JSON block tree.
 */
export function blocksToMarkdownSnapshot(blocks: NotionBlockNode[], indent = ""): string {
  const lines: string[] = [];

  for (const block of blocks) {
    const text = richTextToMarkdown(block.richText);

    switch (block.type) {
      case "heading_1":
        lines.push(`${indent}# ${text}\n`);
        break;
      case "heading_2":
        lines.push(`${indent}## ${text}\n`);
        break;
      case "heading_3":
        lines.push(`${indent}### ${text}\n`);
        break;
      case "paragraph":
        if (text) lines.push(`${indent}${text}\n`);
        break;
      case "bulleted_list_item":
        lines.push(`${indent}- ${text}`);
        break;
      case "numbered_list_item":
        lines.push(`${indent}1. ${text}`);
        break;
      case "to_do":
        lines.push(`${indent}- [${block.checked ? "x" : " "}] ${text}`);
        break;
      case "quote":
        lines.push(`${indent}> ${text}\n`);
        break;
      case "callout":
        lines.push(`${indent}> ${block.icon?.type === "emoji" ? `${block.icon.value} ` : ""}${text}\n`);
        break;
      case "toggle":
        lines.push(`${indent}<details>\n${indent}<summary>${text}</summary>\n`);
        if (block.children?.length) {
          lines.push(blocksToMarkdownSnapshot(block.children, `${indent}  `));
        }
        lines.push(`${indent}</details>\n`);
        continue;
      case "code":
        lines.push(`${indent}\`\`\`${block.language ?? ""}\n${richTextToPlain(block.richText)}\n${indent}\`\`\`\n`);
        break;
      case "equation":
        lines.push(`${indent}$$\n${block.expression ?? ""}\n$$\n`);
        break;
      case "divider":
        lines.push(`${indent}---\n`);
        break;
      case "image": {
        const src = block.media?.localPath ?? block.media?.url ?? "";
        const alt = richTextToPlain(block.caption);
        if (src) lines.push(`${indent}![${alt}](${src})\n`);
        break;
      }
      case "bookmark":
      case "link_preview":
      case "embed":
        if (block.url) lines.push(`${indent}[${richTextToPlain(block.caption) || block.url}](${block.url})\n`);
        break;
      case "table": {
        const rows = (block.children ?? []).filter((c) => c.type === "table_row");
        rows.forEach((row, rowIdx) => {
          const cells = (row.cells ?? []).map((c) => richTextToMarkdown(c).replace(/\|/g, "\\|"));
          lines.push(`${indent}| ${cells.join(" | ")} |`);
          if (rowIdx === 0) {
            lines.push(`${indent}| ${cells.map(() => "---").join(" | ")} |`);
          }
        });
        lines.push("");
        continue;
      }
      default:
        if (text) lines.push(`${indent}${text}\n`);
        break;
    }

    if (block.children && block.children.length > 0 && block.type !== "table") {
      const nextIndent =
        block.type === "bulleted_list_item" ||
        block.type === "numbered_list_item" ||
        block.type === "to_do"
          ? `${indent}  `
          : indent;
      lines.push(blocksToMarkdownSnapshot(block.children, nextIndent));
    }
  }

  return lines.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}
