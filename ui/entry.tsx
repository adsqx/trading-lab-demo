import "./inter-latin.css";
import "@fontsource/rajdhani/latin-600.css";
import { render } from "solid-js/web";
import { PublicDemo } from "./PublicDemo";
import "./theme.css";
import "./market-components.css";
import "./mobile-shell.css";
import "./bottom-sheet.css";
import "./public-demo.css";
import "./mobile-flat.css";
import "./polished-ui.css";
import "./desktop-layout.css";
import "./layout-variant.css";
import "./theme-tokens.css";
import "./premium-theme.css";
import "./workspace-rail.css";
import "./controls/controls.css";
import "./workspace-layout.css";

import "./workspace-editorial.css";
import "./workspace-account.css";
import "./workspace-surfaces.css";
import "./portfolio-dashboard.css";

const root=document.getElementById("app");
if(!root)throw Error("Brak kontenera aplikacji.");
render(()=><PublicDemo/>,root);
