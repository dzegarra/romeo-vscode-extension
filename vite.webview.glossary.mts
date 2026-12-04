import { webviewConfig } from "./vite.webview.mts";

// The Glossary's page (030): its own build next to the others, into the same folder.
export default webviewConfig("glossary", "src/webview/glossary/main.tsx", false);
