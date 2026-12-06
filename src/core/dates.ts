/** Dates locales sans fuseau (jour calendaire) et horodatages. */

export interface LocalDate {
  y: number;
  m: number; // 1-12
  d: number;
}

const pad = (n: number, w = 2) => String(n).padStart(w, "0");

export function formatDate(date: LocalDate): string {
  return `${pad(date.y, 4)}-${pad(date.m)}-${pad(date.d)}`;
}

export function parseDate(value: unknown): LocalDate | null {
  if (value instanceof Date && !isNaN(value.getTime())) {
    return { y: value.getUTCFullYear(), m: value.getUTCMonth() + 1, d: value.getUTCDate() };
  }
  if (typeof value !== "string") return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value.trim());
  if (!match) return null;
  const date = { y: +match[1], m: +match[2], d: +match[3] };
  const check = toUtc(date);
  if (check.getUTCMonth() + 1 !== date.m || check.getUTCDate() !== date.d) return null;
  return date;
}

export function toUtc(date: LocalDate): Date {
  return new Date(Date.UTC(date.y, date.m - 1, date.d));
}

export function fromUtc(date: Date): LocalDate {
  return { y: date.getUTCFullYear(), m: date.getUTCMonth() + 1, d: date.getUTCDate() };
}

export function addDays(date: LocalDate, days: number): LocalDate {
  const utc = toUtc(date);
  utc.setUTCDate(utc.getUTCDate() + days);
  return fromUtc(utc);
}

export function today(now: Date = new Date()): LocalDate {
  return { y: now.getFullYear(), m: now.getMonth() + 1, d: now.getDate() };
}

/** Horodatage local à la minute, au format des propriétés date/heure d'Obsidian. */
export function formatTimestamp(at: Date = new Date()): string {
  return `${pad(at.getFullYear(), 4)}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}T${pad(at.getHours())}:${pad(at.getMinutes())}`;
}

/** Jour civil local `AAAA-MM-JJ` : valeur de `Créé le` et de chaque entrée de `Modifié le`. */
export function formatDay(at: Date = new Date()): string {
  return formatDate(today(at));
}

const DAY_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const LOCAL_DATETIME = /^(\d{4}-\d{2}-\d{2})T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?$/;
const ZONED = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})$/i;

/**
 * Jour civil local d'une valeur de `Créé le` ou de `Modifié le` : une date telle quelle, une
 * date-heure locale réduite à son jour, un instant (UTC ou décalé) ramené au jour du fuseau
 * local. Null si la valeur n'est pas une date.
 */
export function dayOf(value: unknown): string | null {
  if (value instanceof Date) {
    if (isNaN(value.getTime())) return null;
    // Un analyseur YAML 1.1 livre un jour civil comme minuit UTC.
    const midnight = value.getUTCHours() === 0 && value.getUTCMinutes() === 0 && value.getUTCSeconds() === 0 && value.getUTCMilliseconds() === 0;
    return midnight ? value.toISOString().slice(0, 10) : formatDay(value);
  }
  if (typeof value !== "string") return null;
  const v = value.trim();
  if (DAY_ONLY.test(v)) return v;
  const local = LOCAL_DATETIME.exec(v);
  if (local) return local[1];
  if (ZONED.test(v)) {
    const at = new Date(v);
    return isNaN(at.getTime()) ? null : formatDay(at);
  }
  return null;
}

/** Normalise une valeur date/heure lue dans le frontmatter (Date ou texte) vers `YYYY-MM-DDTHH:mm`. */
export function normalizeTimestamp(value: unknown): string | null {
  if (value instanceof Date && !isNaN(value.getTime())) {
    return `${pad(value.getUTCFullYear(), 4)}-${pad(value.getUTCMonth() + 1)}-${pad(value.getUTCDate())}T${pad(value.getUTCHours())}:${pad(value.getUTCMinutes())}`;
  }
  if (typeof value !== "string") return null;
  const v = value.trim();
  return v || null;
}
