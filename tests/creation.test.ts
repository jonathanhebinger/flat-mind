// @vitest-environment jsdom
import { Menu } from "obsidian";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { installDomHelpers } from "./dom";
import { openExplorer } from "./explorer-helpers";
import { note } from "./fixtures";
import { settle, startPlugin } from "./helpers";

beforeAll(() => installDomHelpers());

const F = "Flat Mind";
const RULES = [
  { folder: "", type: "[[Notes · 4P|Notes]]" },
  { folder: "Sources", type: "[[Sources · 3|Sources]]" },
];
const SETTINGS = { rootFolder: F, modules: { explorer: true, types: true }, types: { newNoteFolder: "", folderRules: RULES } };

const SEED: Record<string, string> = {
  [`${F}/Idées · S.md`]: note(`id: S\nName: Idées\nFields:\n  - { Key: statut, Name: Statut, Type: select, Values: [À creuser, Traitée] }\nTemplate: "[[Idée (template)]]"`),
  [`${F}/Sources · 3.md`]: note(`id: "3"\nName: Sources\nFields:\n  - { Key: sources_liens, Name: Liens, Type: text, URL: true, Multiple: true }`),
  [`${F}/Podcasts · P.md`]: note(`id: P\nName: Podcasts\nExtends: "[[Sources · 3|Sources]]"\nFields: []`),
  [`${F}/Notes · 4P.md`]: note(`id: 4P\nName: Notes\nFields: []`),
  [`${F}/Personnes · 4.md`]: note(`id: "4"\nName: Personnes\nFields: []\nTemplate: "[[Source (template)]]"`),
  [`${F}/Système/Templates/Idée (template).md`]: note(`statut: À creuser`, "# {{title}}\n\nCréée le {{date}}.\n"),
  [`${F}/Système/Templates/Source (template).md`]: note(`sources_liens:\n  - https://exemple.org`, "Source : {{title}}\n"),
  [`${F}/Sources/Huberman Lab · 1J.md`]: note(`id: 1J\nName: Huberman Lab\nType: "[[Sources · 3|Sources]]"`),
  [`${F}/Divers · 5L.md`]: note(`id: 5L\nName: Divers`),
  "tools/Outil.md": note(`Name: Outil`),
};

async function start() {
  const ctx = await startPlugin(SEED, SETTINGS);
  const types = ctx.plugin.module("types")!;
  const f = (p: string) => ctx.file(`${F}/${p}.md`);
  const suggest = (parents: string[], folder: string) =>
    types.creator.suggestType(parents.map(f), folder, SETTINGS.types.folderRules).typePath;
  return { ...ctx, types, f, suggest };
}

describe("TASK-7 préremplir le type et appliquer son template", () => {
  it("règle de parent et règle de dossier ; le premier parent qui est un type l'emporte, sinon le dossier le plus précis", async () => {
    const { suggest, types, f } = await start();
    // Dossier seul : la règle la plus précise couvre aussi les sous-dossiers.
    expect(suggest([], "Sources/Web")).toBe(`${F}/Sources · 3.md`);
    expect(suggest([], "Ailleurs")).toBe(`${F}/Notes · 4P.md`);
    // Parent qui est une note de type : il l'emporte sur le dossier.
    expect(suggest(["Idées · S"], "Sources")).toBe(`${F}/Idées · S.md`);
    // Conflit à plusieurs parents : une note ordinaire ne propose rien, le premier type dans l'ordre de Parents gagne.
    expect(suggest(["Divers · 5L", "Personnes · 4", "Idées · S"], "Sources")).toBe(`${F}/Personnes · 4.md`);
    expect(suggest(["Divers · 5L", "Idées · S", "Personnes · 4"], "Sources")).toBe(`${F}/Idées · S.md`);
    // Aucun parent typé : retour au dossier, avec la raison affichée dans la fenêtre.
    expect(types.creator.suggestType([f("Divers · 5L")], "Sources", RULES)).toEqual({
      typePath: `${F}/Sources · 3.md`,
      reason: "proposé par le dossier « Sources »",
    });
  });

  it("le type choisi à la place de la suggestion est enregistré ; il ne change ni au déplacement ni au changement de parents", async () => {
    const { app, types, f, suggest } = await start();
    expect(suggest(["Idées · S"], "Sources")).toBe(`${F}/Idées · S.md`);
    const created = await types.creator.create({ name: "Lex Fridman", type: f("Personnes · 4"), parents: [f("Idées · S")], folder: "Sources", stampCreation: false });
    await settle();
    expect(created.path).toBe(`${F}/Sources/Lex Fridman · 5M.md`);
    const typeName = () => types.registry.typeOf(app.vault.getAbstractFileByPath(created.path) ?? created).type?.def.name;
    expect(typeName()).toBe("Personnes");
    await app.fileManager.renameFile(created, `${F}/Ailleurs/Lex Fridman · 5M.md`);
    await app.fileManager.processFrontMatter(created, (fm: any) => {
      fm.Parents = ["[[Divers · 5L|Divers]]"];
    });
    await settle();
    expect(created.path).toBe(`${F}/Ailleurs/Lex Fridman · 5M.md`);
    expect(app.metadataCache.getFileCache(created).frontmatter.Type).toBe("[[Personnes · 4|Personnes]]");
    expect(typeName()).toBe("Personnes");
  });

  it("le template du type, ou hérité par Extends, remplit la nouvelle fiche", async () => {
    const { app, types, f } = await start();
    const idee = await types.creator.create({ name: "Entropie", type: f("Idées · S"), parents: [f("Idées · S")], folder: "", stampCreation: false });
    const text = await app.vault.read(idee);
    expect(text).toMatch(/\n# Entropie\n\nCréée le \d{4}-\d{2}-\d{2}\.\n$/);
    expect(app.metadataCache.getFileCache(idee).frontmatter.statut).toBe("À creuser");
    // Sources n'a pas de template ; Personnes en a un. Podcasts hérite de Sources : pas de template.
    const podcast = await types.creator.create({ name: "Lex", type: f("Podcasts · P"), parents: [], folder: "", stampCreation: false });
    expect(app.metadataCache.getFileCache(podcast).frontmatter.sources_liens).toEqual([]);
    expect(await app.vault.read(podcast)).toMatch(/---\n$/);
    const personne = await types.creator.create({ name: "Ada", type: f("Personnes · 4"), parents: [], folder: "", stampCreation: false });
    expect(await app.vault.read(personne)).toContain("Source : Ada");
  });

  it("créer depuis un dossier : menu du dossier dans l'explorateur d'Obsidian et dans celui de Flat Mind", async () => {
    const { app, plugin, view, folderRow } = await openExplorer(SEED, SETTINGS);
    const types = plugin.module("types")!;
    const open = vi.spyOn(types, "openCreateModal").mockImplementation(() => undefined);
    // Explorateur de fichiers d'Obsidian.
    for (const [path, relative] of [[`${F}/Sources`, "Sources"], [F, ""]]) {
      const menu = new Menu();
      app.workspace.trigger("file-menu", menu, app.vault.getAbstractFileByPath(path));
      const item = menu.items.find((i) => i.title === "Nouvelle fiche Flat Mind ici…")!;
      item.handler!();
      expect(open).toHaveBeenLastCalledWith({ folder: relative });
    }
    const outside = new Menu();
    const tools = app.vault.getAbstractFileByPath("tools");
    expect(tools).toBeTruthy();
    app.workspace.trigger("file-menu", outside, tools);
    expect(outside.items).toHaveLength(0);
    // Ligne de dossier de l'explorateur Flat Mind.
    folderRow("Sources")!.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true }));
    Menu.last!.items.find((i) => i.title === "Nouvelle fiche dans ce dossier…")!.handler!();
    expect(open).toHaveBeenLastCalledWith({ folder: "Sources" });
    expect(view).toBeTruthy();
  });
});
