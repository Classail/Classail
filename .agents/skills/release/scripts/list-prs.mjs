// In mục "What's Changed" cho ghi chú phát hành: mọi PR đã merge từ bản trước tới commit sắp phát hành, đúng dạng
// GitHub tự sinh. Không dùng nút "Generate release notes": GitHub nối PR theo mã commit nên bỏ sót PR có commit đã
// đổi mã (bản v0.0.1 chỉ ghi được 44 PR). Script lấy số PR ở cuối tiêu đề commit squash, ví dụ `… (#337)`.
//
//   node .agents/skills/release/scripts/list-prs.mjs --tag v0.0.2 --to <mã commit> [--from v0.0.1]
//
// `--from` mặc định là tag v*.*.* gần nhất trước commit; chưa có tag nào thì lấy từ đầu lịch sử. Chỉ đọc, không ghi
// gì lên GitHub. Danh sách in ra stdout, số liệu và cảnh báo ra stderr.
import { execFileSync } from 'node:child_process';
import { parseArgs } from 'node:util';

const REPO = 'Classail/Classail';
const run = (cmd, args) =>
  execFileSync(cmd, args, {
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim();

const { values } = parseArgs({
  options: {
    tag: { type: 'string' },
    to: { type: 'string' },
    from: { type: 'string' },
  },
});
if (!values.tag || !values.to) {
  console.error(
    'Cách dùng: list-prs.mjs --tag vX.Y.Z --to <commit> [--from vX.Y.Z]',
  );
  process.exit(1);
}

const to = run('git', ['rev-parse', '--verify', `${values.to}^{commit}`]);
const previousTag = () => {
  try {
    return run('git', [
      'describe',
      '--tags',
      '--abbrev=0',
      '--match',
      'v*.*.*',
      `${to}^`,
    ]);
  } catch {
    return undefined;
  }
};
const from = values.from ?? previousTag();
const range = from ? `${from}..${to}` : to;

const log = run('git', [
  'log',
  '--reverse',
  '--first-parent',
  '--format=%H%x09%s',
  range,
]);
// Squash ghi số PR ở cuối tiêu đề; bốn PR đầu của repo dùng merge commit.
const prNumber = (subject) => {
  const match =
    /\(#(\d+)\)$/.exec(subject) ?? /^Merge pull request #(\d+) /.exec(subject);
  return match ? Number(match[1]) : null;
};
const commits = log
  ? log.split('\n').map((line) => {
      const [sha, ...rest] = line.split('\t');
      const subject = rest.join('\t');
      return { sha, subject, number: prNumber(subject) };
    })
  : [];

const pulls = new Map(
  JSON.parse(
    run('gh', [
      ...['pr', 'list', '--repo', REPO, '--state', 'merged', '--limit', '5000'],
      ...['--json', 'number,title,author,url'],
    ]),
  ).map((pr) => [pr.number, pr]),
);

const listed = commits.filter((c) => pulls.has(c.number));
const missing = commits.filter((c) => !pulls.has(c.number));

console.log("## What's Changed\n");
for (const { number } of listed) {
  const { title, author, url } = pulls.get(number);
  console.log(`* ${title} by @${author.login} in ${url}`);
}
console.log(
  `\n**Full Changelog**: https://github.com/${REPO}/${
    from ? `compare/${from}...${values.tag}` : `commits/${values.tag}`
  }`,
);

console.error(
  `Từ ${from ?? 'đầu lịch sử'} tới ${to.slice(0, 8)}: ${commits.length} commit, ${listed.length} PR.`,
);
for (const { sha, subject } of missing) {
  console.error(`Không tìm thấy PR: ${sha.slice(0, 8)} ${subject}`);
}
