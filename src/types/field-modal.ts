import { App, Modal, Setting, TFile } from "obsidian";
import { sortByName } from "../core/notes";
import { confirm } from "../ui/suggest";
import { FieldDraft, draftOf, emptyDraft, incompatibilities, validateDraft } from "./definitions";
import { FIELD_KINDS, FieldDef, FieldKind } from "./model";
import type { TypesModule } from "./module";

const NO_INVERSE = "";
const SELF_INVERSE = "__self__";
const NEW_INVERSE = "__new__";

/**
 * Création ou modification de la définition d'un champ d'un type : libellé, clé YAML, type et
 * réglages du type. Valider écrit la définition sur le type ; Annuler ne change rien.
 */
export class FieldDefinitionModal extends Modal {
  private draft: FieldDraft;
  private keyTouched: boolean;
  /** Changement incompatible déjà signalé : un second clic enregistre. */
  private confirmed = false;
  private optionsEl!: HTMLElement;
  private messagesEl!: HTMLElement;
  private saveButton!: HTMLButtonElement;
  private keyInput!: HTMLInputElement;
  /** Choix du menu Inverse ; « symétrique » suit la clé jusqu'à l'enregistrement. */
  private inverseChoice = NO_INVERSE;

  constructor(
    app: App,
    private module: TypesModule,
    private typeFile: TFile,
    private original: FieldDef | null,
    kind: FieldKind = "text",
    /** Ouverte depuis le type qui définit le champ : la suppression est proposée. */
    private deletable = false,
  ) {
    super(app);
    this.draft = original ? draftOf(original) : emptyDraft(kind);
    this.keyTouched = !!original;
  }

  override onOpen(): void {
    const { contentEl } = this;
    const typeName = this.module.typeLabel(this.typeFile);
    contentEl.addClass("flat-mind-field-modal");
    this.titleEl.setText(this.original ? `Champ « ${this.original.name} » de « ${typeName} »` : `Nouveau champ de « ${typeName} »`);
    const heirs = this.original ? this.subtypes() : [];
    if (heirs.length) {
      contentEl.createDiv({
        cls: "setting-item-description flat-mind-field-origin",
        text: `Défini dans « ${typeName} » et hérité par ${heirs.join(", ")}.`,
      });
    }
    new Setting(contentEl).setName("Libellé").addText((t) => {
      t.setValue(this.draft.name).onChange((v) => {
        this.draft.name = v;
        if (!this.keyTouched) {
          this.draft.key = v.trim() ? this.module.uniqueKey(this.typeFile, v) : "";
          this.keyInput.value = this.draft.key;
        }
        this.resetConfirmation();
      });
      t.inputEl.addClass("flat-mind-field-name");
    });
    new Setting(contentEl)
      .setName("Clé YAML")
      .setDesc(this.original ? "La clé reste stable quand le libellé change : les fiches gardent leurs valeurs." : "Proposée d'après le libellé ; modifiable avant la création.")
      .addText((t) => {
        this.keyInput = t.inputEl;
        t.inputEl.addClass("flat-mind-field-key");
        t.setValue(this.draft.key).setDisabled(!!this.original);
        t.onChange((v) => {
          this.keyTouched = true;
          this.draft.key = v;
          this.resetConfirmation();
        });
      });
    new Setting(contentEl).setName("Type").addDropdown((d) => {
      for (const k of FIELD_KINDS) d.addOption(k.kind, k.label);
      d.selectEl.addClass("flat-mind-field-kind");
      d.setValue(this.draft.kind).onChange((v) => {
        this.draft.kind = v as FieldKind;
        if (this.draft.kind === "relation" && !this.original) this.draft.multiple = true;
        this.renderOptions();
        this.resetConfirmation();
      });
    });
    this.optionsEl = contentEl.createDiv({ cls: "flat-mind-field-options" });
    this.renderOptions();
    this.messagesEl = contentEl.createDiv({ cls: "flat-mind-field-messages" });
    if (this.original && !this.deletable) {
      contentEl.createDiv({
        cls: "setting-item-description flat-mind-field-inherited",
        text: `Champ hérité : il se supprime depuis le type « ${typeName} ».`,
      });
    }
    const buttons = new Setting(contentEl);
    buttons.settingEl.addClass("flat-mind-field-buttons");
    if (this.original && this.deletable) {
      buttons.addButton((b) => {
        b.setButtonText("Supprimer").setWarning().onClick(() => void this.remove());
        b.buttonEl.addClass("flat-mind-field-delete");
      });
    }
    buttons
      .addButton((b) => b.setButtonText("Annuler").onClick(() => this.close()))
      .addButton((b) => {
        this.saveButton = b.buttonEl;
        b.setButtonText("Enregistrer").setCta().onClick(() => void this.submit());
      });
  }

  override onClose(): void {
    this.contentEl.empty();
  }

  private subtypes(): string[] {
    const model = this.module.registry.current;
    return [...model.defs.values()]
      .filter((d) => d.path !== this.typeFile.path && model.resolveType(d.path)?.chain.some((c) => c.path === this.typeFile.path))
      .map((d) => `« ${d.name} »`);
  }

  private resetConfirmation(): void {
    if (!this.confirmed) return;
    this.confirmed = false;
    this.saveButton.setText("Enregistrer");
  }

  /** Réglages propres au type de champ. */
  private renderOptions(): void {
    const el = this.optionsEl;
    el.empty();
    const d = this.draft;
    if (d.kind === "text") {
      new Setting(el).setName("Plusieurs lignes").addToggle((t) => t.setValue(d.multiline).onChange((v) => (d.multiline = v)));
      new Setting(el).setName("URL").setDesc("Lien externe validé (https://…).").addToggle((t) => t.setValue(d.url).onChange((v) => (d.url = v)));
    }
    if (d.kind === "select") {
      new Setting(el)
        .setName("Choix autorisés")
        .setDesc("Un choix par ligne.")
        .addTextArea((t) => {
          t.inputEl.addClass("flat-mind-field-values");
          t.setValue(d.values.join("\n")).onChange((v) => {
            d.values = v.split("\n").map((s) => s.trim()).filter(Boolean);
            this.resetConfirmation();
          });
        });
    }
    if (d.kind === "relation") this.renderRelationOptions(el);
    new Setting(el)
      .setName(d.kind === "relation" ? "Plusieurs cibles" : "Plusieurs valeurs")
      .setDesc(d.kind === "relation" ? "Sans cette option, la liste ne garde qu'un lien." : "La valeur s'écrit en liste YAML.")
      .addToggle((t) => {
        t.toggleEl.addClass("flat-mind-field-multiple");
        t.setValue(d.multiple).onChange((v) => {
          d.multiple = v;
          this.resetConfirmation();
        });
      });
  }

  private renderRelationOptions(el: HTMLElement): void {
    const d = this.draft;
    const model = this.module.registry.current;
    const types = sortByName(this.module.registry.typeFiles(), (f) => this.module.typeLabel(f));
    let inverseNameSetting: Setting | null = null;
    let inverseSelect: HTMLSelectElement | null = null;
    const fillInverses = () => {
      if (!inverseSelect) return;
      inverseSelect.empty();
      const add = (value: string, label: string) => {
        const o = inverseSelect!.createEl("option", { text: label });
        o.value = value;
      };
      add(NO_INVERSE, "Sans inverse");
      if (d.targetPath === this.typeFile.path) add(SELF_INVERSE, "Symétrique (ce champ lui-même)");
      const candidates = d.targetPath
        ? (model.resolveType(d.targetPath)?.fields ?? []).filter(
            (f) => f.kind === "relation" && f.key !== d.key && model.isCompatible(this.typeFile.path, f.targetPath),
          )
        : [];
      for (const f of candidates) add(f.key, `${f.name} (${f.key})`);
      if (d.targetPath) add(NEW_INVERSE, "Nouveau champ inverse…");
      const current = d.newInverseName !== null ? NEW_INVERSE : d.inverse === null ? NO_INVERSE : d.inverse === d.key ? SELF_INVERSE : d.inverse;
      inverseSelect.value = [...inverseSelect.options].some((o) => o.value === current) ? current : NO_INVERSE;
      this.inverseChoice = inverseSelect.value;
      inverseNameSetting?.settingEl.toggle(inverseSelect.value === NEW_INVERSE);
    };
    new Setting(el).setName("Type cible").addDropdown((dd) => {
      dd.selectEl.addClass("flat-mind-field-target");
      dd.addOption("", "—");
      for (const t of types) dd.addOption(t.path, this.module.typeLabel(t));
      dd.setValue(d.targetPath ?? "").onChange((v) => {
        d.targetPath = v || null;
        d.inverse = null;
        d.newInverseName = null;
        fillInverses();
        this.resetConfirmation();
      });
    });
    new Setting(el)
      .setName("Inverse")
      .setDesc("Champ du type cible tenu à jour en retour, dans le frontmatter des notes liées.")
      .addDropdown((dd) => {
        inverseSelect = dd.selectEl;
        dd.selectEl.addClass("flat-mind-field-inverse");
        dd.onChange((v) => {
          this.inverseChoice = v;
          d.newInverseName = v === NEW_INVERSE ? d.newInverseName ?? "" : null;
          d.inverse = v === NO_INVERSE || v === NEW_INVERSE ? null : v === SELF_INVERSE ? d.key : v;
          inverseNameSetting?.settingEl.toggle(v === NEW_INVERSE);
          this.resetConfirmation();
        });
      });
    inverseNameSetting = new Setting(el).setName("Libellé du champ inverse").addText((t) => {
      t.inputEl.addClass("flat-mind-field-inverse-name");
      t.setValue(d.newInverseName ?? "").onChange((v) => (d.newInverseName = v));
    });
    fillInverses();
  }

  private async remove(): Promise<void> {
    const field = this.original!;
    const what = field.kind === "relation" ? "la relation" : "le champ";
    const ok = await confirm(
      this.app,
      `Supprimer ${what} « ${field.name} »`,
      `Retirer ${what} « ${field.name} » (${field.key}) de la définition de « ${this.module.typeLabel(this.typeFile)} » ? Les valeurs déjà saisies dans les fiches sont conservées.`,
      "Supprimer",
    );
    if (!ok) return;
    await this.module.deleteField(this.typeFile, field);
    this.close();
  }

  private async submit(): Promise<void> {
    const model = this.module.registry.current;
    // Relation symétrique : son inverse est sa propre clé.
    if (this.draft.kind === "relation" && this.inverseChoice === SELF_INVERSE) this.draft.inverse = this.draft.key;
    if (this.draft.kind !== "relation") {
      this.draft.inverse = null;
      this.draft.newInverseName = null;
    }
    const errors = validateDraft(model, this.typeFile.path, this.draft, this.original?.key ?? null);
    this.messagesEl.empty();
    if (errors.length) {
      const ul = this.messagesEl.createEl("ul", { cls: "flat-mind-field-errors mod-warning" });
      for (const e of errors) ul.createEl("li", { text: e });
      return;
    }
    if (!this.confirmed) {
      const fiches = this.module.notes.markdownFiles().map((f) => ({
        path: f.path,
        typePath: this.module.registry.typeOf(f).type?.def.path ?? null,
        frontmatter: this.module.notes.frontmatter(f),
      }));
      const problems = incompatibilities(model, this.typeFile.path, this.draft, this.original, fiches);
      if (problems.length) {
        const box = this.messagesEl.createDiv({ cls: "flat-mind-field-incompatible flat-mind-warning" });
        box.createDiv({
          text: `Changement incompatible : ${problems.length} fiche(s) ont une valeur que la nouvelle définition ne lit plus. Les valeurs restent dans les fiches, signalées comme invalides.`,
        });
        const ul = box.createEl("ul");
        for (const p of problems.slice(0, 8)) ul.createEl("li", { text: `${this.module.notes.displayName(this.module.notes.fileByPath(p.path)!)} : ${p.reason}` });
        if (problems.length > 8) ul.createEl("li", { text: `… et ${problems.length - 8} autre(s).` });
        this.confirmed = true;
        this.saveButton.setText("Enregistrer quand même");
        return;
      }
    }
    await this.module.saveField(this.typeFile, this.draft, this.original);
    this.close();
  }
}
