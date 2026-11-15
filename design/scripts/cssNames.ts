import { basename } from "node:path";

// Stable class names for the CSS Modules of the components: `bu-<Component>` for the root
// class, `bu-<Component>__<part>` for the others. Readable in the bundle, in screenshots and in
// the design system's stylesheet; unique because each component owns one module.
export function scopedName(local: string, filename: string): string {
  const component = basename(filename.split("?")[0] ?? filename).replace(/\.module\.css$/, "");
  return local === "root" ? `bu-${component}` : `bu-${component}__${local}`;
}
