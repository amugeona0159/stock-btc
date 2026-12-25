import type {
  EventMark,
  Evidence,
  Forecast,
  IndicatorSpec,
  PatternHit,
  Requested,
  Signal,
  Situation,
} from "../types";
import { directionWords, barsWord, tfWord, verdictWords, whenWords } from "../say";
import type { SymbolPlan } from "../say";
import { More, Numbers } from "./Numbers";
import { CardTabs, useCardTab } from "./Tabs";

function price(value: number | undefined): string {
  if (value === undefined || !Number.isFinite(value)) return "—";
  // 5만짜리 BTC 와 0.4짜리 알트가 같은 화면에 온다. 자릿수를 크기에서 정한다.
  const digits = Math.abs(value) >= 1000 ? 0 : Math.abs(value) >= 1 ? 2 : 6;
  return value.toLocaleString("ko-KR", { maximumFractionDigits: digits });
}

function percent(value: number | undefined, digits = 1): string {
  return value === undefined || !Number.isFinite(value) ? "—" : `${(value * 100).toFixed(digits)}%`;
}

export function SignalCard({ signal, timeframe, basis, plan }: {
  signal: Signal | null;
  /** 이 판단이 선 봉. 안 적으면 어느 질문에 대한 답인지 알 수 없다. */
  timeframe?: string;
  /** 아침 추천이 선 봉. 이것과 다르면 둘은 다른 이야기를 하고 있는 것이다. */
  basis?: string;
  /** 아침 추천이 이 종목을 1·2·3일 각각 어디에 뒀나. **"언제" 에 답하는 자료다.** */
  plan?: SymbolPlan | null;
}) {
  if (!signal) return null;
  // **봉이 다르면 판단도 다르다.** SOLUSDT 가 같은 날 1시간봉에서 '매도'(신뢰 0.26),
  // 일봉에서 '매수'(신뢰 0.92) 였다. 추천은 일봉으로 계산한 것이라 1시간봉을 보면
  // "추천은 사라는데 판단은 팔라네" 로 읽힌다. 둘 다 맞고 질문이 다른 것이다.
  const mismatched = Boolean(timeframe && basis && timeframe !== basis);
  const when = whenWords(plan);
  return (
    <section className="card">
      <h2>
        종합 판단
        {timeframe && <span className="scope">{tfWord(timeframe)} 차트 기준</span>}
      </h2>
      {/* 큰 「매수」 한 낱말은 명령처럼 읽힌다(처음 쓰는 사람 셋 모두, 2026-12-23) — 바로 아래 「반반」과 부딪힌다.
          그래서 「규칙 투표」의 결과라는 것과 참고라는 것을 같은 줄에 붙이고 글자를 줄인다. */}
      <div className="verdict" data-dir={signal.direction}>
        <strong>{signal.direction === 0 ? signal.label : `${signal.label} 쪽`}</strong>
        <span>차트 지표들의 투표 · 참고</span>
      </div>
      {/* **신뢰도 % 를 그대로 내보내지 않는다.** `signals/engine.py` 의 주석대로
          관망일 때의 신뢰도는 "관망이라는 판단"의 신뢰도가 아니라 **쏠림의 크기**다.
          그래서 `관망 · 신뢰도 5%` 는 "규칙들이 거의 완전히 상쇄됐다" 는 뜻인데
          숫자로만 내놓으면 "관망을 5%만 확신한다" 로 정반대로 읽힌다. 실제로 그렇게
          읽혔다. 말로 옮기고 숫자는 아래 접어 둔다. */}
      <p className="plain">{verdictWords(signal.direction, signal.confidence)}.</p>
      {/* 눈금은 그 문장 **바로 밑**이다. 사이에 다른 칸이 끼면 무엇의 눈금인지 흐려진다. */}
      <div className="meter">
        <i style={{ width: `${Math.round(signal.confidence * 100)}%` }} />
      </div>

      {/* **"언제" 에 답한다.** 추천과 판단이 어긋나 보이는 가장 흔한 이유가 지평이고,
          아침 추천은 1·2·3일을 **각각** 봐서 그 답이 서로 다를 수 있다. 안 보여 주면
          "추천은 사라는데 판단은 팔라네" 로만 읽힌다. */}
      {when.length > 0 && (
        <div className="when">
          <div className="group-label" style={{ marginTop: 0 }}>아침 추천(학습 모델)은</div>
          {/* 까닭을 먼저 — 「매도 쪽」 바로 밑에 「살 만한 쪽」이 나와 반대로 읽혔다(지시 10-1, 처음 쓰는 사람 둘). 접지 않는다. */}
          {/* 까닭 한 줄은 접지 않는다(지시 10-1) — 날짜별 줄은 통째로 「자세히」(지시 25-1). */}
          <More className="plain" style={{ marginTop: 0 }}
                lead={<>위 판단은 <b>차트 지표들의 투표</b>, 아침 추천은 <b>지난 자료로 배운 모델</b>의 답이라 어긋날 수 있어요.</>}>
            {when.map((line, i) => (
              <span key={i}>{i > 0 && " "}
                {line.split("**").map((part, j) =>
                  j % 2 === 1 ? <b key={j}>{part}</b> : part)}
              </span>
            ))}
          </More>
        </div>
      )}

      {mismatched && (
        <More className="mismatch">
          이건 <b>{tfWord(timeframe)} 차트</b>를 보고 한 판단이에요. 아침 추천은 <b>{tfWord(basis)} 차트</b>로
          1~3일을 본 것이라 <b>서로 다른 질문의 답</b>이에요 — 어긋나 보여도 둘 중 하나가
          틀린 게 아니에요. 추천과 맞춰 보려면 위에서 <b>{tfWord(basis)}</b>을 골라 보세요.
        </More>
      )}
      <Numbers label="숫자 보기 (쏠림의 크기)">
        <div className="row">
          <span>규칙 쏠림</span>
          <b>{percent(signal.confidence, 0)}</b>
        </div>
        <p style={{ margin: "4px 0 0" }}>
          매수·매도로 넘어가는 문턱은 이 눈금의 24%예요. 그 아래면 관망이고,
          <b> 낮을수록 "약한 관망" 이 아니라 "신호가 없다"</b> 에 가까워요.
        </p>
      </Numbers>
      {/* 까닭 목록은 접는다(지시 25-1 — 판단 탭만 길었다). 결론·한계 줄은 위아래에 그대로. */}
      <details className="reasons-fold">
        <summary className="group-label">그렇게 본 까닭 {Math.min(signal.reasons.length, 8)}가지</summary>
      <ul className="reasons">
        {signal.reasons.slice(0, 8).map((reason) => (
          <li key={reason.key} data-dir={reason.direction}>
            <b />
            <span>{reason.text}</span>
          </li>
        ))}
      </ul>
      </details>
      {/* 한계 한 줄은 접지 않는다(지시 25-1). */}
      <More style={{ marginTop: 10, marginBottom: 0 }}
            lead={<>방향은 동전던지기를 조금 넘게 맞혀요 — <b>따르라는 뜻이 아니에요.</b></>}>
        이건 <b>어느 쪽인가</b>에 대한 규칙들의 투표예요. 위 문장들은 <b>왜 그렇게 봤는지 읽는
        용도</b>예요.
        <b> 이 화면에서 믿을 만한 쪽은 위 칸의 '얼마나 움직일까'예요.</b>
      </More>
    </section>
  );
}

export function ForecastCard({ forecast, timeframe }: { forecast: Forecast | null; timeframe?: string }) {
  if (!forecast) return null;
  const { stat, monteCarlo, ml } = forecast.layers;
  // 80% 구간의 반폭을 현재가 대비 %로. "앞으로 이만큼 움직인다"를 한 숫자로 읽게.
  const wide = stat.bands?.["80"];
  const band80 =
    wide && stat.mid ? ((wide.high - wide.low) / 2 / stat.mid) * 100 : null;

  return (
    <section className="card">
      <h2 title={`${forecast.horizon}봉 뒤`}>{barsWord(forecast.horizon, timeframe)} 뒤 예측</h2>
      {!stat.available ? (
        <p className="formula">{stat.reason}</p>
      ) : (
        <>
          {/* **폭을 맨 위에, 말로.** 이 도구가 실제로 맞히는 건 여기다. 방향은
              훨씬 덜 맞으므로 아래로 내리고 숫자와 함께 접는다. */}
          {band80 !== null && (
            <More className="plain" style={{ marginTop: 0 }}
                  lead={<>앞으로 {barsWord(forecast.horizon, timeframe)} 동안 <b>지금 값에서 ±{band80.toFixed(1)}%</b> 안에서
                    움직일 가능성이 커요 — 어느 쪽으로 갈지는 훨씬 덜 맞아요.</>}>
              <b>이 도구가 실제로 맞히는 건 이 폭이에요.</b>{" "}
              {directionWords(monteCarlo.available ? monteCarlo.probUp : null)}.
              {ml.available
                ? " 학습 모델도 같이 봤어요."
                : " 이 종목·봉은 아직 학습을 안 했어요."}
            </More>
          )}
          {band80 === null && (
            <p className="plain" style={{ marginTop: 0 }}>{directionWords(monteCarlo.available ? monteCarlo.probUp : null)}.</p>
          )}
          <Numbers>
            <div className="rows">
              {stat.bands &&
                Object.entries(stat.bands).map(([level, band]) => (
                  <div className="row" key={level}>
                    <span>{level}% 구간</span>
                    <b>{price(band.low)} ~ {price(band.high)}</b>
                  </div>
                ))}
              {stat.atrBand && (
                <div className="row">
                  <span>ATR 도달범위</span>
                  <b>{price(stat.atrBand.low)} ~ {price(stat.atrBand.high)}</b>
                </div>
              )}
              <div className="row">
                <span>중심 (방향)</span>
                <b>
                  {price(stat.mid)} ({stat.expectedMovePct !== undefined
                    ? `${stat.expectedMovePct >= 0 ? "+" : ""}${stat.expectedMovePct.toFixed(2)}%`
                    : "—"})
                </b>
              </div>
              {monteCarlo.available && (
                <div className="row">
                  <span>상승 확률 (부트스트랩)</span>
                  <b>{percent(monteCarlo.probUp, 1)}</b>
                </div>
              )}
              <div className="row">
                <span>학습 모델</span>
                <b>
                  {ml.available
                    ? `${ml.direction === 1 ? "상승" : ml.direction === -1 ? "하락" : "중립"} ${percent(ml.confidence, 0)}`
                    : "미학습"}
                </b>
              </div>
            </div>
            <p style={{ margin: "6px 0 0" }}>
              구간은 로그수익률 표준편차를 √N 으로 늘린 것이에요. 변동성이 뭉치는 실제
              시장에서는 실제 움직임이 이 구간보다 넓을 때가 많아요 — ATR 범위와 같이 보는 게 좋아요.
            </p>
          </Numbers>
        </>
      )}
    </section>
  );
}

export function PatternCard({ patterns }: { patterns: PatternHit[] }) {
  if (patterns.length === 0) return null;
  return (
    <section className="card">
      <h2>최근 캔들 패턴</h2>
      <div className="pattern-tags">
        {patterns.slice(0, 8).map((hit, index) => (
          <span className="tag" data-dir={hit.direction} key={`${hit.key}-${index}`}>
            {hit.label}
            {hit.bars_ago > 0 ? ` · ${hit.bars_ago}봉 전` : ""}
          </span>
        ))}
      </div>
    </section>
  );
}

interface PickerProps {
  catalog: IndicatorSpec[];
  categories: Array<{ key: string; label: string }>;
  selected: Requested[];
  onChange: (next: Requested[]) => void;
}

export function IndicatorPicker({ catalog, categories, selected, onChange }: PickerProps) {
  const isOn = (key: string) => selected.some((s) => s.key === key);

  const toggle = (key: string) => {
    onChange(
      isOn(key) ? selected.filter((s) => s.key !== key) : [...selected, { key, params: {} }],
    );
  };

  return (
    <section className="card">
      <h2>지표 ({selected.length})</h2>
      <div className="indicator-list">
        {categories.map((category) => {
          const group = catalog.filter((spec) => spec.category === category.key);
          if (group.length === 0) return null;
          return (
            <div key={category.key}>
              <div className="group-label">{category.label}</div>
              {group.map((spec) => (
                <label className="indicator-row" key={spec.key} title={spec.formula}>
                  <input type="checkbox" checked={isOn(spec.key)} onChange={() => toggle(spec.key)} />
                  <span>{spec.name}</span>
                  <em>{spec.pane === "own" ? "별도" : "가격"}</em>
                </label>
              ))}
            </div>
          );
        })}
      </div>
    </section>
  );
}

export function FormulaCard({ specs, selected }: { specs: IndicatorSpec[]; selected: Requested[] }) {
  const shown = specs.filter((spec) => selected.some((s) => s.key === spec.key)).slice(0, 4);
  if (shown.length === 0) return null;
  return (
    <section className="card">
      <h2>공식</h2>
      {/* 첫 화면에 수식이 다 펴져 있었다(지시 24-1) — 이름만 보이고 누르면 펼친다. 지우지 않는다. */}
      <details>
        <summary className="formula" style={{ cursor: "pointer" }}>{shown.map((s) => s.name).join(" · ")} — 공식 보기</summary>
      <div className="rows" style={{ marginTop: 6 }}>
        {shown.map((spec) => (
          <div key={spec.key} style={{ marginBottom: 6 }}>
            <b>{spec.name}</b>
            <p className="formula" style={{ margin: "2px 0 0" }}>
              {spec.formula}
            </p>
            {spec.source && (
              <p className="formula" style={{ margin: "2px 0 0" }}>
                {spec.source}
              </p>
            )}
          </div>
        ))}
      </div>
      </details>
    </section>
  );
}

export function SituationCard({ situation }: { situation: Situation | null }) {
  if (!situation?.available || !situation.regime) return null;
  const r = situation.regime;
  return (
    <section className="card">
      <h2>지금 상황</h2>
      <div className="rows">
        <div className="row">
          <span>시장 국면</span>
          <b>
            {r.volatilityLabel} · {r.trendLabel}
          </b>
        </div>
        <div className="row">
          <span>변동성 백분위</span>
          <b>{(r.volPercentile * 100).toFixed(0)}%</b>
        </div>
        <div className="row">
          <span>ADX</span>
          <b>{r.adx ?? "—"}</b>
        </div>
        <div className="row">
          <span>시점</span>
          <b>{situation.calendar?.text}</b>
        </div>
      </div>
      <More style={{ marginBottom: 0 }}>
        유사구간을 찾을 때 이 축들을 조건으로 써요. 요일·시간대가 수익률을 만든다는 뜻이
        아니라, 비슷한 자리를 고르는 기준이라는 뜻이에요.
      </More>
    </section>
  );
}

// 사건 출처 키(collector.ALL_SOURCES)를 사람 말로. 줄마다 붙는 이름(schema.SOURCES)과 같은 낱말을 쓴다.
const SOURCE_NAME: Record<string, string> = {
  builtin: "내장 사전", detector: "차트 탐지", user: "직접 등록",
  gdelt: "GDELT 뉴스", fred: "FRED 경제지표", finnhub: "Finnhub 뉴스",
};

function EventsCard({
  events,
  sources,
}: {
  events: EventMark[];
  sources: Record<string, { count: number; ok: boolean; error: string }>;
}) {
  const failed = Object.entries(sources).filter(([, v]) => !v.ok);
  return (
    <section className="card">
      <h2>사건 ({events.length})</h2>
      <div className="chips" style={{ marginBottom: 8 }}>
        {Object.entries(sources).map(([key, value]) => (
          <span
            className="tag"
            key={key}
            title={value.error || undefined}
            data-bad={value.ok ? undefined : true}
          >
            {SOURCE_NAME[key] ?? key} {value.ok ? value.count : "실패"}
          </span>
        ))}
      </div>
      {failed.length > 0 && (
        <p className="note warn">
          {failed.map(([key]) => SOURCE_NAME[key] ?? key).join(", ")}에서 사건을 못 받았어요. 나머지 출처로만
          계산한 결과예요.
        </p>
      )}
      <div className="indicator-list">
        {events.slice(0, 60).map((event) => (
          <div className="event-row" key={event.id}>
            <b style={{ opacity: 0.8 + event.severity * 0.2 }}>{/* 바닥 0.8 — 흐린 회색 글 대비 4.5 위(지시 14-2) */}
              {new Date(event.ts).toISOString().slice(0, 10)}
            </b>
            <span>{event.title}</span>
            <em>{event.sourceLabel}</em>
          </div>
        ))}
      </div>
    </section>
  );
}

const CONFIDENCE_COLOR: Record<Evidence["confidence"], string> = {
  strong: "var(--good)",
  moderate: "var(--accent)",
  weak: "var(--warn)",
  contested: "var(--bad)",
};

function EvidenceLibrary({ entries }: { entries: Evidence[] }) {
  const fields = Array.from(new Set(entries.map((e) => e.field)));
  return (
    <section className="card">
      <h2>근거 등록부 ({entries.length})</h2>
      {/* 이 화면은 원래부터 **주장 → 효과 → 한계 → 출처** 로 말이 먼저다.
          머리말만 사람에게 하는 말투로 맞춘다. */}
      <p className="plain" style={{ marginTop: 0 }}>
        이 프로그램이 기대고 있는 방법론과 그 출처예요. 줄을 누르면 <b>무엇이
        밝혀졌는지</b>와 <b>어디까지만 통하는지</b>가 같이 나와요.
      </p>
      <p className="plain">
        앞의 표시가 그 방법이 얼마나 단단한지예요. <b>논쟁 중</b>은 실제로 반대
        결론을 낸 연구가 있다는 뜻이에요 — 감추지 않아요. 기술적 분석의 예측력은
        원래 논쟁적이라, 다 강하다고 적으면 이 목록이 장식이 돼요.
      </p>
      {fields.map((field) => (
        <div key={field}>
          <div className="group-label">
            {entries.find((e) => e.field === field)?.fieldLabel}
          </div>
          {entries
            .filter((e) => e.field === field)
            .map((item) => (
              <details key={item.key} className="evidence">
                <summary>
                  <span
                    className="badge"
                    style={{
                      borderColor: CONFIDENCE_COLOR[item.confidence],
                      color: CONFIDENCE_COLOR[item.confidence],
                    }}
                  >
                    {item.confidenceLabel}
                  </span>
                  {item.claim}
                </summary>
                <p className="formula">
                  <b>효과</b> {item.effect}
                </p>
                <p className="formula">
                  <b>한계</b> {item.limits}
                </p>
                <ul className="sources">
                  {item.sources.map((source) => (
                    <li key={source.title}>
                      {source.url ? (
                        <a href={source.url} target="_blank" rel="noreferrer">
                          {source.title}
                        </a>
                      ) : (
                        source.title
                      )}
                      <em>
                        {" "}
                        — {source.authors} ({source.year}
                        {source.venue ? `, ${source.venue}` : ""})
                      </em>
                    </li>
                  ))}
                </ul>
              </details>
            ))}
        </div>
      ))}
    </section>
  );
}

/**
 * 근거 탭 — 사건 목록과 근거 등록부.
 *
 * 둘 다 스무 줄씩이라 세로로 쌓으면 등록부는 화면 두 번 아래고, 그건 **안 읽는다**는
 * 뜻이다. 이름은 둘 다 두고 하나씩 연다.
 *
 * 두 목록을 여기서 묶는 이유: 탭 상태는 화면의 것이지 `App` 의 것이 아니다.
 * `App` 이 들고 있으면 화면 하나 고칠 때마다 `App` 을 건드리게 된다.
 */
export function ResearchTabs({ events, sources, entries }: {
  events: EventMark[];
  sources: Record<string, { count: number; ok: boolean; error: string }>;
  entries: Evidence[];
}) {
  const [seeing, setSeeing] = useCardTab(["events", "library"]);
  return (
    <>
      <section className="card">
        <h2>뉴스·자료</h2>
        <p className="formula" style={{ marginTop: 0 }}>
          차트가 보여주는 구간에서 잡힌 <b>사건</b>과, 이 도구가 기대고 있는 <b>방법론</b>.
        </p>
        <CardTabs
          label="사건과 근거 등록부 중 무엇을 볼지"
          items={[
            { key: "events", label: `사건 ${events.length}` },
            { key: "library", label: `근거 등록부 ${entries.length}` },
          ]}
          active={seeing}
          onPick={setSeeing}
        />
      </section>

      {seeing === "events" && <EventsCard events={events} sources={sources} />}
      {seeing === "library" && <EvidenceLibrary entries={entries} />}
    </>
  );
}
