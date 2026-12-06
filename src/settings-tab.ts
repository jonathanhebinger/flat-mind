import { App, PluginSettingTab, Setting, debounce } from "obsidian";
import type FlatMindPlugin from "./main";
import { MODULES } from "./settings";

export class FlatMindSettingTab extends PluginSettingTab {
  /** Relance les modules une fois la saisie du dossier racine terminée. */
  private restartSoon = debounce(() => this.plugin.restartAll(), 800, true);

  constructor(app: App, private plugin: FlatMindPlugin) {
    super(app, plugin);
  }

  override display(): void {
    const { containerEl } = this;
    const s = this.plugin.settings;
    containerEl.empty();

    new Setting(containerEl)
      .setName("Dossier Flat Mind")
      .setDesc(
        "Seul dossier lu et modifié par Flat Mind, sous-dossiers compris : fiches, types, templates et journal. " +
          "Les autres dossiers des réglages y sont relatifs. Les fichiers existants se déplacent à la main.",
      )
      .addText((t) =>
        t.setValue(s.rootFolder).onChange(async (v) => {
          s.rootFolder = v.trim();
          await this.plugin.saveSettings();
          this.restartSoon();
        }),
      );

    new Setting(containerEl).setName("Modules").setHeading();
    for (const info of MODULES) {
      const desc = info.requires?.length
        ? `${info.description} Nécessite : ${info.requires.map((r) => MODULES.find((m) => m.id === r)?.name).join(", ")}.`
        : info.description;
      new Setting(containerEl)
        .setName(info.name)
        .setDesc(desc)
        .addToggle((toggle) =>
          toggle.setValue(s.modules[info.id]).onChange(async (value) => {
            await this.plugin.setModuleEnabled(info.id, value);
            this.display();
          }),
        );
    }

    new Setting(containerEl).setName("Types et création").setHeading();
    new Setting(containerEl)
      .setName("Dossier des nouvelles fiches")
      .setDesc("Relatif au dossier Flat Mind. Vide : le dossier Flat Mind lui-même.")
      .addText((t) =>
        t.setValue(s.types.newNoteFolder).onChange(async (v) => {
          s.types.newNoteFolder = v.trim();
          await this.plugin.saveSettings();
        }),
      );
    new Setting(containerEl)
      .setName("Dossier des templates")
      .setDesc("Relatif au dossier Flat Mind. Les notes de ce dossier ne sont ni horodatées ni renommées.")
      .addText((t) =>
        t.setValue(s.templatesFolder).onChange(async (v) => {
          s.templatesFolder = v.trim();
          await this.plugin.saveSettings();
        }),
      );
    containerEl.createEl("p", {
      cls: "setting-item-description",
      text:
        "Préremplissage du type à la création : le premier parent (dans l'ordre de Parents) qui propose un type l'emporte " +
        "(propriété « ChildType » du parent, ou le parent est lui-même une note de type) ; à défaut, la règle de dossier la plus précise s'applique.",
    });
    s.types.folderRules.forEach((rule, index) => {
      new Setting(containerEl)
        .setName(`Règle de dossier ${index + 1}`)
        .addText((t) =>
          t
            .setPlaceholder("Dossier (relatif au dossier Flat Mind)")
            .setValue(rule.folder)
            .onChange(async (v) => {
              rule.folder = v.trim();
              await this.plugin.saveSettings();
            }),
        )
        .addText((t) =>
          t
            .setPlaceholder("Type (ex. [[Sources · 3]])")
            .setValue(rule.type)
            .onChange(async (v) => {
              rule.type = v.trim();
              await this.plugin.saveSettings();
            }),
        )
        .addExtraButton((b) =>
          b.setIcon("trash").setTooltip("Supprimer la règle").onClick(async () => {
            s.types.folderRules.splice(index, 1);
            await this.plugin.saveSettings();
            this.display();
          }),
        );
    });
    new Setting(containerEl).addButton((b) =>
      b.setButtonText("Ajouter une règle de dossier").onClick(async () => {
        s.types.folderRules.push({ folder: "", type: "" });
        await this.plugin.saveSettings();
        this.display();
      }),
    );

    new Setting(containerEl).setName("Journal").setHeading();
    new Setting(containerEl)
      .setName("Dossier du journal")
      .setDesc("Relatif au dossier Flat Mind. Toutes les notes de période sont créées directement dans ce dossier.")
      .addText((t) =>
        t.setValue(s.journal.folder).onChange(async (v) => {
          s.journal.folder = v.trim() || "☀️ Journal";
          await this.plugin.saveSettings();
        }),
      );
    const labels = { day: "Template du jour", week: "Template de la semaine", month: "Template du mois", year: "Template de l'année" } as const;
    for (const kind of ["day", "week", "month", "year"] as const) {
      new Setting(containerEl)
        .setName(labels[kind])
        .setDesc("Chemin de la note template, relatif au dossier Flat Mind (vide : note vide).")
        .addText((t) =>
          t
            .setPlaceholder("Système/Templates/Journal quotidien")
            .setValue(s.journal.templates[kind])
            .onChange(async (v) => {
              s.journal.templates[kind] = v.trim();
              await this.plugin.saveSettings();
            }),
        );
    }
  }
}
