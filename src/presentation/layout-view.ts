import { activatable } from "../ui/a11y";
import type { TFile } from "obsidian";
import { CREATED_KEY, MODIFIED_KEY } from "../timestamps/history";
import { CHILDREN_KEY, FieldDef, LAYOUT_BASE_KEYS, LayoutFormat, ResolvedType, isListField } from "../types/model";
import { PropertyCells } from "./cells";
import type { PresentationModule } from "./module";

export type Zone = "header" | "footer" | "hidden";

/** Élément plaçable dans la disposition d'un type. */
export interface LayoutEntry {
  key: string;
  label: string;
  field?: FieldDef;
  /** Plusieurs valeurs possibles : le format en ligne ou en liste s'applique. */
  multi: boolean;
  /** Valeur calculée ou en lecture seule dans la note. */
  computed: boolean;
}

const BASE_LABELS: Record<string, string> = { Name: "Nom" };

/** Tous les éléments que la disposition d'un type peut placer : clés de base, dérivées, puis champs. */
export function layoutEntries(type: ResolvedType): LayoutEntry[] {
  return [
    ...LAYOUT_BASE_KEYS.map((key) => ({
      key,
      label: BASE_LABELS[key] ?? key,
      multi: key === "Parents" || key === CHILDREN_KEY,
      computed: key === CHILDREN_KEY || key === CREATED_KEY || key === MODIFIED_KEY || key === "Type",
    })),
    ...type.fields.map((f) => ({ key: f.key, label: f.name, field: f, multi: isListField(f), computed: false })),
  ];
}

/** Éléments d'une zone, dans l'ordre de la disposition, avec leur format. */
export function zoneEntries(type: ResolvedType, zone: "header" | "footer"): (LayoutEntry & { format: LayoutFormat })[] {
  const all = layoutEntries(type);
  return type.layout[zone].flatMap((item) => {
    const entry = all.find((e) => e.key === item.key);
    return entry ? [{ ...entry, format: entry.multi ? item.format : "inline" }] : [];
  });
}

/**
 * Rendu d'une zone de la disposition dans la note : libellé et valeur, éditable sur place avec
 * le contrôle du panneau. Enfants, Type et les dates restent en lecture seule.
 */
export function renderZone(module: PresentationModule, type: ResolvedType, file: TFile, el: HTMLElement, zone: "header" | "footer", onLabelClick: () => void): void {
  const entries = zoneEntries(type, zone);
  if (entries.length === 0) return;
  const cells = new PropertyCells(module, file);
  const grid = el.createDiv({ cls: `flat-mind-layout is-${zone}` });
  for (const entry of entries) {
    const row = grid.createDiv({ cls: `flat-mind-layout-item is-${entry.format}`, attr: { "data-key": entry.key } });
    const label = row.createDiv({ cls: "flat-mind-layout-label", text: entry.label });
    activatable(label, "button", `${entry.label} : disposition des fiches`);
    label.addEventListener("click", onLabelClick);
    const value = row.createDiv({ cls: "flat-mind-layout-value flat-mind-prop-value" });
    cells.layoutCell(value, entry.key, entry.format, entry.field);
  }
}
