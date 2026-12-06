import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";

import { getNotionConfig } from "@/lib/notes/notion-config";
import { clearNotionLiveCache } from "@/lib/notes/notion-repository";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const config = getNotionConfig();

  if (config.revalidateSecret) {
    const authHeader = request.headers.get("authorization");
    const bearer = authHeader?.startsWith("Bearer ") ? authHeader.slice(7).trim() : null;
    const { searchParams } = new URL(request.url);
    const querySecret = searchParams.get("secret")?.trim() ?? null;

    if (bearer !== config.revalidateSecret && querySecret !== config.revalidateSecret) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
  }

  clearNotionLiveCache();
  revalidatePath("/");
  revalidatePath("/notes/[slug]", "page");
  revalidatePath("/p/[code]", "page");

  return NextResponse.json({
    revalidated: true,
    timestamp: new Date().toISOString(),
  });
}
