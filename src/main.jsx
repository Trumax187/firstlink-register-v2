import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App.jsx";
import CloudRoot from "./cloud/CloudRoot.jsx";
import { cloudEnabled } from "./cloud/firebase.js";
import { setUpInstall } from "./install.js";
import "./styles.css";

setUpInstall();

createRoot(document.getElementById("root")).render(
  <React.StrictMode>{cloudEnabled ? <CloudRoot /> : <App />}</React.StrictMode>
);
