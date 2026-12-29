import s from "./EditFrame.module.css";

export interface EditFrameProps {
  /** The frame shows. It stays mounted when false, so that entering and leaving can move. */
  editing: boolean;
}

/**
 * The amber frame of edit mode (059/FR-002, FR-017): laid over the edges of its positioned parent,
 * so it takes no space and lets every click through.
 */
export function EditFrame({ editing }: EditFrameProps) {
  return (
    <span className={s.root} data-editing={editing} aria-hidden="true">
      <span className={s.sides} />
      <span className={s.top} />
    </span>
  );
}
