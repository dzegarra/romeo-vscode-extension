# RunTimeBar

How long a CI run waited for an agent and ran, as one thin bar.

## Props

`waitMs`, `runMs`, `restMs?` (usual time left of a run going), `scaleMs` (the scale shared by the bars around it, from `timeScale`), `tone` (`green` | `red` | `amber` | `blue`), `going?`, `label` (the real times, tooltip and screen readers).

## Rules

- The wait is hatched, the part that ran has the colour of the result (blue: going or waiting), the usual time left is dashed.
- A wait past the scale is cut first and drawn with a break mark.
- A light runs along a run going; none with reduced motion.
