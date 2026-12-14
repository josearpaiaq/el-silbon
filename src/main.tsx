import "./services/amplify"; // must stay first: configures Amplify before anything else uses it
import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App.tsx";
import "@aws-amplify/ui-react/styles.css";
import "./styles/index.css";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
