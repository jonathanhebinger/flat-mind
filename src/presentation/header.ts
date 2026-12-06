import { App, TFile } from "obsidian";
import type { NoteService } from "../core/notes";
import { toList } from "../core/links";
import { dayOf } from "../core/dates";
import { CREATED_KEY, MODIFIED_KEY } from "../timestamps/history";
import { HEADER_BASE_KEYS, ResolvedType, isListField } from "../types/model";
import { renderValue } from "./controls";

export interface HeaderEntry {
  /** Clé de frontmatter affichée. */
  key: string;
  label: string;
  /** Valeur en liste : affichée une valeur par ligne. */
  list: boolean;
}

/** Clés que l'en-tête d'un type peut afficher : clés de base, puis champs du type. */
export function availableHeaderKeys(type: ResolvedType): HeaderEntry[] {
  return [
    ...HEADER_BASE_KEYS.map((key) => ({ key, label: key, list: key === "Parents" })),
    ...type.fields.map((f) => ({ key: f.key, label: f.name, list: isListField(f) })),
  ];
}

/** Entrées de l'en-tête dans l'ordre de `Header` ; une clé inconnue est ignorée. */
export function headerEntries(type: ResolvedType): HeaderEntry[] {
  const available = availableHeaderKeys(type);
  return type.header.map((k) => available.find((a) => a.key === k)).filter((e): e is HeaderEntry => !!e);
}

export function renderHeader(
  app: App,
  notes: NoteService,
  el: HTMLElement,
  file: TFile,
  entries: HeaderEntry[],
  onLabelClick: () => void,
): void {
  if (entries.length === 0) return;
  const fm = notes.frontmatter(file) ?? {};
  const grid = el.createDiv({ cls: "flat-mind-header" });
  for (const entry of entries) {
    const format = entry.list && toList(fm[entry.key]).length > 1 ? "list" : "inline";
    const row = grid.createDiv({ cls: `flat-mind-header-item is-${format}` });
    const label = row.createDiv({ cls: "flat-mind-header-label", text: entry.label });
    label.addEventListener("click", onLabelClick);
    const value = row.createDiv({ cls: "flat-mind-header-value" });
    if (entry.key === MODIFIED_KEY || entry.key === CREATED_KEY) {
      // Dates seules : dernière modification, ou création.
      const history = toList(fm[entry.key]);
      const last = history.length ? history[history.length - 1] : null;
      renderValue(app, notes, value, last === null ? null : dayOf(last) ?? last, file.path);
      continue;
    }
    renderValue(app, notes, value, fm[entry.key] ?? null, file.path, format);
  }
}
