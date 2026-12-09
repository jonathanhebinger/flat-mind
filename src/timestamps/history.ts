import { dayOf } from "../core/dates";
import { toList } from "../core/links";

export const CREATED_KEY = "Créé le";
export const MODIFIED_KEY = "Modifié le";

const FRONTMATTER = /^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/;

/**
 * Empreinte du contenu observé : corps + frontmatter sans les clés d'historique.
 * L'écriture de l'historique ne change donc pas l'empreinte et ne crée pas d'entrée.
 */
export function contentFingerprint(content: string, parse: (yaml: string) => unknown): string {
  const match = FRONTMATTER.exec(content);
  if (!match) return `B:${content}`;
  const body = content.slice(match[0].length);
  let data: unknown;
  try {
    data = parse(match[1]);
  } catch {
    // YAML invalide : comparer le texte brut, sans les lignes d'historique.
    return `R:${stripHistoryLines(match[1])}\u0000${body}`;
  }
  if (!data || typeof data !== "object") return `F:\u0000${body}`;
  const rest: Record<string, unknown> = { ...(data as Record<string, unknown>) };
  delete rest[CREATED_KEY];
  delete rest[MODIFIED_KEY];
  return `F:${stableStringify(rest)}\u0000${body}`;
}

function stripHistoryLines(yaml: string): string {
  const lines = yaml.split(/\r?\n/);
  const out: string[] = [];
  let skipping = false;
  for (const line of lines) {
    if (/^(Créé le|Modifié le)\s*:/.test(line)) {
      skipping = true;
      continue;
    }
    if (skipping && /^\s+-|^\s+\S/.test(line)) continue;
    skipping = false;
    out.push(line);
  }
  return out.join("\n");
}

export function stableStringify(value: unknown): string {
  if (value instanceof Date) return JSON.stringify(value.toISOString());
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  if (value && typeof value === "object") {
    const entries = Object.keys(value as object)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${stableStringify((value as Record<string, unknown>)[k])}`);
    return `{${entries.join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

/**
 * Ajoute les jours observés à l'historique : au plus une date par jour, à sa place chronologique.
 * Les valeurs existantes sont conservées telles quelles (une valeur seule devient une liste) ; un
 * jour déjà présent, même sous une ancienne forme date-heure, n'est pas rajouté.
 */
export function appendHistory(existing: unknown, observed: string[]): unknown[] {
  const result = [...toList(existing)];
  const days = new Set(result.map((v) => dayOf(v)).filter((d): d is string => d !== null));
  for (const raw of observed) {
    const day = dayOf(raw) ?? raw;
    if (days.has(day)) continue;
    days.add(day);
    let at = result.length;
    while (at > 0) {
      const before = dayOf(result[at - 1]);
      if (before === null || before <= day) break;
      at--;
    }
    result.splice(at, 0, day);
  }
  return result;
}

/** Vrai si tous les jours observés figurent déjà dans l'historique : rien à écrire. */
export function historyHasDays(existing: unknown, observed: string[]): boolean {
  const days = new Set(toList(existing).map((v) => dayOf(v)));
  return observed.every((o) => days.has(dayOf(o) ?? o));
}

/** Jours distincts lisibles de l'historique, dans l'ordre chronologique (affichage). */
export function historyDays(existing: unknown): string[] {
  return [...new Set(toList(existing).map((v) => dayOf(v)).filter((d): d is string => d !== null))].sort();
}

/**
 * Reprise de l'historique : une date `YYYY-MM-DD` par jour, ordre chronologique. Les valeurs
 * illisibles sont conservées à la fin, dans leur ordre, et signalées. Réexécutable : un historique
 * déjà normal est rendu tel quel avec `changed: false`.
 */
export function normalizeHistory(existing: unknown): { value: unknown[]; changed: boolean; unreadable: unknown[] } {
  const list = toList(existing);
  const unreadable = list.filter((v) => dayOf(v) === null);
  const value = [...historyDays(existing), ...unreadable];
  const same = value.length === list.length && value.every((v, i) => v === list[i]);
  return { value, changed: !same, unreadable };
}
