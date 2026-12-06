import { slug } from "./creation";
import { FieldDef, FieldKind, RESERVED_NOTE_KEYS, TYPE_DEFINITION_KEYS, TypeModel } from "./model";
import { readValue } from "./values";

/** Définition d'un champ en cours d'édition dans la modale. */
export interface FieldDraft {
  key: string;
  name: string;
  kind: FieldKind;
  multiple: boolean;
  multiline: boolean;
  url: boolean;
  /** Sélection : choix autorisés. */
  values: string[];
  /** Relation : chemin du type cible. */
  targetPath: string | null;
  /** Relation : clé du champ inverse déjà déclaré sur le type cible. */
  inverse: string | null;
  /** Relation : libellé d'un champ inverse à créer sur le type cible. */
  newInverseName: string | null;
}

export function emptyDraft(kind: FieldKind = "text"): FieldDraft {
  return { key: "", name: "", kind, multiple: kind === "relation", multiline: false, url: false, values: [], targetPath: null, inverse: null, newInverseName: null };
}

export function draftOf(field: FieldDef): FieldDraft {
  return {
    key: field.key,
    name: field.name,
    kind: field.kind,
    multiple: field.multiple,
    multiline: field.multiline,
    url: field.url,
    values: [...field.options],
    targetPath: field.targetPath,
    inverse: field.inverse,
    newInverseName: null,
  };
}

/** Clé proposée pour un libellé : préfixe du type, puis le libellé sans accents (`citation_auteurs`). */
export function suggestKey(prefix: string, label: string): string {
  return `${prefix}_${slug(label) || "champ"}`;
}

/** Entrée YAML de `Fields`, dans l'ordre de la convention. `target` est le lien vers le type cible. */
export function draftToYaml(draft: FieldDraft, target: string | null): Record<string, unknown> {
  const out: Record<string, unknown> = { Key: draft.key, Name: draft.name.trim(), Type: draft.kind };
  if (draft.multiple) out.Multiple = true;
  if (draft.kind === "text" && draft.multiline) out.Multiline = true;
  if (draft.kind === "text" && draft.url) out.URL = true;
  if (draft.kind === "select") out.Values = [...draft.values];
  if (draft.kind === "relation") {
    out.Target = target;
    if (draft.inverse) out.Inverse = draft.inverse;
  }
  return out;
}

/** Le draft lu comme une définition, pour relire les valeurs des fiches avec les nouveaux réglages. */
export function draftAsField(draft: FieldDraft, ownerPath: string): FieldDef {
  return {
    key: draft.key,
    token: draft.key,
    name: draft.name,
    kind: draft.kind,
    multiple: draft.multiple,
    multiline: draft.kind === "text" && draft.multiline,
    url: draft.kind === "text" && draft.url,
    options: draft.kind === "select" ? [...draft.values] : [],
    targetRaw: undefined,
    targetPath: draft.targetPath,
    inverse: draft.inverse,
    ownerPath,
  };
}

const KEY_PATTERN = /^[^\s:#[\]{},|>&*!%@`'"]+$/;

/** Types qui héritent (directement ou non) de `typePath`, lui compris. */
export function familyOf(model: TypeModel, typePath: string): string[] {
  return [...model.defs.keys()].filter((p) => model.resolveType(p)?.chain.some((d) => d.path === typePath));
}

/**
 * Erreurs bloquantes d'un draft. La clé doit être unique parmi les champs du type, hérités
 * compris, et parmi ceux de ses sous-types. `originalKey` est la clé du champ modifié.
 */
export function validateDraft(model: TypeModel, typePath: string, draft: FieldDraft, originalKey: string | null): string[] {
  const errors: string[] = [];
  const key = draft.key.trim();
  if (!draft.name.trim()) errors.push("Indiquez un libellé.");
  if (!key) errors.push("Indiquez une clé YAML.");
  else if (!KEY_PATTERN.test(key)) errors.push("La clé ne doit contenir ni espace ni caractère spécial YAML.");
  else if (RESERVED_NOTE_KEYS.includes(key) || TYPE_DEFINITION_KEYS.includes(key)) errors.push(`« ${key} » est une clé réservée par le plugin.`);
  else if (key !== originalKey) {
    const taken = familyOf(model, typePath).flatMap((p) => model.resolveType(p)?.fields ?? []).find((f) => f.key === key);
    if (taken) errors.push(`La clé « ${key} » est déjà utilisée par le champ « ${taken.name} » (${model.defs.get(taken.ownerPath)?.name}).`);
  }
  if (draft.kind === "select" && draft.values.length === 0) errors.push("Indiquez au moins un choix.");
  if (draft.kind === "select" && new Set(draft.values).size !== draft.values.length) errors.push("Un choix figure deux fois.");
  if (draft.kind === "relation") {
    if (!draft.targetPath || !model.isType(draft.targetPath)) errors.push("Choisissez le type cible.");
    if (draft.newInverseName !== null && !draft.newInverseName.trim()) errors.push("Indiquez le libellé du champ inverse.");
  }
  return errors;
}

export interface Incompatibility {
  path: string;
  value: unknown;
  reason: string;
}

/**
 * Valeurs des fiches du type (et de ses sous-types) que la définition modifiée ne lit plus, alors
 * que l'ancienne les lisait. Elles sont signalées et restent telles quelles dans les fichiers.
 */
export function incompatibilities(
  model: TypeModel,
  typePath: string,
  draft: FieldDraft,
  original: FieldDef | null,
  fiches: { path: string; typePath: string | null; frontmatter: Record<string, unknown> | undefined }[],
): Incompatibility[] {
  if (!original) return [];
  const family = new Set(familyOf(model, typePath));
  const field = draftAsField(draft, typePath);
  const result: Incompatibility[] = [];
  for (const fiche of fiches) {
    if (!fiche.typePath || !family.has(fiche.typePath)) continue;
    const value = fiche.frontmatter?.[original.key];
    if (readValue(original, value).state === "invalid") continue;
    const read = readValue(field, value);
    if (read.state === "invalid") result.push({ path: fiche.path, value, reason: read.reason });
  }
  return result;
}
