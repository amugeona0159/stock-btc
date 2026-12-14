import "galmuri/dist/galmuri.css";   // 도트 글꼴 — 공장 화면들(물류센터·차트 옆 공장·앱)
import { StrictMode, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";

import App from "./App";
import MarketApp from "./app/MarketApp";
import WorldView from "./world/WorldView";
import "./theme.css";

/** 화면이 셋이다 — 차트(기본)·공장(`#factory`, `docs/FACTORY.md`)·앱(`#app`, 토스 Open API 위의 우리 앱 껍데기). 라우터 없이 해시로 가른다. */
function Root() {
  const [hash, setHash] = useState(window.location.hash);
  useEffect(() => {
    const on = () => setHash(window.location.hash);
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  if (hash.startsWith("#app")) return <MarketApp />;
  // 공장 = 도트 세상 물류센터(20단계). 옛 공장(지도·건물·타임머신)은 지웠다 — git 태그 `old-factory`.
  if (hash.startsWith("#world") || hash.startsWith("#factory")) return <WorldView />;
  return <App />;
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Root />
  </StrictMode>,
);
