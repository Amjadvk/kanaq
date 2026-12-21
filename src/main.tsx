import "@fontsource-variable/anek-latin/wdth.css";
import "@fontsource/tiro-devanagari-hindi/latin-400.css";
import "@fontsource/tiro-devanagari-hindi/latin-ext-400.css";
import "@fontsource/tiro-devanagari-hindi/latin-400-italic.css";
import "./styles.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { MotionConfig } from "motion/react";
import { App } from "./App";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <MotionConfig reducedMotion="user">
      <App />
    </MotionConfig>
  </StrictMode>,
);
