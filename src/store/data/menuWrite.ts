import type { BatchItem } from "../../azdo/batch";
import type { UpdateStateResult } from "../../azdo/endpoints/wit";
import type { Reader } from "./reader";
import { landItem, toUpdateResult } from "./readers";
import type { PatchOp, Writer } from "./writes";

/**
 * A write of the sidebar's commands (state, assignee, link, fill) through the writer (036/FR-013):
 * the item the command just read lands in the layer first (a write to an item the layer does not
 * hold fails), then the writer adds `test /rev`, shows the change, rolls back and notifies a refusal.
 */
export async function writeHeld(
  reader: Reader,
  writer: Writer,
  item: BatchItem,
  ops: readonly PatchOp[],
  optimistic?: (d: { fields: Record<string, unknown> }) => void,
): Promise<UpdateStateResult> {
  landItem(reader, item);
  return toUpdateResult(
    await writer.write({ id: item.id, ops, ...(optimistic ? { optimistic } : {}) }),
  );
}
