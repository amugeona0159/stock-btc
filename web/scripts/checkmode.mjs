/** 검사 모드 켜기 — 게임 지갑(`alerts/game.json`)에 `check: true`.
 *
 *  사용자 게임에서는 코인 새 매수가 빠졌다(토스 종목만, `game.BUYABLE`). 그런데 화면 검사들은 사기 → 라인 → 더 사기 →
 *  전부 팔기 흐름을 **밤에도** 재야 하고, 24시간 열린 시장은 코인뿐이다. 그래서 검사만 이 표시를 켜 코인을 산다
 *  (`game.buyable`). **반드시 지갑을 백업한 뒤에** 부를 것 — 끝나면 백업으로 되돌리므로 사용자 지갑엔 안 남는다. */
import fs from "node:fs";

export function checkMode() {
  const file = new URL("../../alerts/game.json", import.meta.url);
  const body = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : {};
  fs.writeFileSync(file, JSON.stringify({ ...body, check: true }, null, 1));
}
