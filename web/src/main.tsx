import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import "@fontsource/geist-sans/300.css";
import "@fontsource/geist-sans/400.css";
import "@fontsource/geist-sans/500.css";
import "@fontsource/geist-sans/600.css";
import "@fontsource/geist-mono/300.css";
import "@fontsource/geist-mono/400.css";
import "./styles/global.css";
import "./styles/ios/theme.css";
import "./styles/ios/shell.css";
import "./styles/ios/components.css";
import "./styles/ios/library.css";
import "./styles/ios/ephemeral.css";
import "./styles/ios/home.css";
import "./styles/ios/settings.css";
import "./styles/ios/auth.css";
import "./styles/ios/glass.css";
import "./styles/ios/motion.css";
import { App } from "./App";
import { QueryProvider } from "./components/QueryProvider";
import { AuthProvider, ThemeProvider } from "./lib/auth";
import { ToastProvider } from "./lib/toast";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryProvider>
      <BrowserRouter>
        <ThemeProvider>
          <AuthProvider>
            <ToastProvider>
              <App />
            </ToastProvider>
          </AuthProvider>
        </ThemeProvider>
      </BrowserRouter>
    </QueryProvider>
  </StrictMode>,
);

if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {
      // The app still works without offline caching.
    });
  });
}
