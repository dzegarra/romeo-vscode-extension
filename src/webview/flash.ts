// Scrolls to a listed work item and flashes it (a `#id` chip of a card, 004 Marker). Smooth and
// animated only when the user allows motion. False when the item is not drawn: the caller then
// opens it instead. `scroll: false` flashes where it is (the caller has placed the view).

// An attribute, not a class: React rewrites `class` when the selected card re-renders.
const FLASH_ATTR = "data-flash";
const FLASH_MS = 1500;
let timer: ReturnType<typeof setTimeout> | undefined;

export function flashItem(
  id: number,
  root: ParentNode = document,
  { scroll = true }: { scroll?: boolean } = {},
): boolean {
  const target = root.querySelector<HTMLElement>(`[data-id="${String(id)}"]`);
  if (!target) return false;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (scroll)
    target.scrollIntoView({
      block: "center",
      behavior: reduce ? "auto" : "smooth",
    });
  for (const el of document.querySelectorAll(`[${FLASH_ATTR}]`)) el.removeAttribute(FLASH_ATTR);
  clearTimeout(timer);
  target.setAttribute(FLASH_ATTR, "");
  timer = setTimeout(() => target.removeAttribute(FLASH_ATTR), FLASH_MS);
  return true;
}
