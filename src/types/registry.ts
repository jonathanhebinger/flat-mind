import { TFile } from "obsidian";
import type { NoteService } from "../core/notes";
import { ResolvedType, TypeModel, noteTypeOf } from "./model";

/** Accès au modèle des types construit depuis le coffre courant. */
export class TypeRegistry {
  private model: TypeModel | null = null;

  constructor(private notes: NoteService) {}

  invalidate(): void {
    this.model = null;
  }

  get current(): TypeModel {
    if (!this.model) {
      const inputs = this.notes.markdownFiles().map((f) => ({ path: f.path, frontmatter: this.notes.frontmatter(f) }));
      this.model = new TypeModel(
        inputs,
        (value, source) => this.notes.resolve(value, source)?.path ?? null,
        (path) => {
          const f = this.notes.fileByPath(path);
          return f ? this.notes.displayName(f) : path;
        },
      );
    }
    return this.model;
  }

  /** Type de la note (résolu) et éventuelle valeur de Type introuvable. */
  typeOf(file: TFile): { type: ResolvedType | null; missing: string | null } {
    const model = this.current;
    const { path, missing } = noteTypeOf(
      this.notes.frontmatter(file),
      file.path,
      (v, s) => this.notes.resolve(v, s)?.path ?? null,
      model,
    );
    return { type: path ? model.resolveType(path) : null, missing };
  }

  typeFiles(): TFile[] {
    return [...this.current.defs.keys()]
      .map((p) => this.notes.fileByPath(p))
      .filter((f): f is TFile => !!f);
  }

  isType(file: TFile): boolean {
    return this.current.isType(file.path);
  }

  /** Note de méta-type (celle dont le Type pointe vers elle-même, ex. « Type · 0 »). */
  metaType(): TFile | null {
    for (const file of this.typeFiles()) {
      const fm = this.notes.frontmatter(file);
      if (this.notes.resolve(fm?.Type, file.path)?.path === file.path) return file;
    }
    return null;
  }

  /** Notes dont le type est compatible avec `targetTypePath` (le type lui-même ou un sous-type). */
  compatibleNotes(targetTypePath: string | null): TFile[] {
    const model = this.current;
    return this.notes.markdownFiles().filter((f) => {
      if (!targetTypePath) return true;
      const { type } = this.typeOf(f);
      return model.isCompatible(type?.def.path ?? null, targetTypePath);
    });
  }
}
