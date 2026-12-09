// @vitest-environment jsdom
import { FuzzySuggestModal, Modal } from "obsidian";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { ExplorerView } from "../src/explorer/view";
import { PropertiesView } from "../src/presentation/panel";
import { installDomHelpers } from "./dom";
import { note } from "./fixtures";
import { settle, startPlugin } from "./helpers";

beforeAll(() => installDomHelpers());
beforeEach(() => {
  (Modal as any).opened = [];
});

const ON = { rootFolder: "", modules: { explorer: true, types: true, presentation: true } };
const SEED: Record<string, string> = {
  "Citations · 52.md": note(`id: "52"
Name: Citations
Fields:
  - { Key: citations_auteurs, Name: Auteurs, Type: relation, Multiple: true, Target: "[[Personnes · 4]]" }`),
  "Personnes · 4.md": note(`id: "4"\nName: Personnes\nFields: []`),
  "Lieux · 9.md": note(`id: "9"\nName: Lieux\nFields: []`),
  "Philippe Silberzahn · 42.md": note(`id: "42"\nName: Philippe Silberzahn\nType: "[[Personnes · 4]]"\naliases: [Philippe Silberzahn, PhS]`),
  // Incompatible : un lieu qui porte le même alias.
  "Phsaelis · 43.md": note(`id: "43"\nName: Phsaelis\nType: "[[Lieux · 9]]"\naliases: [PhS]`),
  "Chat · 55.md": note(`id: "55"\nName: Chat\nType: "[[Citations · 52]]"\ncitations_auteurs: []`),
  "Racine · R.md": note(`id: R\nName: Racine`),
  "Autre · A.md": note(`id: A\nName: Autre`),
  "Dune · 1.md": note(`id: "1"\nName: Dune\nParents: ["[[Racine · R]]", "[[Autre · A]]"]\naliases: [Arrakis]`),
  "A/Doublon · D1.md": note(`id: D1\nName: Doublon`),
  "B/Doublon · D2.md": note(`id: D2\nName: Doublon`),
  "Secret · S1.md": note(`id: S1\nName: Secret\nHiddenInTree: true\naliases: [caché]`),
};

describe("TASK-38 retrouver une fiche par alias", () => {
  it("le sélecteur de relation trouve une fiche par alias, avant Créer, sans les cibles incompatibles", async () => {
    const ctx = await startPlugin(SEED, ON);
    const view = new PropertiesView({ app: ctx.app } as any, ctx.plugin.module("presentation")!);
    view.load();
    ctx.app.workspace.active = ctx.file("Chat · 55.md");
    await view.onOpen();
    view.render();
    const row = [...view.contentEl.querySelectorAll<HTMLElement>(".flat-mind-prop")].find(
      (r) => r.querySelector(".flat-mind-prop-label")?.textContent === "Auteurs",
    )!;
    row.querySelector<HTMLElement>('[aria-label="Ajouter une cible"]')!.click();
    await settle(2);
    const modal = (Modal as any).opened.at(-1) as FuzzySuggestModal<any>;
    const found = (modal as any).getSuggestions("phs").map((s: any) => s.item.create ?? s.item.path);
    expect(found).toEqual(["Philippe Silberzahn · 42.md", "phs"]);
    // Par le nom de fichier aussi.
    expect((modal as any).getSuggestions("silberzahn · 42").map((s: any) => s.item.path ?? "créer")[0]).toBe("Philippe Silberzahn · 42.md");
    const el = document.createElement("div");
    (modal as any).renderSuggestion((modal as any).getSuggestions("phs")[0], el);
    expect(el.querySelector(".flat-mind-suggest-aliases")!.textContent).toBe("Alias : PhS");
  });

  it("filtre de l'explorateur : alias, plusieurs parents, homonymes par chemin, notes masquées ; Échap revient à l'arbre", async () => {
    const ctx = await startPlugin(SEED, ON);
    const explorer = ctx.plugin.module("explorer")!;
    const view = new ExplorerView({ app: ctx.app } as any, explorer);
    view.load();
    await view.onOpen();
    (explorer as any).views = () => [view];
    const input = view.contentEl.querySelector<HTMLInputElement>(".flat-mind-filter input")!;
    const type = (text: string) => {
      input.value = text;
      input.dispatchEvent(new Event("input"));
    };
    const results = () =>
      [...view.contentEl.querySelectorAll<HTMLElement>(".flat-mind-filter-row")].map((r) => r.querySelector(".nav-file-title-content")!.textContent!.trim());

    type("arrakis");
    // Une note sous deux parents n'apparaît qu'une fois ; l'alias trouvé est montré.
    expect(results()).toEqual(["Dune Dune · 1.md (Arrakis)"]);
    expect(view.contentEl.querySelector(".flat-mind-filter-row .flat-mind-badge")!.textContent).toBe("×2");
    type("doublon");
    expect(results()).toEqual(["Doublon A/Doublon · D1.md", "Doublon B/Doublon · D2.md"]);
    type("cache");
    expect(results()).toEqual([]);
    expect(view.contentEl.querySelector(".pane-empty")!.textContent).toContain("Aucune note ne correspond");
    explorer.setShowHidden(true);
    view.render();
    expect(results()).toEqual(["Secret Secret · S1.md (caché)"]);
    // Un clic ouvre la note.
    view.contentEl.querySelector<HTMLElement>(".flat-mind-filter-row")!.click();
    await settle();
    expect(ctx.app.workspace.getActiveFile()?.path).toBe("Secret · S1.md");
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    expect(input.value).toBe("");
    expect(results()).toEqual([]);
    expect(view.contentEl.querySelector('.flat-mind-row[data-path="Racine · R.md"]')).toBeTruthy();
  });
});
