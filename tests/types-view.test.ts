// @vitest-environment jsdom
import { Modal } from "obsidian";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { TYPES_VIEW, TypesView } from "../src/types/view";
import { installDomHelpers } from "./dom";
import { note } from "./fixtures";
import { settle, startPlugin } from "./helpers";

beforeAll(() => installDomHelpers());
beforeEach(() => {
  (Modal as any).opened = [];
});

// Explorateur désactivé : l'onglet ne dépend que des types.
const ON = { rootFolder: "", modules: { explorer: false, types: true } };
const SEED: Record<string, string> = {
  "Sources · 3.md": note(`id: "3"\nName: Sources\nFields: []`),
  "Podcasts · P.md": note(`id: P\nName: Podcasts\nExtends: "[[Sources · 3]]"\nFields: []`),
  "Personnes · 4.md": note(`id: "4"\nName: Personnes\nFields: []`),
  "Orphelin · O.md": note(`id: O\nName: Orphelin\nExtends: "[[Disparu · Z]]"\nFields: []`),
  "Ce cours · 4Z.md": note(`id: 4Z\nName: Ce cours\nType: "[[Sources · 3]]"`),
  "Lex · L1.md": note(`id: L1\nName: Lex\nType: "[[Podcasts · P]]"`),
  "Huberman · 1J.md": note(`id: 1J\nName: Huberman\nType: "[[Podcasts · P]]"`),
};

async function start(seed = SEED) {
  const ctx = await startPlugin(seed, ON);
  const types = ctx.plugin.module("types")!;
  const view = new TypesView({ app: ctx.app } as any, types);
  view.load();
  await view.onOpen();
  const rows = () =>
    [...view.contentEl.querySelectorAll<HTMLElement>(".flat-mind-type-item")].map((i) =>
      [
        i.querySelector(".flat-mind-type-name")!.textContent,
        i.querySelector(".flat-mind-type-extends")?.textContent ?? "",
        i.querySelector(".flat-mind-type-count")!.textContent,
        i.classList.contains("has-errors") ? "!" : "",
      ].join(" | "),
    );
  const item = (path: string) => view.contentEl.querySelector<HTMLElement>(`.flat-mind-type-item[data-path="${path}"]`)!;
  return { ...ctx, types, view, rows, item };
}

describe("TASK-21 onglet des types", () => {
  it("liste les types : nom, type étendu, nombre de fiches ; un problème de définition est signalé", async () => {
    const { rows, item, plugin } = await start();
    expect(plugin.module("explorer")).toBeUndefined();
    expect(rows()).toEqual([
      "Orphelin | étend Disparu · Z | 0 | !",
      "Personnes |  | 0 | ",
      "Podcasts | étend Sources | 2 | ",
      "Sources |  | 1 | ",
    ]);
    expect(item("Orphelin · O.md").querySelector(".flat-mind-type-errors")!.textContent).toContain("Disparu");
  });

  it("un clic ouvre la définition ; déplié, un type liste ses fiches et crée une fiche de ce type", async () => {
    const { item, view, app, file } = await start();
    item("Podcasts · P.md").querySelector<HTMLElement>(".flat-mind-type-name")!.click();
    await settle();
    expect(app.workspace.getActiveFile()?.path).toBe("Podcasts · P.md");
    item("Podcasts · P.md").querySelector<HTMLElement>(".flat-mind-type-toggle")!.click();
    expect([...item("Podcasts · P.md").querySelectorAll(".flat-mind-type-fiche")].map((f) => f.textContent)).toEqual(["Huberman", "Lex"]);
    item("Podcasts · P.md").querySelector<HTMLElement>(".flat-mind-type-fiche")!.click();
    await settle();
    expect(app.workspace.getActiveFile()?.path).toBe("Huberman · 1J.md");

    item("Podcasts · P.md").querySelector<HTMLElement>(".flat-mind-type-new")!.click();
    const m = (Modal as any).opened.at(-1) as Modal;
    expect(m.titleEl.textContent).toBe("Nouvelle fiche");
    expect(m.contentEl.querySelector<HTMLSelectElement>("select")!.value).toBe("Podcasts · P.md");
    const input = m.contentEl.querySelector<HTMLInputElement>("input")!;
    input.value = "Tim Ferriss";
    input.dispatchEvent(new Event("input"));
    [...m.contentEl.querySelectorAll("button")].find((b) => b.textContent === "Créer")!.click();
    await settle();
    const created = app.vault.getMarkdownFiles().find((f: any) => f.basename.startsWith("Tim Ferriss"))!;
    expect(app.metadataCache.getFileCache(created).frontmatter.Type).toContain("Podcasts · P");
    view.render();
    expect(item("Podcasts · P.md").querySelector(".flat-mind-type-count")!.textContent).toBe("3");
    expect(file("Podcasts · P.md")).toBeTruthy();
  });

  it("se met à jour quand un type est créé, renommé, mis en cycle ou supprimé", async () => {
    const { rows, app, file, view } = await start();
    await app.vault.create("Idées · S.md", note(`id: S\nName: Idées\nFields: []`));
    await settle();
    expect(rows()).toContain("Idées |  | 0 | ");
    await app.fileManager.processFrontMatter(file("Personnes · 4.md"), (fm: any) => {
      fm.Name = "Gens";
    });
    await settle();
    expect(rows()).toContain("Gens |  | 0 | ");
    await app.vault.rename(file("Personnes · 4.md"), "Humains · 4.md");
    await settle();
    expect(rows().filter((r) => r.startsWith("Gens"))).toHaveLength(1);
    expect(view.contentEl.querySelector('[data-path="Humains · 4.md"]')).toBeTruthy();
    // Cycle : Sources étend Podcasts, qui étend Sources.
    await app.fileManager.processFrontMatter(file("Sources · 3.md"), (fm: any) => {
      fm.Extends = "[[Podcasts · P]]";
    });
    await settle();
    expect(rows()).toContain("Sources | étend Podcasts | 1 | !");
    await app.vault.delete(file("Idées · S.md"));
    await settle();
    expect(rows().some((r) => r.startsWith("Idées"))).toBe(false);
  });

  it("l'onglet disparaît avec le module Types et relations", async () => {
    const { plugin, app } = await start();
    await plugin.setModuleEnabled("types", false);
    expect(app.workspace.detached).toContain(TYPES_VIEW);
  });
});

describe("TASK-51 onglet Types allégé", () => {
  const SYSTEM = {
    "File · 0.md": note(`id: "0"\nName: File\nFields: []`),
    "Type · 0.md": note(`id: "0"\nName: Type\nFields:\n  - { Key: type_couleur, Name: Couleur, Type: text }`),
  };

  it("uniquement des types système : aucune ligne, et l'icône « Créer un type » ouvre la création, au clic comme au clavier", async () => {
    const { rows, view } = await start(SYSTEM);
    expect(rows()).toEqual([]);
    expect(view.contentEl.querySelector(".pane-empty")).toBeTruthy();
    const create = view.contentEl.querySelector<HTMLElement>('.flat-mind-type-create[aria-label="Créer un type"]')!;
    expect(view.contentEl.querySelector("button")).toBeNull();
    create.click();
    expect((Modal as any).opened.at(-1).titleEl.textContent).toBe("Nouveau type");
    create.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    expect((Modal as any).opened).toHaveLength(2);
  });

  it("type système masqué par son identifiant ; homonyme utilisateur visible ; héritage d'un type système résolu", async () => {
    const { rows, types } = await start({
      ...SYSTEM,
      "File · F1.md": note(`id: F1\nName: File\nFields: []`),
      "Images · I.md": note(`id: I\nName: Images\nExtends: "[[Type · 0]]"\nFields: []`),
    });
    expect(rows()).toEqual(["File |  | 0 | ", "Images | étend Type | 0 | "]);
    const images = types.registry.current.resolveType("Images · I.md")!;
    expect(images.errors).toEqual([]);
    expect(images.fields.map((f) => f.key)).toContain("type_couleur");
    expect(types.registry.current.defs.has("Type · 0.md")).toBe(true);
  });

  it("Nouvelle fiche depuis une ligne repliée : modale avec le type présélectionné, sans déplier ni ouvrir la définition", async () => {
    const { item, app } = await start();
    const row = item("Sources · 3.md");
    const shortcuts = row.querySelectorAll(".flat-mind-type-new");
    expect(shortcuts).toHaveLength(1);
    const add = shortcuts[0] as HTMLElement;
    expect(add.getAttribute("aria-label")).toBe("Nouvelle fiche « Sources »");
    add.dispatchEvent(new KeyboardEvent("keydown", { key: " ", bubbles: true }));
    const m = (Modal as any).opened.at(-1) as Modal;
    expect(m.titleEl.textContent).toBe("Nouvelle fiche");
    expect(m.contentEl.querySelector<HTMLSelectElement>("select")!.value).toBe("Sources · 3.md");
    expect(row.querySelector(".flat-mind-type-fiches")).toBeNull();
    expect(app.workspace.getActiveFile()).toBeFalsy();
  });
});
