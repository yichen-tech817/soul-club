// 生成兑换码：node cloudflare/codes.mjs 200
// 输出 codes.txt（一行一个，上架用）和 codes.json（导入 KV 用）
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const n = Number(process.argv[2] || 100);
const prefix = String(process.argv[3] || "SL").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6) || "SL";

// 去掉了容易看错的 I O 0 1
const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const block = () => Array.from({ length: 4 }, () => ABC[Math.floor(Math.random() * ABC.length)]).join('');

const set = new Set();
while (set.size < n) set.add(`${prefix}-${block()}-${block()}`);
const codes = [...set];

fs.writeFileSync(path.join(HERE, 'codes.txt'), codes.join('\n') + '\n');
fs.writeFileSync(
  path.join(HERE, 'codes.json'),
  JSON.stringify(codes.map((c) => ({ key: c, value: JSON.stringify({ used: false }) })))
);

console.log(`已生成 ${codes.length} 个码`);
console.log('清单：cloudflare/codes.txt');
console.log('导入：npx wrangler kv bulk put codes.json --binding=CODES --remote');
console.log('示例：' + codes.slice(0, 3).join('  '));
