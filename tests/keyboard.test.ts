// @vitest-environment jsdom
import { Menu, Modal } from "obsidian";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { ExplorerView } from "../src/explorer/view";
import { PropertiesView } from "../src/presentation/panel";
import { activatable } from "../src/ui/a11y";
import { installDomHelpers } from "./dom";
import { note } from "./fixtures";
import { settle, startPlugin } from "./helpers";

beforeAll(() => installDomHelpers());
beforeEach(() => {
  (Modal as any).opened = [];
  (Menu as any).last = null;
});

const ON = { rootFolder: "", modules: { explorer: true, types: true, presentation: true, journal: true }, journal: { folder: "Journal", templates: { day: "", week: "", month: "", year: "" } } };
const SEED: Record<string, string> = {
  "Citations · 52.md": note(`id: "52"
Name: Citations
Fields:
  - { Key: citations_auteurs, Name: Auteurs, Type: relation, Multiple: true, Target: "[[Personnes · 4]]" }
  - { Key: citations_note, Name: Note, Type: text }`),
  "Personnes · 4.md": note(`id: "4"\nName: Personnes\nFields: []`),
  "Mao · 56.md": note(`id: "56"\nName: Mao\nType: "[[Personnes · 4]]"`),
  "Ray · 54.md": note(`id: "54"\nName: Ray\nType: "[[Personnes · 4]]"`),
  "Chat · 55.md": note(`id: "55"\nName: Chat\nType: "[[Citations · 52]]"\nParents: ["[[Mao · 56]]"]\ncitations_auteurs: ["[[Mao · 56]]"]\ncitations_note: avant`),
};

const key = (el: Element, k: string, init: KeyboardEventInit = {}) =>
  el.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true, ...init }));
/** Éléments atteignables par Tab dans `root`, dans l'ordre du document. */
const tabbable = (root: Element) =>
  [...root.querySelectorAll<HTMLElement>("button, a[href], input, select, textarea, [tabindex]")].filter((el) => el.tabIndex >= 0 && !(el as HTMLButtonElement).disabled);

describe("TASK-41 contrôles accessibles au clavier", () => {
  it("un contrôle non natif : rôle, nom, tabulation ; Entrée et Espace pour un bouton, Entrée seule pour un lien", () => {
    let clicks = 0;
    const button = activatable(document.createElement("div"), "button", "Ajouter");
    button.addEventListener("click", () => clicks++);
    expect([button.getAttribute("role"), button.tabIndex, button.getAttribute("aria-label")]).toEqual(["button", 0, "Ajouter"]);
    key(button, "Enter");
    key(button, " ");
    expect(clicks).toBe(2);
    let opened = 0;
    const link = activatable(document.createElement("span"), "link", "Ouvrir Mao");
    link.addEventListener("click", () => opened++);
    key(link, " ");
    key(link, "Enter");
    expect(opened).toBe(1);
    // Un vrai bouton n'est pas modifié.
    const native = activatable(document.createElement("button"), "button");
    expect(native.hasAttribute("role")).toBe(false);
  });

  it("panneau : ouvrir, retirer et ajouter une cible au clavier ; après une édition, le focus reste sur la valeur", async () => {
    const ctx = await startPlugin(SEED, ON);
    const view = new PropertiesView({ app: ctx.app } as any, ctx.plugin.module("presentation")!);
    view.load();
    document.body.appendChild(view.contentEl);
    ctx.app.workspace.active = ctx.file("Chat · 55.md");
    await view.onOpen();
    view.render();
    const row = (label: string) =>
      [...view.contentEl.querySelectorAll<HTMLElement>(".flat-mind-prop")].find((r) => r.querySelector(".flat-mind-prop-label")?.textContent === label)!;
    const auteurs = row("Auteurs");
    const reachable = tabbable(auteurs).map((el) => el.getAttribute("aria-label"));
    expect(reachable).toEqual([expect.stringMatching(/^Glisser pour réordonner/), "Ouvrir Mao", "Retirer Mao", "Ajouter ou créer : Auteurs"]);

    key(auteurs.querySelector('[aria-label="Ouvrir Mao"]')!, "Enter");
    await settle();
    expect(ctx.app.workspace.getActiveFile()?.path).toBe("Mao · 56.md");
    ctx.app.workspace.active = ctx.file("Chat · 55.md");

    key(auteurs.querySelector(".flat-mind-relation-add")!, " ");
    await settle(2);
    expect((Modal as any).opened.at(-1).placeholder).toBe("Auteurs");
    (Modal as any).opened.at(-1).close();

    // Édition d'une valeur : Entrée ouvre, Échap annule, le focus revient sur la valeur.
    const display = row("Note").querySelector<HTMLElement>(".flat-mind-prop-display")!;
    expect(display.getAttribute("aria-label")).toBe("Modifier Note");
    key(display, "Enter");
    const input = row("Note").querySelector<HTMLInputElement>("input")!;
    expect(document.activeElement).toBe(input);
    key(input, "Escape");
    expect(document.activeElement).toBe(row("Note").querySelector(".flat-mind-prop-display"));

    key(row("Auteurs").querySelector('[aria-label="Retirer Mao"]')!, "Enter");
    await settle();
    expect(ctx.app.metadataCache.getFileCache(ctx.file("Chat · 55.md")).frontmatter.citations_auteurs).toEqual([]);
    view.contentEl.remove();
  });

  it("explorateur : barre d'outils au clavier, un seul arrêt de tabulation dans l'arbre, menu par la touche Menu", async () => {
    const ctx = await startPlugin(SEED, ON);
    const view = new ExplorerView({ app: ctx.app } as any, ctx.plugin.module("explorer")!);
    view.load();
    document.body.appendChild(view.contentEl);
    await view.onOpen();
    const toolbar = [...view.contentEl.querySelectorAll<HTMLElement>(".nav-action-button")];
    expect(toolbar.every((b) => b.tabIndex === 0 && b.getAttribute("role") === "button")).toBe(true);
    key(toolbar.find((b) => b.getAttribute("aria-label") === "Afficher les notes masquées")!, "Enter");
    expect(ctx.plugin.module("explorer")!.showHidden).toBe(true);

    const tree = view.contentEl.querySelector(".flat-mind-tree")!;
    expect(tabbable(tree)).toHaveLength(1);
    const first = tabbable(tree)[0];
    first.focus();
    key(first, "ArrowDown");
    expect(tabbable(tree)).toEqual([document.activeElement]);
    key(document.activeElement!, "ContextMenu");
    expect((Menu as any).last.items.map((i: any) => i.title)).toContain("Ajouter un parent…");
    view.contentEl.remove();
  });

  it("journal : précédent, suivant et liens de période atteignables et activables au clavier", async () => {
    const ctx = await startPlugin(SEED, ON);
    const journal = ctx.plugin.module("journal")!;
    const day = (await journal.openToday())!;
    const el = document.createElement("div");
    (journal as any).renderBar(day, el);
    const controls = tabbable(el);
    expect(controls[0].getAttribute("aria-label")).toMatch(/^Précédent : /);
    expect(controls[1].getAttribute("aria-label")).toMatch(/^Suivant : /);
    expect(controls.slice(2).every((c) => c.getAttribute("role") === "link")).toBe(true);
    key(controls[1], "Enter");
    await settle(20);
    expect(ctx.app.workspace.getActiveFile()?.path).not.toBe(day.path);
  });
});
