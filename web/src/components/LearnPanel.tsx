import { useEffect, useState } from "react";

import { learn, recommend } from "../api";
import type { GateStatus, Learned, LearningState, RecommendGroup, TrainReport } from "../types";
import { bandWords, directionWords } from "../say";
import { More, Numbers } from "./Numbers";
import { CardTabs, useCardTab } from "./Tabs";

const HORIZONS = [
  { label: "5봉", value: 5 },
  { label: "10봉", value: 10 },
  { label: "20봉", value: 20 },
  { label: "60봉", value: 60 },
];

function pct(value: number | null | undefined, digits = 1): string {
  return value === null || value === undefined || !Number.isFinite(value)
    ? "—"
    : `${(value * 100).toFixed(digits)}%`;
}

function signed(value: number | undefined, digits = 3): string {
  return value === undefined || !Number.isFinite(value)
    ? "—"
    : `${value >= 0 ? "+" : ""}${value.toFixed(digits)}`;
}

interface Props {
  learned: Learned | null;
  busy: boolean;
  error: string | null;
  note: string | null;
  skipped: Array<{ symbol: string; reason: string }>;
  onTrain: (horizon: number) => void;
}

export function LearnPanel({ learned, busy, error, note, skipped, onTrain }: Props) {
  const [horizon, setHorizon] = useState(10);
  const report = learned?.report;

  // **여기서 한 번에 받아 둔다.** 예전에는 카드가 각자 받아 갔는데, 그러면 그 카드가
  // 빈지를 밖에서 알 수 없다 — 눌러도 아무것도 안 나오는 탭이 생긴다는 뜻이다.
  // 둘 다 기록 파일 하나를 읽는 것뿐이라 실패해도 화면이 막힐 이유가 없다.
  const [auto, setAuto] = useState<LearningState | null>(null);
  const [gate, setGate] = useState<GateStatus | null>(null);
  useEffect(() => {
    learn.state().then(setAuto).catch(() => setAuto(null));
    learn.gate().then(setGate).catch(() => setGate(null));
  }, []);

  // 지평에서의 80% 밴드 반폭을 현재가 대비 %로. "이만큼 움직인다"를 한 숫자로.
  const low = learned?.bands?.p10?.at(-1)?.value;
  const high = learned?.bands?.p90?.at(-1)?.value;
  const band =
    low !== undefined && high !== undefined && learned?.last
      ? ((high - low) / 2 / learned.last) * 100
      : null;
  // 이 모델의 밴드가 검증에서 실제로 몇 %를 담았나. 목표는 80%.
  const coverage = report?.coverage?.[`${report?.horizon}:80`];

  // 카드 넷이 세로로 쌓여 있었다 — 320px 짜리 띠에서 성적표는 스크롤 네 번 아래다.
  // **첫 칸은 「학습 예측」이다**: 이 화면에서 지금 답을 하는 것은 그것뿐이고
  // 나머지 셋은 "그 답을 얼마나 믿을 만한가" 쪽이다.
  const cards = [
    ...(learned ? [{ key: "forecast", label: "학습 예측" }] : []),
    ...(auto?.available ? [{ key: "auto", label: "자동 학습" }] : []),
    ...(report ? [{ key: "report", label: "성적표" }] : []),
    ...(gate?.available && gate.holdout ? [{ key: "gate", label: "기권 규칙" }] : []),
  ];
  const [showing, setShowing] = useCardTab(cards.map((c) => c.key));

  return (
    <>
      <section className="card">
        <h2>예측 적중률</h2>
        {/* 첫 줄만 — 처음 보이는 것은 결론과 숫자(지시 13). */}
        <More style={{ marginTop: 0 }}>
          지금 상황(지표 28가지)·비슷했던 과거 구간·지난 사건·관심도(위키백과 조회수)를 넣고,
          그 뒤 실제로 어떻게 움직였는지를 배워요. 과거 사례를 그대로 답으로 쓰지 않고 <b>그 사례를
          얼마나 믿을지</b>까지 배우는 거예요. 여러 종목을 모아 배우고, 평소 변동 폭으로 잡은 범위보다
          못 맞히면 그 범위를 대신 써요.
        </More>
        <div className="chips">
          {HORIZONS.map((item) => (
            <button
              key={item.value}
              className="chip"
              data-active={horizon === item.value}
              disabled={busy}
              onClick={() => setHorizon(item.value)}
            >
              {item.label} 뒤
            </button>
          ))}
        </div>
        <button
          style={{ marginTop: 10, width: "100%" }}
          disabled={busy}
          onClick={() => onTrain(horizon)}
        >
          {busy ? "학습 중 (1~2분 걸려요)" : "여러 종목을 모아 학습"}
        </button>
        {note && <p className="note warn">{note}</p>}
        {skipped.length > 0 && (
          <p className="note">
            빠진 종목: {skipped.map((item) => item.symbol).join(", ")}
          </p>
        )}
        {error && <p className="error" style={{ marginTop: 10 }}>{error}</p>}

        {/* 「얼마나 맞았나」를 보러 왔는데 숫자가 없었다(하루 써 보기 d12) — 이 종목은 모델이 없어서다. 까닭과 갈 곳을 말한다. */}
        {!report && (
          <>
            <p className="note">
              이 종목·봉으로 학습한 모델은 없어요. 대신 아침 추천이 실제로 얼마나 맞았는지예요(자세한 표는 「추천」 탭 맨 아래).
            </p>
            <RecommendRecord />
          </>
        )}
        {cards.length > 1 && <div className="group-label">무엇을 볼지</div>}
        <CardTabs label="학습 화면에서 무엇을 볼지" items={cards}
                  active={showing} onPick={setShowing} />
      </section>

      {showing === "forecast" && learned && !learned.available && (
        <section className="card">
          <h2>학습 예측</h2>
          <p className="formula" style={{ marginBottom: 0 }}>{learned.reason}</p>
        </section>
      )}

      {showing === "forecast" && learned?.available && (
        <section className="card">
          <h2>학습 예측</h2>
          {/* **폭이 먼저다.** 채점해 보면 밴드는 잘 맞고 방향은 반반에 가깝다.
              방향을 위에 두면 이 화면이 실제보다 잘하는 것처럼 읽힌다. */}
          {/* 폭 한 줄만 보이고 적중·방향은 「자세히」(지시 26-2 — 폰 첫 화면이 글로 찼다). 덜 맞는 모델이면 그 한계는 접지 않는다. */}
          <More className="plain" style={{ marginTop: 0 }}
                lead={band !== null ? <>배운 대로라면 {learned.horizon}봉 뒤에 <b>지금 값에서 ±{band.toFixed(1)}%</b> 안에 있을 가능성이 커요.
                  {coverage !== undefined && coverage < 0.75 && bandWords(coverage) && <> 이 모델은 지금까지 {bandWords(coverage)} — 목표보다 덜 맞고 있어, 이 범위는 그만큼 덜 믿어야 해요.</>}</>
                  : <>{directionWords(learned.probUp)}.</>}>
            {band !== null && coverage !== undefined && coverage >= 0.75 && bandWords(coverage) && (
              <>이 모델은 지금까지 {bandWords(coverage)} — 목표만큼 맞고 있어요.{" "}</>
            )}
            {/* 방향은 이 도구가 약한 쪽이다. 숫자는 접는다 — 표로 늘어놓으면 폭과 같은 무게로 읽힌다. */}
            {band !== null && <>{directionWords(learned.probUp)}.</>}
            {learned.abstain
              ? " 그래서 오를지 내릴지는 보여 주지 않아요."
              : learned.directionBeatsBaseline === false
                ? " 다만 이 모델의 방향은 기준선을 못 넘어 참고만 할 값이에요."
                : ""}
          </More>
          <Numbers>
            <div className="rows">
              <div className="row">
                <span>현재 변동성 (ATR)</span>
                <b>{learned.atrPct}%</b>
              </div>
              <div className="row">
                <span>쓰고 있는 것</span>
                <b style={{ color: learned.source === "blend" ? "var(--good)" : "var(--warn)" }}>
                  {learned.sourceLabel}
                </b>
              </div>
              <div className="row">
                <span>{learned.horizon}봉 뒤 중앙</span>
                <b>
                  {learned.expectedMovePct !== undefined && learned.expectedMovePct !== null
                    ? `${learned.expectedMovePct >= 0 ? "+" : ""}${learned.expectedMovePct.toFixed(2)}%`
                    : "—"}
                </b>
              </div>
              <div className="row">
                <span>상승 비중</span>
                <b>{pct(learned.probUp, 0)}</b>
              </div>
              {learned.direction !== undefined && !learned.abstain && (
                <div className="row">
                  <span>방향 분류</span>
                  <b>
                    {learned.direction === 1 ? "상승" : learned.direction === -1 ? "하락" : "중립"}{" "}
                    {pct(learned.directionConfidence, 0)}
                    {learned.directionBeatsBaseline === false && (
                      <span style={{ color: "var(--bad)" }}> · 기준선 이하</span>
                    )}
                  </b>
                </div>
              )}
            </div>
          </Numbers>
          {learned.abstain && (
            <p className="note warn">
              <b>오를지 내릴지는 보여 주지 않아요.</b> {learned.abstainReason}
            </p>
          )}
          {learned.verdict && <p className="note warn">{learned.verdict}</p>}
        </section>
      )}

      {showing === "gate" && <GateCard state={gate} />}

      {showing === "auto" && <AutoLearnCard state={auto} />}

      {showing === "report" && report && <ReportCard report={report} />}
    </>
  );
}

function AutoLearnCard({ state }: { state: LearningState | null }) {
  if (!state?.available) return null;
  const top = state.champions.slice(0, 6);
  // 옆 띠는 좁다. 프로바이더 이름은 여섯 줄 내내 같으니 떼고 종목·봉만 남긴다.
  const short = (target: string) => target.split(":").slice(1).join(" ");

  return (
    <section className="card">
      <h2>매일 도는 자동 학습</h2>
      {/* **말이 먼저.** 이 카드는 원래 skill 숫자 표였는데, 그 값이 무슨 뜻인지
          아는 사람에게만 읽히는 화면이었다. 무슨 일이 있었는지를 문장으로 먼저 낸다. */}
      <p className="plain" style={{ marginTop: 0 }}>
        매일 한 번, 지금 쓰는 모델을 새 자료로 다시 학습하고, 설정을 <b>하나만</b> 바꾼
        모델과 성적을 견줘요. 뚜렷하게 이겼을 때만 갈아 끼워요 — 아니면 잡음만으로 매일
        모델이 바뀌어요.
      </p>
      <p className="plain">
        지켜보는 {state.tracked}자리 가운데 <b>{state.learned}자리</b>에서 배운 것이
        쓸모가 있었어요.
        {/* 남는 자리가 없을 때 "나머지는" 이라고 쓰면 없는 것을 있다고 말하게 된다. */}
        {state.tracked > state.learned
          ? <> 나머지는 <b>학습 모델 대신</b> 기본값(평소 변동 폭)을 써요 — 못 이긴 모델을
              쓰면 더 나쁜 답이 나오기 때문이에요.</>
          : <> 못 이긴 자리가 생기면 그 자리는 학습 모델 대신 기본값(평소 변동 폭)을 써요.</>}
        {state.updated && <> 마지막으로 돈 것은 {state.updated.slice(0, 10)}이에요.</>}
      </p>
      <Numbers>
        <div className="rows">
          <div className="row">
            <span>마지막 실행</span>
            <b>{state.updated?.slice(0, 16).replace("T", " ") ?? "—"}</b>
          </div>
          <div className="row">
            <span>추적 대상</span>
            <b>
              {state.tracked}개{" "}
              <span style={{ color: "var(--text-dim)" }}>· 기준선 넘음 {state.learned}개</span>
            </b>
          </div>
          <div className="row">
            <span>누적 시험 / 승격</span>
            <b>
              {state.trials}번{" "}
              <span style={{ color: "var(--text-dim)" }}>/ {state.promotions}번</span>
            </b>
          </div>
          <div className="row">
            <span>승격 마진</span>
            <b>{signed(state.promoteMargin ?? 0.002)}</b>
          </div>
        </div>
        <div className="group-label">지금의 챔피언</div>
        <div className="rows">
          {top.map((item) => (
            <div className="row" key={item.target}>
              <span>
                {short(item.target)}
                <span style={{ color: "var(--text-dim)" }}> 지평 {item.config.horizon}</span>
              </span>
              <b style={{ color: item.learned ? "var(--good)" : "var(--text-dim)" }}>
                {signed(item.skill ?? undefined, 4)}
                <span style={{ color: "var(--text-dim)" }}> · {item.trials}회</span>
              </b>
            </div>
          ))}
        </div>
      </Numbers>

      {state.recent.length > 0 && (
        <>
          <div className="group-label">최근 겨룬 기록</div>
          <div className="rows">
            {state.recent.slice(0, 6).map((trial, i) => (
              <div className="row" key={`${trial.at}-${i}`}>
                <span>
                  {trial.at.slice(5, 10)} {short(trial.target)}
                </span>
                <b style={{ color: trial.promoted ? "var(--good)" : "var(--text-dim)" }}>
                  {trial.promoted ? "승격" : "유지"}
                  <span style={{ color: "var(--text-dim)" }} title={trial.change}> · {changeWords(trial.change)}</span>
                </b>
              </div>
            ))}
          </div>
        </>
      )}

      <p className="formula" style={{ marginTop: 10 }}>{state.note}</p>
    </section>
  );
}

/** 모델이 없는 종목에서도 「얼마나 맞았나」에 숫자로 답한다(하루 써 보기 d12 — 두 사람 다 숫자를 못 봤다).
 *  추천 탭의 「이 추천이 과거에 맞았나」와 같은 값(`record`)·같은 말(`bandWords`)이다 — 따로 세지 않는다. */
function RecommendRecord() {
  const [rows, setRows] = useState<RecommendGroup[] | null>(null);
  useEffect(() => { recommend.groups(1).then((r) => setRows(r.groups)).catch(() => setRows([])); }, []);
  const live = (rows ?? []).filter((g) => (g.record?.n ?? 0) > 0 && bandWords(g.record?.bandHit));
  if (!rows) return null;
  if (!live.length) return <p className="plain">아직 채점할 추천이 없어요.</p>;
  return (
    <div className="rows">
      {live.map((g) => (
        <p className="plain" key={g.key} style={{ margin: "4px 0" }}>
          <b>{g.label}</b> — {bandWords(g.record?.bandHit)} ({g.record?.n}번 채점)
        </p>
      ))}
    </div>
  );
}

/** 겨룬 설정 이름을 말로(「peer_count 11→4」가 그대로 나갔다 — 지시 19-3 하루 써 보기). 원문은 title 에 남긴다. */
const SETTING: Record<string, string> = {
  neighbours: "비슷한 구간 수", horizon: "몇 봉 뒤", window: "보는 봉 수", folds: "나눠 시험한 횟수", peer_count: "같이 배운 종목 수",
};
function changeWords(change?: string | null): string {
  if (!change) return "";
  return change.replace(/([a-z_]+)\s/g, (m, k: string) => (SETTING[k] ? `${SETTING[k]} ` : m));
}

function ReportCard({ report }: { report: TrainReport }) {
  const h = String(report.horizon);
  const skill = report.skill[h];
  const blendSkill = report.blendSkill?.[h];
  const volSkill = report.volSkill?.[h];
  const weight = report.weights?.[h];
  const coverage = report.coverage[`${h}:80`];

  return (
    <section className="card">
      <h2>학습 성적표</h2>
      <div className="rows">
        <div className="row">
          <span>학습 표본</span>
          <b>
            {report.rows.toLocaleString("ko-KR")}행 · {report.folds}겹 검증
          </b>
        </div>
        <div className="row">
          <span>모은 종목</span>
          <b>{report.symbols?.join(", ") ?? "—"}</b>
        </div>
        <div className="row">
          <span>변동성으로 폭을 맞춰 나아진 정도</span>
          <b style={{ color: (volSkill ?? 0) > 0 ? "var(--good)" : "var(--text-dim)" }}>
            {signed(volSkill)}
          </b>
        </div>
        <div className="row">
          <span>모델 단독</span>
          <b style={{ color: skill > 0 ? "var(--good)" : "var(--bad)" }}>{signed(skill)}</b>
        </div>
        <div className="row">
          <span>기준선과 섞은 결과</span>
          <b style={{ color: (blendSkill ?? 0) > 0 ? "var(--good)" : "var(--bad)" }}>
            {signed(blendSkill)}
            {weight !== undefined && (
              <span style={{ color: "var(--text-dim)" }}> (모델 {Math.round(weight * 100)}%)</span>
            )}
          </b>
        </div>
        <div className="row">
          <span title={report.coverageMethod
                  ? "앞 구간으로 밴드 여유를 정하고, 그 뒤 구간에서 실제로 몇 %가 안에 들었는지 센 값이에요"
                  : "밴드 여유를 정한 같은 자료로 센 값이에요 — 다시 학습하면 뒤 구간에서 따로 잰 값이 나와요"}>
            80% 밴드 실제 적중{report.coverageMethod ? "" : " (학습 자료 안에서 잰 값)"}
          </span>
          <b>{pct(coverage, 1)}</b>
        </div>
        <div className="row">
          <span>방향 정확도</span>
          <b>
            {pct(report.directionAccuracy, 1)}
            <span style={{ color: "var(--text-dim)" }}>
              {" "}
              / 기준선 {pct(report.directionBaseline, 1)}
            </span>
          </b>
        </div>
      </div>

      <p className="formula" style={{ marginTop: 10 }}>
        점수는 <b>기준선 대비 개선율</b>이에요. 0이면 기준선과 같고, 음수면 더 나빠요.
        모델 단독이 지더라도 기준선과 섞으면 이기는 일이 흔해요 — 섞는 비중은 앞 구간에서
        고른 뒤 다음 구간에 쓰므로, 이 점수는 실제로 쓸 때와 같은 방법으로 잰 성적이에요.
        <br />
        <b>수치는 작아요.</b> +0.005 는 "변동성으로 폭을 잡는 것보다 0.5% 낫다" 는 뜻이지
        방향을 맞힌다는 뜻이 아니에요. 짧은 지평의 방향 예측은 문헌에서도 잡음에 가까워요.
      </p>

      {report.importance.length > 0 && (
        <>
          <div className="group-label">모델이 많이 본 입력</div>
          <div className="rows">
            {report.importance.slice(0, 8).map((item) => (
              <div className="row" key={item.feature}>
                <span>{item.feature}</span>
                <b>{item.score.toFixed(4)}</b>
              </div>
            ))}
          </div>
        </>
      )}
    </section>
  );
}

function GateCard({ state }: { state: GateStatus | null }) {
  if (!state?.available || !state.holdout) return null;
  const { withoutRule, withRule, n, coverage } = state.holdout;

  return (
    <section className="card">
      <h2>잘 안 맞는 상황에서는 예측을 내지 않아요</h2>
      <p className="formula" style={{ marginTop: 0 }}>
        과거 판을 쌓아 <b>맞은 판과 틀린 판을 조건별로 갈라</b> 보고, 거기서 나온 규칙을
        <b> 한 번도 안 본 구간</b>에서 확인한 것만 써요. 짧은 지평의 방향은 문헌에서도
        잡음에 가까워요. 그래서 더 잘 맞히려 하기보다, 틀리기 쉬운 때 예측을 내지 않는 쪽을 택했어요.
      </p>
      <div className="rows">
        <div className="row">
          <span>지금 쓰는 규칙</span>
          <b>{state.label ?? "—"}</b>
        </div>
        <div className="row">
          <span>규칙 없이 (안 본 구간)</span>
          <b>{pct(withoutRule, 1)}</b>
        </div>
        <div className="row">
          <span>규칙 적용</span>
          <b style={{ color: withRule > withoutRule ? "var(--good)" : "var(--bad)" }}>
            {pct(withRule, 1)}
            <span style={{ color: "var(--text-dim)" }}>
              {" "}
              · {n}판 · {pct(coverage, 0)} 만 말함
            </span>
          </b>
        </div>
        <div className="row">
          <span>세운 가설 / 최종구간 열어 본 횟수</span>
          <b>
            {state.trials ?? "—"}개 / {state.holdoutLooks ?? "—"}번
          </b>
        </div>
      </div>
      <p className="formula" style={{ marginTop: 10 }}>
        가설 수와 최종 구간을 열어 본 횟수를 같이 적어요. 수백 개를 세우면 그중 하나는
        반드시 이기고, 마지막 확인 구간도 자주 열어 볼수록 성적이 실제보다 좋게 나와요 — 그걸 숨기면 이 표가
        실제보다 좋아 보여요.
      </p>
    </section>
  );
}
