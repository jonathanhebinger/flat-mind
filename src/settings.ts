import type { ModuleId, ModuleInfo } from "./core/module";

export interface FolderTypeRule {
  /** Dossier (relatif au dossier Flat Mind) ; s'applique aussi aux sous-dossiers. */
  folder: string;
  /** Lien ou nom de la note de type. */
  type: string;
}

export interface FlatMindSettings {
  /** Dossier racine de Flat Mind : seul périmètre lu et modifié par le plugin. Les autres dossiers y sont relatifs. */
  rootFolder: string;
  modules: Record<ModuleId, boolean>;
  types: {
    /** Dossier où sont créées les nouvelles fiches ("" = dossier Flat Mind lui-même). */
    newNoteFolder: string;
    folderRules: FolderTypeRule[];
  };
  journal: {
    folder: string;
    /** Note parente des notes de période (null : aucune). */
    parent: { id: string; path: string } | null;
    templates: { day: string; week: string; month: string; year: string };
  };
  /** Dossier des templates : jamais horodaté ni renommé. */
  templatesFolder: string;
}

export const MODULES: ModuleInfo[] = [
  {
    id: "explorer",
    name: "Explorateur",
    description: "Arborescence construite depuis Parents ; une note apparaît sous chacun de ses parents.",
  },
  {
    id: "identity",
    name: "Identité",
    description: "Modifier Name renomme le fichier en « <titre> · <id>.md » et met à jour les liens.",
  },
  {
    id: "types",
    name: "Types et relations",
    description: "Types héritables, champs, relations avec inverse, création de fiches depuis un template.",
  },
  {
    id: "presentation",
    name: "Présentation",
    description: "Panneau latéral des propriétés et en-tête de note selon la disposition du type.",
    requires: ["types"],
  },
  {
    id: "timestamps",
    name: "Horodatage",
    description: "Renseigne « Créé le » et ajoute à « Modifié le » chaque jour où une modification est observée, une fois par jour.",
  },
  {
    id: "journal",
    name: "Journal",
    description: "Notes de jour, semaine, mois et année à plat dans un seul dossier.",
  },
];

export const DEFAULT_SETTINGS: FlatMindSettings = {
  rootFolder: "Flat Mind",
  // Seuls les modules vérifiés sont actifs par défaut ; les autres s'activent dans les réglages.
  modules: {
    explorer: true,
    identity: false,
    types: false,
    presentation: false,
    timestamps: false,
    journal: false,
  },
  types: { newNoteFolder: "", folderRules: [] },
  journal: {
    folder: "☀️ Journal",
    parent: null,
    templates: { day: "", week: "", month: "", year: "" },
  },
  templatesFolder: "Système/Templates",
};

export function mergeSettings(saved: Partial<FlatMindSettings> | null | undefined): FlatMindSettings {
  const s = saved ?? {};
  return {
    rootFolder: typeof s.rootFolder === "string" ? s.rootFolder : DEFAULT_SETTINGS.rootFolder,
    modules: { ...DEFAULT_SETTINGS.modules, ...(s.modules ?? {}) },
    types: {
      ...DEFAULT_SETTINGS.types,
      ...(s.types ?? {}),
      folderRules: [...(s.types?.folderRules ?? DEFAULT_SETTINGS.types.folderRules)],
    },
    journal: {
      ...DEFAULT_SETTINGS.journal,
      ...(s.journal ?? {}),
      parent: s.journal?.parent && (s.journal.parent.id || s.journal.parent.path) ? { id: s.journal.parent.id ?? "", path: s.journal.parent.path ?? "" } : null,
      templates: { ...DEFAULT_SETTINGS.journal.templates, ...(s.journal?.templates ?? {}) },
    },
    templatesFolder: s.templatesFolder ?? DEFAULT_SETTINGS.templatesFolder,
  };
}
