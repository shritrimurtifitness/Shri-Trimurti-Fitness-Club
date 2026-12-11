import { createRoot, hydrateRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";

if ("scrollRestoration" in window.history) {
  window.history.scrollRestoration = "manual";
}

const rootEl = document.getElementById("root")!;
const canHydrateHome =
  window.location.pathname === "/" && rootEl.hasChildNodes();

if (canHydrateHome) {
  hydrateRoot(rootEl, <App />);
} else {
  createRoot(rootEl).render(<App />);
}
