import { webviewConfig } from "./vite.webview.mts";

// The Sprint timeline's page (014): its own build next to the sidebar's, into the same folder.
export default webviewConfig("timeline", "src/webview/timeline/main.tsx", false);
