# Marker

A chip on a card for something the user must know.

## Props

`kind`: `notAssigned` (with `assignee`) | `waiting` (with `ids`, `unreadable?`) | `duplicateOf` | `hasDuplicates` (with `ids`); `onSelectId`.

## Texts

- notAssigned: avatar + "Assigned to User 2"
- waiting: "Waiting for 2: #16, #17" ("and 1 you cannot read" for unreadable ones)
- duplicateOf: "Duplicate of #40"; hasDuplicates: "Has duplicate #29"

## Rules

Neutral chips on `sunken`; waiting on `warning-soft` with the clock in `warning`; not on board on `info-soft`. Text is always `fg`. Ids select the item when it is listed, else open it.

## Built on

A thin wrapper over `Badge` (baby-ui slug `badge`, `components/ui/badge`): tone warning (waiting) or outline; avatar xs. No CSS module.
