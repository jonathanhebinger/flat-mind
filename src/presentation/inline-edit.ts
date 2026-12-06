import { toList } from "../core/links";
import { normalizeTimestamp } from "../core/dates";
import type { FieldDef } from "../types/model";
import { readValue } from "../types/values";

/** Lecture d'une saisie : valeur à enregistrer, ou erreur affichée dans la ligne. */
export type Parsed = { ok: true; value: unknown } | { ok: false; error: string };

/** Éditeur d'une valeur de champ : son élément, la lecture de la saisie et le focus initial. */
export interface ValueEditor {
  el: HTMLElement;
  read(): Parsed;
  focus(): void;
}

const INPUT_TYPES: Partial<Record<FieldDef["kind"], string>> = { date: "date", datetime: "datetime-local", time: "time" };

/** Valeur affichée dans un champ de saisie pour une valeur du frontmatter. */
function inputText(field: FieldDef, value: unknown): string {
  if (value === null || value === undefined) return "";
  if (field.kind === "datetime") return normalizeTimestamp(value) ?? String(value);
  if (field.kind === "date" && value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value);
}

/** Saisie brute → valeur YAML, avant validation par la définition du champ. */
function parseOne(field: FieldDef, text: string): Parsed {
  const t = text.trim();
  if (t === "") return { ok: true, value: null };
  if (field.kind === "number") {
    const n = Number(t.replace(",", "."));
    return Number.isFinite(n) ? { ok: true, value: n } : { ok: false, error: "Nombre attendu, par exemple 3,5." };
  }
  if (field.kind === "datetime" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(t)) return { ok: true, value: `${t}:00` };
  return { ok: true, value: field.kind === "text" && field.multiline ? text.replace(/\s+$/, "") : t };
}

/** Valide la valeur candidate avec la définition du champ ; vide accepté (fiche incomplète). */
function check(field: FieldDef, value: unknown): Parsed {
  const read = readValue(field, value);
  if (read.state === "invalid") return { ok: false, error: `Valeur refusée : ${read.reason}.` };
  return { ok: true, value };
}

function input(parent: HTMLElement, field: FieldDef, value: unknown): HTMLInputElement | HTMLTextAreaElement {
  if (field.kind === "text" && field.multiline) {
    const area = parent.createEl("textarea", { cls: "flat-mind-input" });
    area.value = inputText(field, value);
    return area;
  }
  const el = parent.createEl("input", { cls: "flat-mind-input", attr: { type: INPUT_TYPES[field.kind] ?? "text" } });
  if (field.kind === "number") el.setAttr("inputmode", "decimal");
  if (field.kind === "datetime" || field.kind === "time") el.setAttr("step", "1");
  if (field.kind === "text" && field.url) el.setAttr("placeholder", "https://…");
  el.value = inputText(field, value);
  return el;
}

/**
 * Éditeur adapté au type du champ, pour les valeurs saisies au clavier ou choisies dans une
 * liste. Les relations ont leurs propres contrôles dans le panneau (étiquettes et ajout).
 */
export function valueEditor(parent: HTMLElement, field: FieldDef, value: unknown): ValueEditor {
  const el = parent.createDiv({ cls: `flat-mind-editor is-${field.kind}` });
  if (field.kind === "bool") {
    const select = el.createEl("select", { cls: "dropdown flat-mind-input" });
    for (const [v, label] of [["", "—"], ["true", "Oui"], ["false", "Non"]]) {
      const o = select.createEl("option", { text: label });
      o.value = v;
    }
    select.value = value === true ? "true" : value === false ? "false" : "";
    return { el, focus: () => select.focus(), read: () => ({ ok: true, value: select.value === "" ? null : select.value === "true" }) };
  }
  if (field.kind === "select" && field.multiple) {
    // Choix multiples : une case par choix ; une valeur hors liste déjà saisie reste proposée.
    const current = toList(value).map(String);
    const choices = [...field.options, ...current.filter((v) => !field.options.includes(v))];
    const boxes: [string, HTMLInputElement][] = [];
    for (const c of choices) {
      const label = el.createEl("label", { cls: "flat-mind-choice" });
      const box = label.createEl("input", { attr: { type: "checkbox" } });
      box.value = c;
      box.checked = current.includes(c);
      label.appendText(field.options.includes(c) ? c : `${c} (hors liste)`);
      boxes.push([c, box]);
    }
    return {
      el,
      focus: () => boxes[0]?.[1].focus(),
      read: () => check(field, boxes.filter(([, b]) => b.checked).map(([c]) => c)),
    };
  }
  if (field.kind === "select") {
    const select = el.createEl("select", { cls: "dropdown flat-mind-input" });
    const add = (v: string, label: string) => {
      const o = select.createEl("option", { text: label });
      o.value = v;
    };
    add("", "—");
    for (const o of field.options) add(o, o);
    const current = value === null || value === undefined ? "" : String(value);
    if (current && !field.options.includes(current)) add(current, `${current} (hors liste)`);
    select.value = current;
    return { el, focus: () => select.focus(), read: () => check(field, select.value === "" ? null : select.value) };
  }
  if (field.multiple) {
    // Liste : une ligne de saisie par valeur, ajout et retrait.
    const list = el.createDiv({ cls: "flat-mind-list" });
    const rows: (HTMLInputElement | HTMLTextAreaElement)[] = [];
    const addRow = (v: unknown) => {
      const row = list.createDiv({ cls: "flat-mind-list-row" });
      const i = input(row, { ...field, multiline: false }, v);
      rows.push(i);
      const remove = row.createEl("button", { cls: "flat-mind-list-remove", text: "×", attr: { "aria-label": "Retirer" } });
      remove.addEventListener("click", (e) => {
        e.preventDefault();
        rows.splice(rows.indexOf(i), 1);
        row.remove();
      });
      return i;
    };
    for (const v of toList(value)) addRow(v);
    const more = el.createEl("button", { cls: "flat-mind-list-add", text: "Ajouter une valeur" });
    more.addEventListener("click", (e) => {
      e.preventDefault();
      addRow(null).focus();
    });
    return {
      el,
      focus: () => (rows[0] ?? addRow(null)).focus(),
      read: () => {
        const values: unknown[] = [];
        for (const r of rows) {
          const p = parseOne(field, r.value);
          if (!p.ok) return p;
          if (p.value !== null) values.push(p.value);
        }
        return check(field, values);
      },
    };
  }
  const i = input(el, field, value);
  return {
    el,
    focus: () => i.focus(),
    read: () => {
      const p = parseOne(field, i.value);
      return p.ok ? check(field, p.value) : p;
    },
  };
}
