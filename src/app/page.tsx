import { HomunculusExperience } from "@/components/homunculus-jp-1def24f0/root-8a5edab2/HomunculusExperience";
import type { DetailKind } from "@/components/homunculus-jp-1def24f0/root-8a5edab2/types";
import { getNotesIndexData } from "@/lib/notes/repository";

export const dynamic = "force-dynamic";

type HomeProps = {
  searchParams: Promise<{ detail?: string; slug?: string; tab?: string }>;
};

function parseDetailKind(raw?: string): DetailKind | null {
  if (raw === "who" || raw === "works" || raw === "company") {
    return raw;
  }
  if (raw === "blog" || raw === "notes") {
    return "company";
  }
  return null;
}

export default async function Home({ searchParams }: HomeProps) {
  const [params, { notes, categories, source }] = await Promise.all([
    searchParams,
    getNotesIndexData(),
  ]);

  const initialDetail = parseDetailKind(params.detail);
  const initialNoteSlug =
    initialDetail === "company" && typeof params.slug === "string" && params.slug.trim().length > 0
      ? params.slug.trim()
      : null;
  const initialTab =
    initialDetail === "company" && typeof params.tab === "string" && params.tab.trim().length > 0
      ? params.tab.trim()
      : null;

  return (
    <HomunculusExperience
      notes={notes}
      categories={categories}
      sourceMode={source.mode}
      initialDetail={initialDetail}
      initialNoteSlug={initialNoteSlug}
      initialTab={initialTab}
    />
  );
}
