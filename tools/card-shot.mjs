// 导出三种尺寸的分享卡片：node tools/card-shot.mjs [测试id]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASE = process.argv[3] || 'http://127.0.0.1:8765';
const TEST = process.argv[2] || 'love';
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const PORT = 9334;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitPort(port, tries = 60) {
  for (let i = 0; i < tries; i++) {
    try { if ((await fetch(`http://127.0.0.1:${port}/json/version`)).ok) return; } catch {}
    await sleep(250);
  }
  throw new Error('CDP 端口未就绪');
}

let id = 0;
const pending = new Map();
function connect(url) {
  const ws = new WebSocket(url);
  const ready = new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) {
      const { resolve, reject } = pending.get(m.id);
      pending.delete(m.id);
      m.error ? reject(new Error(m.error.message)) : resolve(m.result);
    }
  };
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const n = ++id;
    pending.set(n, { resolve, reject });
    ws.send(JSON.stringify({ id: n, method, params }));
  });
  return { ready, send };
}

const ud = path.join(os.tmpdir(), 'sl-card-' + Date.now());
const proc = spawn(EDGE, ['--headless=new', '--disable-gpu', '--no-first-run',
  `--user-data-dir=${ud}`, `--remote-debugging-port=${PORT}`, 'about:blank'], { stdio: 'ignore' });

try {
  await waitPort(PORT);
  const targets = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json();
  const { ready, send } = connect(targets.find((t) => t.type === 'page').webSocketDebuggerUrl);
  await ready;
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });

  const ev = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.text);
    return r.result.value;
  };

  await send('Page.navigate', { url: BASE + '/' });
  await sleep(1000);
  await ev(`localStorage.setItem('sl.unlock','1')`);
  await send('Page.navigate', { url: `${BASE}/#/r/${TEST}?demo=1` });
  await sleep(1600);

  const title = await ev(`(document.querySelector('.rtitle')||{}).textContent||''`);
  await ev(`document.querySelector('#r-card').click()`);
  await sleep(900);

  for (const size of ['3:4', '1:1', '9:16']) {
    await ev(`document.querySelector('[data-size="${size}"]').click()`);
    await sleep(500);
    const src = await ev(`document.querySelector('.card-sheet img').src`);
    if (!src.startsWith('data:image/png;base64,')) throw new Error(size + ' 没有生成图片');
    const buf = Buffer.from(src.split(',')[1], 'base64');
    fs.writeFileSync(path.join(ROOT, 'qa', `share-card-${size.replace(':', 'x')}.png`), buf);
    console.log(size, '→', (buf.length / 1024).toFixed(0), 'KB');
  }

  const shot = await send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(ROOT, 'qa', 'card-modal.png'), Buffer.from(shot.data, 'base64'));
  console.log('结果：', title, '| 弹窗截图已保存');
} catch (e) {
  console.error('失败：', e.message);
  process.exitCode = 1;
} finally {
  proc.kill();
  await sleep(300);
  fs.rmSync(ud, { recursive: true, force: true });
}
