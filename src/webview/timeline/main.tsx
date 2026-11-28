import "@fontsource-variable/inter";
import "@fontsource-variable/jetbrains-mono";
import "../tokens.css";
import "./page.css";
import { createRoot } from "react-dom/client";
import { MotionRoot } from "../motion.tsx";
import { App } from "./App.tsx";

const root = document.getElementById("root");
if (root)
  createRoot(root).render(
    <MotionRoot>
      <App initialLabelWidth={Number(root.dataset["labelWidth"])} />
    </MotionRoot>,
  );
