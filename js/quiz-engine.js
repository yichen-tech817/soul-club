import { saveProgress, loadProgress, clearProgress } from './storage.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[c]));

export function mountQuiz(cfg, host, { onFinish, onExit }) {
  const total = cfg.questions.length;
  const saved = loadProgress(cfg.id);
  let idx = saved && Number.isInteger(saved.idx) && saved.idx >= 0 && saved.idx < total ? saved.idx : 0;
  let answers = saved && Array.isArray(saved.answers) && saved.answers.length === total
    ? saved.answers.slice()
    : new Array(total).fill(null);
  let busy = false;

  function persist() {
    saveProgress(cfg.id, { idx, answers });
  }

  function render() {
    const q = cfg.questions[idx];
    const chosen = answers[idx];
    host.innerHTML = `
      <div class="quiz fade-in">
        <div class="quiz-head">
          <button class="exit" id="q-exit">‹ 退出</button>
          <span>${idx + 1} / ${total}</span>
        </div>
        <div class="progress"><i style="width:${Math.round(((idx) / total) * 100)}%"></i></div>
        <div class="q-index">QUESTION ${String(idx + 1).padStart(2, '0')}</div>
        <h2 class="q-text">${esc(q.text)}</h2>
        <div class="options" id="q-options">
          ${q.options.map((o, i) => `
            <button class="option ${chosen && chosen.id === o.id ? 'sel' : ''}" data-i="${i}">
              <span class="dot">${'ABCDEFG'[i] || i + 1}</span>
              <span>${esc(o.text)}</span>
            </button>`).join('')}
        </div>
        <div class="quiz-foot">
          <button class="btn small ghost" id="q-prev" ${idx === 0 ? 'disabled' : ''}>上一题</button>
          <button class="btn small primary" id="q-next" ${chosen ? '' : 'disabled'}>${idx === total - 1 ? '看结果' : '下一题'}</button>
        </div>
        <p class="quiz-tip kbd-tip">按键盘 1 / 2 / 3 / 4 也能作答 · 进度自动保存</p>
      </div>`;

    host.querySelector('#q-exit').onclick = () => {
      if (confirm('退出后进度会保留，下次可以从这里继续。确定退出吗？')) {
        persist();
        onExit();
      }
    };
    host.querySelector('#q-prev').onclick = () => {
      if (idx > 0) { idx--; render(); }
    };
    host.querySelector('#q-next').onclick = () => goNext();
    host.querySelectorAll('.option').forEach((btn) => {
      btn.onclick = () => choose(Number(btn.dataset.i));
    });
  }

  function choose(i) {
    if (busy) return;
    const q = cfg.questions[idx];
    const opt = q.options[i];
    if (!opt) return;
    answers[idx] = { id: opt.id, text: opt.text, score: opt.score || {} };
    persist();
    host.querySelectorAll('.option').forEach((b) => b.classList.remove('sel'));
    const el = host.querySelector(`.option[data-i="${i}"]`);
    if (el) el.classList.add('sel');
    const next = host.querySelector('#q-next');
    if (next) { next.disabled = false; next.textContent = idx === total - 1 ? '看结果' : '下一题'; }
    busy = true;
    setTimeout(() => { busy = false; goNext(); }, 200);
  }

  function goNext() {
    if (!answers[idx]) return;
    if (idx < total - 1) { idx++; render(); }
    else finish();
  }

  function finish() {
    if (answers.some((a) => !a)) {
      const first = answers.findIndex((a) => !a);
      if (first >= 0) { idx = first; render(); alert('还有题目没有作答，已经带你回到那一题。'); }
      return;
    }
    clearProgress(cfg.id);
    onFinish(answers);
  }

  function onKey(e) {
    if (document.body.dataset.view !== 'quiz') return;
    const n = Number(e.key);
    if (n >= 1 && n <= 4) {
      const q = cfg.questions[idx];
      if (q.options[n - 1]) choose(n - 1);
    }
  }
  document.addEventListener('keydown', onKey);
  const cleanup = () => document.removeEventListener('keydown', onKey);

  render();
  return { destroy: cleanup, get answers() { return answers; } };
}
