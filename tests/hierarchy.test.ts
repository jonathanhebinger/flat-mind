import { describe, expect, it } from "vitest";
import { rawParents } from "../src/explorer/hierarchy";
import { hasRealVault, loadVault, REAL_VAULT } from "./vault-loader";
import { FIXTURE, seededApp } from "./fixtures";

describe("TASK-2 lecture de Parents", () => {
  it("Parents fait foi ; Parent seul reste lisible ; Parents vide reste vide", () => {
    expect(rawParents({ Parent: "[[Home]]", Parents: ["[[A]]"] }).values).toEqual(["[[A]]"]);
    expect(rawParents({ Parent: "[[Home]]" })).toEqual({ source: "Parent", values: ["[[Home]]"] });
    expect(rawParents({ Parent: "[[Home]]", Parents: [] })).toEqual({ source: "Parents", values: [] });
    expect(rawParents({ Parent: "[[Home]]", Parents: null })).toEqual({ source: "Parents", values: [] });
    expect(rawParents({ Children: ["[[X]]"], DerivedRelations: ["k"] }).values).toEqual([]);
  });

  it("rattache une note à chacun de ses parents, liens avec alias compris", () => {
    const { parents } = seededApp(FIXTURE);
    const h = parents.build();
    expect(h.parentsOf("Andrew Huberman · 4O.md")).toEqual(["Personnes · 4.md", "Concepts · V.md"]);
    expect(h.childrenOf("Personnes · 4.md")).toContain("Andrew Huberman · 4O.md");
    expect(h.childrenOf("Concepts · V.md")).toContain("Andrew Huberman · 4O.md");
  });

  it("Parent seul est lu, Parents vide n'hérite pas de Parent", () => {
    const { parents } = seededApp(FIXTURE);
    const h = parents.build();
    expect(h.parentsOf("Divers.md")).toEqual(["Home.md"]);
    expect(h.parentsOf("Vide · 7.md")).toEqual([]);
    expect(h.parentsOf("System · 0.md")).toEqual([]);
  });

  it("cible absente consignée sans interrompre ; Children n'ajoute aucune parenté", () => {
    const { parents } = seededApp(FIXTURE);
    const h = parents.build();
    expect(h.parentsOf("Mao · 56.md")).toEqual(["Personnes · 4.md"]);
    expect(h.missing.get("Mao · 56.md")).toEqual(["[[My Life · 1R|My Life]]"]);
    // Mao liste Huberman dans Children : ce n'est pas un parent de Huberman.
    expect(h.parentsOf("Andrew Huberman · 4O.md")).not.toContain("Mao · 56.md");
    expect(h.childrenOf("System · 0.md").sort()).toEqual(["File · 0.md", "Type · 0.md", "Types · 9.md"]);
  });

  it("deux notes système id 0 restent distinctes par leur fichier ; le chargement n'écrit rien", () => {
    const { app, parents, notes } = seededApp(FIXTURE);
    let writes = 0;
    app.vault.on("modify", () => writes++);
    const h = parents.build();
    expect(h.parentsOf("Type · 0.md")).toEqual(["System · 0.md"]);
    expect(h.parentsOf("File · 0.md")).toEqual(["System · 0.md"]);
    expect(notes.noteId(app.vault.getAbstractFileByPath("Type · 0.md"))).toBe("0");
    expect(notes.noteId(app.vault.getAbstractFileByPath("File · 0.md"))).toBe("0");
    expect(notes.resolve("[[Type · 0|Type]]", "x.md")?.path).toBe("Type · 0.md");
    expect(notes.resolve("[[File · 0|File]]", "x.md")?.path).toBe("File · 0.md");
    expect(writes).toBe(0);
  });

  it("une note auto-référencée (Home → Home) est une racine", () => {
    const { parents } = seededApp(FIXTURE);
    const h = parents.build();
    expect(h.parentsOf("Home.md")).toEqual([]);
    expect(h.roots).toContain("Home.md");
  });

  it("résout un texte brut par Name ou alias", () => {
    const { notes } = seededApp(FIXTURE);
    expect(notes.resolve("Mao", "x.md")?.path).toBe("Mao · 56.md");
    expect(notes.resolve("[[Inexistant]]", "x.md")).toBeNull();
  });

  it.skipIf(!hasRealVault)("lit le coffre réel sans erreur ni écriture", () => {
    const { app, parents } = seededApp(loadVault(REAL_VAULT));
    let writes = 0;
    app.vault.on("modify", () => writes++);
    const h = parents.build({ respectHiddenInTree: true, respectShowAtRoot: true });
    expect(h.paths.length).toBeGreaterThan(50);
    expect(h.roots.length).toBeGreaterThan(0);
    // Les notes à plusieurs parents du coffre sont rattachées à chacun.
    for (const [path, ps] of h.parents) for (const p of ps) expect(h.childrenOf(p)).toContain(path);
    expect(writes).toBe(0);
  });
});

