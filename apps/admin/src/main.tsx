import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { AdminRouter } from "./app/router";
import "./styles.css";

const root = document.getElementById("root");

if (!root) {
  throw new Error("No se encontró el punto de entrada del panel.");
}

createRoot(root).render(
  <StrictMode>
    <AdminRouter />
  </StrictMode>,
);
