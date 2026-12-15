import { AnimatePresence, motion } from "motion/react-sync";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Banner,
  BranchAreas,
  SidebarTabs,
  SidebarView,
  ViewState,
  type OpenGroupChoice,
  panelElementId,
  tabElementId,
  type SidebarTab,
} from "../components/index.ts";
import type { HostMessage, SidebarViewModel, TabCount } from "../protocol.ts";
import type { BranchAreaView } from "../../core/branches/branchArea.ts";
import { blankMenuContext } from "../../core/menu/target.ts";
import { createSiren, sirenWanted, webAudioPlayer } from "./siren.ts";
import { DURATION, EASE } from "../motion.tsx";
import { menuFlagsOf, type MenuFlagsMap } from "../menuFlagsMessage.ts";
import type { Density } from "../components/DensityToggle/DensityToggle.tsx";
import { MenuFlagsContext } from "../components/Popover/menuFlagsContext.ts";
import { post, useHostMessages, useVsCodeState, vsCodeApi } from "../vscode.ts";
import { createPageStore, RenderCount, type PageStore } from "../pageStore.ts";
import { TeamPaletteProvider } from "../teamPalette.tsx";
import { AvatarProvider, useAvatarStore, type AvatarStore } from "../avatars.tsx";
import { ConfettiMinutesContext } from "../components/WorkCard/confettiMinutes.ts";
import { CONFETTI_MINUTES_DEFAULT } from "../../core/cards/confetti.ts";
import { NowTab } from "./NowTab.tsx";
import { PrsTab } from "./PrsTab.tsx";
import { linkedLookup, type PrWrites } from "./prCards.tsx";
import { WorkTab, unfoldFor } from "./WorkTab.tsx";

export type TabId = "now" | "work" | "prs";

export interface UiState {
  /** The selected tab; `now` on first open (010 FR-001). */
  tab: TabId;
  /** Fold state by key: `group:<key>`, `section:<group>:<category>`, `closed:<group>`, `card:<id>`. */
  folds: Record<string, boolean>;
  selected?: number;
  /** Work item ids of the cards folded to compact on the Work tab (031 FR-011). */
  compact?: number[];
  /** The layout of each PRs box (020): the DensityToggle of the box replaces the tab's one. */
  prLayout?: { reviews?: Density; mine?: Density };
  /** PR cards unfolded to normal in a compact PRs box: `pr:<key>`, at most 200. */
  unfolded?: string[];
  /** Work item ids whose task list is open / closed against its default, at most 200 each (019). */
  tasksOpen?: number[];
  tasksClosed?: number[];
  /** Now tab working-on cards folded to Compact by their head (019). */
  foldedWorking?: number[];
  filterPanelOpen?: boolean;
  /** The search text, restored after a reload; the host filters. */
  search?: string;
  /** Keys (`branchAreaKey`: repository + branch) of the branch areas unfolded (024). */
  areasOpen?: string[];
}

/** The menu context of a branch area: its own kind, so the right-click menu offers Hide branch status (024 FR-016). */
const AREAS_MENU = JSON.stringify({ ...blankMenuContext(), adoKind: "branchArea" });

/** The areas of the watched branches above the tabs' content (024). */
export interface AreasState {
  areas: BranchAreaView[];
  showRepositoryNames: boolean;
  siren: boolean;
}

const ID_PREFIX = "sidebar";
const TAB_LABELS: Record<TabId, string> = {
  now: "Now",
  work: "Work",
  prs: "PRs",
};

/** The PRs tab's count (052 FR-010, FR-014): the PRs with a note, capped at 9+; 0 or absent draws none. */
export function prsTabOf(eventCount: number | undefined, label: string): SidebarTab {
  const n = eventCount ?? 0;
  return {
    id: "prs",
    label: TAB_LABELS.prs,
    ...(n > 0 ? { count: n > 9 ? "9+" : n } : {}),
    highlight: n > 0,
    accessibleLabel: n > 0 ? `PRs, ${n} ${n === 1 ? "needs" : "need"} you` : label,
  };
}

/** A tab of the view model as the SidebarTabs component draws it. */
function tabOf(id: Exclude<TabId, "prs">, t: TabCount): SidebarTab {
  return {
    id,
    label: TAB_LABELS[id],
    ...(t.count === undefined ? {} : { count: t.count }),
    highlight: t.highlight,
    accessibleLabel: t.label,
  };
}

// The sidebar page (004 T013, 010 T020): the sprint strip, the tabs, and the selected tab only.
// All data comes from the host; this page keeps only UI state (tab, folds, selection) with
// setState. Now and PRs come with the list; until then (and when the view model has no list) the
// Work tab is drawn alone and a saved `now` or `prs` falls back to `work`.

export function App() {
  const avatars = useAvatarStore();
  const [page] = useState(() =>
    createPageStore<SidebarViewModel>((m) => vsCodeApi().postMessage(m)),
  );
  const teamPalette = page.usePage((m) => m.teamPalette);
  return (
    <AvatarProvider store={avatars}>
      <TeamPaletteProvider palette={teamPalette}>
        <RenderCount id="SidebarView">
          <AppBody avatars={avatars} page={page} />
        </RenderCount>
      </TeamPaletteProvider>
    </AvatarProvider>
  );
}

function AppBody({ avatars, page }: { avatars: AvatarStore; page: PageStore<SidebarViewModel> }) {
  // Slices of the page store: a change to one part redraws only what reads that part.
  const tabsModel = page.usePage((m) => m.tabs);
  const bannerModel = page.usePage((m) => m.banner);
  const viewState = page.usePage((m) => m.viewState);
  const work = page.usePage((m) => m.work);
  const now = page.usePage((m) => m.now);
  const prs = page.usePage((m) => m.prs);
  const linkedModel = page.usePage((m) => m.linked);
  const confettiMinutes = page.usePage((m) => m.confettiMinutes);
  /** What the host knows of each target, for the right-click menu (017). */
  const [menuFlags, setMenuFlags] = useState<MenuFlagsMap>({});
  /** Restart merge / Retarget in flight or refused, by PR key (020 US2). */
  const [writes, setWrites] = useState<PrWrites>({});
  const [areas, setAreas] = useState<AreasState | undefined>();
  const [visible, setVisible] = useState(() => document.visibilityState !== "hidden");
  const [siren] = useState(() => createSiren(webAudioPlayer()));
  const [ui, setUi] = useVsCodeState<UiState>({ tab: "now", folds: {} });
  /** A revealed item to scroll to and flash once the Work tab draws it. */
  const [flashId, setFlashId] = useState<number | undefined>();
  /** The open filter group: this page's state only, so it lives until a reload and is never saved. */
  const [openGroup, setOpenGroup] = useState<OpenGroupChoice | undefined>();
  const flashed = useCallback(() => setFlashId(undefined), []);
  const latest = useRef<SidebarViewModel["work"] | undefined>(undefined);
  latest.current = work;

  useHostMessages(
    useCallback(
      (data: unknown) => {
        const m = data as HostMessage | undefined;
        if (avatars.receive(data)) return;
        if (page.receive(data)) return;
        const flags = menuFlagsOf(data);
        if (flags) setMenuFlags(flags);
        else if (m?.type === "showTab") setUi({ tab: m.tab });
        else if (m?.type === "branchAreas") {
          const { areas: list, showRepositoryNames, siren: sound } = m;
          setAreas({ areas: list, showRepositoryNames, siren: sound });
        } else if (m?.type === "prWrite") {
          const { key, action, state, message } = m;
          // `done` goes back to normal; the behind note stays until the host's state drops it.
          setWrites((w) => {
            const { [key]: _gone, ...rest } = w;
            return state === "done"
              ? rest
              : { ...rest, [key]: { action, state, ...(message ? { message } : {}) } };
          });
        } else if (m?.type === "reveal" && Number.isInteger(m.id) && m.id > 0) {
          const unfold = latest.current ? unfoldFor(latest.current.groups, m.id) : undefined;
          setUi((u) => ({
            tab: "work",
            selected: m.id,
            ...(unfold ? { folds: { ...u.folds, ...unfold } } : {}),
          }));
          setFlashId(m.id);
        }
      },
      [setUi, avatars, page],
    ),
  );
  useEffect(() => {
    post({ type: "ready" });
  }, []);
  // The siren sounds while the view is visible, a shown branch is broken and the setting is on (024 FR-007).
  useEffect(() => {
    const onVisible = () => setVisible(document.visibilityState !== "hidden");
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, []);
  const sirenOn = sirenWanted(areas?.siren === true && areas.areas.length > 0, visible);
  useEffect(() => {
    siren(sirenOn);
    return () => siren(false);
  }, [siren, sirenOn]);
  // A selected card is seen: its "changed" dot goes (004/FR-017).
  useEffect(() => {
    if (ui.selected !== undefined) post({ type: "seen", id: ui.selected });
  }, [ui.selected]);

  const available: TabId[] = [
    ...(tabsModel?.now ? (["now"] as const) : []),
    "work",
    ...(tabsModel?.prs ? (["prs"] as const) : []),
  ];
  const tab: TabId = available.includes(ui.tab) ? ui.tab : "work";
  // The host reads the threads of the PRs again only while the PRs tab is drawn (018 FR-009).
  useEffect(() => {
    post({ type: "tab", tab });
  }, [tab]);

  const open = useCallback(
    (id: number) => {
      setUi({ selected: id });
      post({ type: "open", id });
    },
    [setUi],
  );

  if (!tabsModel || !work) return <SidebarView>{null}</SidebarView>;
  const command = (c: string | undefined) => c && post({ type: "command", command: c });
  const banner = bannerModel ? (
    <Banner {...bannerModel} onAction={() => command(bannerModel.command)} />
  ) : null;
  if (viewState)
    return (
      <SidebarView>
        {banner}
        <ViewState {...viewState} onAction={(a) => command(a.command)} />
      </SidebarView>
    );

  const linked = linkedLookup({ work, now, linked: linkedModel });
  const openKeys = new Set(ui.areasOpen ?? []);
  const branchAreas =
    areas && areas.areas.length > 0 ? (
      <div data-vscode-context={AREAS_MENU}>
        <BranchAreas
          areas={areas.areas}
          openKeys={openKeys}
          onToggle={(key) =>
            setUi((u) => {
              const next = new Set(u.areasOpen ?? []);
              if (!next.delete(key)) next.add(key);
              return { areasOpen: [...next].slice(-50) };
            })
          }
          onOpen={(url) => post({ type: "openRun", url })}
        />
      </div>
    ) : null;

  const tabs: SidebarTab[] = available.map((id) =>
    id === "prs"
      ? prsTabOf(prs?.eventCount, tabsModel.prs!.label)
      : tabOf(id, id === "now" ? tabsModel.now! : tabsModel.work),
  );

  return (
    <MenuFlagsContext.Provider value={menuFlags}>
      <ConfettiMinutesContext.Provider value={confettiMinutes ?? CONFETTI_MINUTES_DEFAULT}>
        <SidebarView>
          {banner}
          {branchAreas}
          <SidebarTabs
            tabs={tabs}
            selected={tab}
            idPrefix={ID_PREFIX}
            onSelect={(id) => setUi({ tab: id as TabId })}
          />
          <AnimatePresence presenceAffectsLayout={false} mode="wait" initial={false}>
            <motion.div
              key={tab}
              role="tabpanel"
              id={panelElementId(ID_PREFIX, tab)}
              aria-labelledby={tabElementId(ID_PREFIX, tab)}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: DURATION.fast, ease: EASE }}
            >
              {tab === "work" ? (
                <WorkTab
                  work={work}
                  ui={ui}
                  setUi={setUi}
                  open={open}
                  menuFlags={menuFlags}
                  {...(flashId === undefined ? {} : { flashId })}
                  onFlashed={flashed}
                  {...(openGroup === undefined ? {} : { openGroup })}
                  onOpenGroup={setOpenGroup}
                />
              ) : tab === "now" && now ? (
                <NowTab
                  now={now}
                  {...(ui.selected === undefined ? {} : { selected: ui.selected })}
                  open={open}
                  menuFlags={menuFlags}
                  linked={linked}
                  writes={writes}
                  ui={ui}
                  setUi={setUi}
                />
              ) : tab === "prs" && prs ? (
                <PrsTab
                  prs={prs}
                  ui={ui}
                  setUi={setUi}
                  menuFlags={menuFlags}
                  linked={linked}
                  writes={writes}
                />
              ) : null}
            </motion.div>
          </AnimatePresence>
        </SidebarView>
      </ConfettiMinutesContext.Provider>
    </MenuFlagsContext.Provider>
  );
}
