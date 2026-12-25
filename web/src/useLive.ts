import { useCallback, useEffect, useRef, useState } from "react";

import type { Candle, IndicatorResult, Requested, SeriesOutput, Signal } from "./types";
import { withToken } from "./api";

type Status = "idle" | "connecting" | "live" | "error" | "static";

interface Options {
  provider: string;
  symbol: string;
  timeframe: string;
  indicators: Requested[];
  enabled: boolean;
}

interface State {
  candles: Candle[];
  indicators: IndicatorResult[];
  signal: Signal | null;
  status: Status;
  error: string | null;
}

// 반쯤 열린 채 죽은 연결(와이파이 끊김)은 onclose 가 안 온다 — 15초마다 묻고 40초 동안 아무것도 못 받으면
// 다시 붙는다(지시 10-4: 세 시간 켜 두기에서 차트가 멈춘 값을 「실시간」 불과 함께 2분간 보였다).
const PING_MS = 15_000;
const STALE_MS = 40_000;

const EMPTY: State = {
  candles: [],
  indicators: [],
  signal: null,
  status: "idle",
  error: null,
};

/** 봉 하나를 덮어쓰거나 뒤에 붙인다. 서버의 upsert 와 같은 규칙이라야
 *  새로고침 전후로 화면이 같다. */
function applyCandle(list: Candle[], incoming: Candle): Candle[] {
  if (list.length === 0) return [incoming];
  const last = list[list.length - 1];
  if (incoming.time === last.time) {
    const copy = list.slice();
    copy[copy.length - 1] = incoming;
    return copy;
  }
  if (incoming.time > last.time) return [...list, incoming];
  return list; // 늦게 도착한 봉. 과거를 되살리지 않는다.
}

/** 서버가 보낸 「바뀐 끝부분」을 가진 선에 이어 붙인다(서버 `tail_patch` 의 짝).
 *  모양이 안 맞으면(종목을 막 바꿔 비어 있을 때) 가진 것을 그대로 둔다. */
type Patch = { from: number; data: SeriesOutput["data"] }[][];
function applyPatch(list: IndicatorResult[], patch: Patch): IndicatorResult[] {
  if (list.length !== patch.length) return list;
  return list.map((ind, i) => ({
    ...ind,
    outputs: ind.outputs?.map((out, j) => ({
      ...out,
      data: [...out.data.slice(0, patch[i][j].from), ...patch[i][j].data],
    })),
  }));
}

const DOWN_WORDS = "서버와 연결이 끊겼어요 — 다시 연결하는 중이에요. 오래 이러면 이 PC에서 서버 창(uvicorn)이 켜져 있는지 확인해 주세요";

export function useLive({ provider, symbol, timeframe, indicators, enabled }: Options) {
  const [state, setState] = useState<State>(EMPTY);
  const socketRef = useRef<WebSocket | null>(null);
  const retryRef = useRef<number | null>(null);
  // 지표 선택은 자주 바뀐다. 그때마다 소켓을 다시 열지 않으려고 최신값만 들고 있는다.
  const requestRef = useRef({ provider, symbol, timeframe, indicators });
  requestRef.current = { provider, symbol, timeframe, indicators };

  const connect = useCallback(() => {
    if (!enabled) return;
    const { protocol, host } = window.location;
    const scheme = protocol === "https:" ? "wss:" : "ws:";
    // **웹소켓은 헤더를 못 붙인다.** 토큰을 쿼리로 실어야 배포판에서 붙는다.
    const socket = new WebSocket(withToken(`${scheme}//${host}/ws`));
    socketRef.current = socket;
    // 끊겨서 다시 붙는 중이면 「끊겼어요」를 그대로 둔다 — 4초마다 「연결 중」과 번갈아 깜빡이지 않게(지시 17-5).
    setState((s) => (s.status === "error" ? s : { ...s, status: "connecting", error: null }));
    let heard = Date.now();
    const beat = window.setInterval(() => {
      if (socketRef.current !== socket) { window.clearInterval(beat); return; }   // 종목을 바꿔 닫힌 소켓
      if (socket.readyState !== WebSocket.OPEN) return;
      if (Date.now() - heard > STALE_MS) {
        window.clearInterval(beat);
        setState((s) => ({ ...s, status: "error", error: "서버에서 40초째 시세가 오지 않아요 — 다시 연결하는 중이에요" }));
        socket.onclose = null;
        socket.onmessage = null;
        socket.close();
        socketRef.current = null;
        retryRef.current = window.setTimeout(connect, 1000);
        return;
      }
      socket.send(JSON.stringify({ action: "ping" }));
    }, PING_MS);

    socket.onopen = () => {
      const { provider: p, symbol: s, timeframe: t, indicators: ind } = requestRef.current;
      socket.send(
        JSON.stringify({
          action: "subscribe",
          provider: p,
          symbol: s,
          timeframe: t,
          limit: 600,
          patch: true,
          indicators: ind,
        }),
      );
    };

    socket.onmessage = (event) => {
      heard = Date.now();
      const message = JSON.parse(event.data);
      switch (message.type) {
        case "snapshot":
          setState({
            candles: message.candles,
            indicators: message.indicators,
            signal: message.signal,
            status: "live",
            error: null,
          });
          break;
        case "candle":
          setState((s) => ({ ...s, candles: applyCandle(s.candles, message.candle) }));
          break;
        case "analysis":
          setState((s) => ({ ...s, indicators: message.indicators, signal: message.signal }));
          break;
        case "analysisPatch":
          setState((s) => ({ ...s, indicators: applyPatch(s.indicators, message.patch), signal: message.signal }));
          break;
        case "streamError":
          // 실시간만 끊긴 것이다. 이미 받은 차트는 그대로 두고 표시만 바꾼다.
          setState((s) => ({ ...s, status: "error", error: message.reason }));
          break;
        case "streamStopped":
          // 더 시도하지 않는다. 오류가 아니라 상태다 — 빨간불로 깜빡이면 안 된다.
          setState((s) => ({ ...s, status: "static", error: message.reason }));
          break;
        case "error":
          setState((s) => ({ ...s, status: "error", error: message.reason }));
          socket.close();
          break;
      }
    };

    socket.onerror = () => {
      // 앞의 상태 글(「가상 토스는 실시간 시세를 주지 않아요」 같은)을 남기지 않는다 — 끊긴 것이 지금 일이다.
      setState((s) => ({ ...s, status: "error", error: DOWN_WORDS }));
    };

    socket.onclose = () => {
      window.clearInterval(beat);
      socketRef.current = null;
      if (!enabled) return;
      // 조용히 멈추는 대신 다시 붙는다. 밤새 켜 둔 화면이 죽어 있으면 안 된다.
      retryRef.current = window.setTimeout(connect, 4000);
    };
  }, [enabled]);

  useEffect(() => {
    setState(EMPTY);
    connect();
    return () => {
      if (retryRef.current) window.clearTimeout(retryRef.current);
      const socket = socketRef.current;
      socketRef.current = null;
      if (socket) {
        socket.onclose = null;
        socket.close();
      }
    };
    // 지표는 일부러 뺐다 — 체크박스 하나 켤 때마다 거래소 연결을 다시 여는 건 과하다.
    // 대신 아래에서 선택만 따로 보낸다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [provider, symbol, timeframe, enabled, connect]);

  // 지표 선택이 바뀌면 열려 있는 소켓으로 갱신만 보낸다.
  useEffect(() => {
    const socket = socketRef.current;
    if (socket?.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify({ action: "indicators", indicators }));
    }
  }, [indicators]);

  return state;
}
