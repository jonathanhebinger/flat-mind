import { describe, expect, it } from "vitest";
import { emptyValue } from "../src/types/model";
import { readValue } from "../src/types/values";
import { note } from "./fixtures";
import { settle, startPlugin } from "./helpers";

const TYPES_ON = { rootFolder: "", modules: { explorer: true, types: true } };

/** L'exemple du README : Citation autonome, Personne avec l'inverse, Source sans inverse. */
const CITATION: Record<string, string> = {
  "Citation · 52.md": note(`id: "52"
Name: Citation
Parents: []
Fields:
  - Key: citation_auteurs
    Name: Auteurs
    Type: relation
    Target: "[[Personne · 4|Personne]]"
    Multiple: true
    Inverse: personne_citations
  - Key: citation_sources
    Name: Sources
    Type: relation
    Target: "[[Source · 3|Source]]"
    Multiple: true
  - Key: citation_date
    Name: Date
    Type: date
  - Key: citation_contexte
    Name: Contexte
    Type: text
    Multiline: true
Layout:
  Header:
    - citation_auteurs
    - { Key: citation_sources, Format: list }
  Footer: [Enfants]
Template: "[[Citation (template)]]"`),
  "Personne · 4.md": note(`id: "4"
Name: Personne
Fields:
  - Key: personne_citations
    Name: Citations
    Type: relation
    Target: "[[Citation · 52|Citation]]"
    Multiple: true
    Inverse: citation_auteurs`),
  "Source · 3.md": note(`id: "3"\nName: Source\nFields: []`),
  "Citation (template).md": note(`citation_contexte: À préciser`, "> {{title}}\n\n## Notes\n"),
  "Mao · 56.md": note(`id: "56"\nName: Mao\nType: "[[Personne · 4|Personne]]"\npersonne_citations: []`),
  "Ce cours · 4Z.md": note(`id: 4Z\nName: Ce cours\nType: "[[Source · 3|Source]]"`),
};

const field = (key: string, kind: any, extra: Record<string, unknown> = {}) =>
  ({ key, token: key, name: key, kind, multiple: false, multiline: false, url: false, options: [], targetRaw: undefined, targetPath: null, inverse: null, ownerPath: "T.md", ...extra }) as any;

describe("TASK-6 types de notes", () => {
  it("une note de type se reconnaît à Fields ; le type Citation est autonome et sans erreur", async () => {
    const { plugin, file } = await startPlugin(CITATION, TYPES_ON);
    const registry = plugin.module("types")!.registry;
    expect(registry.typeFiles().map((f) => f.path).sort()).toEqual(["Citation · 52.md", "Personne · 4.md", "Source · 3.md"]);
    expect(registry.isType(file("Mao · 56.md"))).toBe(false);
    const citation = registry.current.resolveType("Citation · 52.md")!;
    expect(citation.errors).toEqual([]);
    expect(citation.chain.map((d) => d.name)).toEqual(["Citation"]);
    expect(citation.fields.map((f) => [f.key, f.kind, f.multiple])).toEqual([
      ["citation_auteurs", "relation", true],
      ["citation_sources", "relation", true],
      ["citation_date", "date", false],
      ["citation_contexte", "text", false],
    ]);
    expect(citation.fields[0].targetPath).toBe("Personne · 4.md");
    expect(citation.fields[0].inverse).toBe("personne_citations");
    expect(citation.fields[3].multiline).toBe(true);
    expect(citation.layout).toEqual({
      header: [
        { key: "citation_auteurs", format: "inline" },
        { key: "citation_sources", format: "list" },
      ],
      footer: [{ key: "Enfants", format: "inline" }],
    });
  });

  it("une fiche Citation se crée avec ses champs vides et le template, puis l'inverse suit", async () => {
    const { plugin, app, file } = await startPlugin(CITATION, TYPES_ON);
    const types = plugin.module("types")!;
    const created = await types.creator.create({
      name: "Peu importe la couleur du chat",
      type: file("Citation · 52.md"),
      parents: [file("Citation · 52.md")],
      folder: "",
      stampCreation: false,
    });
    await settle();
    const fm = app.metadataCache.getFileCache(created).frontmatter;
    expect(fm.Type).toBe("[[Citation · 52|Citation]]");
    expect(fm.Parents).toEqual(["[[Citation · 52|Citation]]"]);
    expect(fm.citation_auteurs).toEqual([]);
    expect(fm.citation_sources).toEqual([]);
    expect(fm.citation_date).toBeNull();
    expect(fm.citation_contexte).toBe("À préciser");
    expect(await app.vault.read(created)).toContain("> Peu importe la couleur du chat");
    expect(types.registry.typeOf(created).type!.def.name).toBe("Citation");

    await types.relations.addTarget(created, types.registry.typeOf(created).type!.fields[0], file("Mao · 56.md"));
    await settle();
    expect(app.metadataCache.getFileCache(file("Mao · 56.md")).frontmatter.personne_citations).toEqual([
      "[[Peu importe la couleur du chat · 57|Peu importe la couleur du chat]]",
    ]);
  });

  it("un inverse non déclaré en retour est signalé", async () => {
    const seed = { ...CITATION, "Personne · 4.md": note(`id: "4"\nName: Personne\nFields: []`) };
    const { plugin } = await startPlugin(seed, TYPES_ON);
    const errors = plugin.module("types")!.registry.current.resolveType("Citation · 52.md")!.errors;
    expect(errors).toEqual([`Relation « Auteurs » : inverse « personne_citations » absent du type « Personne ».`]);
  });

  it("les types de champs, leurs options et les définitions invalides", async () => {
    const { plugin } = await startPlugin(
      {
        "Tout · 1.md": note(`id: "1"
Name: Tout
Fields:
  - { Key: t_bool, Name: Lu, Type: bool }
  - { Key: t_num, Name: Note, Type: number }
  - { Key: t_texte, Name: Texte, Type: text, Multiline: true }
  - { Key: t_lien, Name: Lien, Type: text, URL: true }
  - { Key: t_mots, Name: Mots, Type: text, Multiple: true }
  - { Key: t_jour, Name: Jour, Type: date }
  - { Key: t_quand, Name: Quand, Type: datetime }
  - { Key: t_seances, Name: Séances, Type: datetime, Multiple: true }
  - { Key: t_heure, Name: Heure, Type: time }
  - { Key: t_statut, Name: Statut, Type: select, Values: [À lire, Lu] }
  - { Key: t_tags, Name: Thèmes, Type: select, Values: [A, B, C], Multiple: true }
  - { Key: t_x, Name: X, Type: checkbox }
  - { Name: Sans clé, Type: text }
  - { Key: Name, Name: Titre, Type: text }`),
      },
      TYPES_ON,
    );
    const t = plugin.module("types")!.registry.current.resolveType("Tout · 1.md")!;
    expect(t.fields.map((f) => f.kind)).toEqual([
      "bool", "number", "text", "text", "text", "date", "datetime", "datetime", "time", "select", "select", "text",
    ]);
    expect(t.fields.find((f) => f.key === "t_lien")!.url).toBe(true);
    expect(t.fields.find((f) => f.key === "t_tags")!.options).toEqual(["A", "B", "C"]);
    expect(t.fields.filter((f) => f.multiple).map((f) => f.key)).toEqual(["t_mots", "t_seances", "t_tags"]);
    expect(t.errors).toEqual([
      "Champ « X » : type inconnu « checkbox », traité comme texte.",
      "Champ n°13 sans clé (Key).",
      "Champ « Name » : clé réservée par le plugin.",
    ]);
  });

  it("héritage : Livre et Podcast partagent les champs de Source ; parent absent et cycle signalés", async () => {
    const { plugin } = await startPlugin(
      {
        "Source · 3.md": note(`id: "3"\nName: Source\nFields:\n  - { Key: source_auteurs, Name: Auteurs, Type: text, Multiple: true }\n  - { Key: source_lien, Name: Lien, Type: text, URL: true }`),
        "Livre · 5.md": note(`id: "5"\nName: Livre\nExtends: "[[Source · 3|Source]]"\nFields:\n  - { Key: livre_isbn, Name: ISBN, Type: text }`),
        "Podcast · 6.md": note(`id: "6"\nName: Podcast\nExtends: "[[Source · 3|Source]]"\nFields:\n  - { Key: podcast_duree, Name: Durée, Type: time }`),
        "Orphelin · 7.md": note(`id: "7"\nName: Orphelin\nExtends: "[[Inexistant]]"\nFields: []`),
        "Boucle A · 8.md": note(`id: "8"\nName: Boucle A\nExtends: "[[Boucle B · 9]]"\nFields: []`),
        "Boucle B · 9.md": note(`id: "9"\nName: Boucle B\nExtends: "[[Boucle A · 8]]"\nFields: []`),
        "Pas un type · A.md": note(`id: A\nName: Pas un type`),
        "Faux · B.md": note(`id: B\nName: Faux\nExtends: "[[Pas un type · A]]"\nFields: []`),
        "Un livre · C.md": note(`id: C\nName: Un livre\nType: "[[Livre · 5|Livre]]"`),
      },
      TYPES_ON,
    );
    const model = plugin.module("types")!.registry.current;
    expect(model.resolveType("Livre · 5.md")!.fields.map((f) => f.key)).toEqual(["source_auteurs", "source_lien", "livre_isbn"]);
    expect(model.resolveType("Podcast · 6.md")!.fields.map((f) => f.key)).toEqual(["source_auteurs", "source_lien", "podcast_duree"]);
    expect(model.isCompatible("Livre · 5.md", "Source · 3.md")).toBe(true);
    expect(model.resolveType("Orphelin · 7.md")!.errors).toEqual(["Type parent introuvable : [[Inexistant]]"]);
    expect(model.resolveType("Boucle A · 8.md")!.errors).toEqual(["Cycle d'héritage : Boucle A → Boucle B → Boucle A"]);
    expect(model.resolveType("Faux · B.md")!.errors).toEqual(["Type parent « Pas un type » sans définition (Fields absent)."]);
  });

  it("vide, false et 0 restent distincts ; un aller-retour YAML garde chaque valeur", async () => {
    const { app, file } = await startPlugin({ "F · 1.md": note(`id: "1"\nName: F`) }, TYPES_ON);
    const values = {
      v_vide: null,
      v_faux: false,
      v_zero: 0,
      v_decimal: 3.5,
      v_jour: "2026-12-05",
      v_quand: "2026-12-05T09:30:00",
      v_heure: "09:30",
      v_mots: ["un", "deux"],
      v_seances: ["2026-12-05T09:30:00", "2026-12-06T10:00:00"],
      v_tags: ["A", "C"],
      v_liste_vide: [],
    };
    await app.fileManager.processFrontMatter(file("F · 1.md"), (fm: any) => Object.assign(fm, values));
    const text = await app.vault.read(file("F · 1.md"));
    const back = app.metadataCache.getFileCache(file("F · 1.md")).frontmatter;
    for (const [k, v] of Object.entries(values)) expect(back[k], k).toEqual(v);
    expect(text).toMatch(/v_heure: "?09:30"?/);

    const read = (kind: string, raw: unknown, extra = {}) => readValue(field("k", kind, extra), raw);
    expect(read("bool", back.v_vide)).toEqual({ state: "empty" });
    expect(read("bool", back.v_faux)).toEqual({ state: "ok", value: false });
    expect(read("number", back.v_zero)).toEqual({ state: "ok", value: 0 });
    expect(read("number", back.v_decimal)).toEqual({ state: "ok", value: 3.5 });
    expect(read("date", back.v_jour)).toEqual({ state: "ok", value: "2026-12-05" });
    expect(read("datetime", back.v_quand)).toEqual({ state: "ok", value: "2026-12-05T09:30:00" });
    expect(read("time", back.v_heure)).toEqual({ state: "ok", value: "09:30" });
    expect(read("text", back.v_mots, { multiple: true })).toEqual({ state: "ok", value: ["un", "deux"] });
    expect(read("datetime", back.v_seances, { multiple: true }).state).toBe("ok");
    expect(read("select", back.v_tags, { multiple: true, options: ["A", "B", "C"] })).toEqual({ state: "ok", value: ["A", "C"] });
    expect(read("text", back.v_liste_vide, { multiple: true })).toEqual({ state: "empty" });
  });

  it("valeurs invalides signalées sans être réécrites ; valeurs vides de création", () => {
    expect(readValue(field("k", "time"), 570)).toMatchObject({ state: "invalid", reason: expect.stringContaining("guillemets") });
    expect(readValue(field("k", "date"), "2026-02-30")).toMatchObject({ state: "invalid" });
    expect(readValue(field("k", "number"), "3,5")).toMatchObject({ state: "invalid" });
    expect(readValue(field("k", "select", { options: ["A"] }), "Z")).toMatchObject({ state: "invalid" });
    expect(readValue(field("k", "text", { url: true }), "pas une url")).toMatchObject({ state: "invalid" });
    expect(readValue(field("k", "relation"), ["[[A]]", "[[B]]"])).toMatchObject({ state: "invalid", reason: "un seul lien attendu" });
    expect(readValue(field("k", "bool"), false)).toEqual({ state: "ok", value: false });
    expect(emptyValue({ multiple: false, kind: "bool" })).toBeNull();
    expect(emptyValue({ multiple: true, kind: "text" })).toEqual([]);
    expect(emptyValue({ multiple: false, kind: "relation" })).toEqual([]);
  });
});
