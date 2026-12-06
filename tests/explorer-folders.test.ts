// @vitest-environment jsdom
import { beforeAll, describe, expect, it } from "vitest";
import { installDomHelpers } from "./dom";
import { openExplorer } from "./explorer-helpers";
import { note } from "./fixtures";
import { settle } from "./helpers";

beforeAll(() => installDomHelpers());

const F = "Flat Mind";
/** Une note parent « Journal » et un dossier physique « Journal » cohabitent. */
const SEED: Record<string, string> = {
  [`${F}/Journal · A.md`]: note(`id: A\nName: Journal`),
  [`${F}/Journal/2026-12-05 · J1.md`]: note(`id: J1\nName: 2026-12-05\nParents:\n  - "[[Journal · A|Journal]]"`),
  [`${F}/Journal/2026-12-06 · J2.md`]: note(`id: J2\nName: 2026-12-06`),
  [`${F}/Journal/2026/Vieux · J3.md`]: note(`id: J3\nName: Vieux`),
  [`${F}/Sources/Idée · B1.md`]: note(`id: B1\nName: Idée`),
  [`${F}/Notes/Idée · B2.md`]: note(`id: B2\nName: Idée`),
  [`${F}/X/Doublon · C1.md`]: note(`id: C1\nName: Doublon\nParents:\n  - "[[Journal · A|Journal]]"`),
  [`${F}/Y/Doublon · C2.md`]: note(`id: C2\nName: Doublon\nParents:\n  - "[[Journal · A|Journal]]"`),
  [`${F}/Sources/Épinglée · E.md`]: note(`id: E\nName: Épinglée\nShowAtRoot: true`),
  [`${F}/A · 1.md`]: note(`id: "1"\nName: A`),
  [`${F}/B · 2.md`]: note(`id: "2"\nName: B`),
  [`${F}/Sources/Deux · 3.md`]: note(`id: "3"\nName: Deux\nParents:\n  - "[[A · 1|A]]"\n  - "[[B · 2|B]]"`),
  [`${F}/Orpheline · M.md`]: note(`id: M\nName: Orpheline\nParents:\n  - "[[Inexistant]]"`),
  "tools/Outil.md": note(`Name: Outil`),
};

const open = () => openExplorer(SEED, {});
const topLevel = (view: any) =>
  [...view.contentEl.querySelectorAll(".flat-mind-tree > .tree-item > .tree-item-self")].map(
    (el: any) => el.dataset.folder !== undefined ? `dir:${el.dataset.folder}` : el.dataset.path,
  );

describe("TASK-23 dossiers physiques et notes parents", () => {
  it("un dossier et une note homonymes sont distincts : pictogramme, classes, dossiers d'abord", async () => {
    const { view, folderRow, rows } = await open();
    const folder = folderRow("Journal")!;
    const noteRow = rows(`${F}/Journal · A.md`)[0];
    expect(folder.classList.contains("nav-folder-title")).toBe(true);
    expect(folder.querySelector(".flat-mind-folder-icon")).toBeTruthy();
    expect(folder.getAttribute("aria-expanded")).toBe("false");
    expect(noteRow.classList.contains("nav-file-title")).toBe(true);
    expect(noteRow.querySelector(".flat-mind-folder-icon")).toBeNull();
    expect(noteRow.classList.contains("mod-collapsible")).toBe(true);
    // Une note sans enfant n'a pas de chevron visible.
    expect(rows(`${F}/A · 1.md`)[0].classList.contains("mod-collapsible")).toBe(true);
    expect(rows(`${F}/Orpheline · M.md`)[0].classList.contains("mod-collapsible")).toBe(false);
    const top = topLevel(view);
    expect(top.slice(0, 3)).toEqual(["dir:Journal", "dir:Notes", "dir:Sources"]);
    expect(top).toContain(`${F}/Journal · A.md`);
    expect(top.findIndex((t) => !t.startsWith("dir:"))).toBe(3);
  });

  it("le dossier se plie et se déplie sans rien ouvrir ; le titre de note ouvre, son chevron déplie", async () => {
    const { folderRow, rows, app, expand, branch } = await open();
    folderRow("Journal")!.click();
    expect(folderRow("Journal")!.getAttribute("aria-expanded")).toBe("true");
    expect(app.workspace.opened).toEqual([]);
    expect(rows(`${F}/Journal/2026-12-06 · J2.md`)).toHaveLength(1);
    folderRow("Journal")!.click();
    expect(rows(`${F}/Journal/2026-12-06 · J2.md`)).toHaveLength(0);

    expand(rows(`${F}/Journal · A.md`)[0]);
    expect(app.workspace.opened).toEqual([]);
    expect(branch(rows(`${F}/Journal/2026-12-05 · J1.md`)[0])).toBe(`${F}/Journal · A.md`);
    rows(`${F}/Journal · A.md`)[0].click();
    await settle();
    expect(app.workspace.opened).toEqual([`${F}/Journal · A.md`]);
  });

  it("notes sans parent regroupées par chemin ; épinglée à la racine ; homonymes identifiables", async () => {
    const { folderRow, rows, openFolders, view, expand } = await open();
    openFolders(`${F}/Journal/2026/Vieux · J3.md`);
    const old = rows(`${F}/Journal/2026/Vieux · J3.md`)[0];
    expect(old.closest(".flat-mind-folder")!.querySelector(":scope > .tree-item-self")!.getAttribute("data-folder")).toBe("Journal/2026");
    // J1 a un parent : il n'est pas dans le dossier, seulement sous la note Journal.
    expect(rows(`${F}/Journal/2026-12-05 · J1.md`)).toHaveLength(0);

    expect(topLevel(view)).toContain(`${F}/Sources/Épinglée · E.md`);
    folderRow("Sources")!.click();
    expect(rows(`${F}/Sources/Épinglée · E.md`)).toHaveLength(1);

    folderRow("Notes")!.click();
    const [b1, b2] = [rows(`${F}/Sources/Idée · B1.md`)[0], rows(`${F}/Notes/Idée · B2.md`)[0]];
    expect(b1.getAttribute("aria-label")).toBe("Idée — Sources/Idée · B1.md");
    expect(b2.getAttribute("aria-label")).toBe("Idée — Notes/Idée · B2.md");

    expand(rows(`${F}/Journal · A.md`)[0]);
    const doubles = [rows(`${F}/X/Doublon · C1.md`)[0], rows(`${F}/Y/Doublon · C2.md`)[0]];
    expect(doubles.map((r) => r.querySelector(".flat-mind-subtext")!.textContent!.trim())).toEqual(["X", "Y"]);
    expect(rows(`${F}/Journal/2026-12-05 · J1.md`)[0].querySelector(".flat-mind-subtext")).toBeNull();
  });

  it("deux parents conservés ; déposer sur une note ajoute un parent, sur un dossier ne change rien", async () => {
    const { rows, reveal, folderRow, app, file, drop, view } = await open();
    reveal(`${F}/Sources/Deux · 3.md`, `${F}/A · 1.md`);
    reveal(`${F}/Sources/Deux · 3.md`, `${F}/B · 2.md`);
    expect(rows(`${F}/Sources/Deux · 3.md`)).toHaveLength(2);
    // Une note avec parents n'est pas regroupée dans son dossier physique.
    folderRow("Sources")!.click();
    expect(rows(`${F}/Sources/Deux · 3.md`)).toHaveLength(2);

    let writes = 0;
    app.vault.on("modify", () => writes++);
    const source = rows(`${F}/Orpheline · M.md`)[0];
    await drop(source, folderRow("Notes")!);
    expect(writes).toBe(0);
    expect(app.metadataCache.getFileCache(file(`${F}/Orpheline · M.md`)).frontmatter.Parents).toEqual(["[[Inexistant]]"]);

    await drop(rows(`${F}/Orpheline · M.md`)[0], rows(`${F}/A · 1.md`)[0]);
    const parents = app.metadataCache.getFileCache(file(`${F}/Orpheline · M.md`)).frontmatter.Parents;
    expect(parents).toHaveLength(2);
    expect(parents[0]).toBe("[[Inexistant]]");
    expect(view.contentEl.querySelector('[data-folder="tools"]')).toBeNull();
  });

  it("révéler la note active déplie ses dossiers ; les avertissements sont accessibles", async () => {
    const { app, file, view, folderRow, rows } = await open();
    app.workspace.active = file(`${F}/Journal/2026/Vieux · J3.md`);
    view.revealActive();
    expect(folderRow("Journal")!.getAttribute("aria-expanded")).toBe("true");
    expect(folderRow("Journal/2026")!.getAttribute("aria-expanded")).toBe("true");
    const active = rows(`${F}/Journal/2026/Vieux · J3.md`)[0];
    expect(active.classList.contains("is-active")).toBe(true);
    expect(active.classList.contains("has-focus")).toBe(true);

    app.workspace.active = file(`${F}/Journal/2026-12-05 · J1.md`);
    view.revealActive();
    expect(rows(`${F}/Journal/2026-12-05 · J1.md`)[0].classList.contains("is-active")).toBe(true);

    const warning = rows(`${F}/Orpheline · M.md`)[0].querySelector(".flat-mind-badge.mod-warning")!;
    expect(warning.getAttribute("role")).toBe("img");
    expect(warning.getAttribute("aria-label")).toBe("Parent introuvable : [[Inexistant]]");
  });

  it("clavier : flèches pour parcourir et déplier, Entrée pour ouvrir", async () => {
    const { view, folderRow, rows, app } = await open();
    const tree = view.contentEl.querySelector<HTMLElement>(".flat-mind-tree")!;
    const key = (k: string) => tree.dispatchEvent(new KeyboardEvent("keydown", { key: k, cancelable: true }));
    key("ArrowDown");
    expect(folderRow("Journal")!.classList.contains("has-focus")).toBe(true);
    key("ArrowRight");
    expect(folderRow("Journal")!.getAttribute("aria-expanded")).toBe("true");
    key("ArrowLeft");
    expect(folderRow("Journal")!.getAttribute("aria-expanded")).toBe("false");
    for (let i = 0; i < 3; i++) key("ArrowDown");
    const focused = tree.querySelector<HTMLElement>(".has-focus")!;
    expect(focused.classList.contains("flat-mind-row")).toBe(true);
    key("Enter");
    await settle();
    expect(app.workspace.opened).toEqual([focused.dataset.path]);
    expect(rows(focused.dataset.path!)).toHaveLength(1);
  });
});
