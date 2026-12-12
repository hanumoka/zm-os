import React from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import "./styles.css";
import "./design.css";
const DevAdmin = React.lazy(() => import("./dev-admin/DevAdmin"));
const root = document.getElementById("root");
if (!root) throw new Error("앱 진입점을 찾지 못했습니다.");
createRoot(root).render(
  <React.StrictMode>
    {/^\/dev-admin\/?$/.test(location.pathname)
      ? <React.Suspense fallback={<div className="zm" role="status">문서를 여는 중…</div>}><DevAdmin /></React.Suspense>
      : <App />}
  </React.StrictMode>,
);
