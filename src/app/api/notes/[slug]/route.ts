import { NextResponse } from "next/server";

import { getNoteDetailBySlug } from "@/lib/notes/repository";

export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ slug: string }>;
};

export async function GET(_request: Request, context: RouteContext) {
  const { slug } = await context.params;
  const detail = await getNoteDetailBySlug(slug);

  if (!detail) {
    return NextResponse.json({ error: "Note not found" }, { status: 404 });
  }

  return NextResponse.json(detail);
}
