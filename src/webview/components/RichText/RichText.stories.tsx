import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { embedImages } from "../../../core/details/images.ts";
import readme from "./README.md?raw";
import { componentDocs, width } from "../storyFrames.tsx";
import { RichText } from "./RichText.tsx";

const meta = {
  title: "Details/RichText",
  component: RichText,
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "column", gap: 12, padding: 8 },
  },
  args: { onOpenLink: fn() },
} satisfies Meta<typeof RichText>;
export default meta;
type Story = StoryObj<typeof meta>;

const INTRO =
  "<p>Returning customers pick one of their saved cards at checkout instead of typing the number again. The card list comes from the payments service; the default card is selected first.</p>";
const LIST =
  "<ul><li>Show the last four digits, the brand and the expiry date.</li><li>An expired card is listed but cannot be picked.</li><li>“Use another card” opens today’s form.</li></ul>";

// A 2 x 2 gray PNG.
const PIXEL =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAFElEQVR4nGNkYGD4z8DAwMgABXAGAB8wAgFoCmFXAAAAAElFTkSuQmCC";

const LONG = Array.from(
  { length: 10 },
  (_, i) =>
    `<p>Paragraph ${i + 1}. The card list comes from the payments service, and the default card is selected first. Cards that expired are listed but cannot be picked, and a card the customer removed on another device disappears at the next load.</p>`,
).join("");

export const Short: Story = {
  decorators: [width(560)],
  args: { label: "Description", html: INTRO + LIST },
};
export const Short760: Story = {
  decorators: [width(760)],
  args: { label: "Description", html: INTRO + LIST },
};
export const LongFolded: Story = {
  decorators: [width(560)],
  args: { label: "Description", html: LONG },
};
export const LongFolded760: Story = {
  decorators: [width(760)],
  args: { label: "Description", html: LONG },
};
/** Opens the fold (the content is taller than 12 lines). */
const unfold: Story["play"] = async ({ canvasElement }) => {
  canvasElement.querySelector<HTMLButtonElement>("button")?.click();
};

export const LongUnfolded: Story = {
  decorators: [width(560)],
  args: { label: "Description", html: LONG },
  play: unfold,
};
export const ListsTableCode: Story = {
  decorators: [width(560)],
  play: unfold,
  args: {
    label: "Acceptance Criteria",
    html:
      "<h3>Cards</h3><ol><li>Given a customer with two saved cards, the default one is selected.</li><li>Given an expired card, it is shown greyed with “Expired 08/26”.</li></ol>" +
      "<blockquote>Expired cards are never charged.</blockquote>" +
      "<table><thead><tr><th>Card</th><th>Expiry</th><th>Pickable</th></tr></thead><tbody><tr><td>Visa 4242</td><td>08/29</td><td>Yes</td></tr><tr><td>Mastercard 4444</td><td>08/26</td><td>No</td></tr></tbody></table>" +
      '<p>Call <code>GET /cards</code> first, then see <a href="https://example.com/docs/cards">the card docs</a>.</p>' +
      "<pre><code>const cards = await api.cards();\nselect(cards.find((c) =&gt; c.default));</code></pre>",
  },
};
export const ListsTableCode760: Story = {
  ...ListsTableCode,
  decorators: [width(760)],
};
export const ImageDownloading: Story = {
  decorators: [width(560)],
  args: {
    label: "Description",
    html: `${INTRO}<p><img src="https://example.visualstudio.com/_apis/wit/attachments/1/card-picker.png"></p>`,
  },
};
export const ImageEmbedded: Story = {
  decorators: [width(560)],
  args: { label: "Description", html: `${INTRO}<p><img src="${PIXEL}"></p>` },
};
export const ImageAsLink: Story = {
  decorators: [width(560)],
  args: {
    label: "Description",
    html: embedImages(`${INTRO}<p><img src="https://example.com/mockup.png"></p>`, {}),
  },
};
export const WithoutLabel: Story = {
  decorators: [width(560)],
  args: { label: "", html: INTRO },
};
export const Empty: Story = {
  decorators: [width(560)],
  args: { label: "Description", html: "" },
};
