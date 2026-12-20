import type { VariantProps } from "tailwind-variants";
import type { dateField } from "@/components/ui/date-field/variants";

export type DatePickerSize = NonNullable<VariantProps<typeof dateField>["size"]>;
