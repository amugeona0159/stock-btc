/** 공장 화면의 픽셀 그림. 전부 여기서 문자 격자로 찍은 원본이다(`docs/FACTORY.md`).
 *  한 글자가 한 픽셀이고 `.` 은 투명이다. 색은 `PAL` 한 벌에서 온다 — 같은 색을
 *  두 곳에 hex 로 적으면 한쪽만 고치게 된다. */

/** 재질마다 명암 램프 하나. 어두운 쪽은 보라·파랑으로, 밝은 쪽은 노랑으로 색상을 돌린다
 *  (휴 시프팅, `docs/ANALYSIS.md` 3-2). 밝기만 바꾸면 그림이 진흙색이 된다.
 *  **새 색을 hex 로 더하지 말 것** — 램프 안에서 고른다. 그게 그림이 한 세계로 보이는 이유다. */
export const RAMP = {
  wood: ["#3b2027", "#6b3a2e", "#9c5b3a", "#c98a4b", "#e8b874"],
  wall: ["#a8653f", "#cf8f5a", "#e7b57c", "#f6d6a0"],
  metal: ["#1f2433", "#3a4256", "#5d6b80", "#8fa1b3", "#c8d6df"],
  green: ["#1d3b33", "#2f6a45", "#4f9a4f", "#8fcf63"],
  red: ["#3d1a2a", "#7a2a35", "#c0453c", "#ec7b55"],
  gold: ["#7a4a1a", "#c9861f", "#f2c03a", "#fff1a8"],
  sky: ["#2f4f7a", "#4f86b0", "#7fb7d9", "#d4ecf7"],
  skin: ["#a8644a", "#e0a47a", "#f6cfa3"],
  chalk: ["#16302a", "#1f4237", "#f4e9d0"],
  // 벚꽃(도쿄 2단계). 어두운 쪽은 보라로, 밝은 쪽은 노랑으로 틀었다 — 다른 램프와 같은 규칙.
  bloom: ["#8a3f6a", "#e0849f", "#fbd6d2"],
};

export const PAL: Record<string, string> = {
  wall: RAMP.wall[2], wallLine: RAMP.wall[1], wallDark: RAMP.wall[0], wallLight: RAMP.wall[3],
  floor: RAMP.wood[3], floorLine: RAMP.wood[2], floorDark: RAMP.wood[1], shadow: RAMP.wood[2],
  frame: RAMP.wood[0], plate: RAMP.wood[1], plateLight: RAMP.wood[2],
  metal: RAMP.metal[2], metalLight: RAMP.metal[3], metalShine: RAMP.metal[4], metalDark: RAMP.metal[1],
  belt: RAMP.metal[0], beltLine: RAMP.metal[1], screen: RAMP.chalk[0], screenGrid: RAMP.chalk[1],
  up: RAMP.green[3], down: RAMP.red[3], flat: RAMP.metal[3],
  crate: RAMP.wood[3], crateDark: RAMP.wood[1], crateLight: RAMP.wood[4],
  gold: RAMP.gold[2], goldDark: RAMP.gold[1], goldLight: RAMP.gold[3],
  glass: RAMP.sky[2], glassLight: RAMP.sky[3], glassDark: RAMP.sky[1],
  leaf: RAMP.green[2], leafDark: RAMP.green[1], pot: RAMP.red[1], red: RAMP.red[2],
  white: RAMP.chalk[2], wood: RAMP.wood[1], woodLight: RAMP.wood[2],
  board: RAMP.chalk[1],
  // 사람
  s: RAMP.skin[2], S: RAMP.skin[1], d: RAMP.wood[0], c: RAMP.sky[1], b: RAMP.metal[1],
  k: RAMP.metal[0], h: RAMP.wood[0], y: RAMP.gold[2], o: RAMP.wood[3], x: RAMP.wood[1],
};

type Sprite = string[];

export const WORKER: Sprite = [
  "...yyyy...",
  "..yyyyyy..",
  ".yyyyyyyy.",
  "..ssssss..",
  "..sdssdS..",
  "..sssssS..",
  "...sssS...",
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
  { y: RAMP.gold[2], c: RAMP.sky[1] }, { y: RAMP.red[2], c: RAMP.green[2] },
  { y: RAMP.sky[2], c: RAMP.red[1] }, { y: RAMP.gold[1], c: RAMP.metal[2] },
  { y: RAMP.green[3], c: RAMP.sky[0] }, { y: RAMP.wall[3], c: RAMP.red[2] },
  { y: RAMP.metal[3], c: RAMP.green[1] }, { y: RAMP.red[3], c: RAMP.metal[1] },
];
