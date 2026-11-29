import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { MotionConfig } from "motion/react";
import { BrowserRouter } from "react-router-dom";
import "@fontsource/geist-sans/300.css";
import "@fontsource/geist-sans/400.css";
import "@fontsource/geist-sans/500.css";
import "@fontsource/geist-sans/600.css";
import "@fontsource/geist-sans/700.css";
import "@fontsource/geist-sans/800.css";
import "@fontsource/geist-mono/300.css";
import "@fontsource/geist-mono/400.css";
import "@fontsource/geist-mono/500.css";
import "@fontsource/geist-mono/700.css";
import "./styles/global.css";
import { App } from "./App";
import { QueryProvider } from "./components/QueryProvider";
import { AuthProvider, ThemeProvider } from "./lib/auth";
import { ToastProvider } from "./lib/toast";
import { holdBootShell, releaseBootShell } from "./lib/bootFade";

const rootElement = document.getElementById("root")!;
holdBootShell(rootElement);
createRoot(rootElement).render(
  <StrictMode>
    <QueryProvider>
      <BrowserRouter>
        <ThemeProvider>
          <AuthProvider>
            <ToastProvider>
              <MotionConfig reducedMotion="user">
                <App />
              </MotionConfig>
            </ToastProvider>
          </AuthProvider>
        </ThemeProvider>
      </BrowserRouter>
    </QueryProvider>
  </StrictMode>,
);
releaseBootShell();

if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" }).catch(() => {
      // The app still works without offline caching.
    });
  });
}
