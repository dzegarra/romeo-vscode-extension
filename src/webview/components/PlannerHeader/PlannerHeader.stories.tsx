import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import { BoardZoom } from "../BoardZoom/BoardZoom.tsx";
import { BoardFilter } from "../BoardFilter/BoardFilter.tsx";
import { NO_MORE } from "../BoardFilter/filterFixtures.stories.ts";
import { PROPERTIES, values } from "../BoardFilter/filterFixtures.stories.ts";
import { Button } from "../Button/Button.tsx";
import { FindBox, type FindBoxProps } from "../FindBox/FindBox.tsx";
import type { FindBadge } from "../../../core/find/query.ts";
import { SyncDates } from "../SyncDates/SyncDates.tsx";
import { SYNC_ROWS } from "../SyncDialog/syncFixtures.stories.ts";
import f from "./PlannerHeaderFrame.module.css";
import { PlannerHeader } from "./PlannerHeader.tsx";

const meta = {
  title: "Layout/PlannerHeader",
  component: PlannerHeader,
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "row", padding: 0 },
  },
  decorators: [
    (Story, { parameters }) => (
      <div className={parameters["wide"] ? undefined : f.frame}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof PlannerHeader>;
export default meta;
type Story = StoryObj<typeof meta>;

const releases = [
  { path: "Project\\Release 2", name: "Release 2" },
  { path: "Project\\Release 3", name: "Release 3" },
  { path: "Project\\Release 4", name: "Release 4" },
];
const legend = <Button variant="icon" compact icon="info" label="Legend" />;
const options = <Button variant="icon" compact icon="sliders" label="View options" />;

export const Locked: Story = {
  args: {
    release: "Release 3",
    releasePath: "Project\\Release 3",
    releases,
    lock: { locked: true },
    density: "compact",
    zoom: <BoardZoom percent={100} atMin={false} atMax={false} />,
    legend,
    options,
    upToDate: true,
    onCapacityPlanner: () => undefined,
  },
};

const dates = <SyncDates items={SYNC_ROWS} />;
const editing = { ...Locked.args, lock: { locked: false }, changes: 2, dates };
const LONG = "Release 2027.3 · Checkout, payments and notifications for every market";
const error = "The planner teams' sprints could not be read. Check the connection and try again.";
const light = { globals: { theme: "light" } };

export const LockedLight: Story = { args: Locked.args, ...light };
export const Editing: Story = { args: editing };
export const EditingLight: Story = { args: editing, ...light };
export const LongName: Story = { args: { ...editing, release: LONG } };
export const LongNameLight: Story = { args: LongName.args!, ...light };

export const Loading: Story = { args: { ...Locked.args, loading: true, upToDate: false } };

export const ErrorState: Story = { args: { ...Locked.args, upToDate: false, error } };
export const ErrorStateLight: Story = { args: ErrorState.args!, ...light };

/** A panel wide enough for everything: one row, in the same order. */
export const OneRow: Story = {
  args: { ...editing, release: LONG },
  parameters: { wide: true },
  decorators: [
    (Story) => (
      <div style={{ width: 1360 }}>
        <Story />
      </div>
    ),
  ],
};
export const OneRowLight: Story = { ...OneRow, ...light };

/** A date range as the release: no node is checked. */
export const DateRange: Story = {
  args: { ...Locked.args, release: "1 Mar – 30 Jun 2027", releasePath: undefined },
};

/** The page's header: the release button asks the host to choose, there is no menu. */
export const HostChooses: Story = {
  args: { ...Locked.args, releases: [], onChooseRelease: () => undefined },
};

/** The release menu open. */
export const MenuOpen: Story = {
  args: Locked.args,
  decorators: [
    (Story) => (
      <div style={{ minHeight: 220 }}>
        <Story />
      </div>
    ),
  ],
  play: async ({ canvasElement }) => {
    canvasElement.querySelector<HTMLButtonElement>("button[aria-haspopup=listbox]")?.click();
  },
};

const nothing = () => undefined;
const search = (box: Partial<FindBoxProps> = {}, ticked: FindBadge[] = []) => (
  <>
    <FindBox
      value=""
      onChange={nothing}
      onClear={nothing}
      onEscape={nothing}
      onNext={nothing}
      onPrevious={nothing}
      {...box}
    />
    <BoardFilter
      properties={PROPERTIES}
      filters={ticked.length ? [{ property: "badges", values: ticked }] : []}
      values={values}
      onChange={nothing}
      onClear={nothing}
      onClearAll={() => undefined}
      more={NO_MORE}
      {...(box.disabled ? { disabled: true } : {})}
    />
  </>
);
const chain = {
  value: "api",
  focus: { id: 60295, chain: true },
  result: { count: 3, position: 2, undrawn: false },
};

/** With the search: Capacity planner and Changes are icons in two rows. */
export const Search: Story = { args: { ...Locked.args, search: search() } };
export const SearchLight: Story = { args: Search.args!, ...light };
export const SearchingFiltered: Story = {
  args: {
    ...editing,
    search: search({ value: "saved", result: { count: 12, position: 3, undrawn: false } }, [
      "late",
      "sprint",
    ]),
  },
};
export const SearchingFilteredLight: Story = { args: SearchingFiltered.args!, ...light };
export const SearchingChain: Story = { args: { ...editing, search: search(chain) } };
export const SearchFirstLoad: Story = {
  args: { ...Loading.args, search: search({ disabled: true }) },
};
export const SearchOneRow: Story = {
  args: { ...editing, release: LONG, search: search(chain, ["late"]) },
  parameters: { wide: true },
  decorators: [
    (Story) => (
      <div style={{ width: 1600 }}>
        <Story />
      </div>
    ),
  ],
};
export const SearchOneRowLight: Story = { ...SearchOneRow, ...light };
