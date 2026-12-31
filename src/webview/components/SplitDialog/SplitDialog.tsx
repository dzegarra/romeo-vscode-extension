import type { FamilyItem } from "../../../core/planner/releaseFamily.ts";
import {
  counted,
  type ReleaseFamily,
  type SplitRow,
  type TreeNode,
} from "../../../core/planner/releaseMove.ts";
import { cx } from "../cx.ts";
import { RefBadge } from "../RefBadge/RefBadge.tsx";
import {
  Lines,
  ReleaseDialog,
  type ReleaseDialogProps,
} from "../ReleaseMoveDialog/ReleaseDialog.tsx";
import d from "../ReleaseMoveDialog/ReleaseMoveDialog.module.css";
import { TypeMarker } from "../TypeMarker/TypeMarker.tsx";
import type { TypeInfo } from "../types.ts";
import { Checkbox } from "../ui/checkbox/checkbox.tsx";
import s from "./SplitDialog.module.css";

export interface SplitDialogProps extends ReleaseDialogProps {
  /** Stories: the PBIs and Bugs ticked on open. */
  defaultTicked?: readonly number[];
}

function Rows({
  rows,
  typeOf,
  toggle,
}: {
  rows: readonly SplitRow[];
  typeOf: (name: string) => TypeInfo;
  toggle: (id: number) => void;
}) {
  // What can go first, then what stays.
  const sorted = [...rows].sort((a, b) => Number(b.selectable) - Number(a.selectable));
  return (
    <div role="group" aria-label="What goes">
      <span className={d.label} aria-hidden="true">
        What goes
      </span>
      {sorted.map((row) => (
        <label key={row.id} className={cx(s.row, !row.selectable && s.off)}>
          <Checkbox
            aria-label={`#${String(row.id)} ${row.title}`}
            checked={row.ticked}
            disabled={!row.selectable}
            onCheckedChange={() => toggle(row.id)}
          />
          <RefBadge kind="item" type={typeOf(row.type)} id={row.id} />
          <span className={s.name} title={row.title}>
            {row.title}
          </span>
          <span className={s.meta}>{row.meta}</span>
        </label>
      ))}
    </div>
  );
}

interface TreeProps {
  family: ReleaseFamily;
  typeOf: (name: string) => TypeInfo;
}

const workOf = (family: ReleaseFamily, node: TreeNode): FamilyItem | undefined =>
  family.items.find((i) => i.id === node.id && (i.level === "requirement" || i.level === "bug"));

/** The Epic and the Feature by name, and their PBIs and Bugs as one count under them. */
function Nodes({
  nodes,
  depth,
  after,
  family,
  typeOf,
}: TreeProps & { nodes: readonly TreeNode[]; depth: number; after: boolean }) {
  return nodes
    .filter((node) => !workOf(family, node))
    .map((node) => {
      const work = node.children.flatMap((child) => workOf(family, child) ?? []);
      const nested = node.children.length > work.length;
      const count = [
        ...counted(
          work.filter((i) => i.level === "requirement"),
          family.levelNames.requirement,
        ),
        ...counted(
          work.filter((i) => i.level === "bug"),
          undefined,
        ),
      ].join(", ");
      // An item that was there already has children of its own, which are not counted.
      const text = !count
        ? after
          ? "Nothing yet"
          : "Nothing"
        : after && node.mark === "joins"
          ? `${count} more than now`
          : count;
      return (
        <div key={node.id ?? `new:${node.type}`}>
          <div className={cx(s.node, depth > 0 && s.child)}>
            {node.id === undefined ? (
              <TypeMarker type={typeOf(node.type)} />
            ) : (
              <RefBadge kind="item" type={typeOf(node.type)} id={node.id} />
            )}
            <span className={s.name} title={node.title}>
              {node.title}
            </span>
            {node.mark === "new" && <span className={s.new}>new</span>}
          </div>
          {nested ? (
            <Nodes
              nodes={node.children}
              depth={depth + 1}
              after={after}
              family={family}
              typeOf={typeOf}
            />
          ) : (
            <div className={cx(s.node, depth > 0 ? s.grandchild : s.child, s.count)}>{text}</div>
          )}
        </div>
      );
    });
}

/** "Split into another release" (041/FR-006 to FR-012): what goes, its parts, the two trees and one Split. */
export function SplitDialog(props: SplitDialogProps) {
  const { family } = props.data;
  const { typeOf } = props;
  return (
    <ReleaseDialog
      {...props}
      title="Split into another release"
      verb="Split"
      waitText="Choose where the work goes to see what can be split."
      summary={(plan, targetName) => {
        if (plan.blocked === "nothingTicked") return `Tick what goes to ${targetName ?? ""}`;
        const [creates, ...moves] = plan.summary.split(", ");
        return creates ? (
          <span>
            <b>{creates}</b>, {moves.join(", ")}
          </span>
        ) : null;
      }}
    >
      {({ plan, targetName, partRows, toggle }) => {
        // What the dialog warns about, and the dates it changes (FR-010, FR-013).
        const lines = plan.lines.filter((line) => ["late", "order", "dates"].includes(line.label));
        return (
          <>
            <Rows rows={plan.rows} typeOf={typeOf} toggle={toggle} />
            {partRows}
            <div>
              <span className={d.label}>Result</span>
              <div className={s.trees}>
                {[
                  { name: family.releaseName, nodes: plan.here, after: false },
                  { name: targetName, nodes: plan.there, after: true },
                ].map((tree) => (
                  <section key={String(tree.after)} className={s.tree} aria-label={tree.name}>
                    <b className={s.release}>{tree.name}</b>
                    <Nodes
                      nodes={tree.nodes}
                      depth={0}
                      after={tree.after}
                      family={family}
                      typeOf={typeOf}
                    />
                  </section>
                ))}
              </div>
            </div>
            {lines.length > 0 && <Lines lines={lines} />}
          </>
        );
      }}
    </ReleaseDialog>
  );
}
