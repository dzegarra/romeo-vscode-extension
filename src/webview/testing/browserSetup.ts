// Setup for the "browser" test project (vite.config.mts).
import * as React from "react";

// The tests wrap their own steps in act(), while real browser events (hover, timers) update React
// outside it. React 18 reads IS_REACT_ACT_ENVIRONMENT only to warn: false inside act() warns "not
// configured to support act", true outside it warns "not wrapped in act". So it is true exactly while
// an act() scope is open. React 18 internals: revisit on the move to React 19.
const internals = (
  React as unknown as {
    __SECRET_INTERNALS_DO_NOT_USE_OR_YOU_WILL_BE_FIRED: {
      ReactCurrentActQueue: { current: unknown };
    };
  }
).__SECRET_INTERNALS_DO_NOT_USE_OR_YOU_WILL_BE_FIRED;
Object.defineProperty(globalThis, "IS_REACT_ACT_ENVIRONMENT", {
  configurable: true,
  get: () => internals.ReactCurrentActQueue.current !== null,
});

// Motion prints a notice whenever reduced motion is on, which some tests turn on on purpose.
const warn = console.warn.bind(console);
console.warn = (...args: unknown[]) => {
  if (typeof args[0] === "string" && args[0].startsWith("You have Reduced Motion enabled")) return;
  warn(...args);
};
