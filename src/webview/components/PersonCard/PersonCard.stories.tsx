import type { Meta, StoryObj } from "@storybook/react-vite";
import { PopoverCard } from "../Popover/Popover.tsx";
import { componentDocs } from "../storyFrames.tsx";
import { withPhotos } from "../storyPhotos.tsx";
import readme from "./README.md?raw";
import { PersonCard } from "./PersonCard.tsx";

const meta = {
  title: "Overlays/PersonCard",
  component: PersonCard,
  args: {
    card: {
      name: "User 2",
      email: "user2@example.org",
      teams: ["Checkout", "Payments"],
      daysOff: ["Thu 12 – Fri 13"],
    },
    person: "key-2",
  },
  decorators: [
    withPhotos(),
    (Story) => (
      <PopoverCard width={264}>
        <Story />
      </PopoverCard>
    ),
  ],
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "row", padding: 16 },
  },
} satisfies Meta<typeof PersonCard>;
export default meta;
type Story = StoryObj<typeof meta>;

/** The photo at 44 px, the email with its copy button, teams and days off. */
export const WithPhoto: Story = {};
/** A reviewer: the vote and role on the pull request, from the PR card. */
export const Reviewer: Story = {
  args: {
    card: {
      name: "User 2",
      email: "user2@example.org",
      teams: ["Checkout", "Payments"],
      daysOff: ["Thu 12 – Fri 13"],
      reviewer: {
        vote: "wait",
        required: true,
        text: "waits for the author · required",
      },
    },
    pr: 61,
  },
};
/** The copy button after a press: "Copied" for 2 s. */
export const Copied: Story = {
  args: {
    card: { name: "You", email: "you@example.org", teams: ["Checkout"] },
    person: "key-me",
    copied: true,
  },
};
/** No photo: the initials at 44 px on the colour of the name. */
export const NoPhoto: Story = {
  args: {
    card: { name: "User 3", email: "user3@example.org", teams: ["Payments"] },
    person: "key-none",
  },
};
/** No sign-in name known: no email line, no button, and no "unknown" text. */
export const NoEmail: Story = {
  args: { card: { name: "User 4" }, person: "key-none" },
};
