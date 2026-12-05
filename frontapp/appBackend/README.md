# appBackend · 乐智乐学后端 API

> 状态：v1.13.0（2026-12-04）· 零依赖 Node ≥22（`node:http` + JSON 文件持久化）
> 定位：**所有流程的服务端权威层**——星级/乐智币/徽章/配额门禁/会员/解锁码/管控/报告全部由服务端裁决；
> 前端（`frontapp/src`）经 vite 代理 `/api` 调用本服务，后端离线时前端自动降级本地模拟（PRD §6.6 离线兜底）。
> v1.1.0：内容接口答案剥离 + 逐题判分 run-log 权威结算 + 监护密码找回（PRD §6.9；冒烟 `scripts/smoke-v11.mjs`）。
> v1.2.0：自适应学习首增量——能力画像 + 动态题序 + 训练参数推荐（PRD §6.10；冒烟 `scripts/smoke-v2p1.mjs`）。
> v1.3.0：专注力报告 2.0——掌握地图/14 天曲线/坚持度/月粒度 + demoMode 正式模式 fail-closed（PRD §6.11；冒烟 `scripts/smoke-v2p3.mjs`）。
> v1.4.0：健康学习页支撑——guardLog 护栏执行记录（时段+防刷拒绝留痕，无 PII、上限 50 条；PRD §6.12；冒烟 `scripts/smoke-v21p2.mjs`）。
> v1.8.0：自适应收尾——trainingParams 扩展 spotdiff/tracking 参数化 + `/api/advice` 画像驱动推荐位（PRD §6.16；`smoke-v2p1.mjs` 10→14 项）。
> v1.13.0：**运营管理平台** `/api/ops/*` 15 端点（独立鉴权/角色白名单/审计/脱敏；PRD §6.21；专项冒烟 `scripts/smoke-ops.mjs` 21 项）。管理后台前端在 `/admin`（与用户 App 分离）。
> **ops 管理员引导**：沙箱默认 `admin` / `lezhi-ops-2026`（首登强制改密）；正式环境读 `LEZHI_OPS_USER` / `LEZHI_OPS_PASS`，未设置则跳过引导（fail-closed），绝不打日志输出密码。

## 环境模式（v1.0.0）

| 模式 | 启动 | 行为差异 |
| --- | --- | --- |
| 沙箱（默认） | `node server.mjs` | 验证码恒 123456（联调）；内置演示解锁码 3 枚；购买为模拟支付 |
| **正式** | `LEZHI_ENV=production node server.mjs` | 随机验证码**不回传**（日志留痕待接短信通道）；演示码失效（仅运营码）；购买返回 `503 payment_not_configured`（绝不发假会员）；**demoMode fail-closed**（新档案默认关、PUT 拒绝切换、宵禁裁决无视存量值——v1.3.0） |

## 启动

```bash
cd frontapp/appBackend
node --experimental-strip-types scripts/export-content.mjs  # ① 从前端 src/data 导出内容源（改课题后需重跑）
node server.mjs                                             # ② 默认 8787 端口；PORT=xxx 可改
node scripts/gen-codes.mjs --count 100 --days 30 --channel 首发  # ③ 运营解锁码签发（→ data/codes.json，不入库）
```

前端侧无需额外操作：`vite.config.ts` 已配 `proxy: { '/api': 'http://127.0.0.1:8787' }`，
`npm run dev` 后浏览器用相对路径 `/api/...` 即达本服务（不直连后端端口，兼容 e2b 预览域名）。

## 架构

```
appBackend/
├── server.mjs        # HTTP 入口：路由表 + Bearer 鉴权 + CORS + JSON body（1MB 上限）
├── db.mjs            # JSON 文件持久化（内存态 + 250ms 防抖原子写 tmp→rename；SIGINT/SIGTERM 落盘）
├── domain.mjs        # 业务域：镜像前端 logic.ts / api.ts / config.ts 全部裁决规则（服务端权威）
├── scripts/export-content.mjs  # src/data/lessons.ts + shop.ts → data/content.json
└── data/
    ├── content.json  # 内容源（20 课/3 单元/12 SKU，入库版本化；v2.2 起 U2 含 2 节 SEL 自我调节课）
    └── db.json       # 运行时用户数据（gitignore，勿入库）
```

**用户模型**：手机号即账户（原型演示验证码恒 `123456`，与前端 `CONFIG.demoSmsCode` 一致）；
`Authorization: Bearer <token>` 鉴权，token 随 `db.json` 持久化（重启不失效）。

## API 一览

| 方法 | 路径 | 鉴权 | 说明 |
| --- | --- | --- | --- |
| GET | `/api/healthz` | — | 健康检查（前端启动探测用，1.5s 超时） |
| POST | `/api/auth/send-code` | — | 发送验证码（沙箱恒 123456；正式随机码不回传，60s 频控；生产接短信商） |
| POST | `/api/auth/verify` | — | 验证码校验（哈希比对/一次性/错 5 次作废）→ 发 token |
| POST | `/api/auth/reset-pin` | — | 监护密码找回（验证码校验 → scrypt 哈希重设 PIN；免登录态；一次性码） |
| POST | `/api/auth/guardian` | ✓ | 设置监护密码（4–6 位，scrypt 加盐哈希；已设置 409） |
| POST | `/api/auth/profile` | ✓ | **账号档案（v1.11.0 登录恢复）**：监护人脱敏信息（姓+**/证件后4位）+ 儿童昵称/年龄段；白名单裁剪绝不存明文 PII；`/state` 回读，删除请求连带清除 |
| POST | `/api/client-errors` | ✓ | **客户端错误监控（v1.12.0 M1 脚手架）**：白名单技术字段（kind/message/stack/route/version/where）；频控 10 条/10 分钟（429）；环形 30 条；Sentry DSN 就位前的自建通道 |
| POST | `/api/parent/verify-pin` | ✓ | 监护密码校验（恒时比较；连错 5 次锁 10 分钟 423；未设置 409 fail-closed） |
| GET | `/api/state` | ✓ | 全量权威状态（学习记录/会员/管控/乐智币/订单/ redeemedCodes…）；v1.4.0 增 `guardLog` 护栏执行记录（无 PII） |
| GET | `/api/configs` | ✓ | 远程配置下发（星级阈值/币值/上限/免费额度/价格；Unity 蓝图 §7.3 契约） |
| GET | `/api/content/units` | ✓ | 单元+课程列表（含锁定/星级/会员门禁开闭） |
| GET | `/api/content/lessons/:id` | ✓ | 单课内容（U2/U3 非会员 403）；v1.2.0 增发 `practiceOrder`（弱题型前置动态题序，测一测恒原序）；v1.5.0 课程含 `offlineCard` 线下延伸卡字段（透传） |
| POST | `/api/lessons/check` | ✓ | **逐题作答上报**（v1.1.0）：服务端依内容答案独立判定 8 题型并留痕（每档案 20 个 run）；结算时 run-log 为权威 |
| POST | `/api/lessons/submit` | ✓ | **课程结算**：有 run-log → 服务端重算（忽略申报值）；不完整 → `run_log_incomplete`；正式模式无留痕 → `run_log_required`；否则形状校验 → 星级重算 → 门禁/配额/时段裁决 → 币+徽章发放（幂等 clientRunId） |
| POST | `/api/training/submit` | ✓ | **训练结算**：免费额度/每日上限/高阶变体会员门禁 → 首局币+徽章（幂等） |
| GET | `/api/training/params` | ✓ | **训练参数自适应**（v1.2.0；v2.1 P1-01 扩展）：舒尔特格数 + spotdiff 差异数（3→4，会员）+ tracking 速度倍率（1.0→1.25，会员）；统一规则：基线→会员上限→近 7 天达标升档，全可解释 |
| GET | `/api/advice` | ✓ | **画像驱动推荐位**（v2.1 P1-01）：`advice[]` = review（弱题型→已完课复习）/ continue（主线下一课，顺序解锁+会员门禁）/ celebrate（全清）；无 PII，无新增存储 |
| POST | `/api/assessment` | ✓ | 基线测评登记（fb_assessment 徽章依赖） |
| POST | `/api/membership/purchase` | ✓ | 购买会员（服务端模拟支付；时长叠加；生产改渠道验签后发放） |
| POST | `/api/membership/redeem` | ✓ | **解锁码兑换**（服务端唯一权威：宽容匹配/每码每档案一次/时长叠加；422=invalid/used） |
| POST | `/api/membership/cancel-renew` | ✓ | 取消自动续费（≤3 步合规） |
| GET | `/api/orders` | ✓ | 订单记录 |
| POST | `/api/shop/redeem` | ✓ | 商店兑换（乐智币余额服务端权威，防改本地存储刷币） |
| PUT | `/api/controls` | ✓ | 管控设置（变更留痕 + **125% 上限保护**：单次≤25min/日≤50min） |
| GET | `/api/report?range=week\|month&offset=N` | ✓ | 家长报告聚合（v1.3.0 周/月粒度，旧 `weekOffset` 兼容；增补 mastery 掌握地图/focusDaily 14 天曲线/focusCompare 两期对比/streak 坚持度；禁功效承诺模板） |
| POST | `/api/events` | ✓ | 埋点批量接收（无 PII；每档案 1000 条环形） |
| POST | `/api/outbox` | ✓ | 离线补交（replay 语义：不动当日计数、徽章仍裁决、幂等） |

### 运营管理平台 `/api/ops/*`（v1.13.0；独立 ops token 鉴权，用户会话不可用）

| 方法 | 路径 | 角色 | 说明 |
| --- | --- | --- | --- |
| POST | `/api/ops/login` | 公开 | 管理员登录（scrypt 校验；错 5 次锁 10 分钟 423；会话 8h 滑动续期） |
| POST/GET | `/api/ops/logout` `/me` | 登录 | 退出 / 当前管理员与能力位 |
| GET | `/api/ops/overview` | overview | 8 项核心指标（用户/新增/活跃/会员/营收/订单/未用码/护栏拦截） |
| GET | `/api/ops/users` | users | 用户列表（**手机号脱敏**；q 匹配完整号码但不回显）+ 分页 |
| GET | `/api/ops/orders` | orders | 跨用户订单聚合（状态/时间筛选）+ 分页 |
| GET | `/api/ops/revenue` | revenue | 营收聚合（日/月序列 + 总额/付费用户/ARPPU） |
| GET | `/api/ops/trend` | reports | 注册/订单/营收按日趋势（7/30/90 天） |
| GET/POST | `/api/ops/codes` `/codes/generate` `/codes/revoke` | codes | 授权码：列表（fresh/used/revoked + 核销反查）/ 批量生成（≤500，同 codes.json 码源）/ 撤销 |
| GET | `/api/ops/retention` | reports | **v1.15.0** 留存漏斗：D1/D7/D30 + 按注册日批次；仅统计「已过该日」的注册用户，避免分母被稀释 |
| GET | `/api/ops/codes/stats` | codes | **v1.14.0** 渠道效果：按 channel 聚合发放/核销/撤销 + 核销率（分母排除撤销码） |
| GET | `/api/ops/export/users` | users | **v1.14.0** 用户导出 CSV（脱敏；支持 `q`/`member=all\|member\|free`；上限 5000 行，超出标记 `truncated`） |
| GET | `/api/ops/export/orders` | orders | **v1.14.0** 订单导出 CSV（财务对账；支持 `status`/`from`/`to`） |
| GET/POST | `/api/ops/admins` `/admins/status` | owner | 管理员创建（弱密码 400）/ 启用禁用（禁自己 400） |
| POST | `/api/ops/change-password` | 登录 | 改密（≥8 位；清 mustChangePass） |

> 审计：codes/admins 全部写操作留 `db.ops.auditLog`（环形 500，无 PII）。角色：owner 全量 / finance 订单·营收·报表 / ops 用户·授权码·报表 / support 用户·订单·概览。
> **会话 401 分流（v1.15.1）**：仅非 `/login` 接口返回 401 才可能清除 ops token，且只有请求携带的 token 仍是当前 token 时才清除；旧会话请求迟到的 401 不得踢掉新登录。网络错误与 5xx 不清会话；白名单按 `path` 判断，不能拿 HTTP `method` 比较。
> **导出合规（v1.14.0）**：CSV 仅含脱敏手机号（完整号码只作服务端检索条件，永不进导出文件）；导出动作本身留审计（`export.users` / `export.orders`，记行数与是否截断）。CSV 带 UTF-8 BOM，Excel 双击不乱码。

## 服务端裁决规则（与前端镜像，服务端为准）

- **星级**：testAcc ≥0.8 → 2★；≥1.0 且零提示 → 3★；否则 1★（`starThresholds`）
- **币值**：课程 `[0,5,8,12][stars] × 热身加成1.2`；训练当日首局 +3；徽章 +10
- **门禁**：U2/U3 会员专属；免费=每日 1 课 1 练（含热身）；6×6 舒尔特/`lissajous-hard` 追踪=会员高阶；单元内前一课 ≥1★ 顺序解锁
- **上限**：schulte 6 / spotdiff 3 / tracking 3 每日（会员不突破）
- **时段**：宵禁 07:00–21:00 + 学习日（demoMode 关宵禁、时长 ×0.1）；日累计分钟以服务端可观测部分裁决
- **幂等**：`clientRunId` 去重（每档案保留最近 200 条结果）
- **合理性**：时长 <30s 拒收；申报题量必须等于题库真实题量（防脚本伪造）
- **结算复核（v1.1.0）**：内容接口剥离 `correct`；存在 run-log 时统计以服务端逐题判定为权威；正式模式（`LEZHI_ENV=production`）无留痕一律拒收——沙箱保留申报路径仅用于离线 outbox 补交
- **自适应（v1.2.0）**：`kpStats` 题型弱项统计（`recordCheck` 累积）→ `adaptivePracticeOrder` 动态题序（弱项前置、测一测固定）；`buildProfile` 能力画像（EMA，规则可解释供备案评估）；`trainingParams` 舒尔特升档（45/90/150/240s 达标线）
- **护栏执行记录（v1.4.0）**：时段类（`curfew`/`outside_week`/`daily_limit`）与防刷类（`duration_too_short`/`run_log_required`）拒绝写入 `guardLog`（上限 50 条、无 PII）；常规门禁（免费额度/会员）不留痕；家长端「健康学习」页展示

## 前端接线点（src/）

| 文件 | 职责 |
| --- | --- |
| `backendClient.ts` | 探测（healthz）/token 管理/apiCall（永不 throw，401 清 token，网络失败标记离线）/ensureAccount |
| `sync.ts` | bootSync（启动：探测→建档→拉状态→报埋点）/pullState 合并（服务端权威，usedSec 取 max）/结算回填/事件增量上报/outbox 服务端补交 |
| `api.ts` | 课程/训练/商店/补交四入口「后端优先、本地兜底」 |
| `App.vue` | onMounted bootSync |
| Signup / Controls / Subscription / Assessment / Report | 建档 / 管控 PUT / 购买·解锁码·退订 / 测评登记 / 服务端报告，均带离线降级 |

## 生产加固清单（M1+，原型未做）

1. **支付验签**：purchase 改为 iOS IAP / 渠道支付回执服务端验签后发放（当前为模拟）
2. **短信服务**：send-code 接真实短信商 + 频控/图形验证码防轰炸
3. ~~**逐题判分**~~：**v1.1.0 已落地**（答案不下发 + run-log 权威结算 + 正式模式强制留痕）；剩余：题型数据形态混淆（排序乱序下发/分类 bin 外置）留 M2
4. **DB 替换**：JSON 文件 → PostgreSQL/Mongo（db.mjs 接口面已隔离）
5. **时区**：宵禁/学习日按监护人时区裁决（当前用服务端本地时间）
6. **会话安全**：token 过期/刷新机制、HTTPS、限流
7. ~~**解锁码运营化**~~：**v1.0.0 已落地**（`scripts/gen-codes.mjs` 签发 + 服务端唯一权威）；剩余：渠道分发/吊销运营台