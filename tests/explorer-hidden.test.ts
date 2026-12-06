// @vitest-environment jsdom
import { Menu } from "obsidian";
import { beforeAll, describe, expect, it } from "vitest";
import { installDomHelpers } from "./dom";
import { openExplorer } from "./explorer-helpers";
import { FIXTURE, note, seededApp } from "./fixtures";
import { settle } from "./helpers";

beforeAll(() => installDomHelpers());

/** A et B visibles ; H masquée sous A et B ; P masqué, parent de C (aussi sous A) et de D (seul parent). */
const HIDDEN: Record<string, string> = {
  "A · 1.md": note(`id: "1"\nName: A`),
  "B · 2.md": note(`id: "2"\nName: B`),
  "H · 3.md": note(`id: "3"\nName: H\nHiddenInTree: true\nParents:\n  - "[[A · 1|A]]"\n  - "[[B · 2|B]]"`),
  "P · 4.md": note(`id: "4"\nName: P\nHiddenInTree: true`),
  "C · 5.md": note(`id: "5"\nName: C\nParents:\n  - "[[P · 4|P]]"\n  - "[[A · 1|A]]"`),
  "D · 6.md": note(`id: "6"\nName: D\nParents:\n  - "[[P · 4|P]]"`),
  "S · 7.md": note(`id: "7"\nName: S\nHiddenInTree: true\nShowAtRoot: true\nParents:\n  - "[[B · 2|B]]"`),
};

describe("TASK-24 HiddenInTree", () => {
  it("une note masquée disparaît de toutes ses occurrences ; ses liens Parents restent lus", () => {
    const h = seededApp(HIDDEN).parents.build();
    expect(h.treeChildrenOf("A · 1.md")).not.toContain("H · 3.md");
    expect(h.treeChildrenOf("B · 2.md")).not.toContain("H · 3.md");
    expect(h.roots).not.toContain("H · 3.md");
    expect(h.parentsOf("H · 3.md")).toEqual(["A · 1.md", "B · 2.md"]);
  });

  it("parent masqué : l'enfant reste sous ses autres parents visibles, sinon à la racine", () => {
    const h = seededApp(HIDDEN).parents.build();
    expect(h.treeParentsOf("C · 5.md")).toEqual(["A · 1.md"]);
    expect(h.roots).not.toContain("C · 5.md");
    expect(h.treeParentsOf("D · 6.md")).toEqual([]);
    expect(h.roots).toContain("D · 6.md");
    expect(h.parentsOf("D · 6.md")).toEqual(["P · 4.md"]);
  });

  it("le masquage prime sur ShowAtRoot (cas de System)", () => {
    const h = seededApp(HIDDEN).parents.build();
    expect(h.roots).not.toContain("S · 7.md");
    expect(h.pinned.has("S · 7.md")).toBe(false);
    const real = seededApp({ ...FIXTURE, "System · 0.md": note(`id: "0"\nName: System\nHiddenInTree: true\nShowAtRoot: true`) });
    expect(real.parents.build().roots).not.toContain("System · 0.md");
  });

  it("l'affichage temporaire fait réapparaître les notes masquées à leurs places", () => {
    const h = seededApp(HIDDEN).parents.build({ showHidden: true });
    expect(h.treeChildrenOf("A · 1.md")).toContain("H · 3.md");
    expect(h.treeChildrenOf("B · 2.md")).toContain("H · 3.md");
    expect(h.roots).toContain("P · 4.md");
    expect(h.roots).toContain("S · 7.md");
    expect(h.roots).not.toContain("D · 6.md");
  });

  it("vue : le bouton affiche temporairement les notes masquées, sans rien écrire", async () => {
    const { rows, view, module, app } = await openExplorer(HIDDEN);
    let writes = 0;
    app.vault.on("modify", () => writes++);
    expect(rows("P · 4.md")).toHaveLength(0);
    const button = view.contentEl.querySelector<HTMLElement>(".flat-mind-show-hidden")!;
    button.click();
    expect(module.showHidden).toBe(true);
    expect(button.getAttribute("aria-pressed")).toBe("true");
    expect(rows("P · 4.md")).toHaveLength(1);
    expect(rows("P · 4.md")[0].classList.contains("is-hidden")).toBe(true);
    button.click();
    expect(rows("P · 4.md")).toHaveLength(0);
    await settle();
    expect(writes).toBe(0);
  });

  it("vue : le menu contextuel masque puis réaffiche la note via le frontmatter", async () => {
    const { rows, view, app, file, expand } = await openExplorer(HIDDEN);
    const menuAction = (row: HTMLElement, title: RegExp) => {
      row.dispatchEvent(new MouseEvent("contextmenu"));
      const item = Menu.last!.items.find((i) => title.test(i.title));
      expect(item, String(title)).toBeTruthy();
      return item!.handler!();
    };
    await menuAction(rows("D · 6.md")[0], /^Masquer/);
    await settle();
    expect(app.metadataCache.getFileCache(file("D · 6.md")).frontmatter.HiddenInTree).toBe(true);
    expect(rows("D · 6.md")).toHaveLength(0);

    view.contentEl.querySelector<HTMLElement>(".flat-mind-show-hidden")!.click();
    // Affichage temporaire : D réapparaît sous P, masqué lui aussi.
    expand(rows("P · 4.md")[0]);
    expect(rows("D · 6.md")[0].classList.contains("is-hidden")).toBe(true);
    await menuAction(rows("D · 6.md")[0], /^Réafficher/);
    await settle();
    const fm = app.metadataCache.getFileCache(file("D · 6.md")).frontmatter;
    expect("HiddenInTree" in fm).toBe(false);
    expect(fm.Parents).toEqual(["[[P · 4|P]]"]);
  });
});
