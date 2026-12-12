import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@zm/design-system/styles.css";
import "@zm/design-system/design.css";
import DevAdmin from "./dev-admin/DevAdmin";

const root = document.getElementById("root");
if (!root) throw new Error("개발 문서 진입점을 찾지 못했습니다.");
createRoot(root).render(<StrictMode><DevAdmin /></StrictMode>);
