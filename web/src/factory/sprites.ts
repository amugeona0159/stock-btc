/** 공장 화면의 픽셀 그림. 전부 여기서 문자 격자로 찍은 원본이다(`docs/FACTORY.md`).
 *  한 글자가 한 픽셀이고 `.` 은 투명이다. 색은 `PAL` 한 벌에서 온다 — 같은 색을
 *  두 곳에 hex 로 적으면 한쪽만 고치게 된다. */

export const PAL: Record<string, string> = {
  wall: "#e7b57c", wallLine: "#d29b5e", wallDark: "#b9824a",
  floor: "#c98a4b", floorLine: "#ad7340", floorDark: "#8f5d33",
  frame: "#3b2a20", metal: "#5d6773", metalLight: "#8a96a3", metalDark: "#3a414b",
  belt: "#2b2f36", beltLine: "#4b525d", screen: "#0f1a14", screenGrid: "#1b2c22",
  up: "#46d160", down: "#ff5a52", flat: "#c9d1d9",
  crate: "#c58b4e", crateDark: "#8f5f31", gold: "#ffcf3f", goldDark: "#c9961a",
  glass: "#8fc7e8", glassLight: "#d6efff", leaf: "#3f9d4a", leafDark: "#2b6e33",
  pot: "#a8552f", red: "#e04a3c", white: "#f4f1ea", wood: "#7a4a2a", woodLight: "#9c6438",
  // 사람
  s: "#f2c9a0", d: "#2a1d16", c: "#3f7fd1", b: "#33415c", k: "#1e1e24", h: "#3a2a1e", y: "#e8b23a",
  o: "#c58b4e", x: "#8f5f31",
};

type Sprite = string[];

export const WORKER: Sprite = [
  "...yyyy...",
  "..yyyyyy..",
  ".yyyyyyyy.",
  "..ssssss..",
  "..sdssds..",
  "..ssssss..",
  "...ssss...",
  "..cccccc..",
  ".cccccccc.",
  ".sccccccs.",
  ".sccccccs.",
  "..cccccc..",
  "..bbbbbb..",
  "..bb..bb..",
  "..bb..bb..",
  ".kkk..kkk.",
];

/** 두 팔을 머리 위로 — 상자를 들어 올리는 자세. */
export const WORKER_LIFT: Sprite = [
  "s..yyyy..s",
  "s.yyyyyy.s",
  "syyyyyyyys",
  "c.ssssss.c",
  "c.sdssds.c",
  "cdssssssc.",
  ".c.ssss.c.",
  "..cccccc..",
  "..cccccc..",
  "..cccccc..",
  "..cccccc..",
  "..cccccc..",
  "..bbbbbb..",
  "..bb..bb..",
  "..bb..bb..",
  ".kkk..kkk.",
];

/** 사장(나). 모자 대신 머리카락, 넥타이. */
export const BOSS: Sprite = [
  "..hhhhhh..",
  ".hhhhhhhh.",
  ".hssssssh.",
  "..sdssds..",
  "..ssssss..",
  "...ssss...",
  "..bbrrbb..",
  ".bbbrrbbb.",
  ".sbbrrbbs.",
  ".sbbbbbbs.",
  "..bbbbbb..",
  "..kk..kk..",
];

export const PLANT: Sprite = [
  "..LL.L..",
  ".LlLLlL.",
  "LlLlLLlL",
  ".LLlLlL.",
  "..lLLl..",
  "...ll...",
  ".PPPPPP.",
  ".PPPPPP.",
  "..PPPP..",
];

export const TROPHY: Sprite = [
  "GGGGGGG",
  "GgGGGgG",
  ".GGGGG.",
  "..GGG..",
  "...G...",
  "..GGG..",
  ".WWWWW.",
];

const SPRITE_COLORS: Record<string, string> = {
  L: PAL.leaf, l: PAL.leafDark, P: PAL.pot, G: PAL.gold, g: PAL.goldDark, W: PAL.wood, r: PAL.red,
};

export function drawSprite(
  ctx: CanvasRenderingContext2D, sprite: Sprite, x: number, y: number,
  swap: Record<string, string> = {}, flip = false,
) {
  const w = sprite[0].length;
  for (let row = 0; row < sprite.length; row++) {
    const line = sprite[row];
    for (let col = 0; col < w; col++) {
      const ch = line[col];
      if (ch === ".") continue;
      ctx.fillStyle = swap[ch] ?? SPRITE_COLORS[ch] ?? PAL[ch] ?? "#ff00ff";
      ctx.fillRect(x + (flip ? w - 1 - col : col), y + row, 1, 1);
    }
  }
}

/** 작업자 모자·옷 색. 라인마다 달라야 줄이 구별된다. */
export const CREW = [
  { y: "#e8b23a", c: "#3f7fd1" }, { y: "#d9534f", c: "#5cb85c" },
  { y: "#5bc0de", c: "#8e5ad1" }, { y: "#f0ad4e", c: "#d1603f" },
  { y: "#7cc576", c: "#3f9dd1" }, { y: "#b07cd6", c: "#d1a33f" },
  { y: "#4fb3a9", c: "#c74f7a" }, { y: "#e06666", c: "#4f6fc7" },
];
