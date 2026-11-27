// Đo tải một phiên live (docs/testing/load-test.md): N khách vào bằng PIN; MODE=socket dùng tín hiệu như web,
// đồng thời nghe Socket.IO; đo độ trễ vào phòng, thấy câu mới, gửi đáp án, màn host thấy đủ đáp án.
//
// Chỉ chạy với API trên máy hoặc staging riêng, bật AUTH_DEV_BYPASS (host gửi X-Dev-Account-Id), database đã seed.
// Không chạy vào Supabase dev dùng chung: mỗi lần tạo một phiên và N người tham gia.
//
//   node apps/api-e2e/load/live-load.mjs <N> [apiOrigin]
//   MODE=socket            không hỏi lại định kỳ; nhận tín hiệu Socket.IO thì gọi lại REST một lần (ADR-0003)
//   JOIN_CONCURRENCY=500   số lượt vào phòng gửi đồng thời (mặc định: cả N cùng lúc)
//   HOST_ID, QUIZ_ID       chủ phiên và quiz đã xuất bản (mặc định: tài khoản Hà và quiz "Ôn tập C++ cơ bản" của seed)
// In một dòng JSON: p50/p95/p99/max (ms) của từng bước và số lỗi theo mã.
import { io } from 'socket.io-client';

const N = Number(process.argv[2] ?? 30);
const API = process.argv[3] ?? 'http://localhost:3333';
const B = `${API}/api/v1`;
const HOST = {
  'X-Dev-Account-Id':
    process.env.HOST_ID ?? '0b000000-0000-4000-8000-000000000001',
};
const QUIZ = process.env.QUIZ_ID ?? '0c000000-0000-4000-8000-000000000003';
const POLL_MS = 2000;
// MODE=socket: không hỏi lại định kỳ; nhận tín hiệu Socket.IO thì gọi lại REST một lần (đúng ADR-0003).
const SOCKET_MODE = process.env.MODE === 'socket';
const JOIN_CONCURRENCY = Number(process.env.JOIN_CONCURRENCY ?? N); // mặc định tất cả cùng lúc

const now = () => performance.now();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const errors = {};
const err = (where, code) => {
  const k = `${where}:${code}`;
  errors[k] = (errors[k] ?? 0) + 1;
};

async function call(method, path, { headers = {}, body } = {}) {
  const t = now();
  try {
    const res = await fetch(B + path, {
      method,
      headers: {
        ...headers,
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    const ms = now() - t;
    const text = await res.text();
    const json = text ? JSON.parse(text) : null;
    return { ok: res.ok, status: res.status, json, ms };
  } catch (e) {
    return {
      ok: false,
      status: 0,
      json: { code: 'NETWORK:' + (e.cause?.code ?? e.message) },
      ms: now() - t,
    };
  }
}

function stats(arr) {
  if (!arr.length) return { n: 0 };
  const s = [...arr].sort((a, b) => a - b);
  const q = (p) => s[Math.min(s.length - 1, Math.floor(p * s.length))];
  return {
    n: s.length,
    p50: +q(0.5).toFixed(0),
    p95: +q(0.95).toFixed(0),
    p99: +q(0.99).toFixed(0),
    max: +s[s.length - 1].toFixed(0),
  };
}

async function pool(items, limit, fn) {
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (i < items.length) {
        const idx = i++;
        await fn(items[idx], idx);
      }
    }),
  );
}

const result = { N };

// 1. Tạo phiên
const created = await call('POST', '/live-sessions', {
  headers: HOST,
  body: {
    quizId: QUIZ,
    kind: 'OPEN',
    advanceMode: 'TEACHER',
    questionDuration: 60,
  },
});
if (!created.ok) {
  console.error('create failed', created);
  process.exit(1);
}
const sid = created.json.id;

// 2. N khách vào phòng
const people = Array.from({ length: N }, (_, i) => ({
  i,
  name: `HS ${String(i + 1).padStart(4, '0')}`,
}));
const joinMs = [];
const tJoin = now();
await pool(people, JOIN_CONCURRENCY, async (p) => {
  const r = await call('POST', `/live-sessions/${sid}/participants`, {
    body: { name: p.name },
  });
  joinMs.push(r.ms);
  if (r.ok) p.token = r.json.participantToken;
  else err('join', r.json?.code ?? r.status);
});
result.joinTotalMs = Math.round(now() - tJoin);
result.join = stats(joinMs);
const joined = people.filter((p) => p.token);
result.joined = joined.length;

// 3. Socket.IO cho từng khách và host
const sockOpts = {
  path: '/api/socket.io',
  transports: ['websocket'],
  reconnection: false,
  timeout: 20000,
};
const tSock = now();
let sockFail = 0;
await pool(
  joined,
  200,
  (p) =>
    new Promise((resolve) => {
      const s = io(`${API}/live`, {
        ...sockOpts,
        auth: { sessionId: sid, participantToken: p.token },
      });
      p.sock = s;
      p.signals = [];
      s.on('live.changed', (sig) => {
        p.signals.push({ reason: sig.reason, t: now() });
        if (SOCKET_MODE && !p.syncTimer)
          p.syncTimer = setTimeout(() => {
            p.syncTimer = null;
            void refetch(p);
          }, 200);
      });
      s.on('connect', resolve);
      s.on('connect_error', (e) => {
        sockFail++;
        err('socket', e.data?.code ?? e.message);
        resolve();
      });
    }),
);
result.socketConnectMs = Math.round(now() - tSock);
result.socketFailed = sockFail;
const host = io(`${API}/live`, {
  ...sockOpts,
  auth: { sessionId: sid, token: 'dev' },
  extraHeaders: HOST,
});
await new Promise((r) => {
  host.on('connect', r);
  host.on('connect_error', (e) => {
    err('hostSocket', e.data?.code ?? e.message);
    r();
  });
});

// 4. Hỏi lại REST mỗi 2 giây như web (lệch pha ngẫu nhiên), hoặc chỉ gọi lại khi có tín hiệu
const pollMs = [];
let polling = true;
async function refetch(p) {
  if (p.fetching) {
    p.pending = true;
    return;
  }
  p.fetching = true;
  try {
    const r = await call('GET', `/live-sessions/${sid}/participants/me`, {
      headers: { 'X-Participant-Token': p.token },
    });
    pollMs.push(r.ms);
    if (r.ok) {
      const st = r.json;
      p.question = st.question;
      const key = `${st.status}:${st.question?.index ?? -1}`;
      p.seen ??= {};
      if (!p.seen[key]) p.seen[key] = now();
    } else err('poll', r.json?.code ?? r.status);
  } finally {
    p.fetching = false;
    if (p.pending && polling) {
      p.pending = false;
      void refetch(p);
    }
  }
}
const pollers = SOCKET_MODE
  ? []
  : joined.map((p) =>
      (async () => {
        await sleep(Math.random() * POLL_MS);
        while (polling) {
          await refetch(p);
          await sleep(POLL_MS);
        }
      })(),
    );
const hostPollMs = [];
let hostView = null;
let hostFetching = false;
let hostPending = false;
async function refreshHost() {
  if (hostFetching) {
    hostPending = true;
    return;
  }
  hostFetching = true;
  try {
    const r = await call('GET', `/live-sessions/${sid}`, { headers: HOST });
    hostPollMs.push(r.ms);
    if (r.ok) hostView = { ...r.json, t: now() };
  } finally {
    hostFetching = false;
    if (hostPending && polling) {
      hostPending = false;
      void refreshHost();
    }
  }
}
let hostSyncTimer;
if (SOCKET_MODE)
  host.on('live.changed', () => {
    if (hostSyncTimer) return;
    hostSyncTimer = setTimeout(() => {
      hostSyncTimer = null;
      void refreshHost();
    }, 200);
  });
const hostPoller = SOCKET_MODE
  ? Promise.resolve()
  : (async () => {
      while (polling) {
        await refreshHost();
        await sleep(POLL_MS);
      }
    })();
await refreshHost();
await sleep(POLL_MS + 500); // cho vòng hỏi lại chạy ổn định

// Đo thời gian khách thấy câu `index` (qua socket và qua hỏi lại), rồi gửi đáp án trong 0–3 giây
async function questionRound(label, action, reason, index) {
  for (const p of joined) {
    p.mark = p.signals.length;
    p.sigAt = null;
  }
  const t0 = now();
  const r = await action();
  const actionMs = now() - t0;
  if (!r.ok) {
    console.error(label, 'action failed', r);
    return;
  }
  // chờ tín hiệu và hỏi lại
  const answerMs = [];
  const answeredAt = [];
  await Promise.all(
    joined.map(async (p) => {
      const start = now();
      while (now() - start < 15000) {
        const sig = p.signals.slice(p.mark).find((s) => s.reason === reason);
        if (sig) {
          p.sigAt = sig.t;
          break;
        }
        await sleep(20);
      }
      // trả lời sau khi nhận tín hiệu (hoặc sau 3 giây nếu không có), độ trễ suy nghĩ 0–3 giây
      await sleep(Math.random() * 3000);
      const syncDeadline = now() + 10000;
      while (
        (!p.question || p.question.index !== index) &&
        now() < syncDeadline
      )
        await sleep(10);
      const a = await call(
        'PUT',
        `/live-sessions/${sid}/participants/me/answers/${index}`,
        {
          headers: { 'X-Participant-Token': p.token },
          body:
            p.question?.type === 'MULTIPLE_CHOICE'
              ? { response: { choices: [0] } }
              : p.question?.type === 'TRUE_FALSE'
                ? { response: { choice: 0 } }
                : p.question?.type === 'FILL_IN'
                  ? { response: { text: 'CSC10004' } }
                  : p.question?.type === 'ORDERING'
                    ? {
                        response: {
                          order: p.question.items.map((_, index) => index),
                        },
                      }
                    : p.question?.type === 'MATCHING'
                      ? {
                          response: {
                            matches: p.question.left.map((_, index) => index),
                          },
                        }
                      : p.question?.type === 'OPEN_ENDED'
                        ? { response: { text: 'Cần thêm ví dụ CSC10004' } }
                        : {
                            response: {
                              choice: Math.floor(
                                Math.random() *
                                  (p.question?.options?.length ?? 4),
                              ),
                            },
                          },
        },
      );
      answerMs.push(a.ms);
      if (a.ok) answeredAt.push(now() - t0);
      else err(`answer${index}`, a.json?.code ?? a.status);
    }),
  );
  const sigLat = joined.filter((p) => p.sigAt).map((p) => p.sigAt - t0);
  // chờ thêm một vòng hỏi lại để mọi người thấy câu
  await sleep(POLL_MS + 1000);
  const key = `RUNNING:${index}`;
  const pollLat = joined
    .filter((p) => p.seen?.[key])
    .map((p) => p.seen[key] - t0);
  // host thấy đủ đáp án
  const tHost = now();
  while (
    now() - tHost < 10000 &&
    !(
      hostView &&
      hostView.currentIndex === index &&
      hostView.answeredCount >= answeredAt.length
    )
  )
    await sleep(100);
  result[label] = {
    actionMs: Math.round(actionMs),
    socketSeen: `${sigLat.length}/${joined.length}`,
    socketLatency: stats(sigLat),
    pollSeen: `${pollLat.length}/${joined.length}`,
    pollLatency: stats(pollLat),
    answer: stats(answerMs),
    answered: answeredAt.length,
    hostSawAllAfterMs:
      hostView?.answeredCount >= answeredAt.length
        ? Math.round(hostView.t - t0)
        : null,
    hostAnsweredCount: hostView?.answeredCount,
  };
}

const rounds = Number(process.env.ROUNDS ?? 2);
for (let index = 0; index < rounds; index++) {
  await questionRound(
    `q${index + 1}`,
    () =>
      index === 0
        ? call('POST', `/live-sessions/${sid}/start`, { headers: HOST })
        : call('POST', `/live-sessions/${sid}/next-question`, {
            headers: HOST,
            body: { fromIndex: index - 1 },
          }),
    index === 0 ? 'session.started' : 'question.opened',
    index,
  );
}

polling = false;
await Promise.all([...pollers, hostPoller]);
result.poll = stats(pollMs);
result.hostPoll = stats(hostPollMs);
const end = await call('POST', `/live-sessions/${sid}/end`, { headers: HOST });
result.endMs = Math.round(end.ms);
const lb = await call('GET', `/live-sessions/${sid}/leaderboard`, {
  headers: HOST,
});
result.leaderboard = { ms: Math.round(lb.ms), total: lb.json?.total };
result.errors = errors;
for (const p of joined) {
  clearTimeout(p.syncTimer);
  p.sock?.close();
}
clearTimeout(hostSyncTimer);
host.close();
console.log(JSON.stringify(result));
process.exit(0);
