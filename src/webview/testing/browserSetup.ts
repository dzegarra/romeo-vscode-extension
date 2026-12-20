// Setup for the "browser" test project (vite.config.mts).
// Tailwind classes (components over baby-ui) need their CSS in the page, as in the webview build.
import "../tailwind.css";
import * as React from "react";

// The tests wrap their own steps in act(), while real browser events (hover, timers) update React
// outside it. React reads IS_REACT_ACT_ENVIRONMENT only to warn: false inside act() warns "not
// configured to support act", true outside it warns "not wrapped in act". So it is true exactly while
// an act() scope is open. React 19 internals: revisit on a React major.
const internals = (
  React as unknown as {
    __CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE: { actQueue: unknown };
  }
).__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE;
Object.defineProperty(globalThis, "IS_REACT_ACT_ENVIRONMENT", {
  configurable: true,
  get: () => internals.actQueue !== null,
});

// Motion prints a notice whenever reduced motion is on, which some tests turn on on purpose.
const warn = console.warn.bind(console);
console.warn = (...args: unknown[]) => {
  if (typeof args[0] === "string" && args[0].startsWith("You have Reduced Motion enabled")) return;
  warn(...args);
};
