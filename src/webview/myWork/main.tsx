import "@fontsource-variable/inter";
import "@fontsource-variable/jetbrains-mono";
import "../tokens.css";
import "./page.css";
import { createRoot } from "react-dom/client";
import { App } from "./App.tsx";
import { ErrorBoundary } from "./ErrorBoundary.tsx";
import { MotionRoot } from "../motion.tsx";

const root = document.getElementById("root");
if (root)
  createRoot(root).render(
    <MotionRoot>
      <ErrorBoundary>
        <App />
      </ErrorBoundary>
    </MotionRoot>,
  );
