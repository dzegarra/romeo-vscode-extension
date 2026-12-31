import { Lines, ReleaseDialog, type ReleaseDialogProps } from "./ReleaseDialog.tsx";

export type { ReleaseParts } from "./ReleaseDialog.tsx";
export type ReleaseMoveDialogProps = ReleaseDialogProps;

/** "Move to another release" (041/FR-002, FR-010, FR-012): the target, the parts, what happens and one Move. */
export function ReleaseMoveDialog(props: ReleaseMoveDialogProps) {
  return (
    <ReleaseDialog
      {...props}
      title="Move to another release"
      verb="Move"
      waitText="Choose where the work goes to see what moves."
      summary={(plan) => {
        const [writes, group] = plan.summary.split(" · ");
        return writes ? (
          <span>
            <b>{writes}</b> · {group}
          </span>
        ) : null;
      }}
    >
      {({ plan, partRows }) => (
        <>
          {partRows}
          {plan.lines.length > 0 && <Lines label="What happens" lines={plan.lines} />}
        </>
      )}
    </ReleaseDialog>
  );
}
