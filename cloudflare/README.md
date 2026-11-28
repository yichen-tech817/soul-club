# 部署 + 收费：从"能打开"到"能收钱"

## 一、先说清楚一件事

你现在是个人开发者，**没法直接接微信支付 / 支付宝**——那需要商户号（营业执照或个体户执照）。所以「打开网页 → 微信扫码付款 → 自动解锁」这条路，短期内走不通。

能立刻跑通的路径是：

```
客户在小红书/爱发电/面包多下单  →  平台自动发货一个兑换码  →  客户到站内输入码  →  Worker 校验并锁定设备
```

- 平台负责收钱和发货（抽成 5%~10%，不用你申请支付资质）；
- 你只负责"这个码是否有效、是否用过、绑哪台设备"；
- 技术上只需要一个 Cloudflare Worker + 两个 KV。

**这条路的成本是 0 元/月**（Worker 免费额度每天 10 万次请求，够你卖到几万单）。

---

## 二、部署 Worker（10 分钟）

### 1. 装 wrangler 并登录

```bash
cd soul-lab/cloudflare
npx wrangler login
```

浏览器会弹 Cloudflare 授权页，点 Allow。

### 2. 建两个 KV 命名空间

```bash
npx wrangler kv namespace create CODES
npx wrangler kv namespace create ENTITLEMENTS
```

每条命令会输出一个 `id = "xxxxx"`，把它填进 `wrangler.toml` 对应位置。

### 3. 设密钥

```bash
npx wrangler secret put SECRET
```

随便输一串 32 位以上的随机字符（比如用密码管理器生成），用来签名权益 token。**这串不要丢**，丢了所有已发的权益都会失效。

### 4. 部署

```bash
npx wrangler deploy
```

成功后会打印一个地址，形如：

```
https://soul-lab-api.你的子域.workers.dev
```

### 5. 自测

```bash
curl https://soul-lab-api.你的子域.workers.dev/api/health
# 期望：{"ok":true,"service":"soul-lab-api"}
```

---

## 三、生成并导入兑换码

```bash
node cloudflare/codes.mjs 200
```

会生成两个文件：

- `codes.txt`：200 个码，一行一个，**这是你上架用的**
- `codes.json`：导入 KV 用

导入：

```bash
cd cloudflare
npx wrangler kv bulk put codes.json --binding=CODES --remote
```

> 每次卖完一批再生成一批，别一次生成一万个——码是明文文件，泄露就是钱。

---

## 四、把前端接上

打开 `index.html`，找到这一行：

```html
<script>window.SOUL_API = "";</script>
```

改成你的 Worker 地址：

```html
<script>window.SOUL_API = "https://soul-lab-api.你的子域.workers.dev";</script>
```

提交到 GitHub，Pages 自动重新发布。之后：

- 「解锁全部」页会变成"输入兑换码"，走服务端核销；
- 一个码只能用一次，绑第一台设备；
- 换设备要重新绑（可以人工客服处理，或后期加"解绑券"）。

**留空就是原来的演示模式**（`SOUL2026` 万能码），别在正式站上留空。

---

## 五、上哪儿卖

| 渠道 | 适合 | 抽成 | 备注 |
|---|---|---|---|
| 小红书店铺 | 主战场 | 约 5% | 需要开通虚拟商品类目，自动发货填兑换码 |
| 爱发电 | 最快起步 | 约 5% | 支持"赞助后自动发货"，个人可用 |
| 面包多 | 数字商品 | 约 5% | 页面可以放测试截图 |
| 闲鱼 | 冷启动 | 0 | 手动发码，适合先验证有没有人买 |

**定价建议**：单套 5.99 / 三套 9.9 / 全场 14.9。先用 9.9 试水，看转化再调。

---

## 六、必须知道的坑

1. **码是明文**：`codes.txt` 泄露等于白送。别传到仓库、别发群里。
2. **设备绑定是弱绑定**：清缓存 + 换设备就丢权益。要么接受（低价商品），要么加"手机号/邮箱 + 验证码"（需要短信服务，成本另算）。
3. **退款**：平台有强制退款规则，码已核销也可能被退。留 10% 的坏账预期。
4. **国内访问**：Pages 的 `*.pages.dev` 在国内不稳，正式卖建议绑自己的域名（免备案可用 Cloudflare，但要接受速度）。
5. **合规**：这是娱乐测试，页面和文案都不能出现"诊断、治疗、专业测评"字样；商品标题别写"MBTI 官方测试"。

---

## 七、如果以后要做"真·在线支付"

需要：个体户/公司执照 → 微信支付或支付宝商户号 → 服务端下单 + 回调验签 → 发权益。

那时 Worker 里再加两个接口即可：

```
POST /api/order     创建订单（金额由服务端定，不信前端）
POST /api/notify    支付平台回调（验签 → 标记已付 → 发权益）
```

现在这套「兑换码 + 设备绑定」的数据结构不用改，只是把"发码"换成"支付成功后自动发码"。
