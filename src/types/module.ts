import { Menu, Notice, TAbstractFile, TFile, TFolder, normalizePath } from "obsidian";
import { composeBasename, toList } from "../core/links";
import { formatTimestamp } from "../core/dates";
import { FeatureModule } from "../core/module";
import { NoteCreator, composeNote, slug } from "./creation";
import type { FieldKind } from "./model";
import { RelationSync } from "./relation-sync";
import { TypeRegistry } from "./registry";
import { AddFieldModal, AddRelationModal, CreateNoteModal, NewTypeModal, TypeReportModal } from "./ui";

export class TypesModule extends FeatureModule {
  registry!: TypeRegistry;
  relations!: RelationSync;
  creator!: NoteCreator;

  override onload(): void {
    this.registry = new TypeRegistry(this.notes);
    this.relations = new RelationSync(this.app, this.notes, this.registry);
    this.creator = new NoteCreator(this.app, this.notes, this.registry);
    this.relations.init();

    this.registerEvent(
      this.app.metadataCache.on("changed", (file) => {
        if (!this.notes.inScope(file.path)) return;
        const wasType = this.registry.current.isType(file.path);
        this.registry.invalidate();
        if (wasType || this.registry.current.isType(file.path)) {
          // Une définition a changé : nouvel état de référence, sans écriture.
          this.relations.init();
          return;
        }
        void this.relations.onChanged(file);
      }),
    );
    this.registerEvent(
      this.app.vault.on("rename", (file: TAbstractFile, oldPath: string) => {
        if (!this.notes.inScope(file.path) && !this.notes.inScope(oldPath)) return;
        this.registry.invalidate();
        this.relations.onRename(oldPath, file.path);
      }),
    );
    this.registerEvent(
      this.app.vault.on("delete", (file) => {
        if (!this.notes.inScope(file.path)) return;
        this.registry.invalidate();
        this.relations.onDelete(file.path);
      }),
    );
    this.registerEvent(this.app.vault.on("create", () => this.registry.invalidate()));

    // Dossier de l'explorateur de fichiers d'Obsidian : la fiche est créée dans ce dossier.
    this.registerEvent(
      this.app.workspace.on("file-menu", (menu: Menu, file: TAbstractFile) => {
        if (!(file instanceof TFolder) || !this.notes.folderInScope(file.path)) return;
        menu.addItem((i) =>
          i
            .setTitle("Nouvelle fiche Flat Mind ici…")
            .setIcon("file-plus-2")
            .onClick(() => this.openCreateModal({ folder: this.notes.relativePath(file.path) })),
        );
      }),
    );
    this.addCommand({ id: "note-create", name: "Nouvelle fiche…", callback: () => this.openCreateModal({}) });
    this.addCommand({
      id: "note-create-child",
      name: "Nouvelle fiche enfant de la note active…",
      checkCallback: (checking) => {
        const file = this.app.workspace.getActiveFile();
        if (!file || file.extension !== "md" || !this.notes.inScope(file.path)) return false;
        if (!checking) this.openCreateModal({ parents: [file] });
        return true;
      },
    });
    this.addCommand({ id: "type-create", name: "Nouveau type…", callback: () => new NewTypeModal(this.app, this).open() });
    this.addCommand({
      id: "type-add-field",
      name: "Ajouter un champ au type actif…",
      checkCallback: (checking) => this.withActiveType(checking, (f) => new AddFieldModal(this.app, this, f).open()),
    });
    this.addCommand({
      id: "type-add-relation",
      name: "Ajouter une relation au type actif…",
      checkCallback: (checking) => this.withActiveType(checking, (f) => new AddRelationModal(this.app, this, f).open()),
    });
    this.addCommand({ id: "types-check", name: "Vérifier les types", callback: () => this.showReport() });
    this.addCommand({
      id: "relations-repair",
      name: "Réparer les relations inverses",
      callback: async () => {
        const report = await this.relations.repair();
        new Notice(
          `Relations inverses : ${report.written} lien(s) ajouté(s)` +
            (report.failures.length ? `, ${report.failures.length} problème(s).\n${report.failures.join("\n")}` : "."),
          8000,
        );
      },
    });
  }

  private withActiveType(checking: boolean, run: (file: TFile) => void): boolean {
    const file = this.app.workspace.getActiveFile();
    if (!file || !this.registry.isType(file)) return false;
    if (!checking) run(file);
    return true;
  }

  typeLabel(file: TFile): string {
    return this.registry.current.defs.get(file.path)?.name ?? this.notes.displayName(file);
  }

  /** Fenêtre de création ; `folder` est relatif au dossier Flat Mind (réglage « nouvelles fiches » par défaut). */
  openCreateModal(init: { parents?: TFile[]; name?: string; folder?: string }): void {
    new CreateNoteModal(this.app, this, init, init.folder ?? this.plugin.settings.types.newNoteFolder).open();
  }

  showReport(): void {
    const model = this.registry.current;
    const lines: { type: string; errors: string[] }[] = [];
    for (const def of model.defs.values()) {
      const errors = model.resolveType(def.path)?.errors ?? def.errors;
      if (errors.length) lines.push({ type: `${def.name} (${def.path})`, errors });
    }
    for (const file of this.notes.markdownFiles()) {
      const { missing } = this.registry.typeOf(file);
      if (missing) lines.push({ type: file.path, errors: [`Type introuvable : ${missing}`] });
    }
    new TypeReportModal(this.app, lines).open();
  }

  /** Préfixe des clés proposées : le nom du type sans accents, au singulier tel qu'écrit. */
  private keyPrefix(typeFile: TFile): string {
    return slug(this.typeLabel(typeFile)) || slug(typeFile.basename) || "champ";
  }

  /** Clé libre dans le coffre : une même clé ne désigne qu'une propriété. */
  private uniqueKey(typeFile: TFile, label: string): string {
    const base = `${this.keyPrefix(typeFile)}_${slug(label) || "champ"}`;
    const used = new Set<string>();
    for (const def of this.registry.current.defs.values()) for (const f of def.fields) used.add(f.key);
    let key = base;
    let n = 2;
    while (used.has(key)) key = `${base}_${n++}`;
    return key;
  }

  /** Ajoute un champ (hors relation) à la fin de `Fields`. */
  async addField(typeFile: TFile, spec: FieldSpec): Promise<string> {
    const key = this.uniqueKey(typeFile, spec.name);
    await this.app.fileManager.processFrontMatter(typeFile, (fm: Record<string, unknown>) => {
      const field: Record<string, unknown> = { Key: key, Name: spec.name, Type: spec.kind };
      if (spec.multiple) field.Multiple = true;
      if (spec.kind === "text" && spec.multiline) field.Multiline = true;
      if (spec.kind === "text" && spec.url) field.URL = true;
      if (spec.kind === "select") field.Values = spec.values;
      fm.Fields = [...toList(fm.Fields), field];
    });
    new Notice(`Champ « ${spec.name} » ajouté (clé ${key}).`);
    return key;
  }

  /** Ajoute une relation ; avec un inverse, le type cible reçoit le champ qui renvoie vers celle-ci. */
  async addRelation(
    typeFile: TFile,
    spec: { name: string; target: TFile; many: boolean; inverseName: string | null },
  ): Promise<void> {
    const key = this.uniqueKey(typeFile, spec.name);
    const inverseKey = spec.inverseName ? this.uniqueKey(spec.target, spec.inverseName) : null;
    const relation: Record<string, unknown> = {
      Key: key,
      Name: spec.name,
      Type: "relation",
      Target: this.notes.linkTo(spec.target, typeFile.path),
    };
    if (spec.many) relation.Multiple = true;
    if (inverseKey) relation.Inverse = inverseKey;
    await this.app.fileManager.processFrontMatter(typeFile, (fm: Record<string, unknown>) => {
      fm.Fields = [...toList(fm.Fields), relation];
    });
    if (inverseKey && spec.inverseName) {
      const back = {
        Key: inverseKey,
        Name: spec.inverseName,
        Type: "relation",
        Target: this.notes.linkTo(typeFile, spec.target.path),
        Multiple: true,
        Inverse: key,
      };
      await this.app.fileManager.processFrontMatter(spec.target, (fm: Record<string, unknown>) => {
        fm.Fields = [...toList(fm.Fields), back];
      });
    }
    new Notice(`Relation « ${spec.name} » ajoutée (clé ${key}${inverseKey ? `, inverse ${inverseKey}` : ""}).`);
  }

  /** Crée une note de type autonome (ou qui étend `extendsFile`), sans note système. */
  async createType(name: string, extendsFile: TFile | null): Promise<TFile | null> {
    const id = this.notes.nextId();
    const folder = this.notes.scopedPath(this.plugin.settings.types.newNoteFolder);
    const path = normalizePath(`${folder ? folder + "/" : ""}${composeBasename(name, id)}.md`);
    // Parent habituel des types existants (ex. « Types »).
    const counts = new Map<string, number>();
    for (const t of this.registry.typeFiles()) {
      for (const p of this.notes.resolveList(this.notes.frontmatter(t)?.Parents, t.path).files) {
        counts.set(p.path, (counts.get(p.path) ?? 0) + 1);
      }
    }
    const usual = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
    const parent = usual ? this.notes.fileByPath(usual) : null;
    const fm: Record<string, unknown> = { id, Name: name, aliases: [name] };
    fm.Parents = parent ? [this.notes.linkTo(parent, path)] : [];
    if (extendsFile) fm.Extends = this.notes.linkTo(extendsFile, path);
    fm.Fields = [];
    if (this.plugin.isEnabled("timestamps")) fm["Créé le"] = formatTimestamp();
    try {
      if (folder && !this.app.vault.getAbstractFileByPath(folder)) await this.app.vault.createFolder(folder);
      return await this.app.vault.create(path, composeNote(fm, ""));
    } catch (error) {
      new Notice(`Création du type impossible : ${(error as Error).message}`);
      return null;
    }
  }
}

export interface FieldSpec {
  name: string;
  kind: FieldKind;
  values: string[];
  multiple: boolean;
  multiline: boolean;
  url: boolean;
}
