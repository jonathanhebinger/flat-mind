// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { BOTTOM_INSET_VAR } from "../src/core/decorations";
import { installDomHelpers } from "./dom";
import { note } from "./fixtures";
import { settle, startPlugin } from "./helpers";

beforeAll(() => installDomHelpers());
beforeEach(() => {
  document.body.empty();
  document.body.style.removeProperty(BOTTOM_INSET_VAR);
});

const ON = { rootFolder: "", modules: { explorer: false, types: true, presentation: true } };
const SEED = { "Sources · 3.md": note(`id: "3"\nName: Sources\nFields: []`) };

/** Barre de navigation mobile simulée : position verticale et hauteur (jsdom ne calcule pas la mise en page). */
function navbar(top: number, height = 64) {
  const bar = document.body.createDiv({ cls: "mobile-navbar" });
  Object.defineProperty(bar, "offsetTop", { configurable: true, get: () => top });
  Object.defineProperty(bar, "offsetHeight", { configurable: true, get: () => height });
  return { bar, move: (t: number) => (top = t) };
}
const inset = () => document.body.style.getPropertyValue(BOTTOM_INSET_VAR);

describe("TASK-56 pied de note au-dessus de la barre de navigation mobile", () => {
  it("réserve la hauteur recouverte par la barre (zone de sécurité comprise) et la suit au redimensionnement", async () => {
    const { plugin } = await startPlugin(SEED, ON);
    const { move } = navbar(window.innerHeight - 98);
    plugin.decorations.refreshAll();
    expect(inset()).toBe("98px");
    move(window.innerHeight - 120);
    window.dispatchEvent(new Event("resize"));
    expect(inset()).toBe("120px");
    plugin.unload();
    await settle();
    expect(inset()).toBe("");
  });

  it("sans barre, ou barre sans hauteur : aucun espace ajouté", async () => {
    const { plugin } = await startPlugin(SEED, ON);
    plugin.decorations.refreshAll();
    expect(inset()).toBe("");
    navbar(window.innerHeight - 98, 0);
    plugin.decorations.refreshAll();
    expect(inset()).toBe("");
  });

  it("CSS : marge sous le pied seulement sur mobile, d'après la mesure ou la zone de sécurité", () => {
    const css = readFileSync("styles.css", "utf8");
    expect(css).toContain("body.is-mobile .flat-mind-decorations.is-bottom { margin-bottom: calc(var(--flat-mind-bottom-inset, env(safe-area-inset-bottom, 0px)) + var(--size-4-3)); }");
    expect(css).toContain(".flat-mind-decorations.is-bottom { margin: var(--size-4-4) 0 var(--size-4-3) 0; }");
  });
});
