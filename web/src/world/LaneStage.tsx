/** 레인 하나짜리 물류센터 — 차트 옆 공장·앱 종목 화면(`SoloFactory`)이 쓴다. 장면은 큰 센터와 같은 `CenterScene` 한 벌.
 *
 *  센터 전체(사무동 + 레인 + 마당 + 도로)를 다 보이면 세로로 길어서, **레인과 그 도크·댄 트럭까지만** 잘라 보인다(사무동 모니터가 살짝 걸린다).
 *  정수 배율만. 움직임 줄이기를 켠 사람에게는 초당 2장만 그린다. 캔버스 그리기(WebGL 아님)라 검사가 그림을 비교할 수 있다. */
import Phaser from "phaser";
import { useEffect, useRef, type ReactNode } from "react";

import { CenterScene, type WorldState } from "./CenterScene";
import { OFFICE_W, ROW, T } from "./layout";

/** 잘라 보는 칸 — 사무동 끝 두 칸부터 레인 끝까지, 지붕부터 댄 트럭 끝까지. */
export const CROP = { x: (OFFICE_W - 2) * T, y: 0, w: 9 * T, h: (ROW.yard + 5) * T };

export function LaneStage({ state, zoom, label, children }: {
  state: WorldState; zoom: number; label: string; children?: ReactNode;
}) {
  const host = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<CenterScene | null>(null);
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  const labelRef = useRef(label);
  labelRef.current = label;

  useEffect(() => {
    // 마운트마다 새 그릇 — 개발 모드가 이펙트를 두 번 돌릴 때 앞 게임의 캔버스가 늦게 지워져 둘이 겹치지 않게.
    const el = document.createElement("div");
    host.current!.appendChild(el);
    const scene = new CenterScene();
    sceneRef.current = scene;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const game = new Phaser.Game({
      type: Phaser.CANVAS, parent: el, pixelArt: true, backgroundColor: "#15131b", banner: false,
      width: CROP.w * zoomRef.current, height: CROP.h * zoomRef.current, scene: [scene],
      scale: { mode: Phaser.Scale.NONE },
      fps: reduced ? { target: 2, forceSetTimeOut: true } : undefined,
    });
    const fit = () => {
      const cm = scene.cameras?.main;
      if (!cm) return;
      const z = zoomRef.current;
      game.scale.resize(CROP.w * z, CROP.h * z);
      cm.setZoom(z).setBounds(CROP.x, CROP.y, CROP.w, CROP.h).centerOn(CROP.x + CROP.w / 2, CROP.y + CROP.h / 2);
    };
    game.events.once("ready", () => {
      game.canvas.setAttribute("role", "img");
      game.canvas.setAttribute("aria-label", labelRef.current);
      scene.events.on("built", fit);
      fit();
    });
    (el as HTMLDivElement & { __fit?: () => void }).__fit = fit;
    return () => { game.destroy(true); el.remove(); sceneRef.current = null; };
  }, []);
  useEffect(() => { sceneRef.current?.setWorld(state); }, [state]);
  useEffect(() => { (host.current as HTMLDivElement & { __fit?: () => void } | null)?.__fit?.(); }, [zoom]);
  useEffect(() => { host.current?.querySelector("canvas")?.setAttribute("aria-label", label); }, [label]);

  return (
    <div className="lane-stage" style={{ width: CROP.w * zoom, height: CROP.h * zoom }}>
      <div ref={host} className="lane-canvas" />
      {children}
    </div>
  );
}
