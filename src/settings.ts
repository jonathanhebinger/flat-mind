import type { ModuleId, ModuleInfo } from "./core/module";

export interface FolderTypeRule {
  /** Dossier (chemin relatif au coffre) ; s'applique aussi aux sous-dossiers. */
  folder: string;
  /** Lien ou nom de la note de type. */
  type: string;
}

export interface FlatMindSettings {
  modules: Record<ModuleId, boolean>;
  explorer: {
    /** Masque les notes marquées `HiddenInTree: true` (notes système). */
    respectHiddenInTree: boolean;
    /** Affiche aussi à la racine les notes marquées `ShowAtRoot: true`. */
    respectShowAtRoot: boolean;
  };
  types: {
    /** Dossier où sont créées les nouvelles fiches ("" = racine du coffre). */
    newNoteFolder: string;
    folderRules: FolderTypeRule[];
  };
  journal: {
    folder: string;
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
    description: "Renseigne « Créé le » et ajoute chaque modification observée à « Modifié le ».",
  },
  {
    id: "journal",
    name: "Journal",
    description: "Notes de jour, semaine, mois et année à plat dans un seul dossier.",
  },
];

export const DEFAULT_SETTINGS: FlatMindSettings = {
  // Seuls les modules vérifiés sont actifs par défaut ; les autres s'activent dans les réglages.
  modules: {
    explorer: true,
    identity: false,
    types: false,
    presentation: false,
    timestamps: false,
    journal: false,
  },
  explorer: { respectHiddenInTree: true, respectShowAtRoot: true },
  types: { newNoteFolder: "", folderRules: [] },
  journal: {
    folder: "☀️ Journal",
    templates: { day: "", week: "", month: "", year: "" },
  },
  templatesFolder: "Système/Templates",
};

export function mergeSettings(saved: Partial<FlatMindSettings> | null | undefined): FlatMindSettings {
  const s = saved ?? {};
  return {
    modules: { ...DEFAULT_SETTINGS.modules, ...(s.modules ?? {}) },
    explorer: { ...DEFAULT_SETTINGS.explorer, ...(s.explorer ?? {}) },
    types: {
      ...DEFAULT_SETTINGS.types,
      ...(s.types ?? {}),
      folderRules: [...(s.types?.folderRules ?? DEFAULT_SETTINGS.types.folderRules)],
    },
    journal: {
      ...DEFAULT_SETTINGS.journal,
      ...(s.journal ?? {}),
      templates: { ...DEFAULT_SETTINGS.journal.templates, ...(s.journal?.templates ?? {}) },
    },
    templatesFolder: s.templatesFolder ?? DEFAULT_SETTINGS.templatesFolder,
  };
}
