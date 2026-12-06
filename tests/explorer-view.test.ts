// @vitest-environment jsdom
import { beforeAll, describe, expect, it } from "vitest";
import { installDomHelpers } from "./dom";
import { openExplorer } from "./explorer-helpers";
import { FIXTURE } from "./fixtures";
import { settle } from "./helpers";
import { hasRealVault, loadVault, REAL_VAULT } from "./vault-loader";

beforeAll(() => installDomHelpers());

describe("TASK-3 explorateur multi-parent", () => {
  it("une note à deux parents figure dans les deux branches et chaque occurrence ouvre le même fichier", async () => {
    const { rows, reveal, branch, app } = await openExplorer(FIXTURE);
    // Personnes et Concepts sont à la racine (ShowAtRoot, et leur parent Types est masqué).
    reveal("Andrew Huberman · 4O.md", "Personnes · 4.md");
    reveal("Andrew Huberman · 4O.md", "Concepts · V.md");
    const occurrences = rows("Andrew Huberman · 4O.md");
    expect(occurrences).toHaveLength(2);
    expect(new Set(occurrences.map(branch))).toEqual(new Set(["Personnes · 4.md", "Concepts · V.md"]));
    occurrences.forEach((r) => r.click());
    await settle();
    expect(app.workspace.opened).toEqual(["Andrew Huberman · 4O.md", "Andrew Huberman · 4O.md"]);
    expect(occurrences[0].textContent).toContain("×2");
  });

  it("les notes sans parent ou sans type restent accessibles à la racine", async () => {
    const { rows } = await openExplorer(FIXTURE);
    for (const p of ["Sans frontmatter.md", "Vide · 7.md", "Divers.md", "Home.md"]) {
      expect(rows(p), p).toHaveLength(1);
    }
    // ShowAtRoot : Personnes est à la racine. System et Types sont masqués (HiddenInTree).
    expect(rows("Personnes · 4.md")).toHaveLength(1);
    expect(rows("System · 0.md")).toHaveLength(0);
    expect(rows("Types · 9.md")).toHaveLength(0);
  });

  it("un cycle ne boucle pas : la note répétée est marquée et ne se déplie pas", async () => {
    const { rows, expand } = await openExplorer(FIXTURE);
    expect(rows("Cycle A · 1.md")).toHaveLength(1);
    expand(rows("Cycle A · 1.md")[0]);
    expand(rows("Cycle B · 2.md")[0]);
    const repeated = rows("Cycle A · 1.md");
    expect(repeated).toHaveLength(2);
    expect(repeated[1].classList.contains("is-cycle")).toBe(true);
    expect(repeated[1].querySelector(".flat-mind-toggle")!.classList.contains("is-leaf")).toBe(true);
  });

  it("l'arbre se met à jour après un changement de Parents, branches dépliées conservées", async () => {
    const { rows, expand, reveal, branch, app, file } = await openExplorer(FIXTURE);
    const mao = reveal("Mao · 56.md");
    expect(mao.querySelector(".flat-mind-toggle")!.classList.contains("is-leaf")).toBe(true);
    expect(rows("Divers.md")).toHaveLength(1);
    await app.fileManager.processFrontMatter(file("Divers.md"), (fm: any) => {
      fm.Parents = ["[[Mao · 56|Mao]]"];
    });
    await settle();
    expect(rows("Mao · 56.md")).toHaveLength(1);
    expand(rows("Mao · 56.md")[0]);
    expect(rows("Divers.md")).toHaveLength(1);
    expect(branch(rows("Divers.md")[0])).toBe("Mao · 56.md");
  });

  it.skipIf(!hasRealVault)("coffre réel : une note à plusieurs parents s'ouvre depuis chaque branche", async () => {
    const { rows, reveal, module, app } = await openExplorer(loadVault(REAL_VAULT));
    const h = module.hierarchy;
    const multi = [...h.parents.entries()].find(([, ps]) => ps.length >= 2);
    expect(multi).toBeTruthy();
    const [path, parents] = multi!;
    for (const parent of parents) reveal(path, parent);
    const found = rows(path);
    expect(found.length).toBe(parents.length);
    found.forEach((r) => r.click());
    await settle();
    expect(new Set(app.workspace.opened)).toEqual(new Set([path]));
  });
});
