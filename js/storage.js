// 本地存储：权益、历史、答题进度
const K = {
  unlock: 'sl.unlock',
  hist: 'sl.history',
  prog: 'sl.prog.',
  last: 'sl.last'
};

function safe(fn, fallback) {
  try { return fn(); } catch (e) { return fallback; }
}

// 演示用兑换码（真实上线必须改为服务端验证）
export const DEMO_CODE = 'SOUL2026';

export function isUnlocked() {
  return safe(() => localStorage.getItem(K.unlock) === '1', false);
}

export function tryUnlock(code) {
  if (String(code || '').trim().toUpperCase() !== DEMO_CODE) return false;
  safe(() => localStorage.setItem(K.unlock, '1'));
  return true;
}

// 服务端核销成功后直接标记解锁（不需要演示码）
export function markUnlocked() {
  safe(() => localStorage.setItem(K.unlock, '1'));
}

export function lockAgain() {
  safe(() => localStorage.removeItem(K.unlock));
}

export function getHistory() {
  return safe(() => JSON.parse(localStorage.getItem(K.hist) || '[]'), []);
}

export function pushHistory(rec) {
  const list = getHistory();
  list.unshift(rec);
  safe(() => localStorage.setItem(K.hist, JSON.stringify(list.slice(0, 80))));
}

export function clearHistory() {
  safe(() => localStorage.removeItem(K.hist));
}

export function saveProgress(id, state) {
  safe(() => localStorage.setItem(K.prog + id, JSON.stringify(state)));
}

export function loadProgress(id) {
  return safe(() => JSON.parse(localStorage.getItem(K.prog + id) || 'null'), null);
}

export function clearProgress(id) {
  safe(() => localStorage.removeItem(K.prog + id));
}

export function setLast(payload) {
  safe(() => sessionStorage.setItem(K.last, JSON.stringify(payload)));
}

export function getLast() {
  return safe(() => JSON.parse(sessionStorage.getItem(K.last) || 'null'), null);
}
