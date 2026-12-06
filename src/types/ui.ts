import { App, Modal, Notice, Setting, TFile } from "obsidian";
import { sortByName } from "../core/notes";
import { chooseNote } from "../ui/suggest";
import { FIELD_KINDS, FieldKind } from "./model";
import type { FieldSpec, TypesModule } from "./module";

/** Création d'une fiche : titre, type proposé par le contexte (modifiable), parents. */
export class CreateNoteModal extends Modal {
  private name = "";
  private typePath: string | null = null;
  private typeTouched = false;
  private parents: TFile[];
  private reasonEl!: HTMLElement;
  private typeSelect!: HTMLSelectElement;
  private parentsEl!: HTMLElement;

  constructor(
    app: App,
    private module: TypesModule,
    init: { parents?: TFile[]; folder?: string; name?: string },
    private folder: string,
  ) {
    super(app);
    this.parents = [...(init.parents ?? [])];
    this.name = init.name ?? "";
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
    const types = sortByName(this.module.registry.typeFiles(), (f) => this.module.typeLabel(f));
    new Setting(contentEl).setName("Type").addDropdown((d) => {
      d.addOption("", "(sans type)");
      for (const t of types) d.addOption(t.path, this.module.typeLabel(t));
      this.typeSelect = d.selectEl;
      d.onChange((v) => {
        this.typePath = v || null;
        this.typeTouched = true;
        this.reasonEl.setText(this.typePath ? "choisi manuellement" : "");
      });
    });
    this.reasonEl = contentEl.createDiv({ cls: "setting-item-description flat-mind-reason" });
    const parentsSetting = new Setting(contentEl).setName("Parents");
    parentsSetting.addButton((b) =>
      b.setButtonText("Ajouter un parent").onClick(async () => {
        const chosen = await chooseNote(
          this.app,
          this.module.notes,
          this.module.notes.markdownFiles().filter((f) => !this.parents.includes(f)),
        );
        if (chosen) {
          this.parents.push(chosen);
          this.refreshParents();
        }
      }),
    );
    this.parentsEl = contentEl.createDiv({ cls: "flat-mind-chips" });
    new Setting(contentEl).addButton((b) => b.setButtonText("Créer").setCta().onClick(() => void this.submit()));
    this.refreshParents();
  }

  private refreshParents(): void {
    this.parentsEl.empty();
    for (const p of this.parents) {
      const chip = this.parentsEl.createSpan({ cls: "flat-mind-chip", text: this.module.notes.displayName(p) });
      const x = chip.createSpan({ cls: "flat-mind-chip-remove", text: "×", attr: { "aria-label": "Retirer" } });
      x.addEventListener("click", () => {
        this.parents = this.parents.filter((q) => q !== p);
        this.refreshParents();
      });
    }
    if (!this.typeTouched) {
      const suggestion = this.module.creator.suggestType(this.parents, this.folder, this.module.plugin.settings.types.folderRules);
      this.typePath = suggestion.typePath;
      this.typeSelect.value = suggestion.typePath ?? "";
      this.reasonEl.setText(suggestion.reason ?? "");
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
      await this.module.plugin.openFile(file);
    } catch (error) {
      new Notice(`Création impossible : ${(error as Error).message}`);
    }
  }

  override onClose(): void {
    this.contentEl.empty();
  }
}

/** Ajout d'un champ à une note de type (les relations ont leur propre fenêtre). */
export class AddFieldModal extends Modal {
  private spec: FieldSpec = { name: "", kind: "text", values: [], multiple: false, multiline: false, url: false };

  constructor(
    app: App,
    private module: TypesModule,
    private typeFile: TFile,
  ) {
    super(app);
  }

  override onOpen(): void {
    const { contentEl } = this;
    const spec = this.spec;
    this.titleEl.setText(`Ajouter un champ à « ${this.module.typeLabel(this.typeFile)} »`);
    new Setting(contentEl).setName("Libellé").addText((t) => t.onChange((v) => (spec.name = v)));
    let valuesSetting: Setting;
    let textSetting: Setting;
    new Setting(contentEl).setName("Type de champ").addDropdown((d) => {
      for (const k of FIELD_KINDS) if (k.kind !== "relation") d.addOption(k.kind, k.label);
      d.setValue(spec.kind).onChange((v) => {
        spec.kind = v as FieldKind;
        valuesSetting.settingEl.toggle(spec.kind === "select");
        textSetting.settingEl.toggle(spec.kind === "text");
      });
    });
    valuesSetting = new Setting(contentEl)
      .setName("Choix autorisés")
      .setDesc("Séparés par des virgules.")
      .addText((t) => t.onChange((v) => (spec.values = v.split(",").map((s) => s.trim()).filter(Boolean))));
    valuesSetting.settingEl.toggle(false);
    textSetting = new Setting(contentEl)
      .setName("Texte")
      .addToggle((t) => t.setTooltip("Plusieurs lignes").onChange((v) => (spec.multiline = v)))
      .addToggle((t) => t.setTooltip("URL").onChange((v) => (spec.url = v)));
    new Setting(contentEl)
      .setName("Plusieurs valeurs")
      .setDesc("La valeur s'écrit en liste YAML.")
      .addToggle((t) => t.onChange((v) => (spec.multiple = v)));
    new Setting(contentEl).addButton((b) =>
      b
        .setButtonText("Ajouter")
        .setCta()
        .onClick(async () => {
          if (!spec.name.trim()) return new Notice("Indiquez un libellé.");
          if (spec.kind === "select" && spec.values.length === 0) return new Notice("Indiquez au moins un choix.");
          await this.module.addField(this.typeFile, { ...spec, name: spec.name.trim() });
          this.close();
        }),
    );
  }
}

/** Ajout d'une relation à une note de type, avec inverse optionnel. */
export class AddRelationModal extends Modal {
  private name = "";
  private targetPath = "";
  private many = true;
  private inverse = false;
  private inverseName = "";

  constructor(
    app: App,
    private module: TypesModule,
    private typeFile: TFile,
  ) {
    super(app);
  }

  override onOpen(): void {
    const { contentEl } = this;
    this.titleEl.setText(`Ajouter une relation à « ${this.module.typeLabel(this.typeFile)} »`);
    new Setting(contentEl).setName("Nom").addText((t) => t.onChange((v) => (this.name = v)));
    const types = sortByName(this.module.registry.typeFiles(), (f) => this.module.typeLabel(f));
    new Setting(contentEl).setName("Type cible").addDropdown((d) => {
      d.addOption("", "—");
      for (const t of types) d.addOption(t.path, this.module.typeLabel(t));
      d.onChange((v) => (this.targetPath = v));
    });
    new Setting(contentEl)
      .setName("Plusieurs cibles")
      .addToggle((t) => t.setValue(true).onChange((v) => (this.many = v)));
    const inverseName = new Setting(contentEl)
      .setName("Nom côté cible")
      .addText((t) => t.onChange((v) => (this.inverseName = v)));
    inverseName.settingEl.toggle(false);
    new Setting(contentEl)
      .setName("Écrire l'inverse sur les cibles")
      .setDesc("Le lien inverse est écrit dans le frontmatter de chaque note liée.")
      .addToggle((t) =>
        t.onChange((v) => {
          this.inverse = v;
          inverseName.settingEl.toggle(v);
        }),
      );
    new Setting(contentEl).addButton((b) =>
      b
        .setButtonText("Ajouter")
        .setCta()
        .onClick(async () => {
          const target = this.module.notes.fileByPath(this.targetPath);
          if (!this.name.trim() || !target) return new Notice("Indiquez un nom et un type cible.");
          if (this.inverse && !this.inverseName.trim()) return new Notice("Indiquez le nom côté cible.");
          await this.module.addRelation(this.typeFile, {
            name: this.name.trim(),
            target,
            many: this.many,
            inverseName: this.inverse ? this.inverseName.trim() : null,
          });
          this.close();
        }),
    );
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
