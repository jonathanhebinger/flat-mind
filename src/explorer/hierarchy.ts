import { toList } from "../core/links";

/** Valeurs de parenté d'une note : `Parents` est la seule source. Absent ou vide = sans parent. */
export function rawParents(fm: Record<string, unknown> | null | undefined): unknown[] {
  return toList(fm?.Parents);
}

export interface NoteRecord {
  path: string;
  frontmatter?: Record<string, unknown>;
}

/** Drapeau de note : afficher aussi la note à la racine de l'explorateur, en plus de sous ses parents. */
export const SHOW_AT_ROOT = "ShowAtRoot";
/** Drapeau de note : masquer la note dans l'explorateur. Prime sur `ShowAtRoot`. */
export const HIDDEN_IN_TREE = "HiddenInTree";

export interface HierarchyOptions {
  /** Afficher temporairement les notes masquées par `HiddenInTree`. */
  showHidden?: boolean;
}

/** Graphe de parenté du coffre. Lecture seule : aucun fichier n'est modifié. */
export class Hierarchy {
  /** Parents résolus (distincts, sans la note elle-même), dans l'ordre du frontmatter. */
  readonly parents = new Map<string, string[]>();
  readonly children = new Map<string, string[]>();
  /** Valeurs de `Parents` non résolues, par note. */
  readonly missing = new Map<string, string[]>();
  /** Notes marquées `HiddenInTree: true`. */
  readonly hidden = new Set<string>();
  /** Notes affichées à la racine parce qu'elles portent `ShowAtRoot` (et ne sont pas masquées). */
  readonly pinned = new Set<string>();
  /** Arbre affiché : enfants et parents visibles (sans les notes masquées, sauf affichage temporaire). */
  readonly treeChildren = new Map<string, string[]>();
  readonly treeParents = new Map<string, string[]>();
  /** Notes affichées à la racine. */
  readonly roots: string[] = [];

  constructor(
    readonly paths: string[],
    readonly showHidden = false,
  ) {}

  /** Vrai si la note est retirée de l'arbre affiché. */
  isMasked(path: string): boolean {
    return !this.showHidden && this.hidden.has(path);
  }

  treeChildrenOf(path: string): string[] {
    return this.treeChildren.get(path) ?? [];
  }

  treeParentsOf(path: string): string[] {
    return this.treeParents.get(path) ?? [];
  }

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
    const parts = this.paths.map((p) => `${p}\u0001${name(p)}\u0001${this.parentsOf(p).join("\u0002")}`);
    return parts.join("\n") + "\n#" + this.roots.join("\u0002");
  }
}

/**
 * Construit le graphe de parenté depuis `Parents`.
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
  const h = new Hierarchy(paths, options.showHidden ?? false);
  const known = new Set(paths);
  const compare = (a: string, b: string) =>
    sortKey(a).localeCompare(sortKey(b), "fr", { numeric: true, sensitivity: "base" }) || a.localeCompare(b);

  for (const record of records) {
    const resolved: string[] = [];
    const missing: string[] = [];
    for (const value of rawParents(record.frontmatter)) {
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

  // Arbre affiché : les notes masquées en sont retirées ; leurs enfants restent sous leurs
  // autres parents visibles, ou à la racine quand tous leurs parents sont masqués.
  for (const record of records) {
    if (record.frontmatter?.[HIDDEN_IN_TREE] === true) h.hidden.add(record.path);
  }
  for (const record of records) {
    if (record.frontmatter?.[SHOW_AT_ROOT] === true && !h.isMasked(record.path)) h.pinned.add(record.path);
  }
  for (const p of paths) {
    if (h.isMasked(p)) continue;
    h.treeParents.set(p, h.parentsOf(p).filter((q) => !h.isMasked(q)));
    h.treeChildren.set(p, h.childrenOf(p).filter((c) => !h.isMasked(c)));
  }

  // Racines : notes visibles sans parent visible, puis notes épinglées par ShowAtRoot (qui restent
  // aussi sous leurs parents). Les notes qu'on n'atteint pas depuis une racine (cycle sans point
  // d'entrée) deviennent racines pour rester accessibles.
  const sorted = paths.filter((p) => !h.isMasked(p)).sort(compare);
  const roots = sorted.filter((p) => h.treeParentsOf(p).length === 0 || h.pinned.has(p));
  const reached = new Set<string>();
  const walk = (start: string) => {
    const stack = [start];
    while (stack.length) {
      const p = stack.pop()!;
      if (reached.has(p)) continue;
      reached.add(p);
      for (const c of h.treeChildrenOf(p)) if (!reached.has(c)) stack.push(c);
    }
  };
  roots.forEach(walk);
  for (const p of sorted) {
    if (!reached.has(p)) {
      roots.push(p);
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
