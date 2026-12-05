import { App } from "obsidian";
import { NoteService } from "../src/core/notes";
import { ParentService } from "../src/explorer/parents";

export const note = (yaml: string, body = "") => `---\n${yaml.trim()}\n---\n${body}`;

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

