import { App, TFile } from "obsidian";
import type { NoteService } from "../core/notes";
import { CREATED_KEY, MODIFIED_KEY } from "../timestamps/history";
import { toList } from "../core/links";
import type { LayoutItem, ResolvedType } from "../types/model";
import { renderLinkValue, renderValue } from "./controls";

export interface HeaderEntry {
  token: string;
  label: string;
  /** Clé de frontmatter lue, ou null pour une valeur calculée. */
  key: string | null;
  format: "inline" | "list";
}

export const BASE_TOKENS: { token: string; label: string; key: string | null }[] = [
  { token: "base:Name", label: "Name", key: "Name" },
  { token: "base:Type", label: "Type", key: "Type" },
  { token: "base:Parents", label: "Parents", key: "Parents" },
  { token: "base:Children", label: "Enfants", key: null },
  { token: "base:id", label: "id", key: "id" },
  { token: `base:${CREATED_KEY}`, label: CREATED_KEY, key: CREATED_KEY },
  { token: `base:${MODIFIED_KEY}`, label: MODIFIED_KEY, key: MODIFIED_KEY },
];

/** Jetons disponibles pour l'en-tête d'un type : base, champs, relations. */
export function availableTokens(type: ResolvedType): { token: string; label: string; key: string | null }[] {
  return [
    ...BASE_TOKENS,
    ...type.fields.map((f) => ({ token: f.token, label: f.name, key: f.key })),
    ...type.endpoints.map((e) => ({ token: e.token, label: e.name, key: e.key })),
  ];
}

/**
 * Interprète les éléments de disposition pour un type. Un jeton inconnu (disposition historique,
 * champ retiré) est ignoré : la note s'ouvre normalement.
 */
export function resolveHeader(items: LayoutItem[], type: ResolvedType): HeaderEntry[] {
  const available = availableTokens(type);
  const result: HeaderEntry[] = [];
  for (const item of items) {
    let match = available.find((a) => a.token === item.token);
    if (!match) {
      // Même champ déclaré sous un autre identifiant de type : comparer la fin du jeton.
      const suffix = item.token.split(":").slice(1).join(":");
      match = available.find((a) => !a.token.startsWith("base:") && a.token.split(":").slice(1).join(":") === suffix);
    }
    if (match) result.push({ token: match.token, label: match.label, key: match.key, format: item.format });
  }
  return result;
}

export function renderHeader(
  app: App,
  notes: NoteService,
  el: HTMLElement,
  file: TFile,
  entries: HeaderEntry[],
  children: () => TFile[],
  onLabelClick: () => void,
): void {
  if (entries.length === 0) return;
  const fm = notes.frontmatter(file) ?? {};
  const grid = el.createDiv({ cls: "flat-mind-header" });
  for (const entry of entries) {
    const row = grid.createDiv({ cls: `flat-mind-header-item is-${entry.format}` });
    const label = row.createDiv({ cls: "flat-mind-header-label", text: entry.label });
    label.addEventListener("click", onLabelClick);
    const value = row.createDiv({ cls: "flat-mind-header-value" });
    if (entry.token === "base:Children") {
      const kids = children();
      if (kids.length === 0) value.createSpan({ cls: "flat-mind-empty", text: "—" });
      const list = entry.format === "list" ? value.createEl("ul", { cls: "flat-mind-value-list" }) : value;
      kids.forEach((k, i) => {
        const host = entry.format === "list" ? list.createEl("li") : list;
        if (entry.format !== "list" && i > 0) host.appendText(", ");
        renderLinkValue(app, notes, host, k.path, file.path);
      });
      continue;
    }
    if (entry.token === `base:${MODIFIED_KEY}`) {
      const history = toList(fm[MODIFIED_KEY]);
      renderValue(app, notes, value, history.length ? history[history.length - 1] : null, file.path);
      continue;
    }
    if (entry.token === "base:Name") {
      value.createSpan({ text: notes.displayName(file) });
      continue;
    }
    renderValue(app, notes, value, entry.key ? fm[entry.key] : null, file.path, entry.format);
  }
}
