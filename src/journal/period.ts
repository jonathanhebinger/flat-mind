import { LocalDate, addDays, formatDate, parseDate, toUtc } from "../core/dates";

export type PeriodKind = "day" | "week" | "month" | "year";

/** Valeur écrite dans la propriété `Période`. */
export const PERIOD_LABELS: Record<PeriodKind, string> = {
  day: "Jour",
  week: "Semaine",
  month: "Mois",
  year: "Année",
};

export const PERIOD_KEY = "Période";
export const START_KEY = "Début";
export const END_KEY = "Fin";

export interface Period {
  kind: PeriodKind;
  start: LocalDate;
  end: LocalDate;
  /** Titre de référence : 2026-12-05, 2026-W49, 2026-12, 2026. */
  title: string;
}

export function kindFromLabel(value: unknown): PeriodKind | null {
  if (typeof value !== "string") return null;
  const v = value.trim().toLowerCase();
  for (const [kind, label] of Object.entries(PERIOD_LABELS)) {
    if (label.toLowerCase() === v || kind === v) return kind as PeriodKind;
  }
  return null;
}

/** Semaine ISO 8601 : l'année ISO est celle du jeudi de la semaine. */
export function isoWeek(date: LocalDate): { year: number; week: number } {
  const utc = toUtc(date);
  const day = utc.getUTCDay() || 7; // lundi = 1 … dimanche = 7
  utc.setUTCDate(utc.getUTCDate() + 4 - day); // jeudi de la semaine
  const year = utc.getUTCFullYear();
  const jan1 = Date.UTC(year, 0, 1);
  const week = Math.floor((utc.getTime() - jan1) / 86400000 / 7) + 1;
  return { year, week };
}

/** Lundi de la semaine ISO `week` de l'année ISO `year`. */
export function isoWeekStart(year: number, week: number): LocalDate {
  const jan4 = { y: year, m: 1, d: 4 };
  const dow = toUtc(jan4).getUTCDay() || 7;
  const firstMonday = addDays(jan4, 1 - dow);
  return addDays(firstMonday, (week - 1) * 7);
}

function daysInMonth(y: number, m: number): number {
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

const pad = (n: number) => String(n).padStart(2, "0");

export function periodOf(kind: PeriodKind, date: LocalDate): Period {
  switch (kind) {
    case "day":
      return { kind, start: date, end: date, title: formatDate(date) };
    case "week": {
      const { year, week } = isoWeek(date);
      const start = isoWeekStart(year, week);
      return { kind, start, end: addDays(start, 6), title: `${year}-W${pad(week)}` };
    }
    case "month": {
      const start = { y: date.y, m: date.m, d: 1 };
      return { kind, start, end: { y: date.y, m: date.m, d: daysInMonth(date.y, date.m) }, title: `${date.y}-${pad(date.m)}` };
    }
    case "year":
      return { kind, start: { y: date.y, m: 1, d: 1 }, end: { y: date.y, m: 12, d: 31 }, title: String(date.y) };
  }
}

/** Période voisine : jour, semaine, mois ou année exactement avant (-1) ou après (+1). */
export function shiftPeriod(period: Period, delta: number): Period {
  switch (period.kind) {
    case "day":
      return periodOf("day", addDays(period.start, delta));
    case "week":
      return periodOf("week", addDays(period.start, 7 * delta));
    case "month": {
      const index = period.start.y * 12 + (period.start.m - 1) + delta;
      return periodOf("month", { y: Math.floor(index / 12), m: (index % 12) + 1, d: 1 });
    }
    case "year":
      return periodOf("year", { y: period.start.y + delta, m: 1, d: 1 });
  }
}

/** Périodes englobantes d'une période (semaine, mois et année d'un jour, etc.). */
export function enclosing(period: Period): Period[] {
  const order: PeriodKind[] = ["day", "week", "month", "year"];
  const index = order.indexOf(period.kind);
  const result: Period[] = [];
  for (const kind of order.slice(index + 1)) {
    // Une semaine appartient au mois et à l'année de son jeudi (convention ISO).
    const anchor = period.kind === "week" ? addDays(period.start, 3) : period.start;
    if (kind === "week" && period.kind !== "day") continue;
    result.push(periodOf(kind, anchor));
  }
  return result;
}

/** Sous-périodes affichées dans une note d'agrégat. */
export function children(period: Period): Period[] {
  const result: Period[] = [];
  if (period.kind === "week") {
    for (let i = 0; i < 7; i++) result.push(periodOf("day", addDays(period.start, i)));
  } else if (period.kind === "month") {
    let week = periodOf("week", period.start);
    while (toUtc(week.start).getTime() <= toUtc(period.end).getTime()) {
      // Semaines dont le jeudi tombe dans le mois.
      const thursday = addDays(week.start, 3);
      if (thursday.m === period.start.m && thursday.y === period.start.y) result.push(week);
      week = shiftPeriod(week, 1);
    }
  } else if (period.kind === "year") {
    for (let m = 1; m <= 12; m++) result.push(periodOf("month", { y: period.start.y, m, d: 1 }));
  }
  return result;
}

/** Jours d'une période, pour lister les notes quotidiennes d'un agrégat. */
export function daysOf(period: Period): LocalDate[] {
  const days: LocalDate[] = [];
  let d = period.start;
  while (toUtc(d).getTime() <= toUtc(period.end).getTime()) {
    days.push(d);
    d = addDays(d, 1);
  }
  return days;
}

export function periodKey(kind: PeriodKind, start: LocalDate): string {
  return `${kind}:${formatDate(start)}`;
}

/** Lit la période d'une note depuis son frontmatter. */
export function periodFromFrontmatter(fm: Record<string, unknown> | undefined): Period | null {
  if (!fm) return null;
  const kind = kindFromLabel(fm[PERIOD_KEY]);
  const start = parseDate(fm[START_KEY]);
  if (!kind || !start) return null;
  const p = periodOf(kind, start);
  // Le début doit être celui de la période (ex. un lundi pour une semaine).
  if (formatDate(p.start) !== formatDate(start)) return null;
  return p;
}

export function periodFrontmatter(period: Period): Record<string, unknown> {
  return {
    [PERIOD_KEY]: PERIOD_LABELS[period.kind],
    [START_KEY]: formatDate(period.start),
    [END_KEY]: formatDate(period.end),
  };
}
