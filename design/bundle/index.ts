// The Boards UI bundle: the components of src/webview/components (the only copy), the design
// harness (Theme, MotionDemo) and the previews. Built into one classic script that assigns
// `window.BoardsUI`, for the design system's previews and the canvas's boards.
export * from "../../src/webview/components/index.ts";
export { Theme } from "./Theme.tsx";
export { MotionDemo } from "./MotionDemo.tsx";
export { Previews } from "../previews.tsx";
