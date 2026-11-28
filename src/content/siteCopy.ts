import rawSiteCopy from "./site-copy.json";

type DetailKey = "who" | "works" | "company";
type VoiceCueId = "attitude-3" | "attitude-2" | "policy-2" | "policy-1";

export type SiteCopy = {
  metadata: { title: string; description: string; language: string };
  entry: { regionLabel: string; brand: string; enterLabel: string; withSoundLabel: string; withoutSoundLabel: string };
  world: {
    regionLabel: string;
    promptsLabel: string;
    insideLabel: string;
    insideAriaLabel: string;
    voiceCues: Array<{ id: VoiceCueId; label: string; title: string; caption: string }>;
  };
  chrome: { contactLabel: string; contactAriaLabel: string; soundOnLabel: string; soundOffLabel: string };
  journey: {
    regionLabel: string;
    introTitle: string;
    introSubtitleLines: string[];
    returnLabel: string;
    openDetailPrefix: string;
    contactLabel: string;
    contactAriaLabel: string;
    chapters: Array<{ number: string; title: string; posterAsset: string; videoAsset: string; detail: DetailKey }>;
  };
  details: {
    titles: Record<DetailKey, { display: string }>;
    closePrefix: string;
    who: { heading: string; primaryCopy: string; secondaryCopy: string };
    works: { heading: string; primaryCopy: string; secondaryCopy: string; items: Array<{ title: string; description: string; href: string }> };
    company: { heading: string; description: string; imageAlt: string };
  };
  contact: {
    closeAriaLabel: string;
    prompt: string;
    email: string;
    companyName: string;
    addressLines: string[];
    linksLabel: string;
    links: Array<{ label: string; href: string }>;
  };
};

const voiceCueIds: readonly VoiceCueId[] = ["attitude-3", "attitude-2", "policy-2", "policy-1"];
const detailKeys: readonly DetailKey[] = ["who", "works", "company"];

function assertSiteCopy(copy: typeof rawSiteCopy): asserts copy is typeof rawSiteCopy & SiteCopy {
  const hasValidVoiceCueIds = copy.world.voiceCues.every((cue) => voiceCueIds.includes(cue.id as VoiceCueId));
  const hasValidDetailKeys = copy.journey.chapters.every((chapter) => detailKeys.includes(chapter.detail as DetailKey));

  if (!hasValidVoiceCueIds || !hasValidDetailKeys) {
    throw new Error("site-copy.json contains an unknown voice cue or journey detail identifier.");
  }
}

assertSiteCopy(rawSiteCopy);
export const siteCopy: SiteCopy = rawSiteCopy;
export type { DetailKey, VoiceCueId };
