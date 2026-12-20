import { tv, type VariantProps } from "tailwind-variants";

export const radioGroup = tv({
	slots: {
		root: "flex gap-2",
		label: [
			"inline-flex cursor-pointer items-start gap-2.5 text-foreground",
			"has-data-disabled:cursor-not-allowed has-data-disabled:opacity-50",
		],
		// The ring is the primitive itself: Base UI marks it data-checked, bits-ui data-state.
		ring: [
			"relative grid shrink-0 place-items-center rounded-full border-2 before:absolute before:-inset-1.5 before:rounded-full border-muted-foreground/75 bg-background outline-none",
			"transition-[background-color,border-color] duration-(--duration-fast) ease-(--ease-ui-out) hover:border-muted-foreground motion-reduce:transition-none",
			"aria-invalid:border-destructive data-checked:border-primary data-[state=checked]:border-primary",
			"data-checked:hover:border-primary-hover data-[state=checked]:hover:border-primary-hover",
			"focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
		],
		dot: "radio-dot rounded-full bg-primary",
		pill: "hidden",
	},
	variants: {
		variant: {
			default: {},
			// Checked, the ring fills and the dot turns to the label colour: reads at the smallest size.
			solid: {
				ring: "data-checked:bg-primary data-[state=checked]:bg-primary data-checked:hover:bg-primary-hover data-[state=checked]:hover:bg-primary-hover",
				dot: "bg-primary-foreground",
			},
			// Full-width tiles; the checked one edges in the primary colour (read from the radio, which both primitives mark).
			card: {
				label: [
					"flex w-full rounded-xl border border-transparent bg-card px-3.5 py-3 transition-[border-color,scale] duration-(--duration-press) ease-(--ease-ui-out) active:scale-(--press-scale-lg) motion-reduce:transition-none",
					"hover:border-border has-data-checked:border-primary has-data-[state=checked]:border-primary",
				],
			},
			// Menu-style rows: the checked row is tinted, for pickers inside a popover.
			// One highlight glides to the checked row instead of each row tinting itself.
			list: {
				root: "relative isolate gap-0.5",
				// Hover is half the glide's tint, so it never reads as the checked row.
				label: [
					"relative z-1 w-full items-center transition-colors hover:bg-foreground/[0.03]",
					"has-data-checked:font-medium has-data-[state=checked]:font-medium",
				],

				pill: "pointer-events-none absolute top-0 left-0 block rounded-md bg-foreground/[0.06] data-[ready=true]:transition-[translate,width,height,opacity] data-[ready=true]:duration-(--duration-spring-snappy) data-[ready=true]:ease-(--ease-spring-snappy) motion-reduce:transition-none",
			},
		},
		// The ring's top margin centres it on the first line of its label at each size.
		size: {
			sm: { label: "text-xs", ring: "mt-px size-3.5", dot: "size-1.5" },
			default: { label: "text-sm", ring: "mt-0.5 size-4", dot: "size-2" },
			lg: { label: "text-sm", ring: "mt-0 size-5", dot: "size-2.5" },
			xl: { label: "text-base", ring: "mt-0 size-6", dot: "size-3" },
		},
		orientation: {
			vertical: { root: "flex-col" },
			horizontal: { root: "flex-row flex-wrap items-start gap-x-5 gap-y-2" },
			// Responsive columns for `card` items; a column never narrows below 12rem.
			grid: { root: "grid grid-cols-[repeat(auto-fill,minmax(min(12rem,100%),1fr))]" },
		},
	},
	compoundVariants: [
		// Menu rows follow the menu ladder; side by side they size to their label.
		{
			variant: "list",
			size: "sm",
			class: { label: "rounded-md px-2 py-1", pill: "rounded-md" },
		},
		{
			variant: "list",
			size: "default",
			class: { label: "rounded-md px-2 py-1.5", pill: "rounded-md" },
		},
		{
			variant: "list",
			size: "lg",
			class: { label: "rounded-md px-3 py-2", pill: "rounded-md" },
		},
		{
			variant: "list",
			size: "xl",
			class: { label: "rounded-lg px-3 py-2.5", pill: "rounded-lg" },
		},
		// List rows centre their ring; the size's first-line margin is for wrapped labels.
		{ variant: "list", class: { ring: "mt-0" } },
		{
			variant: "list",
			orientation: "horizontal",
			class: { root: "gap-0.5", label: "w-auto" },
		},
		{
			variant: "card",
			orientation: "horizontal",
			class: { label: "w-auto min-w-40 flex-1" },
		},
		{ variant: ["card", "list"], orientation: "grid", class: { root: "gap-2" } },
	],
	defaultVariants: { variant: "default", size: "default", orientation: "vertical" },
});

export type RadioVariant = NonNullable<VariantProps<typeof radioGroup>["variant"]>;
export type RadioSize = NonNullable<VariantProps<typeof radioGroup>["size"]>;
export type RadioOrientation = NonNullable<
	VariantProps<typeof radioGroup>["orientation"]
>;
