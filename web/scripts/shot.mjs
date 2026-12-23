/** 화면을 실제로 띄워 PNG 로 남긴다.
 *  차트는 캔버스라 DOM 스냅샷으로는 아무것도 못 본다 - 눈으로 볼 그림이 필요하다.
 *  쓰기 전에 uvicorn(8000) 과 vite(5173) 가 떠 있어야 한다. */
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";

/** 「더 보기」 안의 탭(기록·예측 적중률·판단·지표, 지시 17-1)이면 먼저 연다. */
async function openTab(page, btn) {
  if (!(await btn.isVisible())) await page.locator(".tabs .tabs-more").click();
  await btn.click();
}

// 차트는 바이낸스 BTC 1시간봉으로 연다 — 첫 화면 기본값(토스 삼성전자)으로 찍으면 토스 시세가 그림째 커밋된다(약관 제5조 ③).
const URL = process.env.SHOT_URL ?? "http://localhost:5173/#chart?provider=binance&symbol=BTCUSDT&tf=1h";
const API = process.env.SHOT_API ?? "http://127.0.0.1:8000";
const OUT = "../screenshots";

const SHOTS = [
  // 확대해도 세 패널이 같은 구간을 보는지. 이건 그림으로만 확인된다.
  { name: "zoom", width: 1600, height: 950, indicators: [], timeframe: "1d", zoom: 6 },
  { name: "wide", width: 1600, height: 950, indicators: [] },
  { name: "narrow", width: 1280, height: 860, indicators: [] },
  // 일목은 선행스팬이 마지막 봉보다 26봉 앞에 찍혀야 한다. 그건 그림으로만 확인된다.
  { name: "ichimoku", width: 1600, height: 950, indicators: ["일목균형표"], solo: true },
  { name: "levels", width: 1600, height: 950, indicators: ["피보나치 되돌림", "피벗 포인트"], solo: true },
  // 질문 → 예측 경로가 차트에 실제로 그려지는지. 이건 그림으로만 확인된다.
  { name: "predict", width: 1600, height: 950, indicators: [], solo: true,
    ask: "급락 나온 뒤 3일 동안 어떻게 움직였어?" },
  // 근거 탭은 사건과 등록부를 안쪽 탭으로 나눠 놓았다. 열었을 때 사건이 먼저 오는지.
  { name: "research", width: 1600, height: 950, indicators: [], tab: "뉴스·자료",
    waitFor: "text=차트가 보여주는 구간에서" },
  // 판단 탭도 폭이 먼저 오는지. 순서는 그림으로만 확인된다.
  { name: "verdict", width: 1600, height: 950, indicators: [], tab: "판단",
    timeframe: "1d", waitFor: "text=종합 판단" },
  // 학습 성적표는 "이 도구가 자기 한계를 말하는가" 를 보는 화면이다.
  { name: "learn", width: 1600, height: 950, indicators: [], tab: "예측 적중률",
    timeframe: "1d", waitFor: "text=학습 예측" },
  // 추천 목록은 "순위를 오를 순서로 읽게 만드는가" 를 보는 화면이다. 문구가
  // 순위 바로 위에 붙어 있는지는 그림으로만 확인된다.
  { name: "screen", width: 1600, height: 950, indicators: [], tab: "추천",
    timeframe: "1d", waitFor: "text=· 기대가 높은 셋" },
  // **묶음 탭이 실제로 갈아 끼우는지.** 셋을 한 번에 쏟지 않고 이름만 남긴 화면이라,
  // 눌러서 코인이 나오는지가 이 기능의 전부다.
  { name: "screen-coin", width: 1600, height: 950, indicators: [], tab: "추천",
    timeframe: "1d", click: "코인", waitFor: "text=코인 · 기대가 높은 셋" },
  // 추천 줄의 「샀다」를 눌러 진입가·주수 칸이 열리는지. 여기서 장부로 넘어간다.
  { name: "screen-buy", width: 1600, height: 950, indicators: [], tab: "추천",
    timeframe: "1d", waitFor: "text=· 기대가 높은 셋", click: "보유에 적기" },
  // 성적 칸은 오른쪽 띠 맨 아래라 안 내리면 안 찍힌다. **실전과 되돌려 본 것이
  // 한 숫자로 읽히지 않는지**가 이 그림의 전부다 — 합쳐 보이면 그 순간 거짓말이 된다.
  { name: "screen-record", width: 1600, height: 950, indicators: [], tab: "추천",
    timeframe: "1d", waitFor: "text=이 추천이 과거에 맞았나", scrollTo: ".side" },
  // 종목 고르기. 4,300종목을 그리면 브라우저가 멎으므로 잘라 놓았는데, 실제로
  // 잘렸는지와 한글 종목명이 읽히는지는 그림으로만 확인된다.
  { name: "symbols", width: 1600, height: 950, indicators: [], picker: "삼성" },
  // 보유는 "닿았다 — 팔았나?" 가 맨 위에 서는지, 손익이 원화로 읽히는지를 본다.
  { name: "hold", width: 1600, height: 950, indicators: [], tab: "보유",
    waitFor: "text=평가손익" },
  // 알림은 폰에서 제일 자주 여는 화면이다. 규칙 줄이 "이 값이 어디서 나왔는지" 를
  // 말하는지, 명령형이 새어 들어가지 않았는지는 그림으로만 확인된다.
  { name: "alerts", width: 1600, height: 950, indicators: [], tab: "알림",
    click: "걸어 둔 값", waitFor: "text=한 규칙은 한 번만 울려요" },
  // 기록은 날짜별로 묶여 하루치가 한 눈에 내려가는지를 본다. 시각이 왼쪽에 자로
  // 서 있는지, 뒷값 부호가 읽히는지는 그림으로만 확인된다.
  { name: "log", width: 1600, height: 950, indicators: [], tab: "기록",
    click: "그 뒤 값 보기", waitFor: "text=최근" },
];

// 한 장만 다시 찍고 싶을 때. 전부 찍으면 시세를 열세 번 받아 오느라 오래 걸린다.
const ONLY = process.env.SHOT_ONLY;

// **가상 토스 서버에서만 찍는다**(지시 9-2) — 머리줄·보유 탭에 계좌가 실리므로 실계좌로 찍으면 주인 계좌가 공개 저장소에 올라간다.
// 띄우는 법은 virtualcheck 와 같다: 가상 토스(8100) + TOSS_VIRTUAL=http://127.0.0.1:8100 으로 서버(8000).
const acct = await fetch(`${API}/api/factory/account`).then((r) => r.json()).catch(() => null);
if (acct?.virtual !== true) {
  console.error("서버가 가상 토스가 아니에요 — TOSS_VIRTUAL=http://127.0.0.1:8100 으로 띄운 서버에서만 찍어요(실계좌가 그림에 실리지 않게).");
  process.exit(1);
}

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();

for (const shot of SHOTS.filter((s) => !ONLY || s.name === ONLY)) {
  const page = await browser.newPage({
    viewport: { width: shot.width, height: shot.height },
    deviceScaleFactor: 1,
  });
  // 아침 추천의 국내·미국 줄 값은 토스 종가다 — 그림째 커밋되지 않게 값만 비운다(이름·변동 폭은 그대로, 지시 9-2).
  await page.route("**/api/recommend/groups**", async (r) => {
    const j = await (await r.fetch()).json();
    for (const g of j.groups ?? []) if (String(g.provider).startsWith("toss")) for (const it of [...(g.buy ?? []), ...(g.avoid ?? [])]) it.last = null;
    await r.fulfill({ json: j });
  });
  const errors = [];
  // 「Failed to load resource」 만으로는 어느 주소인지 몰라 진짜 오류가 묻혔다(차트 17장 전부에 찍혔다 — 남은것 12).
  // 실패한 응답은 주소로 적고, 정해진 답인 「이 봉으로 학습된 모델이 없어요」(POST /api/learned 404)만 뺀다.
  page.on("console", (m) => m.type() === "error" && !m.text().startsWith("Failed to load resource") && errors.push(m.text()));
  page.on("response", (r) => r.status() >= 400 && !(r.status() === 404 && r.url().includes("/api/learned"))
    && errors.push(`${r.status()} ${r.url()}`));
  page.on("pageerror", (e) => errors.push(String(e)));

  // 서버를 막 띄운 직후 첫 접속은 목록 적재(토스 등)로 30초를 넘긴다 — 기본 30초면 매번 첫 판만
  // 헛실패해서 진짜 실패와 구별이 안 됐다. 넉넉히 기다린다.
  await page.goto(URL, { waitUntil: "networkidle", timeout: 120000 });
  await page.waitForSelector(".pane.main canvas", { timeout: 20000 });
  if (shot.timeframe) {
    // 봉 단추 글은 말이다(1d → 1일, 물어볼것 13-②)
    const TFW = { "1m": "1분", "3m": "3분", "5m": "5분", "15m": "15분", "30m": "30분", "1h": "1시간", "4h": "4시간", "1d": "1일", "1w": "1주" };
    await page.locator(".tf-strip button", { hasText: new RegExp(`^${TFW[shot.timeframe] ?? shot.timeframe}$`) })
      .first().click();
    await page.waitForTimeout(2500);
  }
  // 첫 스냅샷이 와서 값이 찍힐 때까지. 실시간이라 고정 대기로는 못 맞춘다.
  // 탭에 따라 사이드 내용이 달라지므로 항상 있는 상단 가격을 본다.
  await page.waitForFunction(
    () => (document.querySelectorAll(".topbar b").length > 0),
    { timeout: 30000 },
  );

  if (shot.tab) {
    await openTab(page, page.locator(".tabs button", { hasText: shot.tab }).first());
  }
  if (shot.indicators.length || shot.solo) {
    await openTab(page, page.locator(".tabs button", { hasText: "지표" }).first());
  }
  if (shot.solo) {
    // 기본으로 켜져 있는 것들을 끄고 볼 것만 남긴다.
    const on = page.locator(".indicator-row input:checked");
    for (let i = (await on.count()) - 1; i >= 0; i -= 1) await on.nth(i).uncheck();
  }
  for (const label of shot.indicators) {
    await page.locator(".indicator-row", { hasText: label }).first().locator("input").check();
  }
  if (shot.ask) {
    await openTab(page, page.locator(".tabs button", { hasText: "질문하기" }).first());
    await page.fill(".ask-form input", shot.ask);
    await page.locator(".ask-form button").click();
    // 유사구간 검색은 몇 초 걸린다. 답이 뜰 때까지 기다린다.
    await page.waitForSelector(".answer", { timeout: 90000 });
    await page.waitForTimeout(1200);
  }

  if (shot.click) {
    // 눌러야 값이 오는 화면이 있다(기록의 뒷값), 눌러야 열리는 안쪽 탭도 있다.
    // 안 누르면 빈 자리만 찍어 놓고 "안 나온다"고 오해하게 된다.
    for (const label of [].concat(shot.click)) {
      const chip = page.locator(".chip, .rec-hold", { hasText: label }).first();
      // 받은 알림이 없으면 알림 탭은 칸 둘을 안 만든다(남은것 30) — 없는 칸은 누르지 않는다.
      if ((await chip.count()) === 0) { console.log(`  ${shot.name}: 「${label}」 칸 없음 — 누르지 않고 찍어요`); continue; }
      // 기록이 하나도 없는 PC 에서는 「그 뒤 값 보기」가 꺼져 있다 — 그때는 빈 기록 그대로 찍는다(멈추지 않게).
      if (!(await chip.isEnabled())) { console.log(`  ${shot.name}: 「${label}」 꺼짐 — 누르지 않고 찍어요`); continue; }
      await chip.click();
      await page.waitForTimeout(400);
    }
  }

  if (shot.waitFor) {
    // 학습 예측은 모델을 읽고 피처를 만드느라 10초 넘게 걸린다. 안 기다리면
    // 카드가 없는 그림을 찍어 놓고 "안 나온다"고 오해하게 된다.
    await page.locator(shot.waitFor).first()
      .waitFor({ timeout: 60000 }).catch(() => {});
  }

  if (shot.zoom) {
    // RSI·MACD 칸은 처음에 접혀 있다(지시 18-1) — 펴고 찍는다.
    await page.locator('.pane-fold[aria-expanded="false"]').click().catch(() => {});
    await page.waitForSelector(".pane.sub canvas", { timeout: 10000 }).catch(() => {});
    // 메인 차트를 확대한다. RSI·MACD 가 같은 구간으로 따라오는지는 그림으로만 보인다.
    const box = await page.locator(".pane.main").boundingBox();
    await page.mouse.move(box.x + box.width * 0.7, box.y + box.height / 2);
    for (let i = 0; i < shot.zoom; i += 1) {
      await page.mouse.wheel(0, -240);
      await page.waitForTimeout(120);
    }
    await page.waitForTimeout(1200);
    // 세 패널이 실제로 같은 구간을 보고 있는지 숫자로도 남긴다.
    const axes = await page.$$eval(".pane", (panes) =>
      panes.map((p) => {
        const label = p.querySelector(".pane-label")?.textContent ?? "가격";
        const ticks = Array.from(p.querySelectorAll("td, .tv-lightweight-charts *"))
          .map((n) => n.textContent ?? "").filter((t) => /\d/.test(t));
        return { label, first: ticks[0] ?? "", last: ticks.at(-1) ?? "" };
      }),
    );
    console.log("   축:", JSON.stringify(axes));
  }

  if (shot.picker) {
    // 헤더 종목 버튼 → 전체화면 목록. 국내주식 목록은 첫 적재가 오래 걸린다.
    await page.locator(".topbar button", { hasText: "찾기" }).first().click();
    await page.waitForSelector(".picker", { timeout: 10000 });
    await page.locator(".picker-markets .picker-row", { hasText: "국내주식" })
      .first().click();
    await page.waitForTimeout(9000);
    await page.fill(".picker-search input", shot.picker);
    await page.waitForTimeout(3500);
  }

  if (shot.scrollTo) {
    // 오른쪽 띠는 세로로 길다. 아래쪽 카드는 내려야 나온다.
    await page.locator(shot.scrollTo).first()
      .evaluate((el) => el.scrollTo(0, el.scrollHeight));
    await page.waitForTimeout(600);
  }

  await page.waitForTimeout(1800);

  await page.screenshot({ path: `${OUT}/chart-${shot.name}.png` });
  console.log(
    `${OUT}/chart-${shot.name}.png`,
    errors.length ? `errors: ${errors.join(" | ")}` : "ok",
  );
  await page.close();
}

// README 의 앱 그림(지시 9-3). appcheck 의 app-*.png 는 실계좌 서버에서도 찍혀 git 이 무시한다 — 이건 가상일 때만 찍힌다.
if (!ONLY || ONLY === "readme-app") {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 664 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  await page.goto("http://localhost:5173/#app", { waitUntil: "networkidle", timeout: 120000 });
  await page.waitForSelector("[data-account]", { timeout: 30000 });
  await page.waitForTimeout(3000);
  await page.screenshot({ path: `${OUT}/readme-app.png` });
  console.log(`${OUT}/readme-app.png ok`);
  await ctx.close();
}

await browser.close();
