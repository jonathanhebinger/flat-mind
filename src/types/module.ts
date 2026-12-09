import { Menu, Notice, TAbstractFile, TFile, TFolder, normalizePath } from "obsidian";
import { composeBasename, toList } from "../core/links";
import { formatDay } from "../core/dates";
import { FeatureModule } from "../core/module";
import { NoteCreator, composeNote, slug } from "./creation";
import { RelationSync } from "./relation-sync";
import { TypeRegistry } from "./registry";
import { FieldDraft, draftToYaml } from "./definitions";
import { FieldDefinitionModal } from "./field-modal";
import type { FieldDef } from "./model";
import { CreateInit, CreateNoteModal, NewTypeModal, TypeReportModal } from "./ui";
import { TYPES_VIEW, TypesView } from "./view";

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
    // Les créations du démarrage (indexation du coffre) ne sont pas des notes nouvelles.
    let ready = false;
    this.app.workspace.onLayoutReady(() => (ready = true));
    this.registerEvent(
      this.app.vault.on("create", (file: TAbstractFile) => {
        this.registry.invalidate();
        if (ready && file instanceof TFile && this.notes.inScope(file.path)) this.relations.onCreate(file.path);
      }),
    );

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
    // Onglet des types, indépendant de l'explorateur.
    this.registerView(TYPES_VIEW, (leaf) => new TypesView(leaf, this));
    this.addRibbonIcon("shapes", "Flat Mind : types", () => void this.openTypesView());
    this.addCommand({ id: "types-view-open", name: "Ouvrir l'onglet des types", callback: () => void this.openTypesView() });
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
      checkCallback: (checking) => this.withActiveType(checking, (f) => this.openFieldModal(f, null, "text")),
    });
    this.addCommand({
      id: "type-add-relation",
      name: "Ajouter une relation au type actif…",
      checkCallback: (checking) => this.withActiveType(checking, (f) => this.openFieldModal(f, null, "relation")),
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
  async openTypesView(): Promise<void> {
    const ws = this.app.workspace;
    let leaf = ws.getLeavesOfType(TYPES_VIEW)[0];
    if (!leaf) {
      const created = ws.getLeftLeaf(false);
      if (!created) return;
      await created.setViewState({ type: TYPES_VIEW, active: true });
      leaf = created;
    }
    await ws.revealLeaf(leaf);
  }

  openCreateModal(init: CreateInit): void {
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

  /**
   * Fenêtre de définition d'un champ : création (`field` null) ou modification. Un champ hérité
   * se modifie depuis son type d'origine.
   */
  openFieldModal(typeFile: TFile, field: FieldDef | null, kind: FieldDef["kind"] = "text"): void {
    const owner = field ? this.notes.fileByPath(field.ownerPath) ?? typeFile : typeFile;
    // La suppression se fait depuis le type qui définit le champ, pas depuis un sous-type.
    new FieldDefinitionModal(this.app, this, owner, field, kind, !!field && owner === typeFile).open();
  }

  /** Clé libre dans le coffre : une même clé ne désigne qu'une propriété. */
  uniqueKey(typeFile: TFile, label: string): string {
    const base = `${this.keyPrefix(typeFile)}_${slug(label) || "champ"}`;
    const used = new Set<string>();
    for (const def of this.registry.current.defs.values()) for (const f of def.fields) used.add(f.key);
    let key = base;
    let n = 2;
    while (used.has(key)) key = `${base}_${n++}`;
    return key;
  }

  /**
   * Enregistre une définition de champ sur le type : remplacée à sa place si `original` est
   * donné, sinon ajoutée à la fin de `Fields`. Les clés inconnues de l'entrée existante sont
   * conservées. Pour une relation, l'inverse est tenu des deux côtés : un nouvel inverse crée le
   * champ en retour sur le type cible ; un inverse retiré ou remplacé est retiré du champ en
   * retour, qui devient une relation sans inverse. Les valeurs des fiches ne sont jamais réécrites.
   */
  async saveField(typeFile: TFile, input: FieldDraft, original: FieldDef | null): Promise<void> {
    const draft: FieldDraft = { ...input, key: input.key.trim(), name: input.name.trim(), values: input.values.map((v) => v.trim()).filter(Boolean) };
    const target = draft.kind === "relation" && draft.targetPath ? this.notes.fileByPath(draft.targetPath) : null;
    let back: Record<string, unknown> | null = null;
    if (target && draft.newInverseName?.trim()) {
      const backKey = this.uniqueKey(target, draft.newInverseName);
      draft.inverse = backKey;
      back = { Key: backKey, Name: draft.newInverseName.trim(), Type: "relation", Multiple: true, Target: this.notes.linkTo(typeFile, target.path), Inverse: draft.key };
    }
    const entry = draftToYaml(draft, target ? this.notes.linkTo(target, typeFile.path) : null);
    const managed = new Set(["Key", "Name", "Type", "Multiple", "Multiline", "URL", "Values", "Target", "Inverse"]);
    await this.app.fileManager.processFrontMatter(typeFile, (fm: Record<string, unknown>) => {
      const list = toList(fm.Fields) as Record<string, unknown>[];
      const index = original ? list.findIndex((x) => x && x.Key === original.key) : -1;
      if (index >= 0) {
        const extras = Object.fromEntries(Object.entries(list[index]).filter(([k]) => !managed.has(k)));
        list[index] = { ...entry, ...extras };
      } else list.push(entry);
      fm.Fields = list;
    });
    const setBackInverse = (typePath: string | null, key: string, inverse: string | null) => this.setInverse(typePath, key, inverse);
    // Ancien inverse abandonné (hors relation symétrique, qui est son propre inverse).
    if (original?.kind === "relation" && original.inverse && original.inverse !== original.key) {
      const kept = draft.kind === "relation" && draft.inverse === original.inverse && draft.targetPath === original.targetPath;
      if (!kept) await setBackInverse(original.targetPath, original.inverse, null);
    }
    if (back && target) {
      await this.app.fileManager.processFrontMatter(target, (fm: Record<string, unknown>) => {
        fm.Fields = [...toList(fm.Fields), back];
      });
    } else if (target && draft.inverse && draft.inverse !== draft.key && (draft.inverse !== original?.inverse || draft.targetPath !== original?.targetPath)) {
      // Inverse choisi parmi les champs existants du type cible : il renvoie désormais vers ce champ.
      await setBackInverse(target.path, draft.inverse, draft.key);
    }
    this.registry.invalidate();
    this.relations.init();
    new Notice(`Champ « ${draft.name} » enregistré (clé ${draft.key}${back ? `, inverse ${draft.inverse} créé` : ""}).`);
  }

  /** Écrit (ou retire) `Inverse` sur le champ `key` du type `typePath`. `onlyIf` : seulement s'il vise cette clé. */
  private async setInverse(typePath: string | null, key: string, inverse: string | null, onlyIf?: string): Promise<void> {
    const file = typePath ? this.notes.fileByPath(typePath) : null;
    if (!file) return;
    await this.app.fileManager.processFrontMatter(file, (fm: Record<string, unknown>) => {
      fm.Fields = (toList(fm.Fields) as Record<string, unknown>[]).map((x) => {
        if (!x || x.Key !== key || (onlyIf !== undefined && x.Inverse !== onlyIf)) return x;
        const { Inverse: _old, ...rest } = x;
        return inverse ? { ...rest, Inverse: inverse } : rest;
      });
    });
  }

  /**
   * Retire la définition du champ de `Fields`. Les valeurs et liens des fiches restent tels quels.
   * Le champ en retour d'une relation devient une relation sans inverse.
   */
  async deleteField(typeFile: TFile, field: FieldDef): Promise<void> {
    await this.app.fileManager.processFrontMatter(typeFile, (fm: Record<string, unknown>) => {
      fm.Fields = (toList(fm.Fields) as Record<string, unknown>[]).filter((x) => !x || x.Key !== field.key);
    });
    if (field.kind === "relation" && field.inverse && field.inverse !== field.key) {
      await this.setInverse(field.targetPath, field.inverse, null, field.key);
    }
    this.registry.invalidate();
    this.relations.init();
    new Notice(`${field.kind === "relation" ? "Relation" : "Champ"} « ${field.name} » retiré du type ; les valeurs des fiches sont conservées.`);
  }

  /**
   * Déplace l'entrée `key` de `Fields` à la place de `targetKey` (glisser-déposer du panneau) :
   * vers le bas elle passe après la cible, vers le haut avant. Le contenu des entrées et les
   * valeurs des fiches ne changent pas.
   */
  async moveField(typeFile: TFile, key: string, targetKey: string): Promise<boolean> {
    let moved = false;
    await this.app.fileManager.processFrontMatter(typeFile, (fm: Record<string, unknown>) => {
      const list = toList(fm.Fields) as Record<string, unknown>[];
      const from = list.findIndex((x) => x && x.Key === key);
      const to = list.findIndex((x) => x && x.Key === targetKey);
      if (from < 0 || to < 0 || from === to) return;
      const [entry] = list.splice(from, 1);
      list.splice(to, 0, entry);
      fm.Fields = list;
      moved = true;
    });
    if (moved) this.registry.invalidate();
    return moved;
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
    if (this.plugin.isEnabled("timestamps")) fm["Créé le"] = formatDay();
    try {
      if (folder && !this.app.vault.getAbstractFileByPath(folder)) await this.app.vault.createFolder(folder);
      return await this.app.vault.create(path, composeNote(fm, ""));
    } catch (error) {
      new Notice(`Création du type impossible : ${(error as Error).message}`);
      return null;
    }
  }
}

