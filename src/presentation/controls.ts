import { App, DropdownComponent, TFile, ToggleComponent, setIcon } from "obsidian";
import { normalizeTimestamp, formatTimestamp } from "../core/dates";
import { parseLink, toList } from "../core/links";
import type { NoteService } from "../core/notes";
import type { FieldDef } from "../types/model";

export type Commit = (value: unknown) => Promise<void> | void;

/** Champ texte validé à la perte de focus ou sur Entrée. */
export function textControl(parent: HTMLElement, value: unknown, commit: Commit, opts: { type?: string; placeholder?: string } = {}): HTMLInputElement {
  const input = parent.createEl("input", { cls: "flat-mind-input", attr: { type: opts.type ?? "text" } });
  if (opts.placeholder) input.placeholder = opts.placeholder;
  const initial = value === null || value === undefined ? "" : String(value);
  input.value = initial;
  let last = initial;
  const fire = () => {
    if (input.value === last) return;
    last = input.value;
    void commit(input.value);
  };
  input.addEventListener("change", fire);
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") input.blur();
    if (e.key === "Escape") {
      input.value = last;
      input.blur();
    }
  });
  return input;
}

export function numberControl(parent: HTMLElement, value: unknown, commit: Commit): void {
  textControl(parent, typeof value === "number" || typeof value === "string" ? value : "", (raw) => {
    const text = String(raw).trim().replace(",", ".");
    if (text === "") return commit(null);
    const n = Number(text);
    return commit(Number.isFinite(n) ? n : text);
  }, { type: "number" });
}

export function checkboxControl(parent: HTMLElement, value: unknown, commit: Commit): void {
  const toggle = new ToggleComponent(parent);
  toggle.setValue(value === true || value === "true");
  toggle.onChange((v) => void commit(v));
}

export function datetimeInput(parent: HTMLElement, value: unknown, commit: Commit): HTMLInputElement {
  const normalized = normalizeTimestamp(value) ?? "";
  return textControl(parent, normalized.slice(0, 16), (raw) => commit(String(raw) || null), { type: "datetime-local" });
}

export function datetimeListControl(parent: HTMLElement, value: unknown, commit: Commit): void {
  const list = toList(value).map((v) => normalizeTimestamp(v) ?? String(v));
  const wrap = parent.createDiv({ cls: "flat-mind-list" });
  list.forEach((item, index) => {
    const row = wrap.createDiv({ cls: "flat-mind-list-row" });
    datetimeInput(row, item, (v) => {
      const next = [...list];
      if (v) next[index] = String(v);
      else next.splice(index, 1);
      return commit(next);
    });
    iconButton(row, "x", "Retirer", () => commit(list.filter((_, i) => i !== index)));
  });
  iconButton(wrap, "plus", "Ajouter maintenant", () => commit([...list, formatTimestamp()]));
}

export function selectControl(parent: HTMLElement, field: FieldDef, value: unknown, commit: Commit): void {
  if (field.multiple) {
    const values = toList(value).map(String);
    const wrap = parent.createDiv({ cls: "flat-mind-chips" });
    for (const v of values) {
      chip(wrap, v, null, () => commit(values.filter((x) => x !== v)));
    }
    const remaining = field.options.filter((o) => !values.includes(o));
    if (remaining.length) {
      const d = new DropdownComponent(wrap);
      d.addOption("", "+");
      for (const o of remaining) d.addOption(o, o);
      d.onChange((v) => {
        if (v) void commit([...values, v]);
      });
    }
    return;
  }
  const current = value === null || value === undefined ? "" : String(value);
  const d = new DropdownComponent(parent);
  d.addOption("", "—");
  for (const o of field.options) d.addOption(o, o);
  if (current && !field.options.includes(current)) d.addOption(current, `${current} (hors liste)`);
  d.setValue(current);
  d.onChange((v) => void commit(v || null));
}

export function iconButton(parent: HTMLElement, icon: string, label: string, onClick: () => unknown): HTMLElement {
  const btn = parent.createDiv({ cls: "clickable-icon flat-mind-icon-button", attr: { "aria-label": label } });
  setIcon(btn, icon);
  btn.addEventListener("click", (e) => {
    e.stopPropagation();
    void onClick();
  });
  return btn;
}

export function chip(parent: HTMLElement, text: string, onOpen: (() => unknown) | null, onRemove: (() => unknown) | null, warn = false): HTMLElement {
  const el = parent.createSpan({ cls: "flat-mind-chip" });
  if (warn) el.addClass("mod-warning");
  const label = el.createSpan({ cls: "flat-mind-chip-label", text });
  if (onOpen) {
    label.addClass("is-link");
    label.addEventListener("click", () => void onOpen());
  }
  if (onRemove) {
    const x = el.createSpan({ cls: "flat-mind-chip-remove", text: "×", attr: { "aria-label": "Retirer" } });
    x.addEventListener("click", (e) => {
      e.stopPropagation();
      void onRemove();
    });
  }
  return el;
}

/** Affiche une valeur de lien (ou un texte) cliquable vers la note. */
export function renderLinkValue(app: App, notes: NoteService, parent: HTMLElement, raw: unknown, sourcePath: string): void {
  const file = notes.resolve(raw, sourcePath);
  if (file) {
    const a = parent.createEl("a", { cls: "internal-link", text: notes.displayName(file), attr: { "data-href": file.path, href: file.path } });
    a.addEventListener("click", (e) => {
      e.preventDefault();
      void app.workspace.getLeaf(e.ctrlKey || e.metaKey ? "tab" : false).openFile(file);
    });
    return;
  }
  const link = parseLink(raw);
  const text = link?.explicit ? link.display ?? link.linkpath : String(raw);
  parent.createSpan({ cls: link?.explicit ? "flat-mind-unresolved" : "", text });
}

/** Rendu lecture seule d'une valeur quelconque. */
export function renderValue(app: App, notes: NoteService, parent: HTMLElement, value: unknown, sourcePath: string, format: "inline" | "list" = "inline"): void {
  const values = toList(value);
  if (values.length === 0) {
    parent.createSpan({ cls: "flat-mind-empty", text: "—" });
    return;
  }
  const container = format === "list" ? parent.createEl("ul", { cls: "flat-mind-value-list" }) : parent.createSpan({ cls: "flat-mind-value-inline" });
  values.forEach((v, i) => {
    const host = format === "list" ? container.createEl("li") : container;
    if (format === "inline" && i > 0) host.appendText(", ");
    if (typeof v === "boolean") host.appendText(v ? "Oui" : "Non");
    else if (v && typeof v === "object" && !(v instanceof Date)) host.appendText(JSON.stringify(v));
    else if (v instanceof Date) host.appendText(normalizeTimestamp(v) ?? String(v));
    else if (typeof v === "string" && parseLink(v)?.explicit) renderLinkValue(app, notes, host, v, sourcePath);
    else host.appendText(String(v));
  });
}

export function openFile(app: App, file: TFile): void {
  void app.workspace.getLeaf(false).openFile(file);
}
