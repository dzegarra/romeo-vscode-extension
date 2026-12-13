import { webviewConfig } from "./vite.webview.mts";

// The project-structure page (049): its own build next to the others, into the same folder.
export default webviewConfig("structure", "src/webview/structure/main.tsx", false);
