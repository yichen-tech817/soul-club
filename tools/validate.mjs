// 用法：node tools/validate.mjs [测试id...]
// 不传参数则校验 data/index.json 里的全部测试
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = path.join(ROOT, 'data');

const readJSON = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const problems = [];
const notes = [];

function fail(msg) { problems.push(msg); }

function validate(cfg, entry) {
  const errs = [];
  const ids = new Set(cfg.results.map((r) => r.id));
  if (cfg.id !== entry.id) errs.push(`id 不一致：${cfg.id} vs ${entry.id}`);
  if (cfg.questions.length !== entry.questionCount) errs.push(`题量 ${cfg.questions.length} ≠ 清单 ${entry.questionCount}`);
  if (cfg.results.length !== entry.resultCount) errs.push(`结果数 ${cfg.results.length} ≠ 清单 ${entry.resultCount}`);

  const qids = new Set();
  for (const q of cfg.questions) {
    if (qids.has(q.id)) errs.push(`重复题目 id：${q.id}`);
    qids.add(q.id);
    if (!q.options || q.options.length < 2) errs.push(`${q.id} 选项少于 2 个`);
    const oids = new Set();
    for (const o of q.options) {
      if (oids.has(o.id)) errs.push(`${q.id} 重复选项 id：${o.id}`);
      oids.add(o.id);
      if (!o.score || !Object.keys(o.score).length) errs.push(`${q.id}/${o.id} 没有评分映射`);
      for (const k of Object.keys(o.score || {})) {
        if (cfg.scoring.type === 'weights' && !ids.has(k)) errs.push(`${q.id}/${o.id} 评分指向不存在的结果：${k}`);
        if (cfg.scoring.type === 'axes') {
          const letters = new Set(cfg.scoring.axes.flatMap((a) => [a.left, a.right]));
          if (!letters.has(k)) errs.push(`${q.id}/${o.id} 评分指向不存在的维度：${k}`);
        }
      }
    }
  }

  for (const r of cfg.results) {
    for (const f of ['title', 'tag', 'summary', 'matchingReason', 'easterEgg', 'shareText']) {
      if (!r[f] || String(r[f]).trim().length < 2) errs.push(`结果 ${r.id} 缺字段 ${f}`);
    }
    if (!Array.isArray(r.traits) || r.traits.length < 2) errs.push(`结果 ${r.id} traits 少于 2 条`);
    if (!Array.isArray(r.strengths) || r.strengths.length < 1) errs.push(`结果 ${r.id} strengths 为空`);
  }

  // 随机作答模拟：每个结果都应能被触发
  const N = cfg.scoring.type === 'axes' ? 3000 : 6000;
  const hit = {};
  for (const r of cfg.results) hit[r.id] = 0;
  for (let n = 0; n < N; n++) {
    const answers = cfg.questions.map((q) => {
      const o = q.options[Math.floor(Math.random() * q.options.length)];
      return { id: o.id, score: o.score || {} };
    });
    const id = score(cfg, answers);
    hit[id] = (hit[id] || 0) + 1;
  }
  for (const r of cfg.results) {
    if (!hit[r.id]) errs.push(`结果 ${r.id}（${r.title}）在 ${N} 次随机作答中一次都没触发`);
  }
  const dist = cfg.results.map((r) => [r.title, ((hit[r.id] / N) * 100).toFixed(1) + '%']);
  notes.push(`  ${cfg.id}：${cfg.questions.length} 题 / ${cfg.results.length} 结果，随机分布 ` +
    dist.slice(0, 6).map(([t, p]) => `${t} ${p}`).join('，') + (dist.length > 6 ? ' …' : ''));

  return errs;
}

function score(cfg, answers) {
  if (cfg.scoring.type === 'axes') {
    const sums = {};
    cfg.scoring.axes.forEach((a) => { sums[a.key] = { l: 0, r: 0 }; });
    answers.forEach((ans) => {
      cfg.scoring.axes.forEach((a) => {
        sums[a.key].l += ans.score[a.left] || 0;
        sums[a.key].r += ans.score[a.right] || 0;
      });
    });
    return cfg.scoring.axes.map((a) => (sums[a.key].l >= sums[a.key].r ? a.left : a.right)).join('');
  }
  // 与 js/scoring.js 保持一致：z-score 标准化
  const totals = {};
  const E = {}, V = {};
  cfg.results.forEach((r) => { totals[r.id] = 0; });
  for (const q of cfg.questions) {
    const keys = new Set();
    for (const o of q.options) Object.keys(o.score || {}).forEach((k) => keys.add(k));
    for (const k of keys) {
      const vals = q.options.map((o) => (o.score || {})[k] || 0);
      const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
      const varr = vals.reduce((a, b) => a + (b - mean) * (b - mean), 0) / vals.length;
      E[k] = (E[k] || 0) + mean;
      V[k] = (V[k] || 0) + varr;
    }
  }
  answers.forEach((ans) => {
    for (const k in ans.score) if (k in totals) totals[k] += ans.score[k];
  });
  let best = null;
  for (const r of cfg.results) {
    const z = (totals[r.id] - (E[r.id] || 0)) / Math.sqrt(V[r.id] || 0.0001);
    if (!best || z > best.z) best = { id: r.id, z };
  }
  return best.id;
}

const manifest = readJSON(path.join(DATA, 'index.json'));
const only = process.argv.slice(2);
const entries = only.length ? manifest.tests.filter((t) => only.includes(t.id)) : manifest.tests;

let checked = 0;
for (const entry of entries) {
  const file = path.join(DATA, entry.id + '.json');
  if (!fs.existsSync(file)) { fail(`${entry.id}: 缺少数据文件 ${entry.id}.json`); continue; }
  let cfg;
  try { cfg = readJSON(file); } catch (e) { fail(`${entry.id}: JSON 解析失败 ${e.message}`); continue; }
  const errs = validate(cfg, entry);
  checked++;
  errs.forEach((e) => fail(`${entry.id}: ${e}`));
}

console.log(`已检查 ${checked} 份配置，共 ${problems.length} 个问题`);
notes.forEach((n) => console.log(n));
if (problems.length) {
  console.log('\n问题清单：');
  problems.forEach((p) => console.log(' - ' + p));
  process.exitCode = 1;
}
