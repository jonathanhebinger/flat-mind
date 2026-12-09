import * as obsidian from "obsidian";

/**
 * Libellés affichés des propriétés système et dérivées, selon la langue d'Obsidian. Seul
 * l'affichage change : les clés YAML (`Name`, `Créé le`, `Période`…) restent le contrat commun à
 * tous les appareils, quelle que soit leur langue. Les champs personnalisés gardent leur nom.
 */
export type Language = "fr" | "en";

const LABELS: Record<Language, Record<string, string>> = {
  fr: {
    id: "Identifiant",
    Name: "Nom",
    Type: "Type",
    Parents: "Parents",
    Enfants: "Enfants",
    aliases: "Alias",
    ShowAtRoot: "Afficher à la racine",
    HiddenInTree: "Masqué dans l'arbre",
    "Créé le": "Créé le",
    "Modifié le": "Modifié le",
    Période: "Période",
    Début: "Début",
    Fin: "Fin",
    Fields: "Champs",
    Extends: "Étend",
    Template: "Modèle",
    Layout: "Disposition",
  },
  en: {
    id: "ID",
    Name: "Name",
    Type: "Type",
    Parents: "Parents",
    Enfants: "Children",
    aliases: "Aliases",
    ShowAtRoot: "Show at root",
    HiddenInTree: "Hidden in tree",
    "Créé le": "Created on",
    "Modifié le": "Modified on",
    Période: "Period",
    Début: "Start",
    Fin: "End",
    Fields: "Fields",
    Extends: "Extends",
    Template: "Template",
    Layout: "Layout",
  },
};

/** Clés système dont le libellé est traduit. */
export const SYSTEM_KEYS = Object.keys(LABELS.fr);

/**
 * Langue de l'interface d'Obsidian : `getLanguage()` (Obsidian 1.8.7 et suivants), sinon le
 * réglage `language` du stockage local que les versions antérieures utilisent (absent = anglais).
 * Une langue non traduite, ou introuvable, donne l'anglais.
 */
export function detectLanguage(
  api: (() => string) | null | undefined = (obsidian as unknown as { getLanguage?: () => string }).getLanguage,
  storage: Pick<Storage, "getItem"> | null | undefined = typeof window !== "undefined" ? window.localStorage : undefined,
): Language {
  let code: string | null | undefined;
  try {
    if (typeof api === "function") code = api();
  } catch {
    code = undefined;
  }
  if (!code) {
    try {
      code = storage?.getItem("language");
    } catch {
      code = undefined;
    }
  }
  return code && code.toLowerCase().startsWith("fr") ? "fr" : "en";
}

let current: Language | null = null;

/** Langue retenue jusqu'au prochain chargement du plugin (Obsidian redémarre pour changer de langue). */
export function language(): Language {
  return (current ??= detectLanguage());
}

/** Relit la langue (au chargement du plugin), ou l'impose (tests). */
export function resetLanguage(lang?: Language): void {
  current = lang ?? null;
}

/** Libellé affiché d'une clé : traduit pour une clé système, inchangé sinon. */
export function systemLabel(key: string): string {
  return LABELS[language()][key] ?? key;
}
