import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { StandaloneNoteShell } from "@/components/homunculus-jp-1def24f0/root-8a5edab2/StandaloneNoteShell";
import {
  getAllNoteCategories,
  getAllNoteSummaries,
  getNoteDetailBySlug,
  getNotesSourceInfo,
} from "@/lib/notes/repository";

export const dynamic = "force-dynamic";

type PageProps = {
  params: Promise<{ slug: string }>;
};

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const note = await getNoteDetailBySlug(slug);

  if (!note) {
    return {
      title: "Not Found — #003 我的博客",
    };
  }

  return {
    title: `${note.meta.title} — #003 我的博客`,
    description: note.meta.summary,
  };
}

export default async function NotePage({ params }: PageProps) {
  const { slug } = await params;
  const [note, notes, categories] = await Promise.all([
    getNoteDetailBySlug(slug),
    Promise.resolve(getAllNoteSummaries()),
    Promise.resolve(getAllNoteCategories()),
  ]);

  if (!note) {
    notFound();
  }

  const source = getNotesSourceInfo();

  return (
    <StandaloneNoteShell
      notes={notes}
      categories={categories}
      initialNote={note}
      sourceMode={source.mode}
    />
  );
}
