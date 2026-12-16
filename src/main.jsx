import React from "react";
import ReactDOM from "react-dom/client";
import "./styles.css";
import App from "./App.jsx";
import { LanguageProvider } from "./i18n.jsx";

if (window.parent === window && !window.location.hash && !window.location.search) {
  window.history.replaceState(
    window.history.state,
    "",
    `${window.location.pathname}#/slots`,
  );
}

const syncViewport = () => {
  const height = Math.floor(
    Math.min(
      document.documentElement.clientHeight || window.innerHeight,
      window.visualViewport?.height || Number.POSITIVE_INFINITY,
    ),
  );

  if (height > 0) {
    document.documentElement.style.setProperty("--app-viewport-height", `${height}px`);
  }
  const width = Math.floor(
    Math.min(
      document.documentElement.clientWidth || window.innerWidth,
      window.visualViewport?.width || Number.POSITIVE_INFINITY,
    ),
  );
  if (width > 0) {
    document.documentElement.style.setProperty("--app-viewport-width", `${width}px`);
  }
};

syncViewport();
window.addEventListener("resize", syncViewport, { passive: true });
window.visualViewport?.addEventListener("resize", syncViewport, { passive: true });
window.screen.orientation?.addEventListener?.("change", syncViewport);

ReactDOM.createRoot(document.getElementById("root")).render(
  <LanguageProvider>
    <App />
  </LanguageProvider>,
);
