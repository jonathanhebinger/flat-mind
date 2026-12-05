import { normalizeTimestamp } from "../core/dates";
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
 * Ajoute les horodatages observés à l'historique existant.
 * Les valeurs existantes sont conservées telles quelles (une valeur seule devient une liste) ;
 * une entrée identique à la dernière (même minute) n'est pas répétée.
 */
export function appendHistory(existing: unknown, observed: string[]): unknown[] {
  const list: unknown[] = toList(existing);
  for (const ts of observed) {
    const last = list.length ? normalizeTimestamp(list[list.length - 1]) : null;
    if (last !== ts) list.push(ts);
  }
  return list;
}
