import { toList } from "../core/links";

/** Ajoute `link` à une valeur de relation s'il n'y figure pas déjà. Renvoie la même référence si rien ne change. */
export function addLinkValue(
  existing: unknown,
  link: string,
  matches: (value: unknown) => boolean,
  cardinality: "one" | "many",
): unknown {
  const list = toList(existing);
  if (list.some(matches)) return existing;
  if (cardinality === "one" && list.length === 0) return link;
  return [...list, link];
}

/** Retire de la valeur toutes les entrées qui désignent la cible. Renvoie la même référence si rien ne change. */
export function removeLinkValue(existing: unknown, matches: (value: unknown) => boolean, cardinality: "one" | "many"): unknown {
  const list = toList(existing);
  const kept = list.filter((v) => !matches(v));
  if (kept.length === list.length) return existing;
  if (cardinality === "one" && !Array.isArray(existing)) return kept[0] ?? null;
  return kept;
}

export function diffSets<T>(previous: Set<T> | undefined, next: Set<T>): { added: T[]; removed: T[] } {
  const prev = previous ?? new Set<T>();
  return {
    added: [...next].filter((x) => !prev.has(x)),
    removed: [...prev].filter((x) => !next.has(x)),
  };
}
