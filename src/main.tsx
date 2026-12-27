import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import "./docReader.css";
import App from "./App";
import "./workspace.css";
import "./nodes.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
