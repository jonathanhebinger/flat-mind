/** Identité du build, injectée par esbuild (voir esbuild.config.mjs). */
export interface BuildInfo {
  version: string;
  commit: string;
  date: string;
  dirty: boolean;
}

declare const __FLAT_MIND_BUILD__: BuildInfo | undefined;

export const BUILD: BuildInfo =
  typeof __FLAT_MIND_BUILD__ !== "undefined" && __FLAT_MIND_BUILD__ ? __FLAT_MIND_BUILD__ : { version: "dev", commit: "", date: "", dirty: false };

/** « 0.1.0 · a1b2c3d4e5f6 (2026-12-09) », suivi de « modifié » si l'arbre ne correspondait pas à la révision. */
export function buildLabel(info: BuildInfo = BUILD): string {
  if (!info.commit) return `${info.version} · révision inconnue`;
  return `${info.version} · ${info.commit}${info.date ? ` (${info.date})` : ""}${info.dirty ? " · modifié" : ""}`;
}
