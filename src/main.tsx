import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App";

// Apply the saved theme before the first paint to avoid a flash.
document.documentElement.dataset.theme = localStorage.getItem("pm.theme") || "dark";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
