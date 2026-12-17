/** 라인 하나짜리 공장 — 차트 옆 공장·앱 종목 화면(`SoloFactory`)이 쓴다. 장면은 `#factory` 와 같은 `PlantScene` 한 벌이고,
 *  카메라만 **첫 라인과 그 위 벽 띠**로 잘라 보인다(2026-12-17 창은 걷었다 — 지수는 동 이름판·전광판 몫).
 *  정수 배율만. 움직임 줄이기를 켠 사람에게는 초당 2장만 그린다. 캔버스 그리기(WebGL 아님)라 검사가 그림을 비교할 수 있다. */
import Phaser from "phaser";
import { useEffect, useRef, type ReactNode } from "react";

import { PlantScene, type PlantState } from "./PlantScene";
import { HALL_X, COL_W, ROW_H, TOP } from "./layout";

/** 잘라 보는 칸 — 왼쪽 틀부터 첫 열 세로 벨트까지, 지붕부터 첫 라인 아래 빈 바닥까지(명판 자리 — 작업자를 가리지 않게). */
export const CROP = { x: 0, y: 0, w: HALL_X + COL_W + 4, h: TOP + ROW_H + 30 };
/** 무대 위 글자 자리(잘라 본 칸의 %) — 명판은 라인 아래 바닥. */
export const PLATE_TOP = ((TOP + ROW_H - 6) / (TOP + ROW_H + 30)) * 100;

export function LineStage({ state, zoom, label, children }: {
  state: PlantState; zoom: number; label: string; children?: ReactNode;
}) {
  const host = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<PlantScene | null>(null);
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  const labelRef = useRef(label);
  labelRef.current = label;

  useEffect(() => {
    // 마운트마다 새 그릇 — 개발 모드가 이펙트를 두 번 돌릴 때 앞 게임의 캔버스가 늦게 지워져 둘이 겹치지 않게.
    const el = document.createElement("div");
    host.current!.appendChild(el);
    const scene = new PlantScene();
    scene.props = false;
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
  useEffect(() => { sceneRef.current?.setPlant(state); }, [state]);
  useEffect(() => { (host.current as HTMLDivElement & { __fit?: () => void } | null)?.__fit?.(); }, [zoom]);
  useEffect(() => { host.current?.querySelector("canvas")?.setAttribute("aria-label", label); }, [label]);

  return (
    <div className="lane-stage" style={{ width: CROP.w * zoom, height: CROP.h * zoom }}>
      <div ref={host} className="lane-canvas" />
      {children}
    </div>
  );
}
