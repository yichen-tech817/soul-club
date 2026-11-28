import { topBars } from './scoring.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[c]));

export function resultHTML(cfg, calc, { unlocked }) {
  const r = calc.result;
  const seal = r.seal || Array.from(r.title || '魂')[0];
  const bars = topBars(calc, cfg, 5);
  const sec = (title, body) => `
    <section class="rsection">
      <h3>${title}</h3>
      ${body}
    </section>`;

  const traits = (r.traits || []).map((t) => `<li>${esc(t)}</li>`).join('');
  const strengths = (r.strengths || []).map((t) => `<li>${esc(t)}</li>`).join('');

  const lockedBlock = `
    <div class="locked-note">
      当前是<b>免费预览</b>：你已看到结果标签和一句专属文案。
      解锁后可查看完整报告（性格底色、匹配理由、隐藏优势、趣味彩蛋、分享卡片）。
      <div class="cta-unlock">
        <a class="btn primary small" href="#/unlock">解锁全部 20 款 · ¥5.99</a>
        <a class="btn ghost small" href="#/unlock">我有兑换码</a>
      </div>
    </div>`;

  const detail = `
    ${sec('性格底色', `<ul>${traits}</ul>`)}
    ${sec('为什么是你', `<p>${esc(r.matchingReason || r.summary || '')}</p>`)}
    ${sec('隐藏优势', strengths ? `<ul>${strengths}</ul>` : `<p>${esc(r.strengths || '')}</p>`)}
    ${sec('趣味彩蛋', `<p>${esc(r.easterEgg || '')}</p>`)}`;

  return `
    <div class="result fade-in">
      <div class="rhero">
        <div class="rseal">${esc(seal)}</div>
        <div class="rkicker">SOUL LAB · 结果报告</div>
        <h1 class="rtitle">${esc(r.title)}</h1>
        <div class="rsub">${esc(r.tag || '')}${r.tag && r.subtitle ? ' · ' : ''}${esc(r.subtitle || '')}</div>
        <p class="rquote">「${esc(r.shareText || r.summary || '')}」</p>
        <div class="rmeta">契合度 <b>${calc.match}%</b>${calc.second ? ` · 次选 <b>${esc(calc.second.title)}</b>` : ''}</div>
      </div>

      ${bars.length ? `
      <section class="rsection">
        <h3>${calc.mode === 'axes' ? '四维倾向' : '倾向分布'}</h3>
        <div class="bars">
          ${bars.map((b) => `
            <div class="bar">
              <span class="k">${esc(b.label)}</span>
              <span class="t"><u style="width:${Math.max(4, b.pct)}%"></u></span>
              <span class="v">${b.pct}</span>
            </div>`).join('')}
        </div>
      </section>` : ''}

      <div class="${unlocked ? '' : 'blurred'}">
        ${detail}
      </div>
      ${unlocked ? '' : lockedBlock}

      <div class="sharebar">
        <button class="btn small" id="r-copy">复制结果文案</button>
        <button class="btn small" id="r-card">保存结果卡片</button>
        <button class="btn small ghost" id="r-again">再测一次</button>
        <a class="btn small ghost" href="#/me">我的测试</a>
      </div>
      <p class="quiz-tip">结果由固定规则计算，仅供娱乐与自我探索，不构成任何专业判断。</p>
    </div>`;
}
