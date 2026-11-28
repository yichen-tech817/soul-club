// 极简 hash 路由：支持 :param
export function createRouter(routes) {
  const compiled = routes.map((r) => {
    const keys = [];
    const pattern = r.path.replace(/:[A-Za-z0-9_]+/g, (m) => {
      keys.push(m.slice(1));
      return '([^/]+)';
    });
    return { re: new RegExp('^' + pattern + '$'), keys, handle: r.handle };
  });

  function parse() {
    const raw = (location.hash.replace(/^#/, '') || '/').split('?')[0];
    for (const r of compiled) {
      const m = r.re.exec(raw);
      if (m) {
        const params = {};
        r.keys.forEach((k, i) => { params[k] = decodeURIComponent(m[i + 1] || ''); });
        r.handle(params);
        return;
      }
    }
    location.hash = '#/';
  }

  window.addEventListener('hashchange', parse);
  return {
    start: parse,
    go(path) { location.hash = '#' + path; }
  };
}
