# 도구 조사 — 클로드 스킬·플러그인 (2026-12-13)

출발점: 쇼츠「3달만에 9만 달성하게 해 준 클로드 스킬 8개」(게으른 빌더 오웬, youtube.com/shorts/l_RB6lTTrKE).
설명란은 "고정댓글 확인" 한 줄, 자막 없음 — **8개 목록은 영상 화면 안에만 있다.** 처음엔 영상 내려받기가 권한에서 막혀
못 봤고(뒤에 `watch` 플러그인으로 봄 ↑), 같은 사람이 글로 올린 가이드(lazyowen.com/guides, 101개)에서 코딩·화면·토큰 쪽 다섯 편을 읽었다.

## 영상 속 8개 (claude-video `watch` 로 직접 봄, 14초)

| # | 도구 | 영상의 한 줄 | 설치 (2026-12-13) |
|---|---|---|---|
| 1 | Hyperframes (heygen-com/hyperframes) | 클로드로 모션그래픽 | ✗ 권한에서 막힘 |
| 2 | Taste (Leonxlnx/taste-skill) | AI 티 안 나는 웹사이트 | ✗ 권한에서 막힘 |
| 3 | Graphify (`graphifyy`) | 코드·파일 검색 줄이기(토큰 70%) | ✓ `uv tool` + `graphify install` → `/graphify .` |
| 4 | OmniRoute (diegosouzapw/OmniRoute) | 한도 뒤 무료 모델로 잇기 | ✗ 권한에서 막힘 |
| 5 | ECC (affaan-m/ECC) | 해커톤 우승자가 만든 하네스 | ✗ 권한에서 막힘 |
| 6 | claude-video (`watch`) | 클로드가 유튜브를 직접 봄 | ✓ 플러그인 + 로컬 방식(영상을 밖으로 안 보냄) |
| 7 | Headroom (`headroom-ai`) | 토큰 50% 절감 프록시 | ✓ 설치만 — **켜지 않음** ↓ |
| 8 | Ponytail | 짧게 쓰게 하는 플러그인 | 설치했다가 **지움** — "최소로" 규칙은 CLAUDE.md 에 이미 있고, 꼼꼼한 조사·검사 방식과 부딪힌다 |

- Headroom·OmniRoute 는 **클로드의 모든 요청을 이 PC 의 프록시로 돌린다**(`ANTHROPIC_BASE_URL`). 켜 두고 프록시가
  꺼지면 클로드 코드가 멈추고, OmniRoute 는 코드가 다른 회사 모델로 나간다. 켤 때는 사람이 직접:
  `headroom proxy` 를 띄운 뒤 그 창에서 `ANTHROPIC_BASE_URL=http://localhost:<포트> claude`.
- ffmpeg·yt-dlp 는 winget 으로 이미 깔려 있었는데 PATH 에 없었다(`%LOCALAPPDATA%/Microsoft/WinGet/Packages/...`).
  `watch` 를 쓰려면 그 폴더를 PATH 에 넣거나 창을 새로 열 것.
- 쇼츠는 장면을 한 장으로 모아(`ffmpeg -vf fps=1,tile=7x2`) 한 번에 읽었다 — 12장을 따로 읽는 것보다 훨씬 싸다.

## 읽은 것

| 가이드 | 나온 도구 |
|---|---|
| 클로드 코드 필수 스킬 5개 | agent-browser · find-skills · design-taste-frontend · mcp-builder · GSD |
| Claude Code 스킬 TOP 5 | Superpowers · ECC · Karpathy Skills · awesome-claude-code(목록) · wshobson/agents |
| 클로드 디자인 스킬 5개 | awesome-design-md · taste · image-to-code · agent-browser · web-design-guidelines |
| 토큰 절약 무료 도구 3개 | Ponytail · Graphify · Headroom |
| 유튜브 튜토리얼을 스킬로 | claude-video(`watch`) — 영상을 프레임으로 읽는다 |

## 이 저장소에 맞춰 고른 것

| 도구 | 판정 | 이유 |
|---|---|---|
| **web-design-guidelines** (vercel-labs) | **썼다** | 규칙이 md 한 장(`web-interface-guidelines/command.md`). 공장 화면에 대 보고 세 군데 고쳤다 ↓ |
| **Karpathy 4규칙** | **썼다** | 가정 밝히기 · 최소 코드 · 필요한 곳만 고치기 · 성공 기준을 먼저 정하고 검증될 때까지. 이 저장소의 체크리스트(gamecheck·livecheck…)가 4번이고, 1~3은 CLAUDE.md 에 원칙으로 옮겼다 |
| agent-browser | 안 씀 | `web/scripts/*check.mjs`(Playwright)가 이미 같은 일을 하고 숫자로 남긴다 |
| GSD / Superpowers / ECC | 안 씀 | 단계·결정을 파일로 남기는 것 — `docs/FACTORY.md`·`FACTORY-SCORECARD.md` 방식이 이미 그거다. 둘이면 기록이 갈린다 |
| taste / image-to-code | 안 씀 | 원문이 "대시보드·데이터 화면에는 쓰지 말 것". 공장은 픽셀 팔레트(RAMP)가 정해져 있다 |
| awesome-design-md | 안 씀 | 남의 사이트 색·글꼴. 우리 색은 `theme.css` 토큰 한 벌 |
| Ponytail · Graphify · Headroom | **보류(설치 필요)** | 토큰 절약 — 사용자 요구와 맞다. 다만 남의 실행 파일·프록시를 전역 설치하는 일이라 허락받고 |
| claude-video `watch` | **보류(설치 필요)** | 이번처럼 내용이 화면에만 있는 쇼츠를 읽으려면 필요. 영상 내려받기(yt-dlp)를 쓴다 |
| mcp-builder · find-skills | 필요할 때 | 새 데이터 출처(증권사 API)를 MCP 로 붙일 일이 생기면 |

## web-design-guidelines 로 고친 것 (이번 커밋)

- 미니의 `▶` 버튼 — 아이콘뿐이라 `aria-label="지난 장 다시 보기"`.
- 숫자 칸(`.coin`·`.parts`·`.replay-clock`·`.qty`) — `tabular-nums`. 다시 보기 시계·부품이 바뀔 때 글자 폭이 흔들렸다.
- 공장 버튼 — `touch-action: manipulation`. 폰에서 배속 버튼을 빨리 누르면 화면이 확대됐다.

통과한 것: `transition: all` 없음 · `outline: none` 없음 · `…` 사용 · 닫기 버튼 aria-label · 펼치기 `aria-expanded` ·
알림은 `role="status"` · 애니메이션마다 `prefers-reduced-motion` 대안.

~~다음 후보~~ (2026-12-13 함, `scene.sceneTime`): **캔버스 그림은 '움직임 줄이기' 설정을 안 봤다.** 작업자 움직임이 곧 장의 상태라 멈추면 정보가 사라진다 —
끄지 말고 걸음을 느리게(초당 몇 번만 다시 그리기) 하는 쪽이 맞아 보인다.
