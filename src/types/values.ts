import { parseLink, toList } from "../core/links";
import { FieldDef, isListField } from "./model";

/**
 * Lecture d'une valeur de fiche selon la définition de son champ. Rien n'est réécrit :
 * une valeur invalide est signalée et reste telle quelle dans le fichier.
 */
export type ReadValue =
  | { state: "empty" }
  | { state: "ok"; value: unknown }
  | { state: "invalid"; raw: unknown; reason: string };

const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const DATETIME = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/;
const TIME = /^(\d{2}):(\d{2})(?::(\d{2}))?$/;
const URL_PATTERN = /^[a-z][a-z0-9+.-]*:\/\/\S+$/i;

function validDay(y: number, m: number, d: number): boolean {
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

function validClock(h: number, min: number, s = 0): boolean {
  return h < 24 && min < 60 && s < 60;
}

const pad = (n: number) => String(n).padStart(2, "0");

/** Vide : absent, `null`, chaîne vide ou liste vide. `false` et `0` ne sont pas vides. */
export function isEmptyValue(raw: unknown): boolean {
  return raw === undefined || raw === null || raw === "" || (Array.isArray(raw) && raw.length === 0);
}

type One = { ok: true; value: unknown } | { ok: false; reason: string };

function readOne(field: FieldDef, raw: unknown): One {
  switch (field.kind) {
    case "bool":
      return typeof raw === "boolean" ? { ok: true, value: raw } : { ok: false, reason: "booléen attendu (true ou false)" };
    case "number":
      return typeof raw === "number" && Number.isFinite(raw) ? { ok: true, value: raw } : { ok: false, reason: "nombre attendu" };
    case "text": {
      if (typeof raw !== "string" && typeof raw !== "number" && typeof raw !== "boolean") return { ok: false, reason: "texte attendu" };
      const text = String(raw);
      if (field.url && !URL_PATTERN.test(text.trim())) return { ok: false, reason: "URL attendue (https://…)" };
      return { ok: true, value: text };
    }
    case "date": {
      // Un analyseur YAML 1.1 peut livrer un objet Date pour un jour civil.
      if (raw instanceof Date && !isNaN(raw.getTime())) {
        return { ok: true, value: `${raw.getUTCFullYear()}-${pad(raw.getUTCMonth() + 1)}-${pad(raw.getUTCDate())}` };
      }
      const m = typeof raw === "string" ? DATE.exec(raw.trim()) : null;
      if (!m || !validDay(+m[1], +m[2], +m[3])) return { ok: false, reason: "date AAAA-MM-JJ attendue" };
      return { ok: true, value: raw };
    }
    case "datetime": {
      const m = typeof raw === "string" ? DATETIME.exec(raw.trim()) : null;
      if (!m || !validDay(+m[1], +m[2], +m[3]) || !validClock(+m[4], +m[5], m[6] ? +m[6] : 0)) {
        return { ok: false, reason: "date et heure locales AAAA-MM-JJTHH:mm:ss attendues" };
      }
      return { ok: true, value: raw };
    }
    case "time": {
      if (typeof raw === "number") return { ok: false, reason: "heure lue comme un nombre : l'écrire entre guillemets, par exemple \"09:30\"" };
      const m = typeof raw === "string" ? TIME.exec(raw.trim()) : null;
      if (!m || !validClock(+m[1], +m[2], m[3] ? +m[3] : 0)) return { ok: false, reason: "heure HH:mm attendue" };
      return { ok: true, value: raw };
    }
    case "select": {
      const value = typeof raw === "string" || typeof raw === "number" ? String(raw) : null;
      if (value === null) return { ok: false, reason: "choix attendu" };
      if (!field.options.includes(value)) return { ok: false, reason: `« ${value} » hors des choix du type` };
      return { ok: true, value };
    }
    case "relation":
      return parseLink(raw) ? { ok: true, value: raw } : { ok: false, reason: "lien [[…]] attendu" };
  }
}

export function readValue(field: FieldDef, raw: unknown): ReadValue {
  if (isEmptyValue(raw)) return { state: "empty" };
  if (isListField(field)) {
    const values: unknown[] = [];
    const reasons: string[] = [];
    for (const item of toList(raw)) {
      if (isEmptyValue(item)) continue;
      const one = readOne(field, item);
      if (one.ok) values.push(one.value);
      else reasons.push(one.reason);
    }
    if (!field.multiple && values.length > 1) reasons.push("un seul lien attendu");
    if (reasons.length) return { state: "invalid", raw, reason: [...new Set(reasons)].join(" ; ") };
    return values.length ? { state: "ok", value: values } : { state: "empty" };
  }
  if (Array.isArray(raw)) return { state: "invalid", raw, reason: "une seule valeur attendue" };
  const one = readOne(field, raw);
  return one.ok ? { state: "ok", value: one.value } : { state: "invalid", raw, reason: one.reason };
}
