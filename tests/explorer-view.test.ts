// @vitest-environment jsdom
import { beforeAll, describe, expect, it } from "vitest";
import { ExplorerView } from "../src/explorer/view";
import { installDomHelpers } from "./dom";
import { settle, startPlugin } from "./helpers";
import { FIXTURE } from "./fixtures";
import { hasRealVault, loadVault, REAL_VAULT } from "./vault-loader";

beforeAll(() => installDomHelpers());

async function openExplorer(seed: Record<string, string>) {
  const ctx = await startPlugin(seed);
  const module = ctx.plugin.module("explorer")!;
  const view = new ExplorerView({ app: ctx.app } as any, module);
  ctx.app.workspace.getLeavesOfType = () => [{ view }];
  view.load();
  await view.onOpen();
  const rows = (path?: string) =>
    [...view.contentEl.querySelectorAll<HTMLElement>(".flat-mind-row")].filter((r) => !path || r.dataset.path === path);
  const expand = (row: HTMLElement) => row.querySelector<HTMLElement>(".flat-mind-toggle")!.click();
  return { ...ctx, module, view, rows, expand };
}

describe("TASK-3 explorateur multi-parent", () => {
  it("une note à deux parents figure dans les deux branches et chaque occurrence ouvre le même fichier", async () => {
    const { rows, expand, app } = await openExplorer(FIXTURE);
    expand(rows("Personnes · 4.md")[0]);
    expand(rows("Concepts · V.md")[0]);
    const occurrences = rows("Andrew Huberman · 4O.md");
    expect(occurrences).toHaveLength(2);
    // Branches différentes : leur ancêtre dans le DOM n'est pas le même.
    const branch = (r: HTMLElement) => r.closest(".tree-item-children")!.parentElement!.querySelector(".flat-mind-row")!.getAttribute("data-path");
    expect(new Set(occurrences.map(branch))).toEqual(new Set(["Personnes · 4.md", "Concepts · V.md"]));
    occurrences.forEach((r) => r.click());
    await settle();
    expect(app.workspace.opened).toEqual(["Andrew Huberman · 4O.md", "Andrew Huberman · 4O.md"]);
    expect(occurrences[0].textContent).toContain("×2");
  });

  it("les notes sans parent ou sans type restent accessibles", async () => {
    const { rows, expand } = await openExplorer(FIXTURE);
    expect(rows("Sans frontmatter.md")).toHaveLength(1);
    expect(rows("Vide · 7.md")).toHaveLength(1);
    expand(rows("Home.md")[0]);
    expect(rows("Divers.md")).toHaveLength(1);
    // Notes système masquées (HiddenInTree) ; Personnes est à la racine (ShowAtRoot).
    expect(rows("System · 0.md")).toHaveLength(0);
    expect(rows("Personnes · 4.md")).toHaveLength(1);
  });

  it("un cycle ne boucle pas : la note répétée est marquée et ne se déplie pas", async () => {
    const { rows, expand } = await openExplorer(FIXTURE);
    // Aucun des deux n'a de racine : le premier par ordre alphabétique devient racine.
    expect(rows("Cycle A · 1.md")).toHaveLength(1);
    expand(rows("Cycle A · 1.md")[0]);
    expand(rows("Cycle B · 2.md")[0]);
    const repeated = rows("Cycle A · 1.md");
    expect(repeated).toHaveLength(2);
    expect(repeated[1].classList.contains("is-cycle")).toBe(true);
    expect(repeated[1].querySelector(".flat-mind-toggle")!.classList.contains("is-leaf")).toBe(true);
  });

  it("l'arbre se met à jour après un changement de Parents, branches dépliées conservées", async () => {
    const { rows, expand, app, file } = await openExplorer(FIXTURE);
    expand(rows("Personnes · 4.md")[0]);
    expect(rows("Mao · 56.md")).toHaveLength(1);
    expect(rows("Mao · 56.md")[0].querySelector(".flat-mind-toggle")!.classList.contains("is-leaf")).toBe(true);
    await app.fileManager.processFrontMatter(file("Divers.md"), (fm: any) => {
      fm.Parents = ["[[Mao · 56|Mao]]"];
    });
    await settle();
    // Branche Personnes toujours dépliée, Mao a maintenant un enfant.
    expect(rows("Mao · 56.md")).toHaveLength(1);
    expand(rows("Mao · 56.md")[0]);
    expect(rows("Divers.md")).toHaveLength(1);
    expect(rows("Divers.md")[0].closest(".tree-item-children")!.parentElement!.querySelector(".flat-mind-row")!.getAttribute("data-path")).toBe("Mao · 56.md");
  });

  it.skipIf(!hasRealVault)("affiche le coffre réel ; une note à plusieurs parents s'ouvre depuis chaque branche", async () => {
    const { rows, expand, module, app } = await openExplorer(loadVault(REAL_VAULT));
    const h = module.hierarchy;
    expect(rows().length).toBeGreaterThan(5);
    const multi = [...h.parents.entries()].find(([p, ps]) => ps.filter((x) => !h.hidden.has(x)).length >= 2 && !h.hidden.has(p));
    if (!multi) return; // le coffre n'en contient pas encore
    const [path, parents] = multi;
    for (const parent of parents.filter((x) => !h.hidden.has(x))) {
      // Révéler la branche : déplier la chaîne depuis une racine.
      const chain = [parent];
      while (!h.roots.includes(chain[0])) chain.unshift(h.parentsOf(chain[0]).find((x) => !h.hidden.has(x))!);
      for (const p of chain) {
        const row = rows(p).find((r) => r.closest(".flat-mind-node")!.classList.contains("is-collapsed"));
        if (row) expand(row);
      }
    }
    const found = rows(path);
    expect(found.length).toBeGreaterThanOrEqual(2);
    found.forEach((r) => r.click());
    await settle();
    expect(new Set(app.workspace.opened)).toEqual(new Set([path]));
  });
});
