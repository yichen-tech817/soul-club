// 确定性评分：同一份答案永远得到同一个结果
//
// weights 模式采用「标准化得分」（z-score）排序：
// 每个结果先算出「随机作答的期望分 E」和「方差 V」，
// 再用 (实际得分 - E) / sqrt(V) 衡量这份答案相对该结果的倾向强度。
// 这样不同结果的权重分布（出现次数、权重高低）不会天然偏向某一种结果，
// 所有结果都能被公平地触发。

function clamp(n, a, b) { return Math.max(a, Math.min(b, n)); }

function pctFromZ(z) {
  return clamp(Math.round(50 + 16 * z), 3, 99);
}

function axisPct(part, total) {
  return Math.round((part / (total || 1)) * 100);
}

function statsMap(cfg) {
  const E = {}, V = {};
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
  return { E, V };
}

function scoreAxes(cfg, answers, spec) {
  const axes = spec.axes || [];
  const sum = {};
  for (const a of axes) sum[a.key] = { left: 0, right: 0 };
  answers.forEach((ans) => {
    if (!ans) return;
    const sc = ans.score || {};
    for (const a of axes) {
      sum[a.key].left += sc[a.left] || 0;
      sum[a.key].right += sc[a.right] || 0;
    }
  });
  const picks = axes.map((a) => (sum[a.key].left >= sum[a.key].right ? a.left : a.right));
  const axisInfo = axes.map((a) => {
    const total = sum[a.key].left + sum[a.key].right || 1;
    return {
      key: a.key,
      label: a.label || a.key,
      left: a.left,
      right: a.right,
      leftPct: axisPct(sum[a.key].left, total),
      rightPct: axisPct(sum[a.key].right, total),
      pick: sum[a.key].left >= sum[a.key].right ? a.left : a.right
    };
  });
  return { resultId: picks.join(''), axisInfo, ranked: [], mode: 'axes' };
}

function scoreWeights(cfg, answers) {
  const totals = {};
  const order = {};
  cfg.results.forEach((r, i) => { totals[r.id] = 0; order[r.id] = i; });
  answers.forEach((ans) => {
    if (!ans) return;
    for (const k in (ans.score || {})) {
      if (k in totals) totals[k] += ans.score[k];
    }
  });
  const { E, V } = statsMap(cfg);
  const ranked = cfg.results
    .map((r) => {
      const raw = totals[r.id] || 0;
      const z = (raw - (E[r.id] || 0)) / Math.sqrt(V[r.id] || 0.0001);
      return { id: r.id, raw, z, pct: pctFromZ(z) };
    })
    .sort((a, b) => (b.z - a.z) || (order[a.id] - order[b.id]));
  return { resultId: ranked[0].id, ranked, mode: 'weights' };
}

export function scoreTest(cfg, answers) {
  const spec = cfg.scoring || { type: 'weights' };
  const calc = spec.type === 'axes' ? scoreAxes(cfg, answers, spec) : scoreWeights(cfg, answers);
  const result = cfg.results.find((r) => r.id === calc.resultId) || cfg.results[0];
  const secondId = calc.mode === 'weights' && calc.ranked[1] ? calc.ranked[1].id : null;
  const second = secondId ? cfg.results.find((r) => r.id === secondId) : null;

  let match;
  if (calc.mode === 'weights') {
    match = Math.round(62 + 36 * clamp(calc.ranked[0].z / 2.2, 0, 1));
  } else {
    const spread = calc.axisInfo.reduce((s, x) => s + Math.abs(x.leftPct - 50) / 50, 0) / calc.axisInfo.length;
    match = Math.round(60 + 36 * spread);
  }
  return { ...calc, result, second, match: clamp(match, 60, 95) };
}

export function topBars(calc, cfg, n = 5) {
  if (calc.mode !== 'weights') {
    return calc.axisInfo.map((a) => ({
      label: a.label,
      pct: Math.max(a.leftPct, a.rightPct),
      note: a.pick
    }));
  }
  return calc.ranked.slice(0, n).map((x) => {
    const r = cfg.results.find((it) => it.id === x.id) || {};
    return { label: r.tag || r.title || x.id, pct: x.pct, note: '' };
  });
}
