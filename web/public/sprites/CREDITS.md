# 그림 출처

## Kenney — CC0 (퍼블릭 도메인)
- `kenney/city.png` — Roguelike Modern City pack (https://kenney.nl/assets/roguelike-modern-city)
- `kenney/indoor.png` — Roguelike Indoor pack (https://kenney.nl/assets/roguelike-indoor-pack)
- 16×16 타일, 1px 간격. 원본의 자홍(#ff00ff) 배경을 투명으로 바꿨다. 라이선스 원문 `kenney/License.txt`.
- 고마움: Kenney Vleugels (www.kenney.nl). 표기는 의무가 아니지만 남긴다.

- `web/art/kenney/tiny-factory.png` — Tiny Factory pack 1.0 (https://kenney.nl/assets/tiny-factory, 받은 곳 https://opengameart.org/content/tiny-factory).
  16×16 칸. `gen_plant.py` 가 칸을 팔레트 격자로 옮겨 `p_tile`(바닥)·`p_worker`(작업자, 모자 색만 바꿈)·`p_seated`(머리·어깨)·`p_cabinet`(서랍장)으로 굽는다.
  생산동의 우리 그림(기계·벨트·선반·상자)도 이 팩의 색을 쓴다. 라이선스 원문 `web/art/kenney/tiny-factory-License.txt`.

## 이 저장소에서 그린 것
- 화면 판·단추 틀(`ui/*.png`, `web/art/gen_frames.py`) — Kenney **Pixel UI Pack**(CC0, https://opengameart.org/content/pixel-ui-pack-750-assets)의
  9칸 판 짜임(깎인 모서리·밝은 윗테·아래 그늘 띠)을 보고 우리 팔레트로 손으로 찍었다. 그 팩의 그림 파일은 들이지 않았다.
- 나머지 시트(`worker`·`guard`·`truck_*`·`forklift_*`·`floor`·`wall`·`backwall`·`dock`·`conveyor`·`rack`·`box`·`pallet`·`beacon`)는
  `web/art/` 의 글자 격자에서 `scripts/build_sprites.py` 로 굽는다. 색은 Kenney 팩에서 뽑은 팔레트(`web/art/palette.txt`) 한 벌.
