// 分享：复制文案、生成结果卡片（3:4 / 1:1 / 9:16 三种尺寸，含二维码）
import qrcode from './vendor/qrcode.mjs';

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch (e) {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch (err) {
      return false;
    }
  }
}

function cssVar(name, fallback) {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return v || fallback;
}

// 只有真正部署到线上时才有二维码；本地开发不画（避免指到别人的域名）
function siteUrl() {
  const o = (typeof location !== 'undefined' && location.origin) || '';
  if (/^https?:\/\//.test(o) && !/localhost|127\.0\.0\.1/.test(o)) {
    const dir = location.pathname.replace(/[^/]*$/, '');
    return o + dir;
  }
  return '';
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

const NO_START = '。，、！？；：」』）】…—·,.!?;:)';

function wrap(ctx, text, maxWidth, maxLines) {
  const chars = Array.from(String(text || ''));
  const lines = [];
  let line = '';
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    const test = line + ch;
    if (line && ctx.measureText(test).width > maxWidth) {
      if (NO_START.includes(ch)) { line = test; continue; }
      lines.push(line);
      line = ch;
      if (maxLines && lines.length === maxLines - 1) { line = chars.slice(i).join(''); break; }
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines.slice(0, maxLines || 99);
}

export const SIZES = {
  '3:4': { w: 1080, h: 1440, pad: 118, seal: 168, title: 100, tag: 62, quote: 44, lineH: 66, trait: 62, gap: 34 },
  '1:1': { w: 1080, h: 1080, pad: 88, seal: 132, title: 82, tag: 52, quote: 35, lineH: 52, trait: 48, gap: 22 },
  '9:16': { w: 1080, h: 1920, pad: 134, seal: 190, title: 112, tag: 70, quote: 48, lineH: 72, trait: 68, gap: 42 }
};

function drawQR(ctx, text, x, y, boxSize) {
  const qr = qrcode(0, 'M');
  qr.addData(text);
  qr.make();
  const n = qr.getModuleCount();
  const cell = Math.floor(boxSize / (n + 8));
  const real = cell * (n + 8);
  const ox = x + (boxSize - real) / 2;
  const oy = y + (boxSize - real) / 2;
  ctx.fillStyle = '#ffffff';
  roundRect(ctx, ox, oy, real, real, 12);
  ctx.fill();
  ctx.fillStyle = '#101010';
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (qr.isDark(r, c)) ctx.fillRect(ox + (c + 4) * cell, oy + (r + 4) * cell, cell, cell);
    }
  }
  return real;
}

export function makeCard({ testTitle, title, tag, quote, kicker, footNote, traits, size }) {
  const S = SIZES[size] || SIZES['3:4'];
  const W = S.w, H = S.h, L = S.pad, R = W - S.pad;
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d');

  const accent = cssVar('--accent', '#7b61ff');
  const accent2 = cssVar('--accent-2', '#ff6ba6');
  const bg = cssVar('--bg', '#0e1120');
  const text = cssVar('--text', '#e9ecf7');
  const muted = cssVar('--muted', '#98a1bd');
  const gold = cssVar('--gold', '#e6c283');

  // 背景
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, bg);
  g.addColorStop(0.55, '#141027');
  g.addColorStop(1, bg);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  const glow = ctx.createRadialGradient(W * 0.14, 0, 40, W * 0.14, 0, 900);
  glow.addColorStop(0, accent + '55');
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);
  const glow2 = ctx.createRadialGradient(W * 0.96, H, 40, W * 0.96, H, 820);
  glow2.addColorStop(0, accent2 + '3d');
  glow2.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow2;
  ctx.fillRect(0, 0, W, H);

  // 卡片
  ctx.save();
  roundRect(ctx, 52, 52, W - 104, H - 104, 40);
  ctx.fillStyle = 'rgba(255,255,255,0.035)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.10)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();

  // 文案折行（先算高度再整体居中）
  ctx.font = `${S.quote}px "Songti SC","Noto Serif SC",serif`;
  const qLines = wrap(ctx, quote, R - L, 4);

  const brandH = 66;
  const titleH = Math.round(S.title * 1.18);
  const tagH = tag ? S.tag + 14 : 0;
  const quoteH = qLines.length * S.lineH;
  const traitH = Array.isArray(traits) && traits.length ? Math.min(3, traits.length) * S.trait : 0;
  const contentH = brandH + S.gap * 0.8 + S.seal + S.gap * 0.7 + titleH + tagH + S.gap + quoteH + S.gap + 2 + S.gap + traitH;

  const footerH = 132;
  const footerY = H - S.pad - footerH;
  const areaTop = S.pad + 30;
  const areaBottom = footerY - 30;
  let y = Math.max(areaTop, areaTop + (areaBottom - areaTop - contentH) / 2);

  // 品牌
  ctx.fillStyle = muted;
  ctx.font = '28px "PingFang SC","Microsoft YaHei",sans-serif';
  ctx.fillText((kicker || 'SOUL LAB · 灵魂研究所').toUpperCase(), L, y + 26);
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.font = '26px "PingFang SC","Microsoft YaHei",sans-serif';
  ctx.fillText(testTitle, L, y + 64);
  y += brandH + S.gap * 0.8;

  // 印章
  const sg = ctx.createLinearGradient(L, y, L + S.seal, y + S.seal);
  sg.addColorStop(0, accent);
  sg.addColorStop(1, accent2);
  ctx.fillStyle = sg;
  roundRect(ctx, L, y, S.seal, S.seal, S.seal * 0.14);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = `${Math.round(S.seal * 0.5)}px "Songti SC","Noto Serif SC",serif`;
  ctx.textAlign = 'center';
  ctx.fillText(Array.from(title)[0] || '魂', L + S.seal / 2, y + S.seal * 0.67);
  ctx.textAlign = 'left';
  y += S.seal + S.gap * 0.7;

  // 结果名
  ctx.fillStyle = text;
  ctx.font = `${S.title}px "Songti SC","Noto Serif SC",serif`;
  ctx.fillText(title, L, y + S.title * 0.86);
  y += titleH;

  // 标签
  if (tag) {
    ctx.font = `${Math.round(S.tag * 0.55)}px "PingFang SC","Microsoft YaHei",sans-serif`;
    const w = ctx.measureText(tag).width + 54;
    ctx.strokeStyle = accent2 + 'cc';
    ctx.lineWidth = 2.5;
    roundRect(ctx, L, y, w, S.tag, S.tag / 2);
    ctx.stroke();
    ctx.fillStyle = accent2;
    ctx.fillText(tag, L + 27, y + S.tag * 0.66);
    y += tagH;
  }

  // 文案
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.font = `${S.quote}px "Songti SC","Noto Serif SC",serif`;
  qLines.forEach((ln, i) => ctx.fillText(ln, L, y + S.lineH * 0.72 + i * S.lineH));
  y += quoteH + S.gap;

  // 分隔线
  const lg = ctx.createLinearGradient(L, 0, R, 0);
  lg.addColorStop(0, gold);
  lg.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = lg;
  ctx.fillRect(L, y, R - L, 2);
  y += 2 + S.gap;

  // 三条特点
  if (traitH) {
    ctx.font = `${Math.round(S.trait * 0.55)}px "PingFang SC","Microsoft YaHei",sans-serif`;
    traits.slice(0, 3).forEach((t, i) => {
      const ty = y + S.trait * 0.5 + i * S.trait;
      ctx.fillStyle = gold + 'aa';
      ctx.fillText('·', L, ty);
      ctx.fillStyle = 'rgba(255,255,255,0.72)';
      ctx.fillText(t, L + 34, ty);
    });
  }

  // 页脚 + 二维码
  const url = siteUrl();
  const qrBox = Math.round(S.seal * 0.92);
  const qrX = R - qrBox;
  const qrY = footerY + (footerH - qrBox - 26) / 2;
  if (url) {
    drawQR(ctx, url, qrX, qrY, qrBox);
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.font = '20px "PingFang SC","Microsoft YaHei",sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('扫码开测', qrX + qrBox / 2, qrY + qrBox + 24);
    ctx.textAlign = 'left';
  } else {
    ctx.save();
    ctx.setLineDash([7, 7]);
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 2;
    roundRect(ctx, qrX, qrY, qrBox, qrBox, 12);
    ctx.stroke();
    ctx.restore();
    ctx.fillStyle = 'rgba(255,255,255,0.32)';
    ctx.font = '20px "PingFang SC","Microsoft YaHei",sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('上线后', qrX + qrBox / 2, qrY + qrBox / 2 - 4);
    ctx.fillText('自动生成', qrX + qrBox / 2, qrY + qrBox / 2 + 26);
    ctx.textAlign = 'left';
  }

  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.font = '26px "PingFang SC","Microsoft YaHei",sans-serif';
  ctx.fillText('灵魂研究所 SOUL LAB', L, footerY + 34);
  ctx.fillStyle = gold;
  ctx.font = '34px "Songti SC","Noto Serif SC",serif';
  ctx.fillText(footNote || '测测你是哪一种', L, footerY + 82);
  ctx.fillStyle = 'rgba(255,255,255,0.3)';
  ctx.font = '22px "PingFang SC","Microsoft YaHei",sans-serif';
  ctx.fillText('仅供娱乐 · 不构成任何专业判断', L, footerY + 120);

  return canvas;
}

export function downloadCanvas(canvas, filename) {
  const url = canvas.toDataURL('image/png');
  const a = document.createElement('a');
  a.href = url;
  a.download = filename || 'soul-lab-result.png';
  document.body.appendChild(a);
  a.click();
  a.remove();
}
