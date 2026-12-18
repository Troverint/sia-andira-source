import { createRoot } from "react-dom/client";
import "@fontsource-variable/plus-jakarta-sans";
import "./styles.css";
import { App } from "./app/App";
import { Workspace } from "./app/Workspace";
const root = document.getElementById("root");
if (root)
	createRoot(root).render(
		location.pathname.startsWith("/workspace") ? <Workspace /> : <App />,
	);
