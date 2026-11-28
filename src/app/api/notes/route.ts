import { NextResponse } from "next/server";

import { getNotesIndexData } from "@/lib/notes/repository";

export const dynamic = "force-dynamic";

export async function GET() {
  const { notes, categories, source } = await getNotesIndexData();

  return NextResponse.json({
    notes,
    categories,
    sourceMode: source.mode,
    syncedAt: source.syncedAt ?? null,
  });
}
