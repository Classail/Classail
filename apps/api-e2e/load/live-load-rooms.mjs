// Đo tải nhiều phòng live cùng lúc (NFR-17: 1000 người toàn hệ thống, RB-100: tối đa 120 người mỗi phòng; F56).
// Chạy song song ROOMS tiến trình live-load.mjs, mỗi tiến trình một phòng N người, rồi gom kết quả. Tiến trình riêng
// để mỗi phòng có vòng sự kiện riêng như máy khách thật, máy đo không thành điểm nghẽn.
//
// Chỉ chạy với API trên máy hoặc staging riêng (AUTH_DEV_BYPASS, database đã seed), không chạy vào Supabase dev chung.
//
//   node apps/api-e2e/load/live-load-rooms.mjs <ROOMS> <N mỗi phòng> [apiOrigin]
//   ví dụ 1000 người: node apps/api-e2e/load/live-load-rooms.mjs 9 112 http://localhost:3333
//   MODE=socket, MODE=web hoặc MODE=push, ROUNDS, JOIN_CONCURRENCY, HOST_ID, QUIZ_ID: chuyển nguyên cho live-load.mjs
// In một dòng JSON: kết quả từng phòng và bảng tổng (p95 lớn nhất giữa các phòng, tổng lỗi theo mã). Phòng nào không
// chạy được (tạo phiên lỗi, tiến trình thoát lỗi, thiếu người, thiếu vòng câu hỏi, có người không nối hay không trả lời
// được) được đếm vào `failedRooms` và làm lệnh thoát mã 1: p95 tính trên số phòng còn lại thì không so sánh trước, sau
// được.
import { spawn } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOMS = Number(process.argv[2] ?? 2);
const N = Number(process.argv[3] ?? 30);
const API = process.argv[4] ?? 'http://localhost:3333';
if (N > 120) {
  console.error(
    'Mỗi phòng tối đa 120 người (RB-100): người thứ 121 sẽ nhận LIVE_ROOM_FULL.',
  );
  process.exit(1);
}
const script = join(dirname(fileURLToPath(import.meta.url)), 'live-load.mjs');

function runRoom(index) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [script, String(N), API], {
      env: process.env,
      stdio: ['ignore', 'pipe', 'inherit'],
    });
    let out = '';
    child.stdout.on('data', (d) => (out += d));
    child.on('close', (code) => {
      const line = out.trim().split('\n').pop() ?? '';
      try {
        resolve({ room: index + 1, code, ...JSON.parse(line) });
      } catch {
        resolve({ room: index + 1, code, error: line || 'không có kết quả' });
      }
    });
  });
}

const started = performance.now();
const rooms = await Promise.all(
  Array.from({ length: ROOMS }, (_, i) => runRoom(i)),
);
const worst = (key) =>
  Math.max(0, ...rooms.map((r) => r[key]?.p95 ?? 0).filter(Number.isFinite));
/** p95 lớn nhất của một chỉ số trong các vòng câu hỏi (q1, q2…) của mọi phòng. */
const worstRound = (metric) =>
  Math.max(
    0,
    ...rooms.flatMap((r) =>
      Object.entries(r)
        .filter(([k]) => /^q\d+$/.test(k))
        .map(([, v]) => v?.[metric]?.p95 ?? 0),
    ),
  );
const errors = {};
for (const r of rooms)
  for (const [k, v] of Object.entries(r.errors ?? {}))
    errors[k] = (errors[k] ?? 0) + v;
/** Phòng không dùng để so sánh được: không chạy, thiếu vòng câu hỏi, có người không nối hoặc không trả lời được. */
const roomFailed = (r) =>
  r.error ||
  r.code !== 0 ||
  !r.joined ||
  r.joined < N ||
  r.socketFailed > 0 ||
  (r.failedRounds?.length ?? 0) > 0 ||
  Array.from({ length: r.rounds ?? 0 }, (_, i) => r[`q${i + 1}`]).some(
    (round) => !round || round.answered < r.joined,
  );
const failedRooms = rooms.filter(roomFailed).map((r) => r.room);
if (failedRooms.length) errors['room:failed'] = failedRooms.length;
const joined = rooms.reduce((s, r) => s + (r.joined ?? 0), 0);
const valid = failedRooms.length === 0 && joined === ROOMS * N;

console.log(
  JSON.stringify({
    rooms: ROOMS,
    perRoom: N,
    people: ROOMS * N,
    joined,
    // false: thiếu phòng hoặc thiếu người, các số p95 bên dưới không dùng để so sánh được.
    valid,
    failedRooms,
    socketFailed: rooms.reduce((s, r) => s + (r.socketFailed ?? 0), 0),
    totalMs: Math.round(performance.now() - started),
    worstP95: {
      join: worst('join'),
      seeQuestionSocket: worstRound('socketLatency'),
      seeQuestionRest: worstRound('pollLatency'),
      answer: worstRound('answer'),
      answerBusy: worstRound('answerBusy'),
      poll: worst('poll'),
      hostPoll: worst('hostPoll'),
      leaderboardBurst: worst('leaderboardBurst'),
      endToBoard: worst('endToBoard'),
    },
    errors,
    detail: rooms,
  }),
);
if (!valid) process.exitCode = 1;
