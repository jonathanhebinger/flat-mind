import { FORBIDDEN_TITLE_CHARS, composeBasename, parseLink, toList } from "../core/links";

export type RenamePlan =
  | { kind: "rename"; basename: string }
  | { kind: "same" }
  | { kind: "invalid"; reason: string };

/** Calcule le nom de fichier `<titre> · <id>` visé par un nouveau `Name`. */
export function planRename(newName: unknown, id: string, currentBasename: string): RenamePlan {
  if (typeof newName !== "string" && typeof newName !== "number") return { kind: "invalid", reason: "Name doit être un texte." };
  const title = String(newName).trim();
  if (!title) return { kind: "invalid", reason: "Name ne peut pas être vide." };
  if (FORBIDDEN_TITLE_CHARS.test(title)) {
    return { kind: "invalid", reason: 'Name ne peut pas contenir \\ / : * ? " < > | # ^ [ ].' };
  }
  if (title.startsWith(".")) return { kind: "invalid", reason: "Name ne peut pas commencer par un point." };
  const basename = composeBasename(title, id);
  if (basename.length > 200) return { kind: "invalid", reason: "Name est trop long pour un nom de fichier." };
  if (basename === currentBasename) return { kind: "same" };
  return { kind: "rename", basename };
}

/** Remplace l'ancien titre par le nouveau dans `aliases` (les autres alias sont conservés). */
export function replaceAlias(aliases: unknown, oldTitle: string | null, newTitle: string): string[] {
  const list = toList(aliases).map(String);
  const result = list.filter((a) => a !== oldTitle && a !== newTitle);
  const index = oldTitle ? list.indexOf(oldTitle) : -1;
  if (index >= 0) result.splice(Math.min(index, result.length), 0, newTitle);
  else result.unshift(newTitle);
  return result;
}

/**
 * Met à jour le texte affiché des liens `[[cible|ancien titre]]` d'une valeur de frontmatter
 * quand la cible est la note renommée. Renvoie la valeur inchangée (même référence) si rien ne change.
 */
export function updateLinkDisplays(
  value: unknown,
  isTarget: (linkpath: string) => boolean,
  oldTitle: string,
  newTitle: string,
): unknown {
  if (typeof value === "string") {
    const link = parseLink(value);
    if (!link || !link.explicit || link.display !== oldTitle || !isTarget(link.linkpath)) return value;
    return value.replace(/\|([^\]|]*)\]\]\s*$/, `|${newTitle}]]`);
  }
  if (Array.isArray(value)) {
    let changed = false;
    const next = value.map((v) => {
      const u = updateLinkDisplays(v, isTarget, oldTitle, newTitle);
      if (u !== v) changed = true;
      return u;
    });
    return changed ? next : value;
  }
  if (value && typeof value === "object" && !(value instanceof Date)) {
    let changed = false;
    const next: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      const u = updateLinkDisplays(v, isTarget, oldTitle, newTitle);
      if (u !== v) changed = true;
      next[k] = u;
    }
    return changed ? next : value;
  }
  return value;
}
