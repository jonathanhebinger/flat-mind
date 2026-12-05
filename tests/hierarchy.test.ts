import { describe, expect, it } from "vitest";
import { buildHierarchy, checkAddParent, rawParents } from "../src/explorer/hierarchy";
import { ParentService } from "../src/explorer/parents";
import { NoteService } from "../src/core/notes";
import { App } from "obsidian";
import { hasRealVault, loadVault, REAL_VAULT } from "./vault-loader";

const note = (yaml: string, body = "") => `---\n${yaml.trim()}\n---\n${body}`;

/** Fixture qui reprend la structure du coffre existant. */
export const FIXTURE: Record<string, string> = {
  "Home.md": note(`Parent: "[[Home]]"\nNom: Home`),
  "System · 0.md": note(`Parent: "[[Home]]"\nid: "0"\nName: System\nParents: []\nChildren:\n  - "[[File · 0|File]]"\n  - "[[Type · 0|Type]]"\nHiddenInTree: true`),
  "Type · 0.md": note(`id: "0"\nName: Type\nParents:\n  - "[[System · 0|System]]"\nType: "[[Type · 0|Type]]"\nHiddenInTree: true`),
  "File · 0.md": note(`id: "0"\nName: File\nParents:\n  - "[[System · 0|System]]"\nType: "[[Type · 0|Type]]"\nExtends: "[[Type · 0|Type]]"\nHiddenInTree: true`),
  "Personnes · 4.md": note(`Parent: "[[Home]]"\nid: "4"\nName: 😎 Personnes\nParents:\n  - "[[Types · 9|Types]]"\nType: "[[Type · 0|Type]]"\nExtends: "[[File · 0|File]]"\nShowAtRoot: true\nChildren:\n  - "[[Mao · 56|Mao]]"`),
  "Types · 9.md": note(`id: "9"\nName: Types\nParents:\n  - "[[System · 0|System]]"\nHiddenInTree: true`),
  "Concepts · V.md": note(`id: V\nName: 📁 Concepts\nParents:\n  - "[[Types · 9|Types]]"\nShowAtRoot: true`),
  "Andrew Huberman · 4O.md": note(`Parent: "[[Home]]"\nNom: Andrew Huberman · 4O\nid: 4O\nName: Andrew Huberman\nParents:\n  - "[[Personnes · 4|😎 Personnes]]"\n  - "[[Concepts · V|📁 Concepts]]"\nType: "[[Personnes · 4|😎 Personnes]]"\nChildren: []\nDerivedRelations:\n  - personnes_oeuvres`),
  "Mao · 56.md": note(`id: "56"\nName: Mao\nParents:\n  - "[[Personnes · 4|😎 Personnes]]"\n  - "[[My Life · 1R|My Life]]"\nChildren:\n  - "[[Andrew Huberman · 4O]]"`),
  "Divers.md": note(`Parent: "[[Home]]"\nNom: Divers`),
  "Vide · 7.md": note(`id: "7"\nName: Vide\nParent: "[[Home]]"\nParents: []`),
  "Cycle A · 1.md": note(`id: "1"\nName: Cycle A\nParents:\n  - "[[Cycle B · 2]]"`),
  "Cycle B · 2.md": note(`id: "2"\nName: Cycle B\nParents:\n  - "[[Cycle A · 1]]"`),
  "Sans frontmatter.md": "Juste du texte.",
};

export function seededApp(seed: Record<string, string>) {
  const app = new App() as any;
  for (const [p, c] of Object.entries(seed)) app.vault.seed(p, c);
  app.metadataCache.recomputeLinks();
  const notes = new NoteService(app);
  return { app, notes, parents: new ParentService(app, notes) };
}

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

export { checkAddParent, buildHierarchy };
