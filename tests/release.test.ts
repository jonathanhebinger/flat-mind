import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
// @ts-expect-error script Node sans déclarations de types
import { checkRelease } from "../scripts/release.mjs";

const repo = process.cwd();
const git = (args: string[]) => {
  try {
    return execFileSync("git", args, { cwd: repo, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    return null;
  }
};
const head = git(["rev-parse", "HEAD"])!;
/** Dépôt sans ses tags réels : une release déjà publiée ne doit pas changer le résultat des tests. */
const untagged = (args: string[]) => (args.some((a) => a.startsWith("refs/tags/")) ? null : git(args));

/** Build simulé de la révision HEAD : manifeste de la révision, empreintes cohérentes. */
function fakeBuild(change?: (dir: string) => void): string {
  const dir = mkdtempSync(join(tmpdir(), "flat-mind-release-test-"));
  const manifest = git(["show", "HEAD:manifest.json"])!;
  writeFileSync(join(dir, "manifest.json"), manifest);
  writeFileSync(join(dir, "main.js"), "module.exports = {};\n");
  writeFileSync(join(dir, "styles.css"), ".x {}\n");
  const sha256: Record<string, string> = {};
  for (const f of ["main.js", "manifest.json", "styles.css"]) sha256[f] = createHash("sha256").update(readFileSync(join(dir, f))).digest("hex");
  const version = JSON.parse(manifest).version;
  writeFileSync(join(dir, "BUILD.json"), JSON.stringify({ version, commit: head, short: head.slice(0, 12), sha256 }));
  change?.(dir);
  return dir;
}

/** Dossier de notes de version indépendant de docs/releases du dépôt. */
function notesDir(text: string): string {
  const dir = mkdtempSync(join(tmpdir(), "flat-mind-notes-"));
  const version = JSON.parse(git(["show", "HEAD:manifest.json"])!).version;
  mkdirSync(join(dir, "docs", "releases"), { recursive: true });
  writeFileSync(join(dir, "docs", "releases", `${version}.md`), text);
  return dir;
}

describe("TASK-48 préparation de la release", () => {
  it("un build cohérent passe ; des notes « À COMPLÉTER » bloquent, sauf en brouillon ; des notes absentes bloquent", () => {
    expect(checkRelease(fakeBuild(), notesDir("# Notes\n- Android : vérifié\n"), untagged)).toEqual([]);
    const draftNotes = notesDir("<!-- les lignes « À COMPLÉTER » -->\n- Android : À COMPLÉTER\n- iOS : À COMPLÉTER\n");
    expect(checkRelease(fakeBuild(), draftNotes, untagged)).toEqual(["Notes de version incomplètes (2 ligne(s) « À COMPLÉTER »)."]);
    expect(checkRelease(fakeBuild(), draftNotes, untagged, { draft: true })).toEqual([]);
    expect(checkRelease(fakeBuild(), mkdtempSync(join(tmpdir(), "flat-mind-notes-")), untagged, { draft: true })[0]).toMatch(/^Notes de version absentes/);
  });

  it("refuse un fichier modifié après le build, un manifeste différent de la révision, un tag posé ailleurs", () => {
    const tampered = fakeBuild((d) => writeFileSync(join(d, "main.js"), "// modifié\n"));
    expect(checkRelease(tampered, repo, untagged, { draft: true })).toEqual(["main.js ne correspond plus à l'empreinte de BUILD.json."]);

    const otherManifest = fakeBuild((d) => {
      const m = JSON.parse(readFileSync(join(d, "manifest.json"), "utf8"));
      m.description = "autre";
      writeFileSync(join(d, "manifest.json"), JSON.stringify(m));
    });
    expect(checkRelease(otherManifest, repo, untagged, { draft: true })).toContain("manifest.json du build ≠ manifest.json de la révision.");

    const elsewhere = (args: string[]) => (args[0] === "rev-parse" ? "0123456789abcdef0123456789abcdef01234567" : git(args));
    expect(checkRelease(fakeBuild(), repo, elsewhere, { draft: true })).toEqual([expect.stringMatching(/^Le tag \S+ existe déjà sur 0123456789ab/)]);
  });

  it("refuse un build sans BUILD.json", () => {
    const dir = mkdtempSync(join(tmpdir(), "flat-mind-release-test-"));
    expect(checkRelease(dir, repo, untagged)[0]).toMatch(/BUILD.json absent/);
  });
});
