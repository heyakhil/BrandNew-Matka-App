import React from "react";
import { createRoot } from "react-dom/client";
import { SnackbarProvider, wrapComponent } from "react-snackbar-alert";
import { App } from "./App";
import { SnackbarMessage } from "./components/molecules";
import "./styles.css";
import "./pager.css";

const SnackbarApp = wrapComponent(App);

createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <SnackbarProvider
      component={SnackbarMessage}
      position="top"
      timeout={4500}
      dismissable
      pauseOnHover
      progressBar
    >
      <SnackbarApp />
    </SnackbarProvider>
  </React.StrictMode>
);
