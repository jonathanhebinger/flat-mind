import { toList } from "../core/links";

/** Champ d'où proviennent les parents d'une note. */
export type ParentSource = "Parents" | "Parent" | null;

/**
 * Valeurs brutes de parenté d'une note.
 * `Parents` fait foi dès que la clé existe, même vide ; sinon l'ancien `Parent` est lu.
 * `Children` et `DerivedRelations` ne sont jamais lus.
 */
export function rawParents(fm: Record<string, unknown> | null | undefined): { source: ParentSource; values: unknown[] } {
  if (!fm) return { source: null, values: [] };
  if (Object.prototype.hasOwnProperty.call(fm, "Parents")) return { source: "Parents", values: toList(fm.Parents) };
  if (Object.prototype.hasOwnProperty.call(fm, "Parent")) return { source: "Parent", values: toList(fm.Parent) };
  return { source: null, values: [] };
}

export interface NoteRecord {
  path: string;
  frontmatter?: Record<string, unknown>;
}

export interface HierarchyOptions {
  respectHiddenInTree?: boolean;
  respectShowAtRoot?: boolean;
}

/** Graphe de parenté du coffre. Lecture seule : aucun fichier n'est modifié. */
export class Hierarchy {
  /** Parents résolus (distincts, sans la note elle-même), dans l'ordre du frontmatter. */
  readonly parents = new Map<string, string[]>();
  readonly children = new Map<string, string[]>();
  /** Valeurs de parenté non résolues, par note. */
  readonly missing = new Map<string, string[]>();
  readonly hidden = new Set<string>();
  readonly showAtRoot = new Set<string>();
  /** Notes affichées à la racine. */
  readonly roots: string[] = [];

  constructor(readonly paths: string[]) {}

  parentsOf(path: string): string[] {
    return this.parents.get(path) ?? [];
  }

  childrenOf(path: string): string[] {
    return this.children.get(path) ?? [];
  }

  /** Vrai si `candidate` est `ancestor` lui-même ou l'un de ses descendants (parcours sans boucle). */
  isSelfOrDescendant(candidate: string, ancestor: string): boolean {
    if (candidate === ancestor) return true;
    const seen = new Set<string>([ancestor]);
    const stack = [...this.childrenOf(ancestor)];
    while (stack.length) {
      const next = stack.pop()!;
      if (next === candidate) return true;
      if (seen.has(next)) continue;
      seen.add(next);
      stack.push(...this.childrenOf(next));
    }
    return false;
  }

  /** Signature stable pour détecter un changement de structure. */
  signature(name: (path: string) => string): string {
    const parts: string[] = [];
    for (const path of this.paths) {
      parts.push(`${path}\u0001${name(path)}\u0001${this.parentsOf(path).join("\u0002")}\u0001${this.hidden.has(path) ? 1 : 0}`);
    }
    return parts.join("\n") + "\n#" + this.roots.join("\u0002");
  }
}

/**
 * Construit le graphe de parenté.
 * @param resolve résout une valeur de lien depuis une note vers un chemin, ou null si la cible est absente.
 * @param sortKey clé de tri des enfants et des racines.
 */
export function buildHierarchy(
  records: NoteRecord[],
  resolve: (value: unknown, sourcePath: string) => string | null,
  sortKey: (path: string) => string,
  options: HierarchyOptions = {},
): Hierarchy {
  const paths = records.map((r) => r.path);
  const h = new Hierarchy(paths);
  const known = new Set(paths);
  const compare = (a: string, b: string) =>
    sortKey(a).localeCompare(sortKey(b), "fr", { numeric: true, sensitivity: "base" }) || a.localeCompare(b);

  for (const record of records) {
    const fm = record.frontmatter;
    if (options.respectHiddenInTree && fm?.HiddenInTree === true) h.hidden.add(record.path);
    if (options.respectShowAtRoot && fm?.ShowAtRoot === true) h.showAtRoot.add(record.path);
    const resolved: string[] = [];
    const missing: string[] = [];
    for (const value of rawParents(fm).values) {
      let target: string | null = null;
      try {
        target = resolve(value, record.path);
      } catch {
        target = null;
      }
      if (target && known.has(target)) {
        if (target !== record.path && !resolved.includes(target)) resolved.push(target);
      } else if (!target) {
        missing.push(String(value));
      }
    }
    h.parents.set(record.path, resolved);
    if (missing.length) h.missing.set(record.path, missing);
    for (const parent of resolved) {
      const list = h.children.get(parent) ?? [];
      list.push(record.path);
      h.children.set(parent, list);
    }
  }
  for (const list of h.children.values()) list.sort(compare);

  // Racines : notes sans parent résolu, puis ShowAtRoot.
  const visible = (p: string) => !h.hidden.has(p);
  const roots: string[] = [];
  const rootSet = new Set<string>();
  const addRoot = (p: string) => {
    if (!rootSet.has(p) && visible(p)) {
      rootSet.add(p);
      roots.push(p);
    }
  };
  const sorted = [...paths].sort(compare);
  for (const p of sorted) if (h.parentsOf(p).length === 0) addRoot(p);
  for (const p of sorted) if (h.showAtRoot.has(p)) addRoot(p);

  // Toute note visible doit rester accessible : celles qu'on n'atteint pas
  // (cycle sans racine, parents tous masqués) deviennent des racines.
  const reached = new Set<string>();
  const walk = (start: string) => {
    const stack = [start];
    while (stack.length) {
      const p = stack.pop()!;
      if (reached.has(p)) continue;
      reached.add(p);
      for (const c of h.childrenOf(p)) if (visible(c) && !reached.has(c)) stack.push(c);
    }
  };
  roots.forEach(walk);
  for (const p of sorted) {
    if (visible(p) && !reached.has(p)) {
      addRoot(p);
      walk(p);
    }
  }
  h.roots.push(...roots.sort(compare));
  return h;
}

export type AddParentCheck = "ok" | "self" | "duplicate" | "cycle";

/** Vérifie qu'on peut ajouter `parent` aux parents de `child` sans doublon ni cycle. */
export function checkAddParent(h: Hierarchy, child: string, parent: string): AddParentCheck {
  if (child === parent) return "self";
  if (h.parentsOf(child).includes(parent)) return "duplicate";
  if (h.isSelfOrDescendant(parent, child)) return "cycle";
  return "ok";
}
