import { activatable } from "../ui/a11y";
import { App, Modal, Notice, Setting, TFile } from "obsidian";
import { sortByName } from "../core/notes";
import { chooseNote } from "../ui/suggest";
import type { TypesModule } from "./module";

export interface CreateInit {
  parents?: TFile[];
  folder?: string;
  name?: string;
  /** Type présélectionné. */
  type?: TFile;
  /** Types proposés, sans « (sans type) » : par exemple le type cible d'une relation et ses sous-types. */
  allowedTypes?: TFile[];
  /** Ouvrir la fiche créée (par défaut). */
  open?: boolean;
  /** Appelé avec la fiche créée, après sa création réussie. */
  onCreated?: (file: TFile) => unknown;
}

/** Création d'une fiche : titre, type proposé par le contexte (modifiable), parents. */
export class CreateNoteModal extends Modal {
  private allowed: TFile[] | null;
  private openAfter: boolean;
  private onCreated: ((file: TFile) => unknown) | null;
  private name = "";
  private typePath: string | null = null;
  private typeTouched = false;
  private parents: TFile[];
  /**
   * Parent par défaut : le type choisi (contexte ou choix manuel), tant que l'utilisateur n'a pas
   * touché aux parents et que le contexte n'en fournit pas. Changer de type le remplace.
   */
  private defaultParent: TFile | null = null;
  private parentsTouched: boolean;
  private reasonEl!: HTMLElement;
  private warningEl!: HTMLElement;
  private typeSelect!: HTMLSelectElement;
  private parentsEl!: HTMLElement;

  constructor(
    app: App,
    private module: TypesModule,
    init: CreateInit,
    private folder: string,
  ) {
    super(app);
    this.allowed = init.allowedTypes ?? null;
    this.openAfter = init.open ?? true;
    this.onCreated = init.onCreated ?? null;
    this.parents = [...(init.parents ?? [])];
    this.parentsTouched = this.parents.length > 0;
    this.name = init.name ?? "";
    // Type imposé par le contexte (onglet des types) : la suggestion d'après les parents ne s'applique pas.
    if (init.type) {
      this.typePath = init.type.path;
      this.typeTouched = true;
      this.applyDefaultParent();
    }
  }

  /** Le type choisi devient le parent par défaut, sauf parents fournis ou modifiés à la main. */
  private applyDefaultParent(): void {
    if (this.parentsTouched) return;
    const type = this.typePath ? this.module.notes.fileByPath(this.typePath) : null;
    this.parents = this.parents.filter((p) => p !== this.defaultParent);
    this.defaultParent = type && !this.parents.includes(type) ? type : null;
    if (this.defaultParent) this.parents.unshift(this.defaultParent);
  }

  override onOpen(): void {
    const { contentEl } = this;
    this.titleEl.setText("Nouvelle fiche");
    new Setting(contentEl).setName("Titre (Name)").addText((t) => {
      t.setValue(this.name).onChange((v) => (this.name = v));
      t.inputEl.addEventListener("keydown", (e) => {
        if (e.key === "Enter") void this.submit();
      });
      setTimeout(() => t.inputEl.focus(), 0);
    });
    const types = sortByName(this.allowed ?? this.module.registry.typeFiles(), (f) => this.module.typeLabel(f));
    new Setting(contentEl).setName("Type").addDropdown((d) => {
      if (!this.allowed) d.addOption("", "(sans type)");
      for (const t of types) d.addOption(t.path, this.module.typeLabel(t));
      this.typeSelect = d.selectEl;
      d.onChange((v) => {
        this.typePath = v || null;
        this.typeTouched = true;
        this.reasonEl.setText(this.typePath ? "choisi manuellement" : "");
        this.applyDefaultParent();
        this.refreshParents();
        this.refreshWarning();
      });
    });
    this.reasonEl = contentEl.createDiv({ cls: "setting-item-description flat-mind-reason" });
    this.warningEl = contentEl.createDiv({ cls: "setting-item-description flat-mind-create-warning mod-warning" });
    if (this.typeTouched) {
      this.typeSelect.value = this.typePath ?? "";
      this.reasonEl.setText(this.allowed ? "type cible de la relation" : "choisi depuis l'onglet des types");
    }
    const parentsSetting = new Setting(contentEl).setName("Parents");
    parentsSetting.addButton((b) =>
      b.setButtonText("Ajouter un parent").onClick(async () => {
        const chosen = await chooseNote(
          this.app,
          this.module.notes,
          this.module.notes.markdownFiles().filter((f) => !this.parents.includes(f)),
        );
        if (chosen) {
          this.parentsTouched = true;
          this.parents.push(chosen);
          this.refreshParents();
        }
      }),
    );
    this.parentsEl = contentEl.createDiv({ cls: "flat-mind-chips" });
    new Setting(contentEl).addButton((b) => b.setButtonText("Créer").setCta().onClick(() => void this.submit()));
    this.refreshParents();
    this.refreshWarning();
  }

  /** Avertit, avant la création, d'un template de type introuvable. */
  private refreshWarning(): void {
    this.warningEl.setText(this.module.creator.templateProblem(this.typePath) ?? "");
  }

  private refreshParents(): void {
    this.parentsEl.empty();
    for (const p of this.parents) {
      const chip = this.parentsEl.createSpan({ cls: "flat-mind-chip", text: this.module.notes.displayName(p) });
      const x = activatable(chip.createSpan({ cls: "flat-mind-chip-remove", text: "×", attr: { "aria-label": `Retirer ${this.module.notes.displayName(p)}` } }), "button");
      x.addEventListener("click", () => {
        this.parentsTouched = true;
        this.parents = this.parents.filter((q) => q !== p);
        this.refreshParents();
      });
    }
    if (!this.typeTouched) {
      const suggestion = this.module.creator.suggestType(this.parents, this.folder, this.module.plugin.settings.types.folderRules);
      this.typePath = suggestion.typePath;
      this.typeSelect.value = suggestion.typePath ?? "";
      this.reasonEl.setText(suggestion.reason ?? "");
      this.refreshWarning();
    }
  }

  private async submit(): Promise<void> {
    const name = this.name.trim();
    if (!name) {
      new Notice("Indiquez un titre.");
      return;
    }
    const type = this.typePath ? this.module.notes.fileByPath(this.typePath) : null;
    try {
      const file = await this.module.creator.create({
        name,
        type,
        parents: this.parents,
        folder: this.folder,
        stampCreation: this.module.plugin.isEnabled("timestamps"),
      });
      this.close();
      await this.onCreated?.(file);
      if (this.openAfter) await this.module.plugin.openFile(file);
    } catch (error) {
      new Notice(`Création impossible : ${(error as Error).message}`);
    }
  }

  override onClose(): void {
    this.contentEl.empty();
  }
}

/** Création d'une note de type. */
export class NewTypeModal extends Modal {
  private name = "";
  private extendsPath = "";

  constructor(
    app: App,
    private module: TypesModule,
  ) {
    super(app);
  }

  override onOpen(): void {
    const { contentEl } = this;
    this.titleEl.setText("Nouveau type");
    new Setting(contentEl).setName("Nom").addText((t) => t.onChange((v) => (this.name = v)));
    const types = sortByName(this.module.registry.typeFiles(), (f) => this.module.typeLabel(f));
    new Setting(contentEl)
      .setName("Étend")
      .setDesc("Seulement pour partager des champs avec un autre type.")
      .addDropdown((d) => {
        d.addOption("", "(aucun)");
        for (const t of types) d.addOption(t.path, this.module.typeLabel(t));
        d.onChange((v) => (this.extendsPath = v));
      });
    new Setting(contentEl).addButton((b) =>
      b
        .setButtonText("Créer")
        .setCta()
        .onClick(async () => {
          if (!this.name.trim()) return new Notice("Indiquez un nom.");
          const ext = this.module.notes.fileByPath(this.extendsPath);
          const file = await this.module.createType(this.name.trim(), ext);
          this.close();
          if (file) await this.module.plugin.openFile(file);
        }),
    );
  }
}

/** Liste des problèmes de définition des types. */
export class TypeReportModal extends Modal {
  constructor(
    app: App,
    private lines: { type: string; errors: string[] }[],
  ) {
    super(app);
  }

  override onOpen(): void {
    this.titleEl.setText("Vérification des types");
    if (this.lines.length === 0) {
      this.contentEl.createEl("p", { text: "Aucun problème détecté." });
      return;
    }
    for (const line of this.lines) {
      this.contentEl.createEl("h4", { text: line.type });
      const ul = this.contentEl.createEl("ul");
      for (const e of line.errors) ul.createEl("li", { text: e });
    }
  }
}
