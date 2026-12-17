# 디자인 조사 — 비슷한 장르는 어떻게 했나, 전문가들은 어떤 규칙을 쓰나(2026-12-17)

사용자: "디자인 깔끔하게 제대로 해. 비슷한 류에서 어떻게 했는지 전문가들은 어떤 방식을 쓰고 배치구도는 어떻게 뒀는지 등등."
이 문서는 조사 결과와 **우리 그림이 지킬 규칙**, 그리고 그 규칙으로 잰 지난 목업(3판)의 잘못을 적는다. 그림 규칙의 기준은 이 문서, 크기·색 세부는 `docs/WORLD.md`.

## 1. 조사한 것

| 분야 | 출처 | 가져온 것 |
|---|---|---|
| 3/4 내려다보기 | [gridwright — 3/4 view](https://gridwright.store/blog/three-quarter-view-pixel-art) | 한 격자(16), 큰 물건은 16의 배수. **윗면:앞면 비율 하나를 모든 물건에.** 카메라 쪽 면만 앞면을 보인다 — 위쪽 벽은 앞면 1~2칸, 아래쪽 벽은 윗면만, 옆 벽은 가는 윗면 띠. 빛 하나(왼쪽 위): 윗면 제일 밝게, 앞면 한 단계 어둡게, 그림자는 같은 방향. 외곽선은 전부 있거나 전부 없거나. 사람은 칸보다 크고 발은 칸 아래 줄 |
| 3/4 실내 | [SLYNYRD Pixelblog 35](https://www.slynyrd.com/blog/2021/11/30/pixelblog-35-top-down-interiors) · [Pixelblog 3](https://www.slynyrd.com/blog/2018/3/14/pixelblog-3-graphical-projections-1) | 16×16 칸, 가구도 그 격자 안에서 그려 바닥과 맞물리게. "픽셀아트에서는 **고름이 사실감보다 먼저**." 한 팔레트에서 모든 색 |
| 같은 방 | [sprite-ai — rooms](https://www.sprite-ai.art/gallery/rooms) | 한 방에 기울기가 다른 물건이 섞이면 "에셋 팩을 모아 붙인 방"으로 보인다. 위쪽 벽 띠는 바닥보다 어둡게 — 가구가 기댈 자리 |
| 깔끔하게 | [pixelart.school 용어](https://pixelart.school/learn/pixel-art-terms) · [Make Games 튜토리얼](https://makegames.tumblr.com/post/42648699708/pixel-art-tutorial/amp) · [the-pixel.art 명암](https://the-pixel.art/articles/pixel-art-shading-tutorial/) | 들쭉날쭉(jaggies) 금지 — 선 기울기는 1:1·1:2 처럼 고르게. **모든 점은 덩어리에 속한다**(외톨이 점 = 잡음). 그러데이션·베개 명암 금지, 평평한 면. 그림자는 차갑게·빛은 따뜻하게(색상 이동), 한 색 줄기 3~5단, 전체 색 수를 묶는다 |
| 게임 UX | [Celia Hodent — Gamer's Brain](https://celiahodent.com/video-game-ux-psychology/) · [GDC 강연 정리](https://celiahodent.com/cognitive-psychology-applied-to-user-experience-in-video-games/) | 신호 둘 — **부르는 신호**(눈을 끈다)와 **알리는 신호**(읽히되 눈을 끌지 않는다, 위급할 때만 끈다). 형태가 기능을 말한다. 게슈탈트: 가까움·닮음·공통 영역으로 묶는다. 정보는 눈이 가는 자리에(디제틱) |
| 픽셀 UI | [Spritefy — pixel HUD](https://spritefy.com/blog/pixel-art-game-ui-design) · [pixelart.school — UI](https://pixelart.school/learn/pixel-art-game-ui) · [makko — UI art](https://blog.makko.ai/game-ui-art-for-developers/) · [gamineai — 대비](https://gamineai.com/blog/pixel-art-ui-readability-2026-color-contrast-rules-prevent-store-screenshot-rejection) | 위계가 없으면 아무것도 주인공이 아니다. **늘 보이는 핵심 + 누르면 여는 상세.** 실제 크기에서 읽혀야 한다. 테두리 굵기·모서리 하나. UI 색 띠는 바닥 그림이 빌려 쓰지 못하게 따로. 가장 바쁜 화면을 흑백으로 찍어 본다 |
| 방치형 공장 | [Idle Factory Tycoon](https://apps.apple.com/us/app/idle-factory-tycoon-business/id1303389751) · [Production Line 재무 GUI](https://www.positech.co.uk/cliffsblog/2016/10/19/production-line-early-financial-gui/) · [mini-factory-idle](https://github.com/gok-002/mini-factory-idle-tycoon) | 돈(총액)은 **맨 위 띠**, 조작은 아래. 라인은 세로로 쌓거나 뱀처럼 내려간다. 생산 → 운반 → 판매 세 단계가 화면에서 그대로 보인다. 쉬는 것은 회색. 캔버스(그림)와 DOM(글·단추)을 나눈다 |
| 공장 게임 | [shapez 2 Devlog 013 — visuals](https://steamcommunity.com/games/1318690/announcements/detail/3821928016070944259) | 기둥 넷: **읽힘 · 건물마다 다름 · 같은 무리끼리 같음 · 멋**. 읽힘이 멋을 이긴다. 기능이 같은 무리(벨트·합류·분배)는 같은 디자인 말투. 벨트는 꺾일 때 서로 이어진다 |
| 경영 픽셀 | [Kairosoft](https://en.wikipedia.org/wiki/Kairosoft) · [demagaga — 경영 픽셀 게임](https://www.demagaga.com/2026/06/26/best-indie-management-sims-with-pixel-art-graphics/) | 작고 빽빽한 한 공간, 내려다보기, 사람 몇 명. RimWorld 처럼 그림은 단순하게 두고 깊이는 패널로 |
| 한국어 | [Pixso 게임 UI](https://pixso.net/kr/skills/game-ui-design/) · [Roblox UI·UX](https://create.roblox.com/docs/ko-kr/production/game-design/ui-ux-design) | 정보 계층 — 제일 중요한 것을 먼저. 상황에 맞는 것만 보인다. 밝게 움직이는 것을 아낀다 |

## 2. 우리 규칙(이 조사로 정한 것)

**그림**
1. **격자 16.** 물건 크기는 8의 배수(작은 소품), 큰 것은 16의 배수. 라인 한 줄 = 높이 48(3칸).
2. **윗면:앞면 = 1:2 하나.** 기계(8:16)·상자(3:6)·책상·금고·간판 모두. 섞지 않는다.
3. **빛은 왼쪽 위 하나.** 윗면 = 줄기의 밝은 단, 앞면 = 가운데 단, 그림자 = **오른쪽 아래로 2px, 바닥 어두운 단 한 색**(반투명 덧칠 금지 — 탁해진다).
4. **외곽선은 전부 1px 먹색**(Kenney 말투). 바닥·벽면에는 없다.
5. **외톨이 점 금지.** 바닥 결은 흩뿌린 점이 아니라 타일 무늬(위·왼쪽 밝은 테, 아래·오른쪽 줄눈)로.
6. **색은 줄기로**(어두운 단은 차갑게, 밝은 단은 따뜻하게). 전체 줄기 수를 묶는다 — 바닥·벽돌·나무·강철·상자·놋쇠·종이·오름·내림·내 것(금).
7. **벽은 카메라 쪽만 앞면.** 위쪽 벽 = 앞면 한 칸 반(이름판이 걸리는 자리), 아래쪽 벽 = 윗면 띠만, 옆 벽 = 가는 윗면 띠.
8. **밤(장 밖)은 색 줄기를 바꿔서**(차가운 밤 바닥·꺼진 화면), 반투명 남색을 덮지 않는다.
9. **같은 기능은 같은 말투**(shapez): 벨트 무리(라인 벨트·모음 벨트·큰 벨트)는 같은 칸, 판 무리(명찰·칸 간판·동 이름판)는 같은 종이·놋쇠.

**배치**
10. **맨 위 띠 = 돈**(방치형 관례): 국내·미국 총 평가와 손익, 장 시각, 보기 설정. 통화는 따로.
11. **흐름이 화면에서 보인다**: 라인(생산) → 모음 벨트(운반) → 큰 벨트 → 하역장(나감). 벨트는 꺾일 때 이어진다.
12. **늘 보이는 것 = 라인과 네 숫자**(알리는 신호), **부르는 신호는 드물게**: 경고(유의 종목)·VI·체결된 내 주문만 눈을 끈다.
13. **묶음은 공통 영역으로**: 업종 = 노란 안전선 칸 + 매단 간판. 명찰은 자기 라인 바로 위(가까움).
14. **상세는 누르면**(라인 상세 화면) — 첫 화면에 호가·차트·하루 기록을 꺼내지 않는다.
15. **실제 크기(2배)에서 읽히는지, 흑백으로 바꿔도 위계가 남는지** 본다.

## 3. 지난 목업(3판, `mock_floor.py`)을 규칙으로 잰 것

| 규칙 | 3판 | 고칠 것 |
|---|---|---|
| 2 윗면:앞면 하나 | 기계 6:17, 상자 2:4, 책상 8:8, 간판 2:10 — 제각각 | 전부 1:2 |
| 3 그림자 | 반투명 덧칠, 크기·방향 제각각 | 오른쪽 아래 2px 한 색 |
| 5 외톨이 점 | 바닥 전체에 무작위 점 수천 개 | 타일 무늬로 |
| 1 격자 | 기계 32×23, 상자 8×6, 라인 46 — 격자 밖 | 16 격자, 라인 48 |
| 7 벽 | 동 위 벽이 앞면 4px뿐, 옆 벽이 아래까지 굵은 띠 | 위 벽 앞면 24, 옆 벽 가는 띠 |
| 8 밤 | 미국동에 반투명 남색 | 밤 바닥 줄기 |
| 10 돈은 위 | 총액이 아래 사무동 판에 | 맨 위 띠로 |
| 11 흐름 | 큰 벨트가 하역장과 안 이어짐(사무동 왼쪽에 따로) | 큰 벨트가 꺾여 하역장으로 |

## 4. 4판 결과(`web/art/mock_floor.py` → `screenshots/mock-floor.png`)

- 위 표의 여덟 가지를 다 고쳤다. 맨 위 띠(DOM 자리)에 국내·미국 총액·손익·매수 가능 금액·시각·보기 설정, 동 이름판은 위 벽 앞면에, 미국동은 밤 줄기.
- 큰 벨트 왼쪽 끝이 벽을 지나 하역장으로 내려간다(흐름이 끊기지 않는다). 게시판은 사무동 위 벽에 건다.
- **흑백 확인**(`screenshots/mock-floor-gray.png`): 명찰이 제일 밝아 먼저 읽히고(늘 보이는 핵심), 바닥·벽은 뒤로 물러난다. 손익은 색이 빠져도 부호(+/−)로 읽힌다 — 색에만 기대지 않는다.
- 라인 상세 2판(`mock_line.py` → `screenshots/mock-line.png`)도 같은 붓(`mockkit.py`)으로 다시 그렸다. 흑백에서 금색 내 주문 상자가 혼자 밝고, 경고판은 모양(삼각)으로 읽힌다.
- 라인 상세 3판: 2판은 판 무리가 많아 계기판처럼 읽혔다(규칙 '늘 보이는 것 = 라인 + 숫자 넷'을 어김). 상세는 **첫 화면 라인을 가까이 본 것**이어야 같은 공장으로 읽힌다 — 같은 물건을 키우고, 호가 같은 표도 상자 탑(높이 = 잔량)으로 바꿨다.
- 라인 상세 4판: 3판도 "다시". 상세를 **새 장면**으로 만들면 어떻게 그려도 첫 화면과 다른 곳이 된다. 공장·경영 게임의 흔한 답대로 카메라를 그 자리로 당기고(정수 배율) 자세한 것은 옆 정보 창에 모은다 — 실제 구현도 같은 `PlantScene` 카메라 + DOM 창이라 그림이 두 벌이 안 된다.
- AI 티 걷기(사용자 "모든 디자인에서 ai를 빼", `docs/WORLD.md` 「AI 티 걷기」 그대로 목업 붓에): 타원(PIL `ellipse`) → 반폭 표 원(`mockkit.disc`, 홀수 지름) · 다각형 화살·깃발 → 줄마다 칸 ·
  판·꼬리표·칩·탭·차트 판 → 모서리 깎은 3×3 틀(`frame3`) · 물건(`solid`)도 모서리 한 칸 깎음 · 정보 창 틀에 왼쪽 위 밝은 테 + 아래 그늘 띠 2칸 · 닫기 = 손으로 찍은 7×7 X(13칸 단추, 사방 2칸) ·
  벽 등은 자로 잰 간격이 아니게 · 벽돌 몇 장과 바닥 흠을 고르지 않은 자리에(벽돌은 한 장 통째로 — 점 하나는 고아 픽셀).
- 남은 것: 사용자 확인 뒤 실제 장면(`gen_plant.py`·`PlantScene`)으로 옮기기.
