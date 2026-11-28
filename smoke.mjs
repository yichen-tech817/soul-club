// 站点冒烟测试：node tools/smoke.mjs [baseUrl]
// 用 node:http 逐个请求页面与数据文件（避免 undici fetch 的并发断言问题）
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASE = process.argv[2] || 'http://127.0.0.1:8765';
const host = new URL(BASE).hostname;
const port = Number(new URL(BASE).port || 80);

const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'index.json'), 'utf8'));

const paths = [
  '/', '/css/global.css', '/css/home.css', '/css/quiz.css', '/css/result.css',
  '/js/app.js', '/js/router.js', '/js/quiz-engine.js', '/js/scoring.js',
  '/js/result-renderer.js', '/js/storage.js', '/js/share.js', '/data/index.json',
  ...manifest.tests.map((t) => `/data/${t.id}.json`)
];

function head(p) {
  return new Promise((resolve) => {
    const req = http.request({ host, port, path: encodeURI(p), method: 'GET', agent: false }, (res) => {
      res.resume();
      res.on('end', () => resolve({ p, status: res.statusCode }));
    });
    req.on('error', (e) => resolve({ p, status: 0, err: e.message }));
    req.end();
  });
}

let bad = 0;
for (const p of paths) {
  const r = await head(p);
  if (r.status !== 200) { bad++; console.log(`✗ ${r.status || r.err} ${p}`); }
}

let totalQ = 0, totalR = 0;
for (const t of manifest.tests) {
  const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', t.id + '.json'), 'utf8'));
  totalQ += cfg.questions.length;
  totalR += cfg.results.length;
  if (cfg.questions.length !== t.questionCount) { bad++; console.log(`✗ ${t.id} 题量与清单不符`); }
  if (cfg.results.length !== t.resultCount) { bad++; console.log(`✗ ${t.id} 结果数与清单不符`); }
}

console.log(`资源检查：${paths.length} 个文件，异常 ${bad} 个`);
console.log(`内容统计：${manifest.tests.length} 款测试 / ${totalQ} 道题 / ${totalR} 种结果`);
process.exitCode = bad ? 1 : 0;
