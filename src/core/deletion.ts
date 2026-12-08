import { App, Modal, Setting, TFile } from "obsidian";
import { rawParents } from "../explorer/hierarchy";
import { PERIOD_LABELS, PeriodKind } from "../journal/period";
import type FlatMindPlugin from "../main";
import type { Reference } from "./references";

/** Groupe de références signalées : un libellé et les notes ou réglages concernés. */
export interface ImpactGroup {
  label: string;
  items: string[];
}

/** Ce que la suppression d'une note change ou laisse en place. */
export interface DeletionImpact {
  name: string;
  /** Parents sous lesquels la note disparaît de l'arborescence. */
  parents: string[];
  /** Enfants dont la note est le dernier parent : ils passent à la racine. */
  orphans: string[];
  /** Enfants qui restent sous leurs autres parents. */
  sharedChildren: { name: string; others: string[] }[];
  /** Liens retirés automatiquement (Parents et relations), par fiche. */
  cleaned: { source: string; labels: string[] }[];
  /** Références signalées et laissées telles quelles : type, templates, réglages. */
  reported: ImpactGroup[];
  /** Liens du corps des notes, laissés tels quels. */
  body: ImpactGroup[];
}

/**
 * Inventaire des conséquences de la suppression de `file`. Toutes les valeurs sont résolues par
 * chemin : une note homonyme dans un autre dossier n'est jamais comptée. La note elle-même n'est
 * pas une source (une relation d'un type vers lui-même disparaît avec lui).
 */
export function deletionImpact(plugin: FlatMindPlugin, refs: Reference[], file: TFile): DeletionImpact {
  const notes = plugin.notes;
  const path = file.path;
  const nameOf = (p: string) => {
    const f = notes.fileByPath(p);
    return f ? notes.displayName(f) : p;
  };
  const resolvedParents = (f: TFile) => {
    const out: string[] = [];
    for (const raw of rawParents(notes.frontmatter(f))) {
      const target = notes.resolve(raw, f.path);
      if (target && target.path !== f.path && !out.includes(target.path)) out.push(target.path);
    }
    return out;
  };

  // Arborescence : les parents de la note, puis ses enfants selon qu'il leur reste un parent.
  const parents = resolvedParents(file).map(nameOf);
  const orphans: string[] = [];
  const sharedChildren: { name: string; others: string[] }[] = [];
  const children = [...new Set(refs.filter((r) => r.key === "Parents" && r.target === path).map((r) => r.source))];
  for (const childPath of children) {
    const child = notes.fileByPath(childPath);
    if (!child) continue;
    const others = resolvedParents(child).filter((p) => p !== path);
    if (others.length === 0) orphans.push(nameOf(childPath));
    else sharedChildren.push({ name: nameOf(childPath), others: others.map(nameOf) });
  }

  const cleanedBySource = new Map<string, string[]>();
  for (const r of refs) cleanedBySource.set(r.source, [...(cleanedBySource.get(r.source) ?? []), r.label]);
  const cleaned = [...cleanedBySource].map(([source, labels]) => ({ source: nameOf(source), labels: [...new Set(labels)] }));

  const reported: ImpactGroup[] = [];
  const add = (label: string, items: string[]) => {
    if (items.length) reported.push({ label, items });
  };
  const registry = plugin.module("types")?.registry;
  if (registry) {
    const model = registry.current;
    const others = notes.markdownFiles().filter((f) => f.path !== path);
    add(
      "Fiches de ce type (Type)",
      others.filter((f) => registry.typeOf(f).type?.def.path === path).map((f) => notes.displayName(f)),
    );
    const defs = [...model.defs.values()].filter((d) => d.path !== path);
    add("Types qui l'étendent (Extends)", defs.filter((d) => d.extendsPath === path).map((d) => d.name));
    add(
      "Relations qui la ciblent (Target)",
      defs.flatMap((d) => d.fields.filter((f) => f.targetPath === path).map((f) => `${d.name} › ${f.name}`)),
    );
    add(
      "Template de type (Template)",
      defs.filter((d) => d.templateRaw !== undefined && notes.resolve(d.templateRaw, d.path)?.path === path).map((d) => d.name),
    );
  }
  const settings = plugin.settings;
  add(
    "Template du journal (réglages)",
    (Object.keys(settings.journal.templates) as PeriodKind[])
      .filter((kind) => notes.resolveSetting(settings.journal.templates[kind])?.path === path)
      .map((kind) => PERIOD_LABELS[kind]),
  );
  add(
    "Règle de dossier (réglages)",
    settings.types.folderRules.filter((r) => r.type && notes.resolve(r.type, "")?.path === path).map((r) => r.folder || "(dossier Flat Mind)"),
  );
  // Réglage du Web Clipper, lu sans dépendre de son module.
  const clipperType = (settings as unknown as { clipper?: { typePath?: string } }).clipper?.typePath;
  if (clipperType && notes.resolveSetting(clipperType)?.path === path) add("Type des captures web (réglages)", ["Web Clipper"]);

  // Corps des notes : liens et transclusions (les liens du frontmatter sont traités plus haut).
  const linking: string[] = [];
  const embedding: string[] = [];
  const { metadataCache } = plugin.app;
  for (const f of notes.markdownFiles()) {
    if (f.path === path) continue;
    const cache = metadataCache.getFileCache(f);
    const hits = (list: { link: string }[] | undefined) =>
      (list ?? []).some((l) => {
        const linkpath = l.link.split("#")[0].trim();
        return !!linkpath && metadataCache.getFirstLinkpathDest(linkpath, f.path)?.path === path;
      });
    if (hits(cache?.links)) linking.push(notes.displayName(f));
    if (hits(cache?.embeds)) embedding.push(notes.displayName(f));
  }
  const body: ImpactGroup[] = [];
  if (linking.length) body.push({ label: "Liens", items: linking });
  if (embedding.length) body.push({ label: "Transclusions", items: embedding });

  return { name: notes.displayName(file), parents, orphans, sharedChildren, cleaned, reported, body };
}

const MAX_NAMES = 12;

function names(items: string[]): string {
  const sorted = [...items].sort((a, b) => a.localeCompare(b, "fr", { numeric: true, sensitivity: "base" }));
  if (sorted.length <= MAX_NAMES) return sorted.join(", ");
  return `${sorted.slice(0, MAX_NAMES).join(", ")} et ${sorted.length - MAX_NAMES} autre(s)`;
}

/** Fenêtre de confirmation : ce qui sera modifié, puis ce qui est seulement signalé. */
export function confirmDeletion(app: App, impact: DeletionImpact): Promise<boolean> {
  return new Promise((resolve) => {
    const modal = new Modal(app);
    let result = false;
    const { contentEl } = modal;
    modal.titleEl.setText("Supprimer la note");
    contentEl.addClass("flat-mind-delete");
    contentEl.createEl("p", { text: `Supprimer « ${impact.name} » ? La note va dans la corbeille.` });

    const section = (cls: string, title: string, intro?: string) => {
      const el = contentEl.createDiv({ cls: `flat-mind-delete-section is-${cls}` });
      el.createEl("h4", { text: title });
      if (intro) el.createEl("p", { cls: "flat-mind-delete-intro", text: intro });
      const ul = el.createEl("ul");
      return (text: string) => ul.createEl("li", { text });
    };

    const tree = section("tree", "Arborescence");
    tree(impact.parents.length ? `Disparaît de sous : ${names(impact.parents)}` : "Sans parent : la note n'apparaît qu'à la racine.");
    if (impact.orphans.length) tree(`Perdent leur dernier parent et passent à la racine : ${names(impact.orphans)}`);
    for (const c of impact.sharedChildren) tree(`${c.name} reste sous ${names(c.others)}`);
    if (!impact.orphans.length && !impact.sharedChildren.length) tree("Aucun enfant.");

    const cleaned = section("cleaned", "Liens retirés", impact.cleaned.length ? `Le lien vers « ${impact.name} » sera retiré de :` : undefined);
    if (impact.cleaned.length) for (const c of impact.cleaned) cleaned(`${c.source} : ${c.labels.join(", ")}`);
    else cleaned("Aucune fiche ne la cite dans Parents ou dans une relation.");

    const unchanged = "Rien n'est modifié : ces valeurs mèneront à une note absente.";
    const reported = section("reported", "Références signalées", impact.reported.length ? unchanged : undefined);
    if (impact.reported.length) for (const g of impact.reported) reported(`${g.label} : ${names(g.items)}`);
    else reported("Aucun type, template ni réglage ne l'utilise.");

    const body = section("body", "Liens dans le corps des notes", impact.body.length ? unchanged : undefined);
    if (impact.body.length) for (const g of impact.body) body(`${g.label} : ${names(g.items)}`);
    else body("Aucune note ne la cite dans son texte.");

    new Setting(contentEl)
      .addButton((b) =>
        b
          .setButtonText("Supprimer")
          .setWarning()
          .onClick(() => {
            result = true;
            modal.close();
          }),
      )
      .addButton((b) => b.setButtonText("Annuler").onClick(() => modal.close()));
    modal.onClose = () => resolve(result);
    modal.open();
  });
}
