# MetaBadge

A badge under the title of a work item: a tag, or the priority.

## Props

`tag` (the text) or `priority` (the value of the priority field: "1", "2"...; drawn "P1"); `size`: `md` (20 px) | `sm` (16 px), exactly as high as a RefBadge; `title?`.

## Rules

A tag is grey. Priority 1 is red, 2 is amber, every other value is grey. The priority shows only when the setting names a priority field (018 FR-012). The text colours keep 4.5:1 in dark and light.

## Built on

A thin wrapper over `Badge` (baby-ui slug `badge`, `components/ui/badge`): tone neutral, danger (P1) or warning (P2); 20 or 16 px. No CSS module.
