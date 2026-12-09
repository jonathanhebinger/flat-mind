import { App, Modal, Notice, Platform, apiVersion } from "obsidian";
import { buildLabel } from "../build-info";
import type FlatMindPlugin from "../main";
import { MODULES } from "../settings";
import { perf } from "./perf";

function device(): string {
  const kind = Platform.isAndroidApp ? "Android" : Platform.isIosApp ? "iOS" : Platform.isDesktopApp ? "ordinateur" : "autre";
  const form = Platform.isPhone ? "téléphone" : Platform.isTablet ? "tablette" : "";
  const ua = typeof navigator !== "undefined" ? navigator.userAgent : "";
  return [kind, form, ua && `(${ua})`].filter(Boolean).join(" ");
}

/** Contexte du rapport : build, appareil, version d'Obsidian, taille du coffre. */
export function perfContext(plugin: FlatMindPlugin, since: number): Record<string, string | number> {
  const types = plugin.isEnabled("types") ? plugin.module("types") : null;
  const notes = plugin.notes.markdownFiles();
  return {
    Build: `Flat Mind ${buildLabel()}`,
    Appareil: device(),
    Obsidian: apiVersion,
    "Fiches dans le dossier Flat Mind": notes.length,
    "Fiches typées": types ? notes.filter((f) => types.registry.typeOf(f).type).length : "module Types désactivé",
    Types: types ? types.registry.current.defs.size : "—",
    Modules: MODULES.filter((m) => plugin.isEnabled(m.id)).map((m) => m.name).join(", "),
    "Durée de la mesure": `${Math.round((Date.now() - since) / 1000)} s`,
  };
}

class PerfReportModal extends Modal {
  constructor(
    app: App,
    private text: string,
  ) {
    super(app);
  }
  override onOpen(): void {
    this.titleEl.setText("Mesures de réactivité");
    const area = this.contentEl.createEl("textarea", { cls: "flat-mind-perf-report", attr: { readonly: "true", rows: "16" } });
    area.value = this.text;
    const actions = this.contentEl.createDiv({ cls: "modal-button-container" });
    actions.createEl("button", { text: "Copier", cls: "mod-cta" }).addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(this.text);
        new Notice("Rapport copié.");
      } catch {
        area.select();
        new Notice("Copie impossible : sélectionner le texte et le copier à la main.");
      }
    });
    actions.createEl("button", { text: "Fermer" }).addEventListener("click", () => this.close());
  }
  override onClose(): void {
    this.contentEl.empty();
  }
}

/**
 * Commandes de mesure (TASK-47) : démarrer ou arrêter pour la session, puis afficher le rapport à
 * coller dans le ticket. Rien n'est écrit dans le coffre ni dans les réglages.
 */
export function registerPerfCommands(plugin: FlatMindPlugin): void {
  let since = Date.now();
  plugin.addCommand({
    id: "perf-toggle",
    name: "Mesures de réactivité : démarrer ou arrêter",
    callback: () => {
      perf.enabled = !perf.enabled;
      if (perf.enabled) {
        perf.reset();
        since = Date.now();
        new Notice("Mesures démarrées : ouvrir et déplier l'arbre, ouvrir un sélecteur de relation, modifier une valeur, puis afficher le rapport.", 8000);
      } else {
        new Notice("Mesures arrêtées. Le rapport reste disponible jusqu'au prochain démarrage.");
      }
    },
  });
  plugin.addCommand({
    id: "perf-report",
    name: "Mesures de réactivité : afficher le rapport",
    callback: () => new PerfReportModal(plugin.app, perf.report(perfContext(plugin, since))).open(),
  });
}
