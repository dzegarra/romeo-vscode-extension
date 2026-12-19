import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import { withPhotos } from "../storyPhotos.tsx";
import { Avatar } from "./Avatar.tsx";
import { PersonAvatar } from "./PersonAvatar.tsx";
import { AvatarFace } from "./AvatarFace.tsx";
import styles from "./AvatarStories.module.css";

const meta = {
  title: "Primitives/Avatar",
  component: Avatar,
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "row" },
  },
  decorators: [withPhotos()],
} satisfies Meta<typeof Avatar>;
export default meta;
type Story = StoryObj<typeof meta>;

export const You: Story = { args: { name: "You" } };
export const Colleague: Story = { args: { name: "User 2" } };
export const OtherColleague: Story = { args: { name: "User 3" } };
export const Unassigned: Story = {};
export const SmallYou: Story = { args: { name: "You", size: "sm" } };
export const SmallColleague: Story = { args: { name: "User 2", size: "sm" } };
/** The smallest size (16 px): compact timeline rows only. */
export const ExtraSmallColleague: Story = { args: { name: "User 2", size: "xs" } };
export const ExtraSmallYou: Story = { args: { name: "You", size: "xs" } };
export const ExtraSmallUnassigned: Story = { args: { size: "xs" } };
export const ExtraSmallPhoto: Story = { args: { name: "User 2", person: "key-2", size: "xs" } };
export const ExtraSmallYouWithPhoto: Story = {
  args: { name: "You", person: "key-me", size: "xs" },
};
/** A name that starts with punctuation: initials from letters only. */
export const PunctuationName: Story = { args: { name: "<b>Eve</b>" } };
/** No letter or digit at all: the generic glyph. */
export const NoLetters: Story = { args: { name: "<<>>" } };

/** A photo over the initials, with the 1 px edge line. */
export const Photo: Story = { args: { name: "User 2", person: "key-2" } };
export const SmallPhoto: Story = { args: { name: "User 2", person: "key-2", size: "sm" } };
/** "You" with a photo: the accent ring inside the box (`--ring-width`). */
export const YouWithPhoto: Story = { args: { name: "You", person: "key-me" } };
export const SmallYouWithPhoto: Story = { args: { name: "You", person: "key-me", size: "sm" } };
/** Loading or no photo: the person is known but has none yet; the initials stay. */
export const LoadingOrNoPhoto: Story = { args: { name: "User 3", person: "key-none" } };
export const SmallLoadingOrNoPhoto: Story = {
  args: { name: "User 3", person: "key-none", size: "sm" },
};
/** The image cannot be drawn: it is removed and the initials show. */
export const ImageCannotBeDrawn: Story = { args: { name: "User 2", person: "key-broken" } };
export const SmallImageCannotBeDrawn: Story = {
  args: { name: "User 2", person: "key-broken", size: "sm" },
};
/** A light and a dark photo keep their circle through the edge line. */
export const LightAndDarkPhotos: Story = {
  render: (args) => (
    <>
      <Avatar {...args} name="light" person="key-light" />
      <Avatar {...args} name="dark" person="key-dark" />
      <Avatar {...args} name="light" person="key-light" size="sm" />
      <Avatar {...args} name="dark" person="key-dark" size="sm" />
    </>
  ),
};
/** As the timeline axis overlaps them (-2 px): each keeps its separation line. */
export const TimelineAxisOverlap: Story = {
  render: (args) => (
    <span className={styles.overlap}>
      {["key-me", "key-2", "key-light", "key-dark"].map((key, i) => (
        <span key={key} className={i ? styles.next : undefined}>
          <Avatar {...args} name={key === "key-me" ? "You" : key} person={key} size="sm" />
        </span>
      ))}
    </span>
  ),
};
/** The largest size (44 px), for the person card: initials. */
export const LargeInitials: Story = {
  render: () => <AvatarFace name="User 3" size="lg" />,
};
/** The largest size with a photo. */
export const LargePhoto: Story = {
  render: () => <AvatarFace name="User 2" person="key-2" size="lg" />,
};
/** The largest size for "You" with a photo (inset accent ring). */
export const LargeYouWithPhoto: Story = {
  render: () => <AvatarFace name="You" person="key-me" size="lg" />,
};
/** No letter or digit: the person glyph at 18 px. */
export const LargeNoLetters: Story = {
  render: () => <AvatarFace name="<<>>" size="lg" />,
};

/** `PersonAvatar` (056/D4): the avatar of a person by key, in a row: a photo, no photo yet, and a photo that cannot be drawn. */
export const ByKey: Story = {
  parameters: { frame: 700 },
  render: () => (
    <>
      {[
        ["key-2", "User 2"],
        ["key-none", "User 3"],
        ["key-broken", "User 4"],
        ["key-me", "You"],
      ].map(([key, name]) => (
        <span key={key} style={{ display: "inline-flex", gap: 6, alignItems: "center" }}>
          <PersonAvatar person={key!} name={name!} size="md" />
          <PersonAvatar person={key!} name={name!} size="sm" />
        </span>
      ))}
    </>
  ),
};
