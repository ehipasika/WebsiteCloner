import fs from "node:fs";
import path from "node:path";

import type { NotesSourceInfo } from "./types";

export type PublishMode = "all" | "opt-in";

const FALLBACK_DIR = path.join(process.cwd(), "content", "dev-notes");

export function resolveNotesSource(): NotesSourceInfo {
  const envVault = process.env.OBSIDIAN_VAULT_PATH?.trim();
  const envSubdir = process.env.OBSIDIAN_NOTES_SUBDIR?.trim();

  if (envVault) {
    const normalizedVault = path.resolve(envVault);
    if (fs.existsSync(normalizedVault) && fs.statSync(normalizedVault).isDirectory()) {
      const notesRoot = envSubdir
        ? path.resolve(normalizedVault, envSubdir)
        : normalizedVault;

      if (fs.existsSync(notesRoot) && fs.statSync(notesRoot).isDirectory()) {
        return {
          mode: "vault",
          vaultRoot: normalizedVault,
          notesRoot,
        };
      }

      return {
        mode: "vault",
        vaultRoot: normalizedVault,
        notesRoot: normalizedVault,
      };
    }
  }

  return {
    mode: "fallback",
    vaultRoot: FALLBACK_DIR,
    notesRoot: FALLBACK_DIR,
  };
}

export function getPublishMode(): PublishMode {
  const mode = process.env.OBSIDIAN_PUBLISH_MODE?.trim().toLowerCase();
  return mode === "opt-in" ? "opt-in" : "all";
}

export function isPathInside(parentDir: string, candidatePath: string): boolean {
  const rel = path.relative(path.resolve(parentDir), path.resolve(candidatePath));
  return rel !== "" && !rel.startsWith("..") && !path.isAbsolute(rel);
}
