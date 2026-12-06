import type { Metadata } from "next";
import { headers } from "next/headers";

import { siteCopy } from "@/content/siteCopy";

import { getNoteShortPath } from "./short-link";
import type { NoteDetail } from "./types";

const DEFAULT_SITE_URL = "https://ehipasika.xyz";
const BLOG_SITE_NAME = "#003 我的博客 — ehipasika";

export function getConfiguredSiteOrigin(): string {
  const envUrl =
    process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
    process.env.SITE_URL?.trim();
  if (envUrl) {
    return envUrl.replace(/\/+$/, "");
  }
  return DEFAULT_SITE_URL;
}

export async function resolveRequestOrigin(): Promise<string> {
  const envUrl =
    process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
    process.env.SITE_URL?.trim();
  if (envUrl) {
    return envUrl.replace(/\/+$/, "");
  }

  try {
    const reqHeaders = await headers();
    const host =
      reqHeaders.get("x-forwarded-host")?.split(",")[0]?.trim() ||
      reqHeaders.get("host")?.trim();
    if (host) {
      const proto =
        reqHeaders.get("x-forwarded-proto")?.split(",")[0]?.trim() ||
        (host.startsWith("localhost") || host.startsWith("127.0.0.1")
          ? "http"
          : "https");
      return `${proto}://${host}`;
    }
  } catch {
    // Fallback outside request context (e.g. static generation)
  }

  return DEFAULT_SITE_URL;
}

export function toAbsoluteUrl(rawUrl: string, origin: string): string {
  if (/^https?:\/\//i.test(rawUrl)) return rawUrl;
  const normalizedPath = rawUrl.startsWith("/") ? rawUrl : `/${rawUrl}`;
  return `${origin}${normalizedPath}`;
}

export async function buildNoteMetadata(note: NoteDetail | null): Promise<Metadata> {
  if (!note) {
    return {
      title: "Not Found — #003 我的博客",
      robots: { index: false, follow: false },
    };
  }

  const origin = await resolveRequestOrigin();
  const shortPath = getNoteShortPath(note.meta);
  const canonicalUrl = toAbsoluteUrl(shortPath, origin);

  const pageTitle = `${note.meta.title} — #003 我的博客`;
  const description =
    note.meta.summary?.trim() || siteCopy.metadata.description;

  const fallbackOgUrl = toAbsoluteUrl(
    `/api/og?title=${encodeURIComponent(note.meta.title)}&category=${encodeURIComponent(note.meta.category)}`,
    origin,
  );
  const coverUrl = note.meta.cover
    ? toAbsoluteUrl(note.meta.cover, origin)
    : fallbackOgUrl;

  const publishedTime = note.meta.date
    ? new Date(note.meta.date).toISOString()
    : undefined;
  const modifiedTime = note.meta.lastEditedTime || note.meta.updated
    ? new Date(note.meta.lastEditedTime || note.meta.updated!).toISOString()
    : publishedTime;

  return {
    metadataBase: new URL(origin),
    title: pageTitle,
    description,
    keywords: note.meta.tags.length > 0 ? note.meta.tags : undefined,
    authors: [{ name: "ehipasika" }],
    alternates: {
      canonical: canonicalUrl,
    },
    openGraph: {
      type: "article",
      url: canonicalUrl,
      title: note.meta.title,
      description,
      siteName: BLOG_SITE_NAME,
      locale: "zh_CN",
      publishedTime,
      modifiedTime,
      section: note.meta.category,
      tags: note.meta.tags,
      images: [
        {
          url: coverUrl,
          width: 1200,
          height: 630,
          alt: note.meta.title,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: note.meta.title,
      description,
      images: [coverUrl],
    },
  };
}
