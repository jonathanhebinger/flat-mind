import { ExplorerView } from "../src/explorer/view";
import { settle, startPlugin } from "./helpers";

/** Ouvre la vraie vue de l'explorateur (jsdom) sur un coffre en mémoire. */
export async function openExplorer(seed: Record<string, string>, settings?: any) {
  const ctx = await startPlugin(seed, settings);
  const module = ctx.plugin.module("explorer")!;
  const view = new ExplorerView({ app: ctx.app } as any, module);
  ctx.app.workspace.getLeavesOfType = () => [{ view }];
  view.load();
  await view.onOpen();
  const rows = (path?: string) =>
    [...view.contentEl.querySelectorAll<HTMLElement>(".flat-mind-row")].filter((r) => !path || r.dataset.path === path);
  const isCollapsed = (row: HTMLElement) => row.closest(".flat-mind-node")!.classList.contains("is-collapsed");
  const expand = (row: HTMLElement) => row.querySelector<HTMLElement>(".flat-mind-toggle")!.click();
  /** Branche (chemin de la note parente affichée) d'une occurrence ; null à la racine ou sous un dossier. */
  const branch = (row: HTMLElement) => {
    const self = row.closest(".tree-item-children")?.parentElement?.querySelector(":scope > .tree-item-self");
    return self?.classList.contains("flat-mind-row") ? self.getAttribute("data-path") : null;
  };
  const folderRow = (folder: string) =>
    view.contentEl.querySelector<HTMLElement>(`.flat-mind-folder-row[data-folder="${folder}"]`);
  /** Déplie les dossiers physiques qui regroupent une racine. */
  const openFolders = (root: string) => {
    if (module.hierarchy.pinned.has(root)) return;
    const rel = module.notes.relativePath(root);
    const parts = rel.split("/").slice(0, -1);
    for (let i = 1; i <= parts.length; i++) {
      const row = folderRow(parts.slice(0, i).join("/"));
      if (row?.closest(".flat-mind-folder")!.classList.contains("is-collapsed")) row.click();
    }
  };
  /** Déplie depuis une racine la branche qui passe par `via` (sinon le premier parent) jusqu'à `path`. */
  const reveal = (path: string, via?: string) => {
    const h = module.hierarchy;
    const chain = [path];
    if (via) chain.unshift(via);
    while (!h.roots.includes(chain[0])) {
      const up = h.treeParentsOf(chain[0])[0];
      if (!up) throw new Error(`Aucune branche visible vers ${path}`);
      chain.unshift(up);
    }
    openFolders(chain[0]);
    for (let i = 0; i < chain.length - 1; i++) {
      const candidates = rows(chain[i]).filter((r) => branch(r) === (i === 0 ? null : chain[i - 1]));
      const row = candidates[0];
      if (row && isCollapsed(row)) expand(row);
    }
    return rows(path).find((r) => chain.length < 2 || branch(r) === chain[chain.length - 2]) ?? rows(path)[0];
  };
  const drop = async (source: HTMLElement, target: HTMLElement) => {
    source.dispatchEvent(new Event("dragstart"));
    target.dispatchEvent(new Event("dragover", { cancelable: true }));
    target.dispatchEvent(new Event("drop", { cancelable: true }));
    await settle();
  };
  return { ...ctx, module, view, rows, expand, branch, reveal, drop, isCollapsed, folderRow, openFolders };
}
