import { StrictMode, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";

import App from "./App";
import FactoryApp from "./factory/FactoryApp";
import "./theme.css";

/** 화면이 둘이다 — 차트(기본)와 공장(`#factory`, `docs/FACTORY.md`). 라우터 없이 해시로 가른다. */
function Root() {
  const [hash, setHash] = useState(window.location.hash);
  useEffect(() => {
    const on = () => setHash(window.location.hash);
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  return hash.startsWith("#factory") ? <FactoryApp /> : <App />;
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Root />
  </StrictMode>,
);
