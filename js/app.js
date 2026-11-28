import { createRouter } from './router.js';
import * as Store from './storage.js';
import { scoreTest } from './scoring.js';
import { mountQuiz } from './quiz-engine.js';
import { resultHTML } from './result-renderer.js';
import { copyText, makeCard, downloadCanvas } from './share.js';
import * as Ent from './entitlement.js';

const THEMES = {
  default: ['#7b61ff', '#ff6ba6'],
  ink: ['#c0563f', '#e0a85c'],
  pastel: ['#ff8fb1', '#ffd0a6'],
  candy: ['#4ad6c0', '#ffd447'],
  mystic: ['#9b7bff', '#57e0c9']
};

const CATS = {
  personality: { name: '人格探索', note: '你是谁，你为什么会这样' },
  abstract: { name: '互联网抽象娱乐', note: '轻一点，梗一点的自我观察' },
  love: { name: '恋爱与社交', note: '关系里的你，和你想不到的一面' },
  fantasy: { name: '幻想与特色主题', note: '换个世界，看看你是谁' }
};

const state = { manifest: null, cache: new Map(), filter: { cat: 'all', q: '' }, quiz: null };

const $ = (sel) => document.querySelector(sel);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[c]));

function go(path) {
  if (location.hash === '#' + path) return;
  location.hash = '#' + path;
}

let toastTimer = null;
function toast(msg) {
  let node = document.getElementById('toast');
  if (!node) {
    node = document.createElement('div');
    node.id = 'toast';
    node.className = 'toast';
    document.body.appendChild(node);
  }
  node.textContent = msg;
  node.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => node.classList.remove('on'), 2200);
}

// 结果卡片预览层：三种尺寸，微信里靠长按保存
function showCard(build, base) {
  const mask = document.createElement('div');
  mask.className = 'card-mask';
  mask.innerHTML = `
    <div class="card-sheet">
      <img alt="结果卡片">
      <div class="card-sizes">
        <button class="chip on" data-size="3:4">3:4 小红书</button>
        <button class="chip" data-size="1:1">1:1 朋友圈</button>
        <button class="chip" data-size="9:16">9:16 故事</button>
      </div>
      <p>长按图片保存到相册<br><span>电脑上右键「图片另存为」</span></p>
      <div class="row">
        <a class="btn small primary" download>下载 PNG</a>
        <button class="btn small ghost" id="card-close">关闭</button>
      </div>
    </div>`;
  document.body.appendChild(mask);
  const img = mask.querySelector('img');
  const dl = mask.querySelector('a');
  const render = (size) => {
    const url = build(size).toDataURL('image/png');
    img.src = url;
    dl.href = url;
    dl.download = `${base}-${size.replace(':', 'x')}.png`;
  };
  mask.querySelectorAll('[data-size]').forEach((b) => {
    b.onclick = () => {
      mask.querySelectorAll('[data-size]').forEach((x) => x.classList.remove('on'));
      b.classList.add('on');
      render(b.dataset.size);
    };
  });
  render('3:4');
  const close = () => mask.remove();
  mask.querySelector('#card-close').onclick = close;
  mask.addEventListener('click', (e) => { if (e.target === mask) close(); });
}

function setTheme(theme) {  document.documentElement.dataset.theme = THEMES[theme] ? theme : 'default';
}

function setNav(name) {
  document.querySelectorAll('[data-nav]').forEach((a) => {
    a.classList.toggle('on', a.dataset.nav === name);
  });
}

async function getTest(id) {
  if (state.cache.has(id)) return state.cache.get(id);
  const res = await fetch(`data/${id}.json`, { cache: 'no-store' });
  if (!res.ok) throw new Error('测试配置加载失败：' + id);
  const cfg = await res.json();
  state.cache.set(id, cfg);
  return cfg;
}

/* ---------------- 组件 ---------------- */
function cardHTML(t) {
  const [c1, c2] = THEMES[t.theme] || THEMES.default;
  const locked = !Store.isUnlocked();
  return `
    <a class="tcard ${locked ? 'locked' : ''}" href="#/t/${t.id}">
      ${t.hot ? '<span class="flag">热门</span>' : ''}
      ${locked ? '<span class="lockicon">预览</span>' : ''}
      <div class="cover" style="background:linear-gradient(135deg,${c1},${c2})">${esc(t.cover || '魂')}</div>
      <div class="body">
        <h3>${esc(t.title)}</h3>
        <div class="meta"><span>${t.questionCount} 题</span><span>${esc(t.duration || '3-5 分钟')}</span><span>${t.resultCount} 种结果</span></div>
        <div class="desc">${esc(t.description)}</div>
      </div>
    </a>`;
}

function gridHTML(list) {
  if (!list.length) return '<p class="empty">没有找到对应的测试，换个关键词试试。</p>';
  return `<div class="grid">${list.map(cardHTML).join('')}</div>`;
}

/* ---------------- 页面 ---------------- */
function homeView() {
  setTheme('default');
  setNav('home');
  document.body.dataset.view = 'home';
  const tests = state.manifest.tests;
  const hot = tests.filter((t) => t.hot);

  $('#view').innerHTML = `
    <section class="hero fade-in">
      <span class="eyebrow">SOUL LAB · 灵魂研究所</span>
      <h1>你的灵魂，<em>值得一次解剖</em></h1>
      <p>20 款趣味人格测试。不测星座，不灌鸡汤，只给你一份具体、有梗、值得截图的结果。</p>
      <div class="hero-stats">
        <div><b>${tests.length}</b><span>款测试</span></div>
        <div><b>${tests.reduce((s, t) => s + t.questionCount, 0)}</b><span>道题目</span></div>
        <div><b>${tests.reduce((s, t) => s + t.resultCount, 0)}</b><span>种结果</span></div>
      </div>
      <div class="searchbar">
        <span class="ico">⌕</span>
        <input id="search" placeholder="搜测试：MBTI、动物、城市、恋爱…" autocomplete="off">
      </div>
      <div class="catbar">
        <button class="chip on" data-cat="all">全部</button>
        ${Object.entries(CATS).map(([k, v]) => `<button class="chip" data-cat="${k}">${v.name}</button>`).join('')}
      </div>
    </section>

    <div id="list-area">
      ${hot.length ? `<section class="section"><div class="section-head"><h2>🔥 最近很火</h2><span>${hot.length} 款</span></div>${gridHTML(hot)}</section>` : ''}
      ${Object.entries(CATS).map(([k, v]) => {
        const list = tests.filter((t) => t.category === k);
        return list.length ? `<section class="section" data-sec="${k}"><div class="section-head"><h2>${v.name}</h2><span>${v.note}</span></div>${gridHTML(list)}</section>` : '';
      }).join('')}
    </div>`;

  const search = $('#search');
  const chips = document.querySelectorAll('.chip[data-cat]');

  function apply() {
    const q = state.filter.q.trim().toLowerCase();
    const cat = state.filter.cat;
    const area = $('#list-area');
    if (q) {
      const hit = tests.filter((t) => (t.title + t.description + (t.keywords || '')).toLowerCase().includes(q));
      area.innerHTML = `<section class="section"><div class="section-head"><h2>搜索：${esc(q)}</h2><span>${hit.length} 个结果</span></div>${gridHTML(hit)}</section>`;
      return;
    }
    if (cat !== 'all') {
      const list = tests.filter((t) => t.category === cat);
      area.innerHTML = `<section class="section"><div class="section-head"><h2>${CATS[cat].name}</h2><span>${CATS[cat].note}</span></div>${gridHTML(list)}</section>`;
      return;
    }
    area.innerHTML = `
      ${hot.length ? `<section class="section"><div class="section-head"><h2>🔥 最近很火</h2><span>${hot.length} 款</span></div>${gridHTML(hot)}</section>` : ''}
      ${Object.entries(CATS).map(([k, v]) => {
        const list = tests.filter((t) => t.category === k);
        return list.length ? `<section class="section"><div class="section-head"><h2>${v.name}</h2><span>${v.note}</span></div>${gridHTML(list)}</section>` : '';
      }).join('')}`;
  }

  search.addEventListener('input', (e) => { state.filter.q = e.target.value; apply(); });
  chips.forEach((c) => c.addEventListener('click', () => {
    chips.forEach((x) => x.classList.remove('on'));
    c.classList.add('on');
    state.filter.cat = c.dataset.cat;
    apply();
  }));
}

async function categoryView({ cat }) {
  if (!CATS[cat]) return go('/');
  setTheme('default');
  setNav('home');
  document.body.dataset.view = 'list';
  const list = state.manifest.tests.filter((t) => t.category === cat);
  $('#view').innerHTML = `
    <div class="section-head" style="margin-top:6px">
      <h1 class="h1">${CATS[cat].name}</h1>
      <span class="dim">${CATS[cat].note}</span>
    </div>
    ${gridHTML(list)}`;
}

async function detailView({ id }) {
  const cfg = await getTest(id);
  setTheme(cfg.theme);
  setNav('home');
  document.body.dataset.view = 'detail';
  const unlocked = Store.isUnlocked();
  const [c1, c2] = THEMES[cfg.theme] || THEMES.default;
  const preview = (cfg.results || []).slice(0, 10);

  $('#view').innerHTML = `
    <div class="detail fade-in">
      <div class="detail-hero">
        <div class="eyebrow">${CATS[cfg.category] ? CATS[cfg.category].name : '趣味测试'} · ${cfg.resultCount || cfg.results.length} 种结果</div>
        <h1>${esc(cfg.title)}</h1>
        <p>${esc(cfg.description)}</p>
        <div class="detail-meta">
          <span class="chip">${cfg.questions.length} 道题</span>
          <span class="chip">${esc(cfg.duration || '3-5 分钟')}</span>
          <span class="chip">${unlocked ? '已解锁' : '免费预览'}</span>
        </div>
        <div class="detail-actions">
          <a class="btn primary" href="#/q/${cfg.id}">开始测试</a>
          ${unlocked ? '' : '<a class="btn ghost" href="#/unlock">解锁全部 20 款 · ¥3.99</a>'}
        </div>
      </div>

      <section class="detail-section">
        <h3>可能的结果</h3>
        <div class="preview-list">${preview.map((r) => `<span>${esc(r.title)}</span>`).join('')}</div>
        <p style="margin-top:12px">结果由固定评分规则计算，同一份答案永远得到同一个结果；不是随机分配。</p>
      </section>

      <section class="detail-section">
        <h3>怎么玩</h3>
        <p>按第一直觉作答，不要反复权衡。全部选完就能看到结果，可截图分享。答题进度会自动保存，中途退出也能接着答。</p>
      </section>
    </div>`;
}

async function quizView({ id }) {
  const cfg = await getTest(id);
  setTheme(cfg.theme);
  setNav('home');
  document.body.dataset.view = 'quiz';
  const host = $('#view');
  host.innerHTML = '';
  if (state.quiz && state.quiz.destroy) state.quiz.destroy();
  state.quiz = mountQuiz(cfg, host, {
    onFinish(answers) {
      const calc = scoreTest(cfg, answers);
      Store.setLast({ testId: cfg.id, answers });
      Store.pushHistory({
        testId: cfg.id,
        title: cfg.title,
        theme: cfg.theme,
        resultId: calc.result.id,
        resultTitle: calc.result.title,
        tag: calc.result.tag || '',
        ts: Date.now()
      });
      go('/r/' + cfg.id);
    },
    onExit() { go('/t/' + cfg.id); }
  });
}

async function resultView({ id }) {
  const cfg = await getTest(id);
  let last = Store.getLast();
  if ((!last || last.testId !== id) && /\bdemo=1\b/.test(location.hash)) {
    // 预览用：随机作答直接看结果页（不写入历史）
    const answers = cfg.questions.map((q) => {
      const o = q.options[Math.floor(Math.random() * q.options.length)];
      return { id: o.id, text: o.text, score: o.score || {} };
    });
    last = { testId: id, answers };
  }
  if (!last || last.testId !== id) return go('/t/' + id);
  setTheme(cfg.theme);
  setNav('home');
  document.body.dataset.view = 'result';
  const unlocked = Store.isUnlocked();
  const calc = scoreTest(cfg, last.answers);
  const r = calc.result;

  $('#view').innerHTML = resultHTML(cfg, calc, { unlocked });

  $('#r-copy').onclick = async () => {
    const text = `【${cfg.title}】\n我的结果：${r.title}｜${r.tag || ''}\n${r.shareText || ''}\n—— 灵魂研究所 SOUL LAB`;
    const ok = await copyText(text);
    toast(ok ? '结果文案已复制，去发小红书吧' : '复制失败，可以手动选中文字');
  };

  $('#r-card').onclick = () => {
    const base = `soul-lab-${cfg.id}-${r.id}`;
    showCard((size) => makeCard({
      testTitle: cfg.title,
      title: r.title,
      tag: r.tag,
      quote: r.shareText || r.summary || '',
      kicker: 'SOUL LAB · 灵魂研究所',
      traits: r.traits,
      size
    }), base);
    toast('长按图片即可保存到相册');
  };

  $('#r-again').onclick = () => go('/q/' + cfg.id);

  if (!unlocked) {
    const cta = document.querySelector('.cta-unlock .btn.primary');
    if (cta) cta.onclick = () => go('/unlock');
  }
}

function meView() {
  setTheme('default');
  setNav('me');
  document.body.dataset.view = 'me';
  const history = Store.getHistory();
  const unlocked = Store.isUnlocked();

  $('#view').innerHTML = `
    <div class="section-head" style="margin-top:6px"><h1 class="h1">我的测试</h1><span class="dim">${history.length} 条记录</span></div>

    <section class="detail-section" style="margin-top:0">
      <h3>权益状态</h3>
      <p>${unlocked
        ? '已解锁全部 20 款测试（演示模式记录在本机）。'
        : '当前是免费预览：可以答题，结果报告只显示标签和一句文案。'}
      </p>
      <div class="sharebar" style="margin-top:14px">
        ${unlocked ? '<button class="btn small ghost" id="relock">退出演示解锁</button>' : '<a class="btn small primary" href="#/unlock">去解锁</a>'}
      </div>
    </section>

    <section class="detail-section">
      <h3>历史记录</h3>
      ${history.length ? history.map((h) => `
        <a class="row" href="#/t/${h.testId}" style="justify-content:space-between;padding:10px 0;border-bottom:1px solid var(--line)">
          <span>
            <b style="font-weight:500">${esc(h.title)}</b><br>
            <span class="dim" style="font-size:12px">${esc(h.resultTitle)}${h.tag ? ' · ' + esc(h.tag) : ''} · ${new Date(h.ts).toLocaleDateString('zh-CN')}</span>
          </span>
          <span class="chip">重测</span>
        </a>`).join('')
        : '<p class="empty">还没有记录，去首页挑一个测试吧。</p>'}
      ${history.length ? '<div class="sharebar"><button class="btn small ghost" id="clear">清空本地记录</button></div>' : ''}
    </section>`;

  const relock = $('#relock');
  if (relock) relock.onclick = () => { Store.lockAgain(); toast('已退出演示解锁'); meView(); };
  const clear = $('#clear');
  if (clear) clear.onclick = () => { if (confirm('清空本机的答题历史？')) { Store.clearHistory(); meView(); } };
}

function unlockView() {
  setTheme('default');
  setNav('me');
  document.body.dataset.view = 'unlock';
  const unlocked = Store.isUnlocked();

  const payUrl = String(window.SOUL_PAY_URL || '').trim();
  const live = Ent.configured();

  $('#view').innerHTML = `
    <div class="detail fade-in">
      <div class="detail-hero" style="text-align:center">
        <div class="eyebrow">SOUL LAB · 全部解锁</div>
        <h1>一次解锁 20 款测试</h1>
        <p style="margin-left:auto;margin-right:auto">完整报告：性格底色、匹配理由、隐藏优势、趣味彩蛋、可保存的结果卡片。</p>
        <div style="font-size:48px;font-weight:600;margin:6px 0 2px">¥3.99</div>
        <div class="dim" style="font-size:12px">一次买断 · 含后续新增测试</div>
        <div class="detail-actions" style="justify-content:center;margin-top:18px">
          ${unlocked
            ? '<span class="chip on">已解锁，去挑一个测试吧</span>'
            : (payUrl
                ? `<a class="btn primary" href="${payUrl}" target="_blank" rel="noopener">去购买 · ¥3.99</a>`
                : '<button class="btn primary" id="pay">去支付（演示）</button>')}
          ${unlocked ? '' : '<button class="btn ghost" id="redeem">我有兑换码</button>'}
          <a class="btn ghost" href="#/">回到首页</a>
        </div>
      </div>

      <section class="detail-section">
        <h3>包含什么</h3>
        <p>20 款测试的完整报告，全部由固定规则计算；新增测试自动包含，不用再次付费。购买后你会收到一个兑换码，在站内输入即可解锁。</p>
      </section>

      <section class="detail-section">
        <h3>${live || payUrl ? '怎么解锁' : '演示说明'}</h3>
        ${live || payUrl
          ? '<p>付款成功后，系统会发给你一个兑换码（形如 SL-XXXX-XXXX）。回到这一页点「我有兑换码」输入即可，权益绑定当前设备；换设备请联系客服。</p>'
          : '<p>当前是演示版：没有配置支付页，也没有部署核销服务。点「去支付」会提示输入演示码 <b>SOUL2026</b>。正式上线需要部署 Cloudflare Worker，并在 index.html 里填好 SOUL_API 与 SOUL_PAY_URL。</p>'}
      </section>
    </div>`;

  const redeem = async () => {
    const code = prompt(live ? '请输入兑换码（形如 SL-XXXX-XXXX）' : '演示模式：请输入兑换码（SOUL2026）');
    if (code === null) return;
    if (live) {
      toast('正在核验…');
      const r = await Ent.redeem(code);
      if (r.ok) { Store.markUnlocked(); toast('解锁成功，20 款测试随便玩'); go('/'); }
      else toast(r.message);
      return;
    }
    if (Store.tryUnlock(code)) { toast('解锁成功，20 款测试随便玩'); go('/'); }
    else toast('兑换码不对，演示码是 SOUL2026');
  };

  const pay = $('#pay');
  if (pay) pay.onclick = redeem;
  const rbtn = $('#redeem');
  if (rbtn) rbtn.onclick = redeem;
}

/* ---------------- 外壳与启动 ---------------- */
function shell() {
  return `
    <header class="topbar">
      <div class="inner">
        <a class="brand" href="#/"><span class="mark">魂</span><span>SOUL LAB<small>灵魂研究所</small></span></a>
        <nav class="nav">
          <a href="#/" data-nav="home">测试库</a>
          <a href="#/me" data-nav="me">我的测试</a>
          <a href="#/unlock" data-nav="unlock">解锁全部</a>
        </nav>
      </div>
    </header>
    <main class="main"><div class="wrap" id="view"></div></main>
    <footer class="footer">
      <div><b>灵魂研究所 SOUL LAB</b> · 20 款趣味人格测试</div>
      <div>所有结果由固定规则计算，仅供娱乐与自我探索，不构成任何专业判断或诊断。</div>
    </footer>
    <nav class="tabbar">
      <a href="#/" data-nav="home"><b>⌂</b>测试库</a>
      <a href="#/me" data-nav="me"><b>◷</b>我的</a>
      <a href="#/unlock" data-nav="unlock"><b>✦</b>解锁</a>
    </nav>`;
}

async function boot() {
  try {
    const res = await fetch('data/index.json', { cache: 'no-store' });
    if (!res.ok) throw new Error('清单加载失败');
    state.manifest = await res.json();
  } catch (e) {
    document.getElementById('app').innerHTML = `
      <div class="boot">
        <div class="boot-mark">!</div>
        <p>测试清单加载失败。<br>如果你是在本地双击打开的，请用本地服务器访问（见 README）。</p>
        <p class="dim" style="font-size:12px">${esc(e.message)}</p>
      </div>`;
    return;
  }

  document.getElementById('app').innerHTML = shell();

  const router = createRouter([
    { path: '/', handle: homeView },
    { path: '/c/:cat', handle: categoryView },
    { path: '/t/:id', handle: detailView },
    { path: '/q/:id', handle: quizView },
    { path: '/r/:id', handle: resultView },
    { path: '/me', handle: meView },
    { path: '/unlock', handle: unlockView }
  ]);

  router.start();

  // 有服务端时校验一次权益：token 失效就收回解锁状态
  Ent.verify().then((ok) => {
    if (ok === false) { Store.lockAgain(); Ent.clearToken(); }
  });
}

boot();
