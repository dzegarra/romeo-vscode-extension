// The Capacity planner's UI state (056/D2): folds, open people and rows, hours held on the bars, write marks. One
// Zustand store apart from the page model store, so a fold never touches a model selector.

import { useStore } from "zustand";
import { createStore, type StoreApi } from "zustand/vanilla";
import type { SharedEdits } from "../../core/planner/people/memberEdits.ts";
import type { BarWrite } from "./useSharedCapacity.ts";

type Keys = Readonly<Record<string, true>>;

export interface CapacityUi {
  /** The folded keys of the current view (051/FR-003): activity groups By team, people By person. */
  folds: Keys;
  /** The people shown open in Members capacity (051/FR-019). */
  openPeople: Keys;
  /** The lanes shown with all their items (051). */
  openRows: Keys;
  /** The Unassigned group shown with its items. */
  unassignedOpen: boolean;
  /** The hours of a gesture on a bar (wheel, drag, key), until the pointer or focus leaves it (051/FR-006): only that bar reads them (056/D3). */
  pending: SharedEdits["hours"];
  /** The hours handed to the write (left the bar), until Azure DevOps holds them: the board's meters, totals and builders read these. */
  held: SharedEdits["hours"];
  /** The write marks of bars and days off (051/FR-012). */
  marks: Readonly<Record<string, BarWrite>>;
  /** The write keys in flight. */
  busyKeys: ReadonlySet<string>;

  toggleFold: (key: string) => void;
  /** Replaces all folds: fold all, a view switch, the host's value. */
  setFolds: (keys: Iterable<string>) => void;
  togglePerson: (key: string) => void;
  setPeople: (keys: Iterable<string>) => void;
  toggleRow: (key: string) => void;
  setRows: (keys: Iterable<string>) => void;
  toggleUnassigned: () => void;
  setPending: (next: SharedEdits["hours"]) => void;
  setHeld: (next: SharedEdits["hours"]) => void;
  clearPending: () => void;
  setMark: (key: string, mark: BarWrite) => void;
  /** Adds or replaces several marks at once. */
  addMarks: (marks: Readonly<Record<string, BarWrite>>) => void;
  /** Drops the marks of `drop` and adds `add`, in one update. */
  settleMarks: (drop: readonly string[], add: Readonly<Record<string, BarWrite>>) => void;
  clearMark: (key: string) => void;
  clearMarks: () => void;
  setBusy: (keys: ReadonlySet<string>) => void;
  /** Back to the start (a page opening): the rows kept by the page's saved state. */
  reset: (rows?: Iterable<string>) => void;
}

const keysOf = (keys: Iterable<string>): Keys =>
  Object.fromEntries([...keys].map((k) => [k, true]));

const flipped = (cur: Keys, key: string): Keys => {
  if (key in cur) {
    const { [key]: _gone, ...rest } = cur;
    return rest;
  }
  return { ...cur, [key]: true };
};

export function createCapacityUi(): StoreApi<CapacityUi> {
  return createStore<CapacityUi>()((set) => ({
    folds: {},
    openPeople: {},
    openRows: {},
    unassignedOpen: false,
    pending: {},
    held: {},
    marks: {},
    busyKeys: new Set(),

    toggleFold: (key) => set((s) => ({ folds: flipped(s.folds, key) })),
    setFolds: (keys) => set({ folds: keysOf(keys) }),
    togglePerson: (key) => set((s) => ({ openPeople: flipped(s.openPeople, key) })),
    setPeople: (keys) => set({ openPeople: keysOf(keys) }),
    toggleRow: (key) => set((s) => ({ openRows: flipped(s.openRows, key) })),
    setRows: (keys) => set({ openRows: keysOf(keys) }),
    toggleUnassigned: () => set((s) => ({ unassignedOpen: !s.unassignedOpen })),
    setPending: (next) => set({ pending: next }),
    setHeld: (next) => set({ held: next }),
    clearPending: () => set({ pending: {} }),
    setMark: (key, mark) => set((s) => ({ marks: { ...s.marks, [key]: mark } })),
    addMarks: (marks) => set((s) => ({ marks: { ...s.marks, ...marks } })),
    settleMarks: (drop, add) =>
      set((s) => {
        const rest = { ...s.marks };
        for (const k of drop) delete rest[k];
        return { marks: { ...rest, ...add } };
      }),
    clearMark: (key) =>
      set((s) => {
        if (!(key in s.marks)) return s;
        const { [key]: _gone, ...rest } = s.marks;
        return { marks: rest };
      }),
    clearMarks: () => set({ marks: {} }),
    // The same keys again is no change: a wheel step must not redraw the page.
    setBusy: (keys) =>
      set((s) =>
        s.busyKeys.size === keys.size && [...keys].every((k) => s.busyKeys.has(k))
          ? s
          : { busyKeys: keys },
      ),
    reset: (rows = []) =>
      set({
        folds: {},
        openPeople: {},
        openRows: keysOf(rows),
        unassignedOpen: false,
        pending: {},
        held: {},
        marks: {},
        busyKeys: new Set(),
      }),
  }));
}

/** The page's store: the Capacity planner is one page, one store. */
export const capacityUi = createCapacityUi();

/** `useCapacityUi((s) => s.folds[key])`: only a change of the selected part redraws the reader. */
export function useCapacityUi<T>(selector: (s: CapacityUi) => T): T {
  return useStore(capacityUi, selector);
}
