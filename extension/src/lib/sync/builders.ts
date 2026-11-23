import { Forest, type Item } from "./forest";

/** Compact tree builders for tests. */
export type Spec =
  | { f: string; t?: string; sys?: string; v?: number; kids?: Spec[] }
  | { b: string; t?: string; u?: string; v?: number };

export function forest(top: Spec[]): Forest {
  const out = new Forest();
  const add = (spec: Spec, parent: string | null) => {
    if ("f" in spec) {
      out.add({
        id: spec.f,
        kind: "folder",
        parent,
        title: spec.t ?? spec.f,
        url: "",
        version: spec.v ?? 1,
        system: spec.sys ?? "",
      });
      for (const kid of spec.kids ?? []) add(kid, spec.f);
    } else {
      out.add({
        id: spec.b,
        kind: "bookmark",
        parent,
        title: spec.t ?? spec.b,
        url: spec.u ?? `https://example.com/${spec.b}`,
        version: spec.v ?? 1,
        system: "",
      });
    }
  };
  for (const spec of top) add(spec, null);
  return out;
}

export function item(forestValue: Forest, id: string): Item {
  const found = forestValue.get(id);
  if (!found) throw new Error(`no item ${id}`);
  return found;
}

/** A readable snapshot of a forest: "f1[b1,b2],f2[]". */
export function show(f: Forest, parent: string | null = null): string {
  return f
    .children(parent)
    .map((id) => {
      const it = f.get(id)!;
      return it.kind === "folder" ? `${it.id}[${show(f, id)}]` : it.id;
    })
    .join(",");
}
