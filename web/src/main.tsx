import { StrictMode, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";

import App from "./App";
import FactoryApp from "./factory/FactoryApp";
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
  if (hash.startsWith("#world")) return <WorldView />;     // 도트 세상(20단계) — 완성되면 #factory 를 갈아 끼운다
  return hash.startsWith("#factory") ? <FactoryApp /> : <App />;
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Root />
  </StrictMode>,
);
