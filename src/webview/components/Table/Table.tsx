import type { ComponentProps } from "react";
import { Table as KitTable } from "../ui/table/table.tsx";

export {
  TableBody,
  TableCaption,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "../ui/table/table.tsx";

export type TableProps = Omit<ComponentProps<typeof KitTable>, "variant" | "density" | "bordered">;

/** A plain, compact, borderless table: the one look the extension uses. */
export function Table(props: TableProps) {
  return <KitTable variant="default" density="compact" {...props} />;
}
