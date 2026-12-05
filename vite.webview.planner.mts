import { webviewConfig } from "./vite.webview.mts";

// The Release planner's page (032): its own build next to the sidebar's, into the same folder.
export default webviewConfig("planner", "src/webview/planner/main.tsx", false);
