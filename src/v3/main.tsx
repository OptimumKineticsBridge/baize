import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "../styles.css";
import "./v3.css";
import { V3App } from "./V3App";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <V3App />
  </StrictMode>
);
