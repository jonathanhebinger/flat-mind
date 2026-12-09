import { App, TFile, setIcon } from "obsidian";
import { normalizeTimestamp } from "../core/dates";
import { parseLink, toList } from "../core/links";
import type { NoteService } from "../core/notes";
import { activatable } from "../ui/a11y";

export function iconButton(parent: HTMLElement, icon: string, label: string, onClick: () => unknown): HTMLElement {
  const btn = parent.createDiv({ cls: "clickable-icon flat-mind-icon-button", attr: { "aria-label": label } });
  setIcon(btn, icon);
  activatable(btn, "button");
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
    activatable(label, "link", `Ouvrir ${text}`);
    label.addEventListener("click", () => void onOpen());
  }
  if (onRemove) {
    const x = activatable(el.createSpan({ cls: "flat-mind-chip-remove", text: "×", attr: { "aria-label": `Retirer ${text}` } }), "button");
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
