import { NextResponse } from "next/server";

import {
  fetchFreshBlockMediaUrl,
  fetchFreshPageMediaUrl,
} from "@/lib/notes/notion-client";
import { getNotionConfig } from "@/lib/notes/notion-config";

export const dynamic = "force-dynamic";

/**
 * Proxies Notion-hosted temporary S3 media URLs in `notion-live` mode so images,
 * covers, and attachments never break after Notion's 1-hour expiry window.
 */
export async function GET(request: Request) {
  const config = getNotionConfig();
  if (!config.token) {
    return NextResponse.json({ error: "Notion integration is not configured" }, { status: 503 });
  }

  const { searchParams } = new URL(request.url);
  const blockId = searchParams.get("blockId")?.trim();
  const pageId = searchParams.get("pageId")?.trim();
  const kind = searchParams.get("kind") === "icon" ? "icon" : "cover";

  try {
    let mediaUrl: string | null = null;
    if (blockId) {
      mediaUrl = await fetchFreshBlockMediaUrl(config.token, blockId);
    } else if (pageId) {
      mediaUrl = await fetchFreshPageMediaUrl(config.token, pageId, kind);
    } else {
      return NextResponse.json({ error: "Missing blockId or pageId" }, { status: 400 });
    }

    if (!mediaUrl) {
      return NextResponse.json({ error: "Media not found" }, { status: 404 });
    }

    const upstream = await fetch(mediaUrl, { cache: "no-store" });
    if (!upstream.ok) {
      return NextResponse.json({ error: "Failed to fetch Notion media" }, { status: 502 });
    }

    const contentType = upstream.headers.get("content-type") ?? "application/octet-stream";
    const buffer = await upstream.arrayBuffer();

    return new NextResponse(buffer, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "public, max-age=1800, stale-while-revalidate=3600",
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to load Notion media";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
