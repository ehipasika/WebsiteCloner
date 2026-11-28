import { siteCopy, type VoiceCueId } from "@/content/siteCopy";

const voiceSources: Record<VoiceCueId, string> = {
  "attitude-3": "/sites/homunculus-jp-1def24f0/root-8a5edab2/voice/01-goujing.mp3",
  "attitude-2": "/sites/homunculus-jp-1def24f0/root-8a5edab2/voice/02-zhize.mp3",
  "policy-2": "/sites/homunculus-jp-1def24f0/root-8a5edab2/voice/03-susheng.mp3",
  "policy-1": "/sites/homunculus-jp-1def24f0/root-8a5edab2/voice/04-chengyan.mp3",
};

export const VOICE_CUES = siteCopy.world.voiceCues.map((cue) => ({
  ...cue,
  source: voiceSources[cue.id],
}));

export type VoiceCue = (typeof VOICE_CUES)[number];

export type VoiceRuntimeState = {
  active: boolean;
  analyser: AnalyserNode | null;
  spectrum: Uint8Array<ArrayBuffer>;
  cueId: VoiceCue["id"] | null;
};
