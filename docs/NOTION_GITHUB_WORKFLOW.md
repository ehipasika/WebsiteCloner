# Notion Connection 发布与 GitHub 版本控制指南（ehipasika.xyz）

本指南说明如何通过 **Notion Connection** 将你的 Notion 文章直接渲染到 `https://ehipasika.xyz/` 的 **#003 我的博客** 内页，以及如何通过 **GitHub** 对网站代码和博客文章做完整的版本控制。

---

## 一、Notion Connection 配置步骤（3 分钟完成）

### 1. 创建 Notion Internal Integration
1. 打开 [Notion Integrations](https://www.notion.so/profile/integrations) 并点击 **New integration**。
2. 填写名称（如 `ehipasika-blog`），选择你的 Workspace，点击创建。
3. 复制生成的 **Internal Integration Secret**（以 `ntn_` 或 `secret_` 开头），这就是 `NOTION_TOKEN`。
4. 权限勾选 **Read content**（只需只读权限，安全最小化）。

### 2. 将博客 Database / 父页面授权给该 Connection
支持两种组织方式（可任选其一，代码已同时兼容）：

- **方式 A（推荐）：Notion Database（表格数据库）**
  1. 打开存放博客文章的 Notion Database。
  2. 点击右上角 `...` → **Connections** → 选择你刚创建的 `ehipasika-blog`。
  3. 复制浏览器地址栏中的 Database URL 或 32 位 ID，填入 `NOTION_DATABASE_ID`（支持直接粘贴完整 URL，程序会自动提取 ID）。

  **推荐的 Database 属性列（中英文列名均自动识别）：**
  | 属性用途 | 支持的列名 | Notion 属性类型 | 说明 |
  | --- | --- | --- | --- |
  | 标题 | `Title` / `Name` / `标题` / `名称` | Title | 文章标题 |
  | 发布状态 | `Status` / `状态` / `发布状态` 或 `Published` / `已发布` | Status / Select / Checkbox | 为 `Published` / `已发布` / 勾选时发布；若无状态列则默认全部发布 |
  | 草稿开关 | `Draft` / `草稿` | Checkbox | 勾选时不发布 |
  | 分类 Tab | `Category` / `分类` / `栏目` | Select / Text | 自动生成 `#003 我的博客` 顶部分类标签 |
  | 标签 | `Tags` / `标签` | Multi-select | 文章底部 `#tag` 与标签筛选 |
  | 发布日期 | `Date` / `日期` / `发布日期` | Date | 留空时自动使用页面创建时间 |
  | 自定义 URL | `Slug` / `路径` | Text | 对应 `/notes/<slug>`，留空则用标题生成 |
  | 摘要 | `Summary` / `摘要` / `简介` | Text | 留空时自动提取正文前 140 字 |

- **方式 B：普通父页面 + 子页面**
  1. 打开作为博客根目录的 Notion 父页面，点击右上角 `...` → **Connections** → 授权给 `ehipasika-blog`。
  2. 复制该父页面 URL 填入 `NOTION_ROOT_PAGE_ID`。
  3. 父页面下的一级子页面会直接作为文章发布；如果子页面本身是分类文件夹（里面只放了二级子页面），会自动将文件夹名作为 `#003` 的分类 Tab！

---

## 二、Notion 排版还原能力

`src/lib/notes/notion-renderer.ts` 会直接解析 Notion 的完整 Block 树并在 `#003 我的博客`（`#e0e0e0` 纸感编辑风）上重新渲染，支持：

- **富文本样式**：加粗、斜体、下划线、删除线、行内代码、行内公式（KaTeX）、Notion 文字色与高亮背景色、外链与 Notion 内部页面 `@Mention`（自动解析为站内 `/notes/<slug>` 双向链接）。
- **结构与排版块**：H1–H3（含自动目录 TOC 与可折叠标题）、**Multi-Column 多列分栏布局**（桌面端按比例并排、移动端自动堆叠）、Callout 提示框（保留 Emoji/图标）、Toggle 折叠块、Quote 引用、Divider 分割线、无序/有序/嵌套列表、To-Do 复选框列表。
- **技术与媒体块**：Shiki 代码高亮 + 语言标签、Mermaid 流程图、KaTeX 块级公式、原生表格（含表头行/列）、图片（带 Caption）、视频（支持 YouTube / Bilibili / Vimeo / 直链）、音频、书签卡片与附件。

---

## 三、本地预览与同步命令

```bash
# 1. 复制环境变量模板并填入 NOTION_TOKEN 与 NOTION_DATABASE_ID（或 NOTION_ROOT_PAGE_ID）
cp .env.example .env.local

# 2. 本地实时直连 Notion 预览（改完 Notion 刷新即可看到排版效果）
npm run dev

# 3. 一键将 Notion 文章与图片同步到仓库（持久化到 content/notion/ 与 public/notion-assets/）
npm run sync:notion
```

---

## 四、如何通过 GitHub 控制版本（推荐工作流）

本方案采用 **「Notion 写作 + GitHub 版本控制 + 站点自动部署」** 的混合架构：

### 1. 为什么文章也要同步进 GitHub？
- **图片永不过期**：Notion 托管的图片 S3 链接 1 小时后失效。`npm run sync:notion` 会自动把图片下载到 `public/notion-assets/<slug>/`，随网站静态分发，零失效、加载极快。
- **完整版本历史与 Diff 审查**：同步脚本会同时生成：
  - `content/notion/posts/<slug>.json`：保留完整 Notion Block 树，确保网站 100% 还原 Notion 排版。
  - `content/notion/markdown/<slug>.md`：可读 Markdown 镜像，专门方便在 **GitHub PR Diff** 中逐行审阅文章文字与结构改动。
  - `content/notion/index.json`：文章索引与分类元数据。
- **一键回滚**：如果某次 Notion 误删或改坏了排版，直接在 GitHub 上 `git revert` 对应 commit 即可秒级恢复上线版本。

### 2. 推荐的 Git 分支策略
| 分支 | 用途 | 合并方式 |
| --- | --- | --- |
| `master`（生产分支） | 对应线上 `https://ehipasika.xyz/`，始终保持可部署状态 | 仅通过 PR 合并，合并后自动触发部署 |
| `feat/*`（如 `notion_blog_publisher`） | 网站功能、视觉、渲染器开发分支 | 开发验证（`npm run check`）通过后提 PR 合并到 `master` |
| `chore/notion-sync`（自动同步分支） | GitHub Actions 自动同步 Notion 文章生成的分支 | 自动创建 PR，检查 Markdown diff 后点击 Merge 发布 |

### 3. 在 GitHub 仓库配置 Secrets（一次性）
打开 GitHub 仓库 `Settings → Secrets and variables → Actions → New repository secret`，添加：
- `NOTION_TOKEN`：你的 Notion Integration Secret
- `NOTION_DATABASE_ID`（或 `NOTION_ROOT_PAGE_ID`）：你的 Notion 博客来源 ID

配置完成后，进入仓库的 **Actions → Sync Notion Blog → Run workflow**：
- 选择 `pr`（推荐）：自动拉取最新文章并开一个 Pull Request，你可以查看文章改动 diff，点 **Merge** 即完成版本归档并触发 `https://ehipasika.xyz/` 自动部署。
- 选择 `direct`：直接提交到当前分支。

> 提示：如果你部署在 Vercel / Cloud Run 等支持动态服务端渲染的环境，也可以配置环境变量 `NOTION_TOKEN` + `NOTION_SOURCE_MODE=live`，需要紧急刷新线上实时内容时可调用 `POST /api/notion/revalidate`。
