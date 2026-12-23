# 주문 길 — 확인표(`order.confirm`)까지 가는 모든 길 (2026-12-23 점검)

토스로 나가는 쓰기는 `toss.py` 의 `client.send` 세 곳이고, 그걸 부르는 곳은 `order.confirm` 하나뿐이다(`test_desk_news.py`).
화면에서 그 문까지 가는 길은 아래 아홉 개이고, 전부 **확인표(`SheetView`) → 「보내기」 단추** 두 걸음을 거친다.

| # | 화면 자리 | 부품 | 확인표를 만드는 길 |
|---|---|---|---|
| 1 | 공장 라인 창 「바로 주문」 | `PlantView` → `TradeBox` → `OrderPanel` | `POST /order/preview` |
| 2 | 공장 사무실 「새 종목 사기」 | `PlantView` → `NewBuy` → `OrderPanel` | `POST /order/preview` |
| 3 | 공장 관심 종목(라인 없는 종목) 창 | `PlantView` → `TradeBox` | `POST /order/preview` |
| 4 | 앱 종목 화면 「바로 주문」 | `MarketApp` → `TradeBox` → `OrderPanel` | `POST /order/preview` |
| 5 | 대기 주문 「정정」 | `OrderPanel` 대기 목록 | `POST /order/modify` |
| 6 | 대기 주문 「취소」 | `OrderPanel` 대기 목록 | `POST /order/cancel` |
| 7 | 「조건주문」 새로 | `TradeBox` → `CondPanel` | `POST /order/conditional/preview` |
| 8 | 감시 중 조건주문 「정정」 | `CondPanel` 목록 | `POST /order/conditional/modify` |
| 9 | 감시 중 조건주문 「취소」 | `CondPanel` 목록 | `POST /order/conditional/cancel` |

## 길마다 지키는 것과 그걸 지키는 시험

| 지킬 것 | 어떻게 | 시험 |
|---|---|---|
| 실수로 눌러도 한 번 더 묻는다 | 확인표는 토스에 아무것도 안 보낸다. 보내기는 확인표 번호만 받고, 2분·한 번만 | `test_order_routes_are_local_and_two_step`(새 주문·조건주문), `test_confirm_sends_ticket_once_and_gives_ref`, `test_expired_ticket_is_refused`, 화면 plantcheck P46·appcheck A6 |
| 막히는 것이 있으면 확인표를 안 준다 | 호가 단위·상하한가·판매 가능 수량·반대쪽 대기 주문 | `test_blocking_problems_give_no_ticket`, `test_conditional_rules_block` |
| 1억 원 이상은 확인 칸을 눌러야 나간다 | `highValue` → `confirm(high_ok)` | 새 주문 `test_high_value_needs_mark_and_30억_is_blocked`, **정정·조건주문 `test_every_way_in_keeps_the_high_value_mark_and_the_30억_wall`(이번에 더함)** |
| 30억 원 이상은 확인표를 안 준다 | 토스 한도와 같다 | 위 두 시험 |
| 취소는 그 주문만 | 주문 번호 대신 HMAC `ref`, 조건주문 표지(`c:`)와 섞이지 않는다 | `test_cancel_and_modify_find_order_by_ref_only`, `test_conditional_modify_and_cancel_by_ref_only` |
| 이 PC 에서만 | `_local_only` + `hostguard`(Host·Origin) | `test_order_routes_are_local_and_two_step`, `test_hostguard.py` |
| 가상과 실계좌가 구분된다 | 가상이면 확인표·결과마다 `virtual` + 「가상 토스 — 실제 계좌로는 아무것도 안 나가요」, 보내기 단추 「가상 …」, 앱 노란 띠, 공장 머리줄 도장 | **`test_virtual_toss_is_written_on_every_sheet_and_result`(이번에 더함)**, `test_vtoss.py`, virtualcheck |

## 빈 곳 (남은 것)

- 공장 화면의 「가상 토스」 도장이 작다는 지적(처음 쓰는 사람 셋 모두, 2026-12-23) — 지시 7-2 에서 다룬다.
- 실계좌일 때 확인표에 「실제 계좌」라고 따로 적지는 않는다. 가상이 아닐 때가 기본이라는 생각인데, 바꾸려면 물어볼것에 올린다.
