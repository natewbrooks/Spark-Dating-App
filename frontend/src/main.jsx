// src/main.jsx
import React, { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, HashRouter } from "react-router-dom";

import "./index.css";
import App from "./App.jsx";
import { AuthProvider } from "@contexts/AuthContext.jsx";
import { SocketProvider } from "@contexts/SocketContext.jsx";

// GitHub Pages has no SPA rewrites, so the demo keeps routes in the hash.
const Router = import.meta.env.MODE === "demo" ? HashRouter : BrowserRouter;

const container = document.getElementById("root");

createRoot(container).render(
  <StrictMode>
    <Router>
      <AuthProvider>
        <SocketProvider>
            <App />
        </SocketProvider>
      </AuthProvider>
    </Router>
  </StrictMode>
);