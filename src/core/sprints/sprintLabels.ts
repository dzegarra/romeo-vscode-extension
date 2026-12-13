// Sprint labels (046/FR-004): the leaf name, or the shortest unique end of the path when
// several sprints in view share a leaf name. Paths compare without case (paths.ts).

const SEP = " / ";

/** Keyed by the lower-cased path. Sprints with the same path count once. */
export function uniqueSprintLabels(sprints: { path: string; name: string }[]): Map<string, string> {
  const groups = new Map<string, Map<string, string[]>>();
  for (const s of sprints) {
    const key = s.path.toLowerCase();
    const leaf = s.name.toLowerCase();
    const group = groups.get(leaf) ?? new Map<string, string[]>();
    if (!group.has(key)) group.set(key, s.path.split("\\").filter(Boolean));
    groups.set(leaf, group);
  }
  const labels = new Map<string, string>();
  const nameOf = new Map<string, string>();
  for (const s of sprints)
    if (!nameOf.has(s.path.toLowerCase())) nameOf.set(s.path.toLowerCase(), s.name);
  for (const group of groups.values()) {
    const entries = [...group.entries()];
    for (const [key, segs] of entries) {
      if (entries.length < 2) {
        labels.set(key, nameOf.get(key) ?? segs[segs.length - 1] ?? "");
        continue;
      }
      const others = entries
        .filter(([k]) => k !== key)
        .map(([, o]) => o.map((x) => x.toLowerCase()));
      let n = 1;
      while (n < segs.length) {
        const tail = segs.slice(-n).map((x) => x.toLowerCase());
        const clash = others.some(
          (o) => o.length >= n && tail.every((x, i) => x === o[o.length - n + i]),
        );
        if (!clash) break;
        n++;
      }
      labels.set(key, segs.slice(-n).join(SEP));
    }
  }
  return labels;
}
