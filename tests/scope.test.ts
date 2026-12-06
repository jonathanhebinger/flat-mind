// @vitest-environment jsdom
import { beforeAll, describe, expect, it } from "vitest";
import { periodOf } from "../src/journal/period";
import { DEFAULT_SETTINGS } from "../src/settings";
import { installDomHelpers } from "./dom";
import { openExplorer } from "./explorer-helpers";
import { note } from "./fixtures";
import { settle, startPlugin } from "./helpers";
import { hasRealVault, loadVault, REAL_VAULT } from "./vault-loader";

beforeAll(() => installDomHelpers());

const ROOT = "Flat Mind";
const ALL_ON = {
  modules: { explorer: true, identity: true, types: true, presentation: true, timestamps: true, journal: true },
};

/** Coffre après déplacement manuel : fiches sous Flat Mind/, fichiers techniques laissés hors du dossier. */
const MOVED: Record<string, string> = {
  "Flat Mind/A · 1.md": note(`id: "1"\nName: A`),
  "Flat Mind/B · 2.md": note(`id: "2"\nName: B`),
  "Flat Mind/Deux · 3.md": note(`id: "3"\nName: Deux\nParents:\n  - "[[A · 1|A]]"\n  - "[[B · 2|B]]"`),
  "Flat Mind/Externe · 4.md": note(`id: "4"\nName: Externe\nParents:\n  - "[[AGENTS]]"`),
  "AGENTS.md": note(`Name: Agents\nParents:\n  - "[[A · 1|A]]"\nHiddenInTree: true`),
  "copilot/skills/SKILL.md": note(`Name: Skill`),
};

describe("TASK-22 périmètre limité au dossier Flat Mind", () => {
  it("dossier « Flat Mind » par défaut ; seules ses notes sont indexées, filtrées avant toute lecture du cache", async () => {
    expect(DEFAULT_SETTINGS.rootFolder).toBe(ROOT);
    const { plugin, app } = await startPlugin(MOVED, {});
    expect(plugin.notes.root()).toBe(ROOT);
    const read: string[] = [];
    const original = app.metadataCache.getFileCache.bind(app.metadataCache);
    app.metadataCache.getFileCache = (f: any) => {
      read.push(f.path);
      return original(f);
    };
    const h = plugin.module("explorer")!.parents.build();
    expect(h.paths.sort()).toEqual(Object.keys(MOVED).filter((p) => p.startsWith(ROOT + "/")).sort());
    expect(read.filter((p) => !p.startsWith(ROOT + "/"))).toEqual([]);
    // Un lien vers un fichier hors du dossier n'est pas résolu : il est signalé comme parent introuvable.
    expect(h.parentsOf("Flat Mind/Externe · 4.md")).toEqual([]);
    expect(h.missing.get("Flat Mind/Externe · 4.md")).toEqual(["[[AGENTS]]"]);
    // Le fichier technique reste un fichier normal du coffre.
    expect(app.vault.getAbstractFileByPath("AGENTS.md")).toBeTruthy();
  });

  it("explorateur : la fiche à deux parents reste accessible par ses deux branches, rien hors du dossier", async () => {
    const { rows, reveal, view, module } = await openExplorer(MOVED, {});
    reveal("Flat Mind/Deux · 3.md", "Flat Mind/A · 1.md");
    reveal("Flat Mind/Deux · 3.md", "Flat Mind/B · 2.md");
    expect(rows("Flat Mind/Deux · 3.md")).toHaveLength(2);
    expect(rows("AGENTS.md")).toHaveLength(0);
    // TASK-24 : l'affichage temporaire des notes masquées reste limité au périmètre.
    module.setShowHidden(true);
    reveal("Flat Mind/Deux · 3.md", "Flat Mind/A · 1.md");
    expect(rows("AGENTS.md")).toHaveLength(0);
    expect(view.contentEl.querySelector('[data-path^="copilot"]')).toBeNull();
  });

  it("dossier absent : l'explorateur l'indique et ne lit rien ailleurs", async () => {
    const { view } = await openExplorer({ "Note.md": note(`Name: Note`) }, {});
    expect(view.contentEl.textContent).toContain("Aucune note dans « Flat Mind »");
  });

  it("créations de fiche, de type et de note de journal dans le dossier Flat Mind", async () => {
    const { plugin } = await startPlugin(MOVED, ALL_ON);
    const types = plugin.module("types")!;
    const fiche = await types.creator.create({ name: "Nouvelle", type: null, parents: [], folder: "", stampCreation: false });
    expect(fiche.path).toBe("Flat Mind/Nouvelle · 5.md");
    const type = await types.createType("Livre", null);
    expect(type!.path.startsWith("Flat Mind/")).toBe(true);
    const day = await plugin.module("journal")!.findOrCreate(periodOf("day", { year: 2026, month: 12, day: 6 }));
    expect(day.path.startsWith("Flat Mind/☀️ Journal/")).toBe(true);
    expect(day.path.slice("Flat Mind/☀️ Journal/".length)).toMatch(/^[^/]+\.md$/);
  });

  it("les opérations automatiques ignorent les fichiers hors du dossier", async () => {
    const { app, plugin, file } = await startPlugin(MOVED, ALL_ON);
    await app.fileManager.processFrontMatter(file("AGENTS.md"), (fm: any) => {
      fm.Name = "Agents renommés";
    });
    await settle();
    await new Promise((r) => setTimeout(r, 4200));
    await settle();
    expect(app.vault.getAbstractFileByPath("AGENTS.md")).toBeTruthy();
    const fm = app.metadataCache.getFileCache(file("AGENTS.md")).frontmatter;
    expect(fm["Modifié le"]).toBeUndefined();
    expect(fm.id).toBeUndefined();
    expect(plugin.isTemplate("Flat Mind/Système/Templates/Jour.md")).toBe(true);
    expect(plugin.isTemplate("Système/Templates/Jour.md")).toBe(false);
  }, 10000);

  it.skipIf(!hasRealVault)("copie du coffre réel déplacée à la main : deux branches, fichiers techniques exclus", async () => {
    const technical = /^(AGENTS|CLAUDE|SKILL|CALLOUTS|EMBEDS|EXAMPLES|FUNCTIONS_REFERENCE|PROPERTIES|research-memo)\.md$|^copilot\//;
    const vault = loadVault(REAL_VAULT);
    const moved: Record<string, string> = {};
    for (const [path, content] of Object.entries(vault)) moved[technical.test(path) ? path : `${ROOT}/${path}`] = content;
    const { rows, reveal, module } = await openExplorer(moved, {});
    const h = module.hierarchy;
    expect(h.paths.every((p) => p.startsWith(ROOT + "/"))).toBe(true);
    const path = "Flat Mind/Cosmologie des Trous Noirs · 5I.md";
    const parents = h.treeParentsOf(path);
    expect(parents.length).toBeGreaterThanOrEqual(2);
    for (const parent of parents) reveal(path, parent);
    expect(rows(path)).toHaveLength(parents.length);
    for (const tech of Object.keys(moved).filter((p) => technical.test(p))) expect(rows(tech)).toHaveLength(0);
  });
});
