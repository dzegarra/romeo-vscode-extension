import type { Meta, StoryObj } from "@storybook/react-vite";
import styles from "./IconsFrame.module.css";
import { Glyph, type GlyphName } from "./icons.tsx";

const TIMELINE: GlyphName[] = [
  "zoom-in",
  "zoom-out",
  "zoom-reset",
  "info",
  "fold-level",
  "unfold-level",
  "calendar-1",
  "sliders",
];

function Row({ names }: { names: GlyphName[] }) {
  return (
    <div className={styles.row}>
      {names.map((n) => (
        <span key={n} className={styles.item}>
          <Glyph name={n} size={16} />
          {n}
        </span>
      ))}
    </div>
  );
}

const meta = {
  title: "Markers/Icons",
  component: Row,
} satisfies Meta<typeof Row>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Timeline: Story = { args: { names: TIMELINE } };
