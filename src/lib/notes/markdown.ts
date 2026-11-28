import rehypeKatex from "rehype-katex";
import rehypePrettyCode from "rehype-pretty-code";
import rehypeSlug from "rehype-slug";
import rehypeStringify from "rehype-stringify";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import remarkParse from "remark-parse";
import remarkRehype from "remark-rehype";
import { unified } from "unified";
import { visit } from "unist-util-visit";

import type { TocItem } from "./types";

type MdNode = {
  type: string;
  value?: string;
  url?: string;
  alt?: string | null;
  lang?: string | null;
  children?: MdNode[];
  data?: {
    hName?: string;
    hProperties?: Record<string, unknown>;
  };
};

type HastNode = {
  type: string;
  tagName?: string;
  value?: string;
  properties?: Record<string, unknown>;
  children?: HastNode[];
};

export interface MarkdownRenderContext {
  currentNoteDir: string;
  resolveWikilink: (target: string) => { slug: string; title: string } | null;
  resolveAssetUrl: (rawTarget: string, currentNoteDir: string) => string | null;
}

const IMAGE_EXTENSIONS = new Set([
  ".png",
  ".jpg",
  ".jpeg",
  ".webp",
  ".gif",
  ".svg",
  ".avif",
  ".bmp",
]);

function isImagePath(target: string): boolean {
  const clean = target.split("?")[0]?.split("#")[0]?.toLowerCase() ?? "";
  for (const ext of IMAGE_EXTENSIONS) {
    if (clean.endsWith(ext)) return true;
  }
  return false;
}

function slugifyHeading(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, "")
    .replace(/\s+/g, "-");
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function parseWidthSpec(spec?: string): number | null {
  if (!spec) return null;
  const match = /^(\d{2,4})(?:x\d{2,4})?$/.exec(spec.trim());
  if (!match) return null;
  const parsed = Number.parseInt(match[1], 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function remarkObsidian(context: MarkdownRenderContext) {
  return (tree: MdNode) => {
    // 1. Convert ```mermaid code blocks into raw placeholder divs before rehype-pretty-code runs
    visit(tree, "code", (node: MdNode) => {
      if (node.lang?.toLowerCase() === "mermaid") {
        const source = node.value ?? "";
        node.type = "html";
        node.value = `<div class="obsidian-mermaid" data-mermaid-code="${escapeHtml(source)}"><pre class="obsidian-mermaid-fallback"><code>${escapeHtml(source)}</code></pre></div>`;
      }
    });

    // 2. Transform Obsidian Callouts (> [!note] Title)
    visit(tree, "blockquote", (node: MdNode) => {
      const firstChild = node.children?.[0];
      if (!firstChild || firstChild.type !== "paragraph" || !firstChild.children?.length) {
        return;
      }

      const firstInline = firstChild.children[0];
      if (!firstInline || firstInline.type !== "text" || typeof firstInline.value !== "string") {
        return;
      }

      const match = /^\[!([a-zA-Z0-9_-]+)\]([+-])?(?:[ \t]+([^\n]*))?(?:\n|$)/.exec(
        firstInline.value,
      );
      if (!match) return;

      const rawType = match[1].toLowerCase();
      const customTitle = match[3]?.trim();
      const displayTitle =
        customTitle && customTitle.length > 0
          ? customTitle
          : rawType.charAt(0).toUpperCase() + rawType.slice(1);

      const remainder = firstInline.value.slice(match[0].length);
      if (remainder.length > 0) {
        firstInline.value = remainder;
      } else {
        firstChild.children.shift();
        if (firstChild.children.length === 0) {
          node.children?.shift();
        }
      }

      node.data = {
        hName: "aside",
        hProperties: {
          className: ["obsidian-callout"],
          "data-callout": rawType,
        },
      };

      const titleNode: MdNode = {
        type: "html",
        value: `<div class="obsidian-callout-title"><span class="obsidian-callout-badge">${escapeHtml(rawType.toUpperCase())}</span><span>${escapeHtml(displayTitle)}</span></div>`,
      };

      node.children = [titleNode, ...(node.children ?? [])];
    });

    // 3. Rewrite relative Markdown image URLs to Vault asset route
    visit(tree, "image", (node: MdNode) => {
      if (!node.url) return;
      if (/^(?:https?:|data:|\/)/i.test(node.url)) return;
      const resolved = context.resolveAssetUrl(node.url, context.currentNoteDir);
      if (resolved) {
        node.url = resolved;
      }
    });

    // 4. Transform ![[embed]], [[wikilink]], and ==highlight== inside text nodes
    visit(
      tree,
      "text",
      (node: MdNode, index: number | undefined, parent: MdNode | undefined) => {
        if (!parent || typeof index !== "number" || typeof node.value !== "string") {
          return;
        }
        if (parent.type === "code" || parent.type === "inlineCode") {
          return;
        }

        const value = node.value;
        if (!value.includes("[[") && !value.includes("==")) {
          return;
        }

        const tokenRegex = /(!?\[\[[^[\]\n]+\]\]|==[^=\n]+==)/g;
        const replacementNodes: MdNode[] = [];
        let lastIndex = 0;
        let match: RegExpExecArray | null;

        while ((match = tokenRegex.exec(value)) !== null) {
          if (match.index > lastIndex) {
            replacementNodes.push({
              type: "text",
              value: value.slice(lastIndex, match.index),
            });
          }

          const token = match[0];

          if (token.startsWith("==") && token.endsWith("==")) {
            const inner = token.slice(2, -2);
            replacementNodes.push({
              type: "html",
              value: `<mark class="obsidian-mark">${escapeHtml(inner)}</mark>`,
            });
          } else if (token.startsWith("![[") && token.endsWith("]]")) {
            const inner = token.slice(3, -2).trim();
            const [rawTarget, rawAlias] = inner.split("|").map((s) => s.trim());
            if (rawTarget && isImagePath(rawTarget)) {
              const resolvedUrl = context.resolveAssetUrl(rawTarget, context.currentNoteDir);
              const width = parseWidthSpec(rawAlias);
              const altText = width ? rawTarget.replace(/\.[^.]+$/, "") : rawAlias || rawTarget;
              if (resolvedUrl) {
                const widthAttr = width ? ` style="max-width: min(100%, ${width}px)"` : "";
                replacementNodes.push({
                  type: "html",
                  value: `<figure class="obsidian-figure"><img src="${escapeHtml(resolvedUrl)}" alt="${escapeHtml(altText)}" loading="lazy"${widthAttr} /></figure>`,
                });
              } else {
                replacementNodes.push({
                  type: "html",
                  value: `<span class="obsidian-unresolved-asset">[未找到附件: ${escapeHtml(rawTarget)}]</span>`,
                });
              }
            } else if (rawTarget) {
              const resolved = context.resolveWikilink(rawTarget);
              if (resolved) {
                const href = `/notes/${encodeURIComponent(resolved.slug)}`;
                replacementNodes.push({
                  type: "html",
                  value: `<a href="${href}" class="obsidian-wikilink" data-note-slug="${escapeHtml(resolved.slug)}">${escapeHtml(rawAlias || resolved.title)}</a>`,
                });
              } else {
                replacementNodes.push({
                  type: "html",
                  value: `<span class="obsidian-wikilink-unresolved">${escapeHtml(rawAlias || rawTarget)}</span>`,
                });
              }
            }
          } else if (token.startsWith("[[") && token.endsWith("]]")) {
            const inner = token.slice(2, -2).trim();
            const [rawTargetWithHeading, rawAlias] = inner.split("|").map((s) => s.trim());
            const [rawTarget, rawHeading] = (rawTargetWithHeading ?? "").split("#");
            const cleanTarget = rawTarget?.trim() ?? "";
            const headingAnchor = rawHeading?.trim()
              ? `#${slugifyHeading(rawHeading.trim())}`
              : "";
            const resolved = cleanTarget ? context.resolveWikilink(cleanTarget) : null;

            if (resolved) {
              const href = `/notes/${encodeURIComponent(resolved.slug)}${headingAnchor}`;
              const label = rawAlias || (rawHeading ? `${resolved.title} › ${rawHeading}` : resolved.title);
              replacementNodes.push({
                type: "html",
                value: `<a href="${href}" class="obsidian-wikilink" data-note-slug="${escapeHtml(resolved.slug)}">${escapeHtml(label)}</a>`,
              });
            } else {
              const label = rawAlias || rawTargetWithHeading || inner;
              replacementNodes.push({
                type: "html",
                value: `<span class="obsidian-wikilink-unresolved" title="未公开或不存在的笔记">${escapeHtml(label)}</span>`,
              });
            }
          }

          lastIndex = match.index + token.length;
        }

        if (lastIndex < value.length) {
          replacementNodes.push({
            type: "text",
            value: value.slice(lastIndex),
          });
        }

        if (replacementNodes.length > 0 && parent.children) {
          parent.children.splice(index, 1, ...replacementNodes);
        }
      },
    );
  };
}

function extractTextFromHast(node: HastNode): string {
  if (node.type === "text" && typeof node.value === "string") {
    return node.value;
  }
  if (!node.children) return "";
  return node.children.map(extractTextFromHast).join("");
}

function rehypeExtractToc(toc: TocItem[]) {
  return (tree: HastNode) => {
    visit(tree, "element", (node: HastNode) => {
      if (node.tagName !== "h2" && node.tagName !== "h3") return;
      const id = typeof node.properties?.id === "string" ? node.properties.id : "";
      const text = extractTextFromHast(node).trim();
      if (!id || !text) return;
      toc.push({
        id,
        text,
        level: node.tagName === "h2" ? 2 : 3,
      });
    });
  };
}

export async function renderObsidianMarkdown(
  markdown: string,
  context: MarkdownRenderContext,
): Promise<{ html: string; toc: TocItem[] }> {
  const toc: TocItem[] = [];

  const file = await unified()
    .use(remarkParse)
    .use(remarkGfm)
    .use(remarkMath)
    .use(remarkObsidian, context)
    .use(remarkRehype, { allowDangerousHtml: true })
    .use(rehypeSlug)
    .use(rehypeExtractToc, toc)
    .use(rehypeKatex, { throwOnError: false, strict: false })
    .use(rehypePrettyCode, {
      theme: "vitesse-dark",
      keepBackground: true,
      defaultLang: "plaintext",
    })
    .use(rehypeStringify, { allowDangerousHtml: true })
    .process(markdown);

  return {
    html: String(file),
    toc,
  };
}
