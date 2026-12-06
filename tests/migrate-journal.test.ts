import { describe, expect, it } from "vitest";
import { parse } from "yaml";
// @ts-expect-error script Node sans déclarations de types
import { planJournal } from "../scripts/migrate-journal.mjs";
import { periodOf } from "../src/journal/period";
import { note } from "./fixtures";
import { settle, startPlugin } from "./helpers";
import { hasRealVault, loadVault, REAL_VAULT } from "./vault-loader";

const J = "☀️ Journal";
/** Ancienne convention année/année-mois/date.md, à côté de notes déjà au nouveau format. */
const LEGACY: Record<string, string> = {
  [`${J}/2026/2026-03/2026-03-13 · D.md`]: note(`id: D\nName: 2026-03-13\nParents:\n  - "[[Journal · A|☀️ Journal]]"\nhumeur: calme`, "Priorités du jour. Voir [[Projet · P]].\n"),
  [`${J}/2026/2026-03/2026-03-14.md`]: "Sans frontmatter, juste le texte du jour.\n",
  [`${J}/2026/2026-04/2026-04-01 · E.md`]: note(`id: E\nName: 2026-04-01`),
  [`${J}/2026-04-01 · F.md`]: note(`id: F\nName: 2026-04-01\nPériode: Jour\nDébut: 2026-04-01\nFin: 2026-04-01`),
  [`${J}/2026/Notes en vrac.md`]: note(`Name: Notes en vrac`),
  "Journal · A.md": note(`id: A\nName: ☀️ Journal`),
  "Projet · P.md": note(`id: P\nName: Projet`, "Lien retour : [[2026-03-13 · D]].\n"),
};

const fmOf = (text: string) => parse(/^---\n([\s\S]*?)\n---/.exec(text)![1]);
const bodyOf = (text: string) => text.replace(/^---\n[\s\S]*?\n---\n/, "");

function apply(files: Record<string, string>) {
  const plan = planJournal(files, J);
  const next = { ...files };
  for (const m of plan.moves) {
    delete next[m.from];
    next[m.to] = m.text;
  }
  return { plan, next };
}

describe("TASK-14 reprise des notes du journal rangées par année et mois", () => {
  it("détecte les anciennes notes de jour, ajoute la période, les ramène à plat sans toucher au reste", () => {
    const { plan } = apply(LEGACY);
    expect(plan.moves.map((m: any) => [m.from, m.to, m.day])).toEqual([
      [`${J}/2026/2026-03/2026-03-13 · D.md`, `${J}/2026-03-13 · D.md`, "2026-03-13"],
      [`${J}/2026/2026-03/2026-03-14.md`, `${J}/2026-03-14.md`, "2026-03-14"],
    ]);
    const moved = plan.moves[0].text;
    const before = fmOf(LEGACY[`${J}/2026/2026-03/2026-03-13 · D.md`]);
    expect(fmOf(moved)).toEqual({ ...before, Période: "Jour", Début: "2026-03-13", Fin: "2026-03-13" });
    expect(bodyOf(moved)).toBe("Priorités du jour. Voir [[Projet · P]].\n");
    // Note sans frontmatter : le texte est conservé tel quel sous le frontmatter créé.
    expect(plan.moves[1].text).toBe("---\nPériode: Jour\nDébut: 2026-03-14\nFin: 2026-03-14\n---\nSans frontmatter, juste le texte du jour.\n");
  });

  it("deux fichiers pour une même date sont signalés et laissés tels quels", () => {
    const { plan } = apply(LEGACY);
    expect(plan.conflicts).toEqual([{ day: "2026-04-01", paths: [`${J}/2026/2026-04/2026-04-01 · E.md`, `${J}/2026-04-01 · F.md`] }]);
    expect(plan.moves.some((m: any) => m.day === "2026-04-01")).toBe(false);
    const clash = planJournal({ [`${J}/2026/2026-05-02.md`]: note(`Name: 2026-05-02`), [`${J}/2026-05-02.md`]: note(`Name: Autre`) }, J);
    expect(clash.clashes).toEqual([{ path: `${J}/2026/2026-05-02.md`, target: `${J}/2026-05-02.md` }]);
    expect(clash.moves).toEqual([]);
  });

  it("après reprise, le journal retrouve l'ancienne note au lieu d'en créer une seconde ; les liens résolvent", async () => {
    const { next } = apply(LEGACY);
    const { plugin, app } = await startPlugin(next, { rootFolder: "", modules: { explorer: false, journal: true } });
    const journal = plugin.module("journal")!;
    const day = await journal.findOrCreate(periodOf("day", { y: 2026, m: 3, d: 13 }));
    await settle();
    expect(day.path).toBe(`${J}/2026-03-13 · D.md`);
    expect(app.metadataCache.getFirstLinkpathDest("2026-03-13 · D", "Projet · P.md")?.path).toBe(day.path);
    expect(app.metadataCache.getFirstLinkpathDest("Projet · P", day.path)?.path).toBe("Projet · P.md");
    expect(app.vault.getMarkdownFiles().filter((f: any) => f.path.startsWith(J + "/")).length).toBe(Object.keys(next).filter((p) => p.startsWith(J + "/")).length);
    // Rejouée, la reprise ne trouve plus rien.
    expect(planJournal(next, J).moves).toEqual([]);
  });

  it.skipIf(!hasRealVault)("coffre réel : chaque note du journal est une période reconnue, sans doublon", () => {
    const vault = loadVault(REAL_VAULT);
    const inRoot = Object.fromEntries(
      Object.entries(vault)
        .filter(([p]) => p.startsWith("Flat Mind/"))
        .map(([p, t]) => [p.slice("Flat Mind/".length), t]),
    );
    const plan = planJournal(inRoot, J);
    expect(plan.conflicts).toEqual([]);
    expect(plan.clashes).toEqual([]);
    expect(plan.unreadable).toEqual([]);
  });
});
