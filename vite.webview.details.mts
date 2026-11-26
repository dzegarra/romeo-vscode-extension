import { webviewConfig } from "./vite.webview.mts";

// The details panel's page (012): its own build next to the sidebar's, into the same folder.
export default webviewConfig("details", "src/webview/details/main.tsx", false);
