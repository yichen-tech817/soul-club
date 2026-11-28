// 手机端 E2E：node tools/e2e-mobile.mjs
// 用 Edge 的 CDP 做真实手机视口（390x844, DPR2）截图，并走完一遍「开始→答题→结果」
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'qa');
const BASE = process.argv[2] || 'http://127.0.0.1:8765';
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const PORT = 9333;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitPort(port, tries = 60) {
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/version`);
      if (res.ok) return true;
    } catch {}
    await sleep(250);
  }
  throw new Error('CDP port not ready');
}

let msgId = 0;
const pending = new Map();
const events = [];

function connect(url) {
  const ws = new WebSocket(url);
  const ready = new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      msg.error ? reject(new Error(msg.error.message)) : resolve(msg.result);
    } else if (msg.method) {
      events.push(msg);
    }
  };
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++msgId;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
  return { ws, ready, send };
}

const ud = path.join(os.tmpdir(), 'sl-e2e-' + Date.now());
fs.mkdirSync(OUT, { recursive: true });

const proc = spawn(EDGE, [
  '--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run',
  `--user-data-dir=${ud}`, `--remote-debugging-port=${PORT}`, 'about:blank'
], { stdio: 'ignore' });

let code = 0;
try {
  await waitPort(PORT);
  const targets = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json();
  const page = targets.find((t) => t.type === 'page');
  const { ready, send } = connect(page.webSocketDebuggerUrl);
  await ready;

  await send('Page.enable');
  await send('Runtime.enable');
  await send('Log.enable');
  await send('Emulation.setDeviceMetricsOverride', {
    width: 390, height: 844, deviceScaleFactor: 2, mobile: true
  });
  await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });

  const evalJS = async (expr) => {
    const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.text);
    return r.result.value;
  };

  const shot = async (name, full = true) => {
    const r = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: full });
    fs.writeFileSync(path.join(OUT, name), Buffer.from(r.data, 'base64'));
  };

  const goto = async (hash) => {
    await send('Page.navigate', { url: BASE + '/' + hash });
    await sleep(900);
  };

  // 1) 首页（手机视口）
  await goto('#/');
  await shot('mobile-home.png');

  // 2) 解锁 + 详情页
  await evalJS(`localStorage.setItem('sl.unlock','1')`);
  await goto('#/t/love');
  await shot('mobile-detail.png', false);

  // 3) 答题页
  await goto('#/q/love');
  await shot('mobile-quiz.png', false);

  const total = await evalJS(`document.querySelectorAll('.option').length && document.querySelector('.quiz-head span').textContent`);
  console.log('答题页进度显示：', total);

  // 4) 一路选第一个选项，直到结果页
  let steps = 0;
  for (; steps < 40; steps++) {
    const state = await evalJS(`(() => {
      if (document.querySelector('.rhero')) return 'result';
      const opt = document.querySelector('.option');
      if (!opt) return 'none';
      opt.click();
      return 'clicked';
    })()`);
    if (state === 'result') break;
    if (state === 'none') throw new Error('答题页没有选项');
    await sleep(320);
  }
  await sleep(800);
  await shot('mobile-result.png');

  const title = await evalJS(`(document.querySelector('.rtitle')||{}).textContent || ''`);
  const bars = await evalJS(`document.querySelectorAll('.bar').length`);
  const scrollW = await evalJS(`document.documentElement.scrollWidth`);
  const innerW = await evalJS(`window.innerWidth`);
  console.log('结果标题：', title, '| 条形图：', bars, '| 横向溢出：', scrollW > innerW ? `是 ${scrollW}>${innerW}` : '无');

  // 5) 我的测试
  await goto('#/me');
  await shot('mobile-me.png', false);

  const errors = events
    .filter((e) => e.method === 'Runtime.exceptionThrown' || (e.method === 'Log.entryAdded' && e.params.entry.level === 'error'))
    .map((e) => e.method === 'Runtime.exceptionThrown' ? e.params.exceptionDetails.text : e.params.entry.text);
  console.log('控制台错误：', errors.length ? errors : '无');
  if (errors.length) code = 1;
} catch (e) {
  console.error('E2E 失败：', e.message);
  code = 1;
} finally {
  proc.kill();
  await sleep(300);
  fs.rmSync(ud, { recursive: true, force: true });
}

console.log(code ? 'E2E 未通过' : 'E2E 通过（手机视口 + 完整答题流程）');
process.exitCode = code;
