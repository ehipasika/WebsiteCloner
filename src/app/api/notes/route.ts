import { NextResponse } from "next/server";

import {
  getAllNoteCategories,
  getAllNoteSummaries,
  getNotesSourceInfo,
} from "@/lib/notes/repository";

export const dynamic = "force-dynamic";

export async function GET() {
  const notes = getAllNoteSummaries();
  const categories = getAllNoteCategories();
  const source = getNotesSourceInfo();

  return NextResponse.json({
    notes,
    categories,
    sourceMode: source.mode,
  });
}
