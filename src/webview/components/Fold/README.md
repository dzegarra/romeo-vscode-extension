# Fold

A part of a card or box that opens to its natural height and folds back.

## Props

`open`; `as?`: `div` | `ul`; `className?`; `instantWhenReduced?`; `children`.

## Rules

Present in the page only while open. It clips its content only while it moves, so a hover card or a focus ring inside is not cut at rest.

## Behaviour

Opens as the card's task list does (height and opacity, `CARD_FOLD`); closes with the content fading first. Nothing animates on the first draw. Under reduced motion: a short fade only, or no motion at all with `instantWhenReduced`.
