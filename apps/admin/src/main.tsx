import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { AdminRouter } from "./app/router";
import "./styles.css";

const root = document.getElementById("root");

if (!root) {
  throw new Error("Could not find the administration panel entry point.");
}

createRoot(root).render(
  <StrictMode>
    <AdminRouter />
  </StrictMode>,
);
