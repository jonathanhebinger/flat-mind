import { editingWithin, rememberFocus } from "../ui/a11y";
import { perf } from "./perf";
import { Component, MarkdownView, TFile, debounce } from "obsidian";
import type FlatMindPlugin from "../main";

export interface DecorationProvider {
  /** Ordre d'affichage (croissant). */
  order: number;
  /** Au-dessus du corps (par défaut) ou en dessous. */
  position?: DecorationPosition;
  /** Remplit `el` pour la note `file`. Laisser `el` vide pour ne rien afficher. */
  render(file: TFile, el: HTMLElement, view: MarkdownView): void;
}

export type DecorationPosition = "top" | "bottom";
const CONTAINER_CLASS = "flat-mind-decorations";

interface Host {
  parent: HTMLElement;
  before: Node | null;
}

/**
 * Bandeaux au-dessus et en dessous du corps des notes ouvertes, alimentés par les modules
 * (disposition des fiches, navigation du journal), en lecture comme en aperçu en direct. Rien
 * n'est écrit dans les fichiers : les bandeaux sont recalculés à l'affichage. Un bandeau qui
 * contient la saisie en cours attend qu'elle le quitte pour être redessiné.
 */
/** Variable CSS : hauteur recouverte par la barre de navigation mobile. */
export const BOTTOM_INSET_VAR = "--flat-mind-bottom-inset";

export class DecorationService extends Component {
  private providers = new Map<string, DecorationProvider>();
  private refreshSoon = debounce(() => this.refreshAll(), 150, true);
  /**
   * Un bandeau d'au moins un volet a été laissé tel quel pendant une saisie. Remis à zéro une seule
   * fois par passage sur tous les volets : un volet actualisé ensuite ne l'efface pas.
   */
  private deferred = false;

  constructor(private plugin: FlatMindPlugin) {
    super();
  }

  /** Service chargé : un rafraîchissement différé qui arrive après le déchargement ne fait rien. */
  private alive = false;

  override onload(): void {
    this.alive = true;
    const ws = this.plugin.app.workspace;
    this.registerEvent(ws.on("file-open", () => this.refreshSoon()));
    this.registerEvent(ws.on("layout-change", () => this.refreshSoon()));
    this.registerEvent(ws.on("active-leaf-change", () => this.refreshSoon()));
    this.registerEvent(this.plugin.app.metadataCache.on("changed", () => this.refreshSoon()));
    this.registerEvent(this.plugin.app.vault.on("rename", () => this.refreshSoon()));
    // Barre de navigation mobile (flottante sur iOS et Android) : réserver sa hauteur sous le pied.
    this.registerDomEvent(window, "resize", () => this.updateBottomInset());
    this.registerEvent(ws.on("layout-change", () => this.updateBottomInset()));
    this.registerDomEvent(document, "focusout", () => {
      window.setTimeout(() => {
        if (this.deferred && !editingWithin(document.activeElement?.closest<HTMLElement>(`.${CONTAINER_CLASS}`))) this.refreshSoon();
      }, 50);
    });
  }

  override onunload(): void {
    this.alive = false;
    this.refreshSoon.cancel();
    document.body?.style?.removeProperty(BOTTOM_INSET_VAR);
    document.querySelectorAll(`.${CONTAINER_CLASS}`).forEach((el) => el.remove());
  }

  /** Enregistre un fournisseur ; la fonction renvoyée le retire. */
  addProvider(id: string, provider: DecorationProvider): () => void {
    this.providers.set(id, provider);
    this.refreshSoon();
    return () => {
      this.providers.delete(id);
      document.querySelectorAll(`.${CONTAINER_CLASS} [data-provider="${id}"]`).forEach((el) => el.remove());
      this.refreshSoon();
    };
  }

  refresh(): void {
    this.refreshSoon();
  }

  /**
   * Hauteur que la barre de navigation mobile recouvre en bas de l'écran, zone de sécurité
   * comprise, posée en variable CSS sur le corps du document. Mesurée depuis `offsetTop`, qui
   * ignore la translation de la barre quand elle se masque au défilement : l'espace reste réservé
   * pour son retour. Sans barre (ordinateur, ancienne interface), la variable est retirée.
   */
  updateBottomInset(): void {
    const style = document.body?.style;
    if (!this.alive || !style || typeof document.querySelector !== "function") return;
    const bar = document.querySelector<HTMLElement>(".mobile-navbar");
    const inset = bar && bar.offsetHeight > 0 ? Math.max(0, Math.round(window.innerHeight - bar.offsetTop)) : 0;
    if (inset > 0) style.setProperty(BOTTOM_INSET_VAR, `${inset}px`);
    else style.removeProperty(BOTTOM_INSET_VAR);
  }

  refreshAll(): void {
    if (!this.alive) return;
    this.updateBottomInset();
    this.deferred = false;
    perf.time("Bandeaux : rafraîchissement de tous les volets (calcul)", () =>
      this.plugin.app.workspace.iterateAllLeaves((leaf) => {
        if (leaf.view instanceof MarkdownView) this.decorate(leaf.view);
      }),
    );
    perf.end("Édition : jusqu'aux bandeaux à jour (affiché)");
  }

  private decorate(view: MarkdownView): void {
    const file = view.file;
    for (const { position, host } of this.hosts(view)) {
      const cls = `${CONTAINER_CLASS}.is-${position}`;
      let container = host.parent.querySelector<HTMLElement>(`:scope > .${cls}`);
      // Hors du dossier Flat Mind : aucun bandeau.
      if (!file || this.providers.size === 0 || !this.plugin.notes.inScope(file.path)) {
        container?.remove();
        continue;
      }
      if (editingWithin(container)) {
        this.deferred = true;
        continue;
      }
      const restoreFocus = container ? rememberFocus(container) : () => {};
      if (!container) {
        container = createDiv({ cls: `${CONTAINER_CLASS} is-${position}` });
        host.parent.insertBefore(container, host.before);
      }
      container.empty();
      const sorted = [...this.providers.entries()].filter(([, p]) => (p.position ?? "top") === position).sort((a, b) => a[1].order - b[1].order);
      for (const [id, provider] of sorted) {
        const section = container.createDiv({ cls: "flat-mind-decoration", attr: { "data-provider": id } });
        try {
          provider.render(file, section, view);
        } catch (error) {
          console.error(`Flat Mind: échec du rendu ${id}`, error);
        }
        if (!section.hasChildNodes()) section.remove();
      }
      container.toggleClass("is-empty", !container.hasChildNodes());
      restoreFocus();
    }
  }

  /**
   * Points d'insertion. Aperçu en direct : juste avant et juste après le contenu éditable.
   * Lecture : en fin d'en-tête (sous le titre et les propriétés) et en tête du pied de page.
   */
  private hosts(view: MarkdownView): { position: DecorationPosition; host: Host }[] {
    const result: { position: DecorationPosition; host: Host }[] = [];
    const sizer = view.containerEl.querySelector<HTMLElement>(".markdown-source-view .cm-sizer");
    if (sizer) {
      const content = sizer.querySelector(":scope > .cm-contentContainer");
      result.push({ position: "top", host: { parent: sizer, before: content } });
      const after = content?.nextSibling ?? null;
      // Le bandeau du bas déjà inséré reste le premier après le contenu.
      result.push({ position: "bottom", host: { parent: sizer, before: after } });
    }
    const reading = view.containerEl.querySelector<HTMLElement>(".markdown-reading-view");
    const header = reading?.querySelector<HTMLElement>(".mod-header");
    if (header) result.push({ position: "top", host: { parent: header, before: null } });
    const footer = reading?.querySelector<HTMLElement>(".mod-footer");
    if (footer) result.push({ position: "bottom", host: { parent: footer, before: footer.firstChild } });
    else if (reading) {
      const previewSizer = reading.querySelector<HTMLElement>(".markdown-preview-sizer");
      if (previewSizer) result.push({ position: "bottom", host: { parent: previewSizer, before: null } });
    }
    if (result.length === 0) {
      result.push({ position: "top", host: { parent: view.contentEl, before: view.contentEl.firstChild } });
      result.push({ position: "bottom", host: { parent: view.contentEl, before: null } });
    }
    return result;
  }
}
