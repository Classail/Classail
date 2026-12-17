// Bản thử LTI (SCRUM-349): gọi AGS trực tiếp với Moodle dev, kiểm cách Moodle quy đổi scoreGiven/scoreMaximum và luật
// timestamp. Chạy từ gốc repo:
//   LTI_KEY_FILE=~/classail-moodle/classail-lti-key.pem LTI_CLIENT_ID=<Client ID> node tools/lti-moodle/probes/ags-probe.mjs \
//     <lineitem URL> <userId Moodle> <scoreGiven> <scoreMaximum> [timestamp ISO]
import { readFileSync } from 'node:fs';
import { createPrivateKey, randomUUID } from 'node:crypto';
const { SignJWT } = await import(
  new URL('../../../node_modules/jose/dist/webapi/index.js', import.meta.url)
    .href
);
const [, , lineitem, userId, scoreGiven, scoreMaximum, ts] = process.argv;
const key = createPrivateKey(readFileSync(process.env.LTI_KEY_FILE));
const now = Math.floor(Date.now() / 1000);
const clientId = process.env.LTI_CLIENT_ID;
const tokenUrl =
  process.env.LTI_PLATFORM_TOKEN_URL ??
  'http://localhost:8000/mod/lti/token.php';
const kid = process.env.LTI_KEY_ID ?? 'classail-dev-1';
const assertion = await new SignJWT({})
  .setProtectedHeader({ alg: 'RS256', kid })
  .setIssuer(clientId)
  .setSubject(clientId)
  .setAudience(tokenUrl)
  .setIssuedAt(now)
  .setExpirationTime(now + 300)
  .setJti(randomUUID())
  .sign(key);
const tr = await fetch(tokenUrl, {
  method: 'POST',
  body: new URLSearchParams({
    grant_type: 'client_credentials',
    client_assertion_type:
      'urn:ietf:params:oauth:client-assertion-type:jwt-bearer',
    client_assertion: assertion,
    scope: 'https://purl.imsglobal.org/spec/lti-ags/scope/score',
  }),
});
const tok = await tr.json();
const u = new URL(lineitem);
u.pathname += '/scores';
const post = async (t) => {
  const r = await fetch(u, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${tok.access_token}`,
      'Content-Type': 'application/vnd.ims.lis.v1.score+json',
    },
    body: JSON.stringify({
      userId,
      scoreGiven: Number(scoreGiven),
      scoreMaximum: Number(scoreMaximum),
      activityProgress: 'Completed',
      gradingProgress: 'FullyGraded',
      timestamp: t,
    }),
  });
  return `${r.status} ${(await r.text()).slice(0, 120)}`;
};
const t1 = ts ?? new Date().toISOString();
console.log(
  'token',
  tr.status,
  'expires_in',
  tok.expires_in,
  'scope',
  tok.scope,
);
console.log('score', await post(t1));
console.log('lặp cùng timestamp', await post(t1));
console.log(
  'timestamp +500ms cùng giây',
  await post(new Date(Date.parse(t1) + 500).toISOString()),
);
