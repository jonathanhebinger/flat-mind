import { describe, expect, it } from "vitest";
import { rawParents } from "../src/explorer/hierarchy";
import { FIXTURE, seededApp } from "./fixtures";
import { hasRealVault, loadVault, REAL_VAULT } from "./vault-loader";

describe("TASK-2 lecture de Parents", () => {
  it("Parents est la seule source ; absent ou vide = sans parent", () => {
    expect(rawParents({ Parents: ["[[A]]", "[[B|b]]"] })).toEqual(["[[A]]", "[[B|b]]"]);
    expect(rawParents({ Parents: "[[A]]" })).toEqual(["[[A]]"]);
    expect(rawParents({ Parents: [] })).toEqual([]);
    expect(rawParents({ Parents: null })).toEqual([]);
    expect(rawParents({})).toEqual([]);
    expect(rawParents(undefined)).toEqual([]);
    expect(rawParents({ Parent: "[[Home]]", Children: ["[[X]]"], DerivedRelations: ["k"] })).toEqual([]);
  });

  it("rattache une note à chacun de ses parents, liens avec alias compris", () => {
    const h = seededApp(FIXTURE).parents.build();
    expect(h.parentsOf("Andrew Huberman · 4O.md")).toEqual(["Personnes · 4.md", "Concepts · V.md"]);
    expect(h.childrenOf("Personnes · 4.md")).toContain("Andrew Huberman · 4O.md");
    expect(h.childrenOf("Concepts · V.md")).toContain("Andrew Huberman · 4O.md");
  });

  it("le champ Parent n'est pas lu : une note qui n'a que Parent est sans parent", () => {
    const h = seededApp(FIXTURE).parents.build();
    expect(h.parentsOf("Divers.md")).toEqual([]);
    expect(h.roots).toContain("Divers.md");
    expect(h.parentsOf("Vide · 7.md")).toEqual([]);
    expect(h.childrenOf("Home.md")).toEqual([]);
  });

  it("cible absente consignée sans interrompre ; Children n'ajoute aucune parenté", () => {
    const h = seededApp(FIXTURE).parents.build();
    expect(h.parentsOf("Mao · 56.md")).toEqual(["Personnes · 4.md"]);
    expect(h.missing.get("Mao · 56.md")).toEqual(["[[My Life · 1R|My Life]]"]);
    expect(h.parentsOf("Andrew Huberman · 4O.md")).not.toContain("Mao · 56.md");
    // System liste File et Type dans Children ; seuls leurs propres Parents comptent.
    expect(h.childrenOf("System · 0.md").sort()).toEqual(["File · 0.md", "Type · 0.md", "Types · 9.md"]);
  });

  it("l'index distingue les fichiers par leurs liens résolus (id 0 partagé) ; le chargement n'écrit rien", () => {
    const { app, parents, notes } = seededApp(FIXTURE);
    let writes = 0;
    app.vault.on("modify", () => writes++);
    const h = parents.build();
    expect(h.parentsOf("Type · 0.md")).toEqual(["System · 0.md"]);
    expect(h.parentsOf("File · 0.md")).toEqual(["System · 0.md"]);
    expect(notes.resolve("[[Type · 0|Type]]", "x.md")?.path).toBe("Type · 0.md");
    expect(notes.resolve("[[File · 0|File]]", "x.md")?.path).toBe("File · 0.md");
    expect(writes).toBe(0);
  });

  it("une auto-référence est ignorée ; un texte brut ne se résout que comme chemin de lien", () => {
    const { notes, parents } = seededApp({ ...FIXTURE, "Self · 8.md": `---\nParents:\n  - "[[Self · 8]]"\n---\n` });
    expect(parents.build().parentsOf("Self · 8.md")).toEqual([]);
    expect(notes.resolve("Mao · 56", "x.md")?.path).toBe("Mao · 56.md");
    expect(notes.resolve("Mao", "x.md")).toBeNull();
    expect(notes.resolve("[[Inexistant]]", "x.md")).toBeNull();
  });

  it("ShowAtRoot affiche aussi la note à la racine sans retirer ses parents", () => {
    const h = seededApp(FIXTURE).parents.build();
    expect(h.roots).toContain("Personnes · 4.md");
    expect(h.roots).toContain("Concepts · V.md");
    expect(h.parentsOf("Personnes · 4.md")).toEqual(["Types · 9.md"]);
    expect(h.childrenOf("Types · 9.md")).toContain("Personnes · 4.md");
    // Seule la valeur booléenne true compte.
    const other = seededApp({ "X · 1.md": `---
Parents:
  - "[[Y · 2]]"
ShowAtRoot: "oui"
---
`, "Y · 2.md": "" }).parents.build();
    expect(other.roots).toEqual(["Y · 2.md"]);
  });

  it.skipIf(!hasRealVault)("lit le coffre réel sans erreur ni écriture", () => {
    const { app, parents } = seededApp(loadVault(REAL_VAULT));
    let writes = 0;
    app.vault.on("modify", () => writes++);
    const h = parents.build();
    expect(h.paths.length).toBeGreaterThan(50);
    expect(h.roots.length).toBeGreaterThan(0);
    for (const [path, ps] of h.parents) for (const p of ps) expect(h.childrenOf(p)).toContain(path);
    expect(writes).toBe(0);
  });
});
