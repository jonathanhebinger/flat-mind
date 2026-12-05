import { describe, expect, it } from "vitest";
import { startPlugin } from "./helpers";

const ALL_ON = {
  modules: { explorer: true, identity: true, types: true, presentation: true, timestamps: true, journal: true },
};

describe("TASK-1 socle et modules", () => {
  it("n'active par défaut que les modules vérifiés", async () => {
    const fresh = await startPlugin({ "A.md": "# A" });
    expect(fresh.plugin.isEnabled("explorer")).toBe(true);
    expect(fresh.plugin.isEnabled("timestamps")).toBe(false);
    expect(fresh.plugin.isEnabled("identity")).toBe(false);
  });

  it("charge tous les modules activés", async () => {
    const { plugin } = await startPlugin({ "A.md": "# A" }, ALL_ON);
    for (const id of ["explorer", "identity", "types", "presentation", "timestamps", "journal"] as const) {
      expect(plugin.isEnabled(id)).toBe(true);
    }
    expect((plugin as any).commands.has("explorer-open")).toBe(true);
  });

  it("désactiver un module retire ses commandes, vues, icônes et abonnements", async () => {
    const { app, plugin } = await startPlugin({ "A.md": "# A" }, ALL_ON);
    const before = app.metadataCache.listenerCount("changed");
    await plugin.setModuleEnabled("explorer", false);
    const commands = (plugin as any).commands as Map<string, unknown>;
    expect([...commands.keys()].some((k) => k.startsWith("explorer-"))).toBe(false);
    expect(app.viewRegistry.views.has("flat-mind-explorer")).toBe(false);
    expect(app.workspace.detached).toContain("flat-mind-explorer");
    expect((plugin as any).ribbon.find((r: any) => r.title.includes("explorateur")).removed).toBe(true);
    expect(app.metadataCache.listenerCount("changed")).toBeLessThan(before);
    expect(plugin.settings.modules.explorer).toBe(false);

    await plugin.setModuleEnabled("explorer", true);
    expect(commands.has("explorer-open")).toBe(true);
    expect(app.viewRegistry.views.has("flat-mind-explorer")).toBe(true);
    expect(app.metadataCache.listenerCount("changed")).toBe(before);
  });

  it("désactiver Types désactive Présentation qui en dépend ; un module désactivé reste éteint au rechargement", async () => {
    const { plugin } = await startPlugin({ "A.md": "# A" }, ALL_ON);
    await plugin.setModuleEnabled("types", false);
    expect(plugin.isEnabled("presentation")).toBe(false);
    const saved = (plugin as any).data;
    const again = await startPlugin({ "A.md": "# A" }, saved);
    expect(again.plugin.isEnabled("types")).toBe(false);
    expect(again.plugin.isEnabled("explorer")).toBe(true);
    await again.plugin.setModuleEnabled("presentation", true);
    expect(again.plugin.isEnabled("types")).toBe(true);
  });
});
