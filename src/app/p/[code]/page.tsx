import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { StandaloneNoteShell } from "@/components/homunculus-jp-1def24f0/root-8a5edab2/StandaloneNoteShell";
import { buildNoteMetadata } from "@/lib/notes/metadata";
import {
  getNoteDetailByShortCode,
  getNotesIndexData,
} from "@/lib/notes/repository";

export const dynamic = "force-dynamic";

type PageProps = {
  params: Promise<{ code: string }>;
};

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { code } = await params;
  const note = await getNoteDetailByShortCode(code);
  return buildNoteMetadata(note);
}

export default async function ShortNotePage({ params }: PageProps) {
  const { code } = await params;
  const [note, { notes, categories, source }] = await Promise.all([
    getNoteDetailByShortCode(code),
    getNotesIndexData(),
  ]);

  if (!note) {
    notFound();
  }

  return (
    <StandaloneNoteShell
      notes={notes}
      categories={categories}
      initialNote={note}
      sourceMode={source.mode}
    />
  );
}
