"use client";

import { useEffect, useState } from "react";

type MotionPreferences = {
  finePointer: boolean;
  reducedMotion: boolean;
};

export function useMotionPreferences(): MotionPreferences {
  const [preferences, setPreferences] = useState<MotionPreferences>({
    finePointer: false,
    reducedMotion: false,
  });

  useEffect(() => {
    const finePointerQuery = window.matchMedia("(pointer: fine)");
    const reducedMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");

    const syncPreferences = () => {
      setPreferences({
        finePointer: finePointerQuery.matches,
        reducedMotion: reducedMotionQuery.matches,
      });
    };

    syncPreferences();
    finePointerQuery.addEventListener("change", syncPreferences);
    reducedMotionQuery.addEventListener("change", syncPreferences);

    return () => {
      finePointerQuery.removeEventListener("change", syncPreferences);
      reducedMotionQuery.removeEventListener("change", syncPreferences);
    };
  }, []);

  return preferences;
}

