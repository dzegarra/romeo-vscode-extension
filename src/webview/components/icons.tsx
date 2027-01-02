import {
  BellOff,
  Calendar,
  Calendar1,
  ChartNoAxesColumn,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronUp,
  ChevronRight,
  Circle,
  CircleAlert,
  CircleCheck,
  CircleX,
  Clock,
  CloudOff,
  Copy,
  Ellipsis,
  Eye,
  FlaskConical,
  ExternalLink,
  EyeOff,
  Folder,
  FolderGit2,
  Funnel,
  GitBranch,
  GitBranchMinus,
  GitCommitHorizontal,
  GitMerge,
  GitPullRequest,
  GitPullRequestClosed,
  GitPullRequestDraft,
  History,
  Hourglass,
  Inbox,
  Layers,
  Info,
  KeyRound,
  Lightbulb,
  Link,
  Plus,
  ListChecks,
  ListChevronsDownUp,
  ListChevronsUpDown,
  ListCollapse,
  Lock,
  LockOpen,
  LogIn,
  Maximize,
  MessageSquare,
  MessageSquarePlus,
  PanelRight,
  RefreshCw,
  Reply,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Timer,
  TreePalm,
  Trash2,
  User,
  Users,
  X,
  TriangleAlert,
  ArrowUp,
  ZoomIn,
  ZoomOut,
  createLucideIcon,
  type LucideIcon,
} from "lucide-react";

/** The Capacity planner's own icon (its tab's `media/icons/capacity-planner-*.svg`, on lucide's 24 px grid). */
const CapacityPlanner = createLucideIcon("capacity-planner", [
  ["circle", { cx: "12", cy: "6", r: "3.75", key: "head" }],
  ["path", { d: "M5.25 15c0-3.3 3-5.25 6.75-5.25s6.75 1.95 6.75 5.25", key: "body" }],
  ["rect", { x: "2.25", y: "17.25", width: "19.5", height: "4.5", rx: "0.75", key: "meter" }],
  [
    "rect",
    {
      x: "3",
      y: "18",
      width: "12",
      height: "3",
      fill: "currentColor",
      stroke: "none",
      key: "load",
    },
  ],
]);

// UI glyphs (lucide, the shadcn/ui icon set). Decorative: the text next to them, or the
// control's aria-label, carries the meaning.
const GLYPHS = {
  calendar: Calendar,
  check: Check,
  "chevron-down": ChevronDown,
  "chevron-left": ChevronLeft,
  "chevron-right": ChevronRight,
  "chevron-up": ChevronUp,
  alert: CircleAlert,
  "alert-triangle": TriangleAlert,
  "arrow-up": ArrowUp,
  circle: Circle,
  "circle-check": CircleCheck,
  "bell-off": BellOff,
  "circle-x": CircleX,
  clock: Clock,
  "cloud-off": CloudOff,
  copy: Copy,
  effort: ChartNoAxesColumn,
  external: ExternalLink,
  eye: Eye,
  "eye-off": EyeOff,
  filter: Funnel,
  flask: FlaskConical,
  folder: Folder,
  "panel-right": PanelRight,
  "folder-git": FolderGit2,
  "git-branch": GitBranch,
  "git-branch-minus": GitBranchMinus,
  "git-commit": GitCommitHorizontal,
  "git-merge": GitMerge,
  "list-checks": ListChecks,
  "git-pr": GitPullRequest,
  "git-pr-closed": GitPullRequestClosed,
  "git-pr-draft": GitPullRequestDraft,
  inbox: Inbox,
  layers: Layers,
  plus: Plus,
  key: KeyRound,
  lightbulb: Lightbulb,
  link: Link,
  "list-collapse": ListCollapse,
  comment: MessageSquare,
  "comment-plus": MessageSquarePlus,
  history: History,
  hourglass: Hourglass,
  reply: Reply,
  lock: Lock,
  unlock: LockOpen,
  "log-in": LogIn,
  more: Ellipsis,
  refresh: RefreshCw,
  search: Search,
  shield: ShieldCheck,
  timer: Timer,
  "days-off": TreePalm,
  trash: Trash2,
  user: User,
  users: Users,
  x: X,
  "zoom-in": ZoomIn,
  "zoom-out": ZoomOut,
  "zoom-reset": Maximize,
  info: Info,
  "fold-level": ListChevronsDownUp,
  "unfold-level": ListChevronsUpDown,
  "calendar-1": Calendar1,
  sliders: SlidersHorizontal,
  "capacity-planner": CapacityPlanner,
} satisfies Record<string, LucideIcon>;

export type GlyphName = keyof typeof GLYPHS;

export function Glyph({
  name,
  size = 16,
  className,
}: {
  name: GlyphName;
  size?: number;
  className?: string;
}) {
  const Svg = GLYPHS[name];
  return (
    <Svg aria-hidden="true" width={size} height={size} strokeWidth={2} className={className} />
  );
}

// Process type icons (the `icon` of a work item type): filled shapes read better at 10 px.
const TYPE_PATHS: Record<string, string> = {
  icon_book: "M5 4h6a1 1 0 0 1 1 1v15a2 2 0 0 0-2-2H5ZM19 4h-6a1 1 0 0 0-1 1v15a2 2 0 0 1 2-2h5Z",
  icon_list: "M4 5h16v3H4zM4 10.5h16v3H4zM4 16h10v3H4z",
  icon_crown: "M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5Z",
  icon_trophy: "M7 4h10v5a5 5 0 0 1-10 0ZM10 15h4v3h3v3H7v-3h3Z",
  icon_test_beaker: "M9 3h6v6l5 10a1.5 1.5 0 0 1-1.3 2H5.3A1.5 1.5 0 0 1 4 19L9 9Z",
  icon_traffic_cone: "M10 3h4l5 17H5ZM3 20h18v1.5H3z",
};

export function TypeGlyph({ icon }: { icon: string }) {
  if (icon === "icon_clipboard")
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <rect x="5" y="4" width="14" height="17" rx="2" fill="currentColor" />
        <path
          d="m9 13 2 2 4-4"
          fill="none"
          stroke="var(--raised)"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
      </svg>
    );
  if (icon === "icon_insect")
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <ellipse cx="12" cy="13.5" rx="5.5" ry="7" fill="currentColor" />
        <path
          d="M12 6.5V3M3 10h3M3 16h3M18 10h3M18 16h3"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
      </svg>
    );
  const d = TYPE_PATHS[icon];
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      {d ? (
        <path d={d} fill="currentColor" />
      ) : (
        <circle cx="12" cy="12" r="6" fill="currentColor" />
      )}
    </svg>
  );
}
