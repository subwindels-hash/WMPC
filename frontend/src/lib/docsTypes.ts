/**
 * Typed accessors over the generated documentation catalog
 * (frontend/src/lib/docs-catalog.json — produced by
 * `npm --prefix backend run docs-portal:generate`, drift-guarded by
 * `docs-portal:check`).
 */

export interface DocEntry {
  slug: string;
  title: string;
  source: string;
  size: number;
  headings: string[];
  excerpt: string;
  html: string;
}

export interface DocSection {
  id: string;
  title: string;
  entries: DocEntry[];
}

export interface DocArtifact {
  name: string;
  path: string;
  description: string;
  size: number;
}

export interface DocsCatalog {
  generatedFrom: string;
  sourceHash: string;
  stats: {
    files: number;
    bytes: number;
    sections: number;
    artifacts: number;
  };
  sections: DocSection[];
  artifacts: DocArtifact[];
}

export function allEntries(catalog: DocsCatalog): DocEntry[] {
  return catalog.sections.flatMap((s) => s.entries);
}
