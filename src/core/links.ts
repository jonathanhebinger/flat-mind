/** Lecture des valeurs de liens telles qu'elles apparaissent dans le frontmatter. */

export interface ParsedLink {
  /** Chemin de lien sans sous-chemin (#titre, #^bloc). */
  linkpath: string;
  /** Texte affiché après `|`, s'il existe. */
  display?: string;
  /** Vrai si la valeur était un lien explicite ([[…]] ou [..](..)). */
  explicit: boolean;
}

const WIKILINK = /^\s*!?\[\[([^\]]+)\]\]\s*$/;
const MDLINK = /^\s*!?\[([^\]]*)\]\(([^)]+)\)\s*$/;

/** Interprète une valeur de frontmatter comme un lien. Renvoie null pour une valeur vide ou non textuelle. */
export function parseLink(value: unknown): ParsedLink | null {
  if (value === null || value === undefined) return null;
  if (typeof value !== "string") {
    if (typeof value === "number") value = String(value);
    else return null;
  }
  const raw = (value as string).trim();
  if (!raw) return null;
  const wiki = WIKILINK.exec(raw);
  if (wiki) {
    const inner = wiki[1];
    const pipe = inner.indexOf("|");
    const target = pipe >= 0 ? inner.slice(0, pipe) : inner;
    const display = pipe >= 0 ? inner.slice(pipe + 1) : undefined;
    const linkpath = stripSubpath(target).trim();
    if (!linkpath) return null;
    return { linkpath, display: display?.trim() || undefined, explicit: true };
  }
  const md = MDLINK.exec(raw);
  if (md) {
    let target = md[2].trim();
    if (target.startsWith("<") && target.endsWith(">")) target = target.slice(1, -1);
    try {
      target = decodeURI(target);
    } catch {
      /* garder la valeur brute */
    }
    const linkpath = stripSubpath(target).replace(/\.md$/i, "").trim();
    if (!linkpath || /^[a-z]+:\/\//i.test(linkpath)) return null;
    return { linkpath, display: md[1].trim() || undefined, explicit: true };
  }
  return { linkpath: raw, explicit: false };
}

function stripSubpath(target: string): string {
  const hash = target.indexOf("#");
  return hash >= 0 ? target.slice(0, hash) : target;
}

/** Normalise une valeur de frontmatter en liste (null/undefined → []). */
export function toList(value: unknown): unknown[] {
  if (value === null || value === undefined) return [];
  if (Array.isArray(value)) return value.filter((v) => v !== null && v !== undefined && v !== "");
  if (value === "") return [];
  return [value];
}

/** Construit un wikilink de frontmatter `[[cible|affichage]]`. */
export function formatWikilink(linktext: string, display?: string): string {
  if (!display || display === linktext) return `[[${linktext}]]`;
  return `[[${linktext}|${display}]]`;
}

/** Caractères interdits dans un titre qui devient un nom de fichier et une cible de lien. */
export const FORBIDDEN_TITLE_CHARS = /[\/:*?"<>|#^[\]]/;

/** Sépare un nom de fichier `<titre> · <id>` en titre et suffixe. */
export function splitBasename(basename: string): { title: string; id: string | null } {
  const idx = basename.lastIndexOf(" · ");
  if (idx < 0) return { title: basename, id: null };
  const id = basename.slice(idx + 3).trim();
  if (!id || /\s/.test(id)) return { title: basename, id: null };
  return { title: basename.slice(0, idx), id };
}

export function composeBasename(title: string, id: string): string {
  return `${title} · ${id}`;
}
