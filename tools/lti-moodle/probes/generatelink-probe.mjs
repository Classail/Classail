// Bản thử LTI (SCRUM-349): thử phương án A của báo cáo mục 4.4 (bàn giao phiên Supabase) trên GoTrue chạy riêng trong
// Docker, không đụng Supabase dev dùng chung: createUser → generateLink magiclink → verifyOtp token_hash.
// Dựng GoTrue: tools/lti-moodle/README.md mục 6. Chạy từ gốc repo:
//   GOTRUE_URL=http://localhost:59999 GOTRUE_JWT_SECRET_FILE=<tệp secret> node tools/lti-moodle/probes/generatelink-probe.mjs
import { readFileSync } from 'node:fs';
const root = new URL('../../../node_modules/', import.meta.url).href;
const { createClient } = await import(
  root + '@supabase/supabase-js/dist/index.mjs'
).catch(() => import(root + '@supabase/supabase-js/dist/module/index.js'));
const { SignJWT } = await import(root + 'jose/dist/webapi/index.js');
const secret = new TextEncoder().encode(
  readFileSync(process.env.GOTRUE_JWT_SECRET_FILE, 'utf8').trim(),
);
const key = (role) =>
  new SignJWT({ role })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuer('supabase-demo')
    .setIssuedAt()
    .setExpirationTime('1h')
    .sign(secret);
const URL_ = process.env.GOTRUE_URL ?? 'http://localhost:59999';
// GoTrue chạy riêng phục vụ ở gốc, không có tiền tố /auth/v1 như Supabase.
const fetchRoot = (u, i) => fetch(String(u).replace('/auth/v1', ''), i);
const opts = {
  auth: { persistSession: false, autoRefreshToken: false },
  global: { fetch: fetchRoot },
};
const admin = createClient(URL_, await key('service_role'), opts);
const email = `lti-probe-${Date.now()}@hcmus.edu.vn`;

const created = await admin.auth.admin.createUser({
  email,
  email_confirm: true,
});
console.log(
  '1 createUser (email_confirm):',
  created.error?.message ??
    `ok id=${created.data.user.id} confirmed=${!!created.data.user.email_confirmed_at}`,
);

const t0 = Date.now();
const link = await admin.auth.admin.generateLink({ type: 'magiclink', email });
const p = link.data?.properties;
console.log(
  '2 generateLink magiclink:',
  link.error?.message ??
    `ok ${Date.now() - t0}ms, verification_type=${p.verification_type}, có hashed_token=${!!p.hashed_token}, có email_otp=${!!p.email_otp}, action_link host=${new URL(p.action_link).host}`,
);

const anonKey = await key('anon');
const web = createClient(URL_, anonKey, opts);
const v1 = await web.auth.verifyOtp({
  token_hash: p.hashed_token,
  type: 'email',
});
console.log(
  '3 verifyOtp type=email:',
  v1.error?.message ??
    `ok phiên của ${v1.data.user.email}, access_token aud=${JSON.parse(Buffer.from(v1.data.session.access_token.split('.')[1], 'base64url')).aud}, sub khớp=${v1.data.user.id === created.data.user.id}`,
);

const v2 = await createClient(URL_, anonKey, opts).auth.verifyOtp({
  token_hash: p.hashed_token,
  type: 'email',
});
console.log(
  '4 dùng lại token_hash:',
  v2.error ? `bị từ chối (${v2.error.message})` : 'VẪN NHẬN (xấu)',
);

const link2 = await admin.auth.admin.generateLink({ type: 'magiclink', email });
const v3 = await createClient(URL_, anonKey, opts).auth.verifyOtp({
  token_hash: link2.data.properties.hashed_token,
  type: 'magiclink',
});
console.log('5 verifyOtp type=magiclink:', v3.error?.message ?? 'ok');

const link3 = await admin.auth.admin.generateLink({ type: 'magiclink', email });
const link4 = await admin.auth.admin.generateLink({ type: 'magiclink', email });
const v4 = await createClient(URL_, anonKey, opts).auth.verifyOtp({
  token_hash: link3.data.properties.hashed_token,
  type: 'email',
});
console.log(
  '6 link cũ sau khi sinh link mới:',
  v4.error ? `bị từ chối (${v4.error.message})` : 'vẫn nhận',
);
const v5 = await createClient(URL_, anonKey, opts).auth.verifyOtp({
  token_hash: link4.data.properties.hashed_token,
  type: 'email',
});
console.log('7 link mới nhất:', v5.error?.message ?? 'ok');

const nouser = await admin.auth.admin.generateLink({
  type: 'magiclink',
  email: `chua-co-${Date.now()}@hcmus.edu.vn`,
});
console.log(
  '8 generateLink magiclink cho email chưa có (DISABLE_SIGNUP=true):',
  nouser.error
    ? `lỗi (${nouser.error.message})`
    : `TẠO user mới id=${nouser.data.user?.id}`,
);
