// @vitest-environment jsdom
import { beforeAll, describe, expect, it } from "vitest";
import { PropertiesView } from "../src/presentation/panel";
import { installDomHelpers } from "./dom";
import { note } from "./fixtures";
import { settle, startPlugin } from "./helpers";

beforeAll(() => installDomHelpers());

const ON = { rootFolder: "", modules: { explorer: true, types: true, presentation: true } };
const SEED: Record<string, string> = {
  "Livres · L.md": note(`id: L
Name: Livres
Fields:
  - { Key: livres_titre, Name: Titre, Type: text }
  - { Key: livres_pages, Name: Pages, Type: number }
  - { Key: livres_statut, Name: Statut, Type: select, Values: [À lire, En cours, Lu] }
  - { Key: livres_genres, Name: Genres, Type: select, Multiple: true, Values: [Essai, Roman, BD] }
  - { Key: livres_lien, Name: Lien, Type: text, URL: true, Note: gardée }`),
  "Romans · R.md": note(`id: R\nName: Romans\nExtends: "[[Livres · L]]"\nFields:\n  - { Key: romans_epoque, Name: Époque, Type: text }`),
  "Dune · 1.md": note(`id: "1"
Name: Dune
Type: "[[Livres · L]]"
Parents: ["[[Livres · L]]"]
livres_pages: 412
autre: conservé`),
  "Solaris · 2.md": note(`id: "2"\nName: Solaris\nType: "[[Romans · R]]"\nlivres_titre: Solaris`),
};

async function open(path = "Dune · 1.md") {
  const ctx = await startPlugin(SEED, ON);
  const view = new PropertiesView({ app: ctx.app } as any, ctx.plugin.module("presentation")!);
  view.load();
  const show = async (p: string) => {
    ctx.app.workspace.active = ctx.file(p);
    await view.onOpen();
    view.render();
  };
  await show(path);
  const row = (label: string) => {
    const r = [...view.contentEl.querySelectorAll<HTMLElement>(".flat-mind-prop")].find(
      (x) => x.querySelector(".flat-mind-prop-label")?.textContent === label,
    );
    expect(r, label).toBeTruthy();
    return r!;
  };
  const fm = (p = path) => ctx.app.metadataCache.getFileCache(ctx.file(p))?.frontmatter as Record<string, any>;
  const click = (el: Element | null) => (el as HTMLElement).dispatchEvent(new MouseEvent("click", { bubbles: true }));
  const edit = (label: string) => {
    click(row(label).querySelector(".flat-mind-prop-display"));
    return row(label);
  };
  const save = async (r: HTMLElement) => {
    click(r.querySelector(".flat-mind-edit-save"));
    await settle();
  };
  const labels = () =>
    [...view.contentEl.querySelectorAll(".flat-mind-prop.is-draggable .flat-mind-prop-label")].map((l) => l.textContent);
  return { ...ctx, view, show, row, fm, edit, save, click, labels };
}

describe("panneau des propriétés (TASK-9)", () => {
  it("affiche les champs du type, y compris vides, et les autres propriétés de la fiche", async () => {
    const { row, view } = await open();
    expect(row("Titre").querySelector(".flat-mind-empty")).toBeTruthy();
    expect(row("Pages").textContent).toContain("412");
    expect(row("autre").textContent).toContain("conservé");
    expect(view.contentEl.querySelector(".flat-mind-prop.is-draggable input")).toBeNull();
  });

  it("un clic passe la ligne en édition ; Annuler rend la valeur sans rien écrire", async () => {
    const { edit, row, click, fm } = await open();
    const r = edit("Pages");
    const input = r.querySelector<HTMLInputElement>("input.flat-mind-input")!;
    expect(input.value).toBe("412");
    input.value = "500";
    click(r.querySelector(".flat-mind-edit-cancel"));
    expect(row("Pages").querySelector("input")).toBeNull();
    expect(row("Pages").textContent).toContain("412");
    // Échap annule aussi.
    const again = edit("Pages");
    again.querySelector("input")!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    expect(row("Pages").querySelector("input")).toBeNull();
    expect(fm().livres_pages).toBe(412);
  });

  it("une saisie invalide affiche l'erreur dans la ligne et conserve la valeur enregistrée", async () => {
    const { edit, save, fm, app, file } = await open();
    const before = await app.vault.read(file("Dune · 1.md"));
    const r = edit("Pages");
    r.querySelector<HTMLInputElement>("input")!.value = "beaucoup";
    await save(r);
    const error = r.querySelector<HTMLElement>(".flat-mind-prop-error")!;
    expect(error.textContent).toBe("Nombre attendu, par exemple 3,5.");
    expect(error.style.display).not.toBe("none");
    expect(r.querySelector("input")).toBeTruthy();
    expect(await app.vault.read(file("Dune · 1.md"))).toBe(before);
    expect(fm().livres_pages).toBe(412);

    const url = edit("Lien");
    url.querySelector<HTMLInputElement>("input")!.value = "pas une url";
    await save(url);
    expect(url.querySelector(".flat-mind-prop-error")!.textContent).toContain("URL attendue");
    expect(fm().livres_lien).toBeUndefined();
  });

  it("une saisie valide n'écrit que sa clé et préserve le reste du frontmatter", async () => {
    const { edit, save, fm, row } = await open();
    const r = edit("Pages");
    const input = r.querySelector<HTMLInputElement>("input")!;
    input.value = "12,5";
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    await settle();
    expect(fm()).toEqual({ id: "1", Name: "Dune", Type: "[[Livres · L]]", Parents: ["[[Livres · L]]"], livres_pages: 12.5, autre: "conservé" });

    const s = edit("Statut");
    const select = s.querySelector<HTMLSelectElement>("select")!;
    expect([...select.options].map((o) => o.value)).toEqual(["", "À lire", "En cours", "Lu"]);
    select.value = "En cours";
    await save(s);
    expect(fm().livres_statut).toBe("En cours");

    // Choix multiples : une case par choix.
    const g = edit("Genres");
    const boxes = [...g.querySelectorAll<HTMLInputElement>("input[type=checkbox]")];
    expect(boxes.map((b) => b.value)).toEqual(["Essai", "Roman", "BD"]);
    boxes[0].checked = true;
    boxes[2].checked = true;
    await save(g);
    expect(fm().livres_genres).toEqual(["Essai", "BD"]);

    // Vider un champ : fiche incomplète enregistrée, clé gardée à null.
    const p = edit("Pages");
    p.querySelector<HTMLInputElement>("input")!.value = "";
    await save(p);
    expect(fm().livres_pages).toBeNull();
    expect(fm().autre).toBe("conservé");
    expect(row("Pages").querySelector(".flat-mind-empty")).toBeTruthy();
  });

  it("les autres propriétés de la fiche s'éditent aussi sur place", async () => {
    const { edit, save, fm } = await open();
    const r = edit("autre");
    r.querySelector<HTMLInputElement>("input")!.value = "modifié";
    await save(r);
    expect(fm().autre).toBe("modifié");
    expect(fm().livres_pages).toBe(412);
  });

  it("glisser-déposer réordonne Fields sur le type et vaut pour les autres fiches", async () => {
    const { row, labels, fm, show, app, file } = await open();
    expect(labels()).toEqual(["Titre", "Pages", "Statut", "Genres", "Lien"]);
    const drag = (from: string, to: string) => {
      row(from).dispatchEvent(new Event("dragstart", { bubbles: true }));
      const over = new Event("dragover", { bubbles: true, cancelable: true });
      row(to).dispatchEvent(over);
      row(to).dispatchEvent(new Event("drop", { bubbles: true, cancelable: true }));
      row(from).dispatchEvent(new Event("dragend", { bubbles: true }));
      return over.defaultPrevented;
    };
    expect(drag("Lien", "Titre")).toBe(true);
    await settle();
    const keys = () => (fm("Livres · L.md").Fields as any[]).map((f) => f.Key);
    expect(keys()).toEqual(["livres_lien", "livres_titre", "livres_pages", "livres_statut", "livres_genres"]);
    // Le contenu des entrées est intact, clés inconnues comprises.
    expect(fm("Livres · L.md").Fields[0]).toEqual({ Key: "livres_lien", Name: "Lien", Type: "text", URL: true, Note: "gardée" });
    expect(fm().livres_pages).toBe(412);

    await show("Dune · 1.md");
    expect(labels()).toEqual(["Lien", "Titre", "Pages", "Statut", "Genres"]);
    // Vers le bas : après la cible.
    drag("Titre", "Statut");
    await settle();
    expect(keys()).toEqual(["livres_lien", "livres_pages", "livres_statut", "livres_titre", "livres_genres"]);

    // Sous-type : champs hérités puis propres, chacun réordonnable dans son type seulement.
    await show("Solaris · 2.md");
    expect(labels()).toEqual(["Lien", "Pages", "Statut", "Titre", "Genres", "Époque"]);
    expect(drag("Époque", "Lien")).toBe(false);
    await settle();
    expect(keys()).toEqual(["livres_lien", "livres_pages", "livres_statut", "livres_titre", "livres_genres"]);
    expect((await app.vault.read(file("Solaris · 2.md"))).includes("livres_titre: Solaris")).toBe(true);
  });
});
