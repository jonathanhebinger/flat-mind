import { App, PluginSettingTab, Setting } from "obsidian";
import type FlatMindPlugin from "./main";
import { MODULES } from "./settings";

export class FlatMindSettingTab extends PluginSettingTab {
  constructor(app: App, private plugin: FlatMindPlugin) {
    super(app, plugin);
  }

  override display(): void {
    const { containerEl } = this;
    const s = this.plugin.settings;
    containerEl.empty();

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

    new Setting(containerEl).setName("Explorateur").setHeading();
    new Setting(containerEl)
      .setName("Masquer les notes HiddenInTree")
      .setDesc("Les notes marquées « HiddenInTree: true » (notes système) ne sont pas affichées dans l'arbre.")
      .addToggle((t) =>
        t.setValue(s.explorer.respectHiddenInTree).onChange(async (v) => {
          s.explorer.respectHiddenInTree = v;
          await this.plugin.saveSettings();
          this.plugin.module("explorer")?.refresh();
        }),
      );
    new Setting(containerEl)
      .setName("Afficher aussi à la racine (ShowAtRoot)")
      .setDesc("Les notes marquées « ShowAtRoot: true » apparaissent aussi à la racine de l'arbre.")
      .addToggle((t) =>
        t.setValue(s.explorer.respectShowAtRoot).onChange(async (v) => {
          s.explorer.respectShowAtRoot = v;
          await this.plugin.saveSettings();
          this.plugin.module("explorer")?.refresh();
        }),
      );

    new Setting(containerEl).setName("Types et création").setHeading();
    new Setting(containerEl)
      .setName("Dossier des nouvelles fiches")
      .setDesc("Vide : racine du coffre.")
      .addText((t) =>
        t.setValue(s.types.newNoteFolder).onChange(async (v) => {
          s.types.newNoteFolder = v.trim();
          await this.plugin.saveSettings();
        }),
      );
    new Setting(containerEl)
      .setName("Dossier des templates")
      .setDesc("Les notes de ce dossier ne sont ni horodatées ni renommées.")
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
            .setPlaceholder("Dossier")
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
      .setDesc("Toutes les notes de période sont créées directement dans ce dossier.")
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
        .setDesc("Chemin de la note template (vide : note vide).")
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
