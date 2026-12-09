import { App, Setting, TFolder, normalizePath } from "obsidian";
import type FlatMindPlugin from "./main";

export type RootFolderCheck = { ok: true; path: string } | { ok: false; reason: string };

/** Un périmètre n'est valide que s'il désigne un dossier existant du coffre. */
export function checkRootFolder(app: App, value: string): RootFolderCheck {
  const raw = value.trim().replace(/^\/+|\/+$/g, "");
  if (!raw) return { ok: false, reason: "Choisissez un dossier : vider le champ ne change pas le périmètre." };
  const path = normalizePath(raw);
  if (!(app.vault.getAbstractFileByPath(path) instanceof TFolder)) {
    return { ok: false, reason: `« ${path} » n'est pas un dossier du coffre.` };
  }
  return { ok: true, path };
}

/**
 * Réglage du dossier Flat Mind. La saisie reste un brouillon : seul **Valider** sur un dossier
 * existant change le périmètre (et relance les modules). Vider, saisir ou **Annuler** laisse le
 * dernier périmètre validé actif. Aucun fichier n'est déplacé.
 */
export function renderRootFolderSetting(containerEl: HTMLElement, plugin: FlatMindPlugin): void {
  const s = plugin.settings;
  let draft = s.rootFolder;
  let input: HTMLInputElement | null = null;
  const setting = new Setting(containerEl)
    .setName("Dossier Flat Mind")
    .setDesc(
      "Seul dossier lu et modifié par Flat Mind, sous-dossiers compris : fiches, types, templates et journal. " +
        "Les autres dossiers des réglages y sont relatifs. Le nouveau dossier s'applique à la validation ; les fichiers existants se déplacent à la main.",
    )
    .addText((t) => {
      input = t.inputEl;
      t.setPlaceholder("Flat Mind")
        .setValue(draft)
        .onChange((v) => {
          draft = v;
          status.setText(v.trim() === s.rootFolder ? active() : `Non validé. Périmètre actif : ${s.rootFolder || "tout le coffre"}.`);
          status.removeClass("mod-warning");
        });
    })
    .addButton((b) =>
      b
        .setButtonText("Valider")
        .setCta()
        .onClick(async () => {
          const check = checkRootFolder(plugin.app, draft);
          if (!check.ok) {
            status.setText(`${check.reason} Périmètre actif : ${s.rootFolder || "tout le coffre"}.`);
            status.addClass("mod-warning");
            return;
          }
          status.removeClass("mod-warning");
          if (check.path !== s.rootFolder) {
            s.rootFolder = check.path;
            await plugin.saveSettings();
            plugin.restartAll();
          }
          draft = check.path;
          if (input) input.value = check.path;
          status.setText(active());
        }),
    )
    .addButton((b) =>
      b.setButtonText("Annuler").onClick(() => {
        draft = s.rootFolder;
        if (input) input.value = s.rootFolder;
        status.setText(active());
        status.removeClass("mod-warning");
      }),
    );
  const active = () => `Périmètre actif : ${s.rootFolder || "tout le coffre"}.`;
  const status = setting.descEl.createDiv({ cls: "flat-mind-root-status", text: active() });
}
