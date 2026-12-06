import { Notice, TAbstractFile, TFile, normalizePath } from "obsidian";
import { composeBasename, toList } from "../core/links";
import { formatTimestamp } from "../core/dates";
import { FeatureModule } from "../core/module";
import { NoteCreator, composeNote, randomId, slug } from "./creation";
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

  openCreateModal(init: { parents?: TFile[]; name?: string }): void {
    new CreateNoteModal(this.app, this, init, this.plugin.settings.types.newNoteFolder).open();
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

  private keyPrefix(typeFile: TFile): string {
    return slug(this.notes.displayName(typeFile)) || slug(typeFile.basename) || "champ";
  }

  private uniqueKey(typeFile: TFile, base: string): string {
    const resolved = this.registry.current.resolveType(typeFile.path);
    const used = new Set([...(resolved?.fields ?? []).map((f) => f.key), ...(resolved?.endpoints ?? []).map((e) => e.key)]);
    let key = base;
    let n = 2;
    while (used.has(key)) key = `${base}_${n++}`;
    return key;
  }

  async addField(typeFile: TFile, name: string, kind: FieldKind, values: string[], multiple: boolean): Promise<void> {
    const id = randomId("fld");
    const key = this.uniqueKey(typeFile, `${this.keyPrefix(typeFile)}_${slug(name) || "champ"}`);
    const token = `${this.registry.current.defs.get(typeFile.path)?.token ?? typeFile.path}:${id}`;
    await this.app.fileManager.processFrontMatter(typeFile, (fm: Record<string, unknown>) => {
      const field: Record<string, unknown> = { id, Key: key, Name: name, Type: kind };
      if (kind === "select") field.Options = { Values: values, Multiple: multiple };
      fm.Fields = [...toList(fm.Fields), field];
      if (Array.isArray(fm.FieldOrder) && fm.FieldOrder.length) fm.FieldOrder = [...fm.FieldOrder, token];
    });
    new Notice(`Champ « ${name} » ajouté (clé ${key}).`);
  }

  async addRelation(
    typeFile: TFile,
    spec: { name: string; target: TFile; many: boolean; inverseName: string | null },
  ): Promise<void> {
    const id = randomId("rel");
    const key = this.uniqueKey(typeFile, `${this.keyPrefix(typeFile)}_${slug(spec.name) || "relation"}`);
    const inverseKey = spec.inverseName
      ? this.uniqueKey(spec.target, `${this.keyPrefix(spec.target)}_${slug(spec.inverseName) || "relation"}`)
      : null;
    const token = `${this.registry.current.defs.get(typeFile.path)?.token ?? typeFile.path}:${id}:left`;
    await this.app.fileManager.processFrontMatter(typeFile, (fm: Record<string, unknown>) => {
      const right: Record<string, unknown> = { Type: this.notes.linkTo(spec.target, typeFile.path) };
      if (inverseKey) Object.assign(right, { Key: inverseKey, Name: spec.inverseName, Cardinality: "many" });
      const relation = {
        id,
        Mode: inverseKey ? "bidirectional" : "directed",
        Authority: "left",
        Left: { Type: this.notes.linkTo(typeFile, typeFile.path), Key: key, Name: spec.name, Cardinality: spec.many ? "many" : "one" },
        Right: right,
      };
      fm.Relations = [...toList(fm.Relations), relation];
      if (Array.isArray(fm.FieldOrder) && fm.FieldOrder.length) fm.FieldOrder = [...fm.FieldOrder, token];
    });
    new Notice(`Relation « ${spec.name} » ajoutée (clé ${key}${inverseKey ? `, inverse ${inverseKey}` : ""}).`);
  }

  async createType(name: string, extendsFile: TFile | null): Promise<TFile | null> {
    const meta = this.registry.metaType();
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
    const fm: Record<string, unknown> = { id, Name: name };
    if (meta) fm.Type = this.notes.linkTo(meta, path);
    if (extendsFile) fm.Extends = this.notes.linkTo(extendsFile, path);
    fm.Parents = parent ? [this.notes.linkTo(parent, path)] : [];
    fm.aliases = [name];
    fm.Fields = [];
    fm.Relations = [];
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
