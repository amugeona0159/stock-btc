import "galmuri/dist/galmuri.css";   // 도트 글꼴 — 공장 화면들(물류센터·차트 옆 공장·앱)
import { StrictMode, Suspense, lazy, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";

// 세 화면을 따로 불러온다(지시 14-1) — 한 묶음이면 폰 앱 홈도 공장(Phaser)·차트까지 2.1MB 를 받고서야 떴다.
const App = lazy(() => import("./App"));
const MarketApp = lazy(() => import("./app/MarketApp"));
const PlantView = lazy(() => import("./plant/PlantView"));
import "./theme.css";

/** 화면이 셋이다 — 차트(기본)·공장(`#factory`, `docs/FACTORY.md`)·앱(`#app`, 토스 Open API 위의 우리 앱 껍데기). 라우터 없이 해시로 가른다. */
// 폰 폭으로 처음 열면 앱 홈부터(2026-12-23 사장님, 물어볼것 8) — 폰으로 오는 사람은 거의 계좌를 보러 온다.
// 해시가 비었을 때 **처음 한 번만** 옮긴다. 차트는 `#chart`(앱 아래 탭)로 간다 — 빈 해시로 보내면 다시 앱으로 튕긴다.
if (!window.location.hash && window.innerWidth <= 760) window.history.replaceState(null, "", "#app");

function Root() {
  const [hash, setHash] = useState(window.location.hash);
  useEffect(() => {
    const on = () => setHash(window.location.hash);
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  if (hash.startsWith("#app")) return <Suspense fallback={null}><MarketApp /></Suspense>;
  // 공장 = 도트 세상 물류센터(20단계). 옛 공장(지도·건물·타임머신)은 지웠다 — git 태그 `old-factory`.
  if (hash.startsWith("#world") || hash.startsWith("#factory")) return <Suspense fallback={null}><PlantView /></Suspense>;
  return <Suspense fallback={null}><App /></Suspense>;
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Root />
  </StrictMode>,
);
