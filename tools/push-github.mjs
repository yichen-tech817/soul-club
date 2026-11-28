// 一次性：把 soul-lab 按正确目录结构推到 GitHub 仓库（单次提交，原子替换）
// 用法：node tools/push-github.mjs <token> [owner/repo]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TOKEN = process.argv[2];
const REPO = process.argv[3] || 'yichen-tech817/soul-club';
const BRANCH = 'main';
const API = `https://api.github.com/repos/${REPO}`;

if (!TOKEN) { console.error('缺少 token'); process.exit(1); }

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function gh(method, url, body) {
  for (let attempt = 1; attempt <= 4; attempt++) {
    try {
      const res = await fetch(url, {
        method,
        headers: {
          Authorization: `Bearer ${TOKEN}`,
          Accept: 'application/vnd.github+json',
          'X-GitHub-Api-Version': '2022-11-28',
          'User-Agent': 'soul-lab-deploy'
        },
        body: body ? JSON.stringify(body) : undefined
      });
      const text = await res.text();
      if (!res.ok) throw new Error(`${res.status} ${text.slice(0, 300)}`);
      return text ? JSON.parse(text) : {};
    } catch (e) {
      if (attempt === 4) throw e;
      await sleep(500 * attempt);
    }
  }
}

// 本地文件清单（排除 qa / zip / .git / 上传工具本身）
const files = [];
(function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (['qa', '.git', 'node_modules'].includes(entry.name) || entry.name.endsWith('.zip')) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else files.push(path.relative(ROOT, full).split(path.sep).join('/'));
  }
})(ROOT);

console.log(`本地待传：${files.length} 个文件`);

// 1. 当前分支指向的 commit
const ref = await gh('GET', `${API}/git/ref/heads/${BRANCH}`);
const headSha = ref.object.sha;
console.log('当前 HEAD:', headSha.slice(0, 7));

// 2. 为每个文件建 blob
const tree = [];
for (const rel of files) {
  const buf = fs.readFileSync(path.join(ROOT, rel));
  const blob = await gh('POST', `${API}/git/blobs`, {
    content: buf.toString('base64'),
    encoding: 'base64'
  });
  tree.push({ path: rel, mode: '100644', type: 'blob', sha: blob.sha });
  console.log('blob', rel, blob.sha.slice(0, 7));
  await sleep(90);
}

// 3. 新树（不带 base_tree = 完全替换）
const newTree = await gh('POST', `${API}/git/trees`, { tree });
console.log('新树:', newTree.sha.slice(0, 7), '条目', newTree.tree.length);

// 4. 提交
const commit = await gh('POST', `${API}/git/commits`, {
  message: 'feat: SOUL LAB 站点（20 款测试，目录结构修正）',
  tree: newTree.sha,
  parents: [headSha]
});
console.log('新提交:', commit.sha.slice(0, 7));

// 5. 移动分支
await gh('PATCH', `${API}/git/refs/heads/${BRANCH}`, { sha: commit.sha, force: false });
console.log('\n✅ 已推送，等待 GitHub Pages 重新构建（约 1 分钟）');
console.log('预览地址：https://yichen-tech817.github.io/soul-club/');
