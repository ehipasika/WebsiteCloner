"use client";

import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";

import { siteCopy } from "@/content/siteCopy";
import { MotionPortrait } from "./MotionPortrait";
import { WebGLFace } from "./WebGLFace";
import { VOICE_CUES, type VoiceCue, type VoiceRuntimeState } from "./voiceCues";
import styles from "./Homunculus.module.css";

const ASSET_ROOT = "/sites/homunculus-jp-1def24f0/root-8a5edab2";

type WorldStageProps = {
  onInside: () => void;
  soundEnabled: boolean;
};

export function WorldStage({ onInside, soundEnabled }: WorldStageProps) {
  const [activeCue, setActiveCue] = useState<VoiceCue | null>(null);
  const [portraitVariant, setPortraitVariant] = useState(0);
  const stageRef = useRef<HTMLElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const gainNodeRef = useRef<GainNode | null>(null);
  const voiceRuntimeRef = useRef<VoiceRuntimeState>({
    active: false,
    analyser: null,
    spectrum: new Uint8Array(512),
    cueId: null,
  });

  const finishVoice = useCallback(() => {
    voiceRuntimeRef.current.active = false;
    voiceRuntimeRef.current.cueId = null;
    setActiveCue(null);
  }, []);

  useEffect(() => {
    const gain = gainNodeRef.current;
    if (gain) gain.gain.value = soundEnabled ? 1 : 0;
  }, [soundEnabled]);

  useEffect(() => () => {
    audioRef.current?.pause();
    void audioContextRef.current?.close();
    voiceRuntimeRef.current.active = false;
  }, []);

  const ensureAudioGraph = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return null;
    if (audioContextRef.current && voiceRuntimeRef.current.analyser) return audioContextRef.current;

    const context = new AudioContext();
    const source = context.createMediaElementSource(audio);
    const analyser = context.createAnalyser();
    const gain = context.createGain();
    analyser.fftSize = 1024;
    analyser.smoothingTimeConstant = .1;
    gain.gain.value = soundEnabled ? 1 : 0;
    source.connect(analyser);
    analyser.connect(gain);
    gain.connect(context.destination);
    audioContextRef.current = context;
    gainNodeRef.current = gain;
    voiceRuntimeRef.current.analyser = analyser;
    voiceRuntimeRef.current.spectrum = new Uint8Array(analyser.frequencyBinCount);
    return context;
  }, [soundEnabled]);

  const playCue = useCallback(async (cue: VoiceCue, index: number) => {
    if (voiceRuntimeRef.current.active) return;
    const audio = audioRef.current;
    if (!audio) return;

    try {
      const context = ensureAudioGraph();
      if (!context) return;
      await context.resume();
      audio.src = cue.source;
      audio.currentTime = 0;
      voiceRuntimeRef.current.active = true;
      voiceRuntimeRef.current.cueId = cue.id;
      setPortraitVariant(index);
      setActiveCue(cue);
      await audio.play();
    } catch (error) {
      finishVoice();
      console.error("Homunculus voice playback failed", error);
    }
  }, [ensureAudioGraph, finishVoice]);

  const isSpeaking = activeCue !== null;

  return (
    <section className={styles.worldStage} aria-label={siteCopy.world.regionLabel} ref={stageRef}>
      <audio ref={audioRef} preload="auto" onEnded={finishVoice} onError={finishVoice} aria-hidden="true" />
      <div className={styles.worldPlate}>
        <MotionPortrait containerRef={stageRef} morphing={isSpeaking} variant={portraitVariant} />
        <WebGLFace containerRef={stageRef} morphing={isSpeaking} voiceRuntimeRef={voiceRuntimeRef} />
      </div>
      <div className={styles.sand} aria-hidden="true" />

      <nav className={`${styles.desktopPrompts} ${isSpeaking ? styles.promptsSpeaking : ""}`} aria-label={siteCopy.world.promptsLabel}>
        {VOICE_CUES.map((cue, index) => (
          <button key={cue.id} type="button" onClick={() => void playCue(cue, index)} disabled={isSpeaking}>
            <span className={styles.promptWave} aria-hidden="true" />
            <span>{cue.label}</span>
          </button>
        ))}
      </nav>

      <nav className={`${styles.compactPrompts} ${isSpeaking ? styles.promptsSpeaking : ""}`} aria-label={siteCopy.world.promptsLabel}>
        <div className={styles.promptMarquee}>
          {[0, 1, 2].map((setIndex) => (
            <div className={styles.promptSet} key={setIndex} aria-hidden={setIndex > 0}>
              {VOICE_CUES.map((cue, index) => (
                <button
                  key={`${setIndex}-${cue.id}`}
                  type="button"
                  onClick={() => void playCue(cue, index)}
                  disabled={isSpeaking}
                  tabIndex={setIndex > 0 ? -1 : 0}
                >
                  <span className={styles.promptWave} aria-hidden="true" />
                  <span>{cue.label}</span>
                </button>
              ))}
            </div>
          ))}
        </div>
      </nav>

      <div className={`${styles.voiceCaption} ${isSpeaking ? styles.voiceCaptionVisible : ""}`} aria-live="polite">
        <span className={styles.voiceCaptionTitle}>{activeCue?.label ?? ""}</span>
        <p className={styles.voiceCaptionCopy}>{activeCue?.caption ?? ""}</p>
      </div>

      <button
        className={styles.insideControl}
        type="button"
        onClick={onInside}
        aria-label={siteCopy.world.insideAriaLabel}
      >
        <Image className={styles.insideRingImage} src={`${ASSET_ROOT}/chrome/top_go_ring.png`} alt="" fill sizes="124px" />
        <span>{siteCopy.world.insideLabel}</span>
      </button>
    </section>
  );
}
