/** The flash of the card a long-link tag leads to (PLANNER-67): a blue wash and a bar that blink, hold, then fade. No DOM global is needed: the area is passed in */

/** The class of the planner page's css */
export const FLASH_CLASS = "pl-flash";
export const FLASH_MS = 10_000;
/** One frame, for the cards drawn after a scroll */
const FRAME_MS = 16;
const LOOK_TRIES = 10;
/** Without a `scrollend` event the flash goes ahead after this */
const SCROLL_WAIT_MS = 1000;

/** What of an element the flash needs (an `HTMLElement` is one) */
export interface FlashElement {
  getBoundingClientRect(): { left: number; top: number; width: number; height: number };
  getAttribute(name: string): string | null;
  classList: { add(name: string): void; remove(name: string): void };
  readonly offsetWidth: number;
}

/** What of the scrolling area the flash needs (an `HTMLElement` is one) */
export interface FlashArea {
  getBoundingClientRect(): { left: number; top: number; width: number; height: number };
  querySelectorAll(selector: string): Iterable<FlashElement>;
  addEventListener(type: "scrollend", listener: () => void, options?: { once: boolean }): void;
  removeEventListener(type: "scrollend", listener: () => void): void;
}

/** The distance between the middle of an element and the middle of the scrolling area's view */
function distanceToView(element: FlashElement, area: FlashArea): number {
  const box = element.getBoundingClientRect();
  const view = area.getBoundingClientRect();
  return Math.hypot(
    box.left + box.width / 2 - (view.left + view.width / 2),
    box.top + box.height / 2 - (view.top + view.height / 2),
  );
}

/** The drawn card of a `data-hover` token (`pbi:12`, `feat:3`, `epic:4`): the one nearest the middle of the view */
export function findCard(area: FlashArea, token: string): FlashElement | undefined {
  // `data-search`: a match with no hover card
  const found = Array.from(area.querySelectorAll("[data-hover], [data-search]")).filter(
    (element) =>
      element.getAttribute("data-hover") === token || element.getAttribute("data-search") === token,
  );
  return found.sort((a, b) => distanceToView(a, area) - distanceToView(b, area)).at(0);
}

let timer: ReturnType<typeof setTimeout> | undefined;

/** Flashes the card of a token for 10 s, taking the highlight off the previous one; nothing happens when it is not drawn */
export function flashCard(area: FlashArea, token: string | undefined): boolean {
  const card = token === undefined ? undefined : findCard(area, token);
  if (!card) {
    return false;
  }
  clearTimeout(timer);
  for (const lit of Array.from(area.querySelectorAll(`.${FLASH_CLASS}`))) {
    lit.classList.remove(FLASH_CLASS);
  }
  // Reading the layout restarts the animation when the same card is flashed twice
  if (card.offsetWidth < 0) {
    return false;
  }
  card.classList.add(FLASH_CLASS);
  timer = setTimeout(() => {
    card.classList.remove(FLASH_CLASS);
  }, FLASH_MS + 100);
  return true;
}

/**
 * Flashes a card once the scroll has arrived and the window of drawn cells has caught up: waits for `scrollend`
 * (or a second, where it does not exist), then looks for the card for up to ten frames (it is drawn after the scroll)
 */
export function flashAfterScroll(
  area: FlashArea,
  token: string | undefined,
  scrolls: boolean,
): void {
  if (token === undefined) {
    return;
  }
  let tries = 0;
  const look = (): void => {
    if (!flashCard(area, token) && tries < LOOK_TRIES) {
      tries += 1;
      setTimeout(look, FRAME_MS);
    }
  };
  if (!scrolls) {
    setTimeout(look, FRAME_MS);
    return;
  }
  let done = false;
  const go = (): void => {
    if (done) {
      return;
    }
    done = true;
    area.removeEventListener("scrollend", go);
    setTimeout(look, FRAME_MS);
  };
  area.addEventListener("scrollend", go, { once: true });
  setTimeout(go, SCROLL_WAIT_MS);
}
