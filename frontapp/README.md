# 乐智乐学前端（frontapp/）· v1.0.0

面向 **3–12 岁儿童「专注力训练 × 知识启蒙」App「乐智乐学」** 的可运行前端，
实现 [`plans/lezhi-lelexue-mvp-prd.md`](../plans/lezhi-lelexue-mvp-prd.md) 的页面级规格（MVP：5–8 岁档）。

> **v1.0.0 正式版**：演示凭证/演示模式/本地假支付/内置解锁码在正式构建（`npm run build`）中物理剔除；
> 开发环境（`npm run dev`）保留沙箱联调便利。上线前置条件与长期运营缺口分析：
> [`plans/lezhi-lelexue-production-readiness.md`](../plans/lezhi-lelexue-production-readiness.md)。

> 技术选型说明（2026-12-04 评审结论）：**MVP 不使用 Unity 全栈**，采用「原生壳 + H5」路线；
> Unity 仅在 M3+ 深度游戏化时以 UaaL 嵌入模块引入（复用 [`plans/unity-edu-gamification-blueprint.md`](../plans/unity-edu-gamification-blueprint.md)）。
> 本原型用 Web 完整验证产品闭环：三个专注小游戏、四段式微课、游戏化经济、时长管控与合规组件。

## 运行

```bash
cd frontapp/appBackend
node server.mjs    # 后端 API：http://localhost:8787（可选；不启动时前端自动降级本地模拟）

cd frontapp
npm install
npm run dev        # 开发：http://localhost:5173（vite 已配 /api → 8787 代理）
npm run build      # Web/PWA 产物输出 dist/
npm run preview    # 预览构建产物：http://localhost:4173
```

> **后端权威（v0.9.4）**：所有业务流程（结算/徽章/会员/解锁码/管控/周报/埋点）由 `frontapp/appBackend/`
> 服务端裁决，详见其 [README](appBackend/README.md)；后端离线时前端自动降级本地模拟（PRD §6.6/§6.7）。

## 打包 App（双形态，对应 PRD §2.3「原生壳 + H5」定案）

### 形态一：PWA（浏览器安装到主屏，零门槛）

- 开发/预览环境已启用 Service Worker（`vite-plugin-pwa` + Workbox 预缓存全部构建产物），
  在手机浏览器打开后选择「添加到主屏幕」即成为独立 App（standalone、有图标、离线可用）；
- 正式部署：`npm run build` 后将 `dist/` 部署到任意 **HTTPS** 静态托管即可；
- 离线能力：首访后全部页面/资源离线可用，学习结果走本地 outbox 联网补交（PRD §3.4）。

### 形态二：原生壳 APK（Capacitor 8，`android/` 工程已生成）

Capacitor = PRD §2.3 原生壳 + WebView H5 路线的官方实现（选 8.3.7 而非 9.x：9 要求 Node ≥ 24）。

在**装有 JDK 17+ 与 Android SDK（或 Android Studio）**的机器上：

```bash
npm run build:app            # 产出 WebView 版 dist（相对路径、不注册 SW）并同步进 android/
cd android && ./gradlew assembleDebug
# APK 产物：android/app/build/outputs/apk/debug/app-debug.apk
```

或 `npx cap open android` 用 Android Studio 打开直接 Run/签名打包。
iOS：`npx cap add ios`（需 macOS + Xcode）后同流程。

正式版按 PRD §2.3 桥接表补齐原生硬能力：时长/宵禁强制拦截、IAP 支付、推送、实名 SDK。

## 数据埋点（PRD §7.1）

`src/track.ts` 实现首批 18 个核心事件（`app_launch`、`focus_game_start/complete`、`lesson_start/complete`、
`settle_view`、`badge_unlock`、`time_limit_hit`、`control_update`、`pay_result` 等），
**全部无 PII**（属性用 id/分桶值，不含昵称、手机号、姓名），本地环形缓冲 500 条随 store 持久化，
家长端「数据与隐私中心 → 导出数据」可随 JSON 一并核查。生产实现替换为监控/数数 SDK 上报即可，事件名与属性以 PRD §7.1 表为准。

## 原生壳硬能力（`plugins/` 本地插件，PRD §2.3 桥接表）

三块硬能力实现为 Capacitor 本地插件（Android 原生 + H5 桥接 + 浏览器降级三件套）：

| 插件 | 能力 | Android 原生实现 | 浏览器降级 |
| --- | --- | --- | --- |
| `@lezhi/usage-guard` | 单次/日累计/宵禁强制拦截 | Activity 生命周期内计量（WebView 崩溃/被杀不丢时长）；宵禁或日上限达限拉起原生 `BlockingActivity` 全屏拦截，无绕过入口 | no-op（H5 `guard.ts` 承担展示层计时） |
| `@lezhi/iap` | Google Play 应用内购买 | Play Billing 6.2.1：商品查询/购买流/自动 acknowledge/pending 处理 | 模拟支付（原 Subscription 流程） |
| `@lezhi/push` | FCM 推送 | firebase-messaging：系统通知 + WebView 事件转发 + token 刷新事件 | Notification API 演示通道 |

**JS 桥接层**：`src/native/bridge.ts` 统一封装（原生走插件、浏览器自动降级）。集成点：
`guard.ts`（启动下发参数/休息结束重置）、P05 管控变更实时下发原生、P06 原生支付流、P03 推送开关卡片。
时段语义：`curfewStart/End` 为**允许学习时段**（默认 07:00–21:00），时段之外原生拦截。

**上线前生产化 TODO**：
1. **IAP 服务端验签**：`purchaseToken` 上报后端 → Google RTDN/采购验证 → 服务端发放会员（`plugins/iap` 类头 TODO；原型为客户端直接开通）；
2. **启用 FCM**：Firebase 控制台配置项目 → `google-services.json` 放入 `android/app/` → 在 `android/app/build.gradle` 应用 google-services 插件（插件库已内置依赖，未配置时优雅降级为不可用）；
3. **Play Console**：创建 SKU `lezhi_member_month / lezhi_member_quarter / lezhi_member_year`（订阅）与装扮商品（如卖断）；
4. **签名与混淆**：release keystore + R8 keep 规则（Billing/FCM）；
5. 拦截增强（可选）：`BlockingActivity` 当前在恢复前台/切前后台时判定，深度防绕过可评估 watchdog。

### 图标

| 用途 | 命令 | 源图 |
| --- | --- | --- |
| Web PWA 全套（192/512/maskable/apple） | `npm run icons` | `public/icons/icon-source-1024.png` |
| Android/iOS 启动图标全套 | `npx @capacitor/assets generate`（先替换 `assets/icon.png`） | `assets/icon.png`（1024×1024 满幅） |

Android 自适应图标（含 night 变体）已用小狐狸图标生成完毕（74 个资源）。

## 开发环境联调凭证（仅 `npm run dev` + 沙箱后端有效）

| 项 | 值 |
| --- | --- |
| 短信验证码 | 发送后见 Toast 提示（沙箱模式恒 `123456`；手机号任意 1 开头 11 位） |
| 儿童端 → 家长端监护密码 | 注册时自设；老档案开发环境可用 `1234`（正式构建无任何默认密码） |
| 演示模式 | 默认关闭；开发环境可在「家长端 → 管控设置」开启（时长 ×0.1、宵禁关闭，仅联调用） |
| 重置数据 | 家长端 → 关于与合规 → 开发工具 → 重置全部本地数据 |
| 解锁码演示 | 沙箱后端内置 `LEZHI-VIP-7D/30D/365D`；正式环境用 `scripts/gen-codes.mjs` 签发 |

> 正式构建（`npm run build`）中以上旁路全部不存在：验证码走后端真实校验、监护密码服务端裁决、
> 支付未接渠道时如实拒绝。上线检查单见 production-readiness 文档 §5 Runbook。

### 商业化演示路径（v0.9.2）

1. **免费额度**：儿童端完成 1 节课 + 1 次训练后，再点课程/训练 → 弹「会员门」（儿童端无任何价格信息）；
2. **会员门 → 家长端**：点「我是爸爸妈妈」→ 输 `1234` → 进入订阅页（P06）；
3. **开通会员**：选套餐 → 勾选自动续费协议 → 确认支付（模拟）→ 会员生效；
   也可用**解锁码**：订阅页「🎫 解锁码兑换」输入 `LEZHI-VIP-7D` / `LEZHI-VIP-30D` / `LEZHI-VIP-365D` → 会员天数即时到账（与已有会员叠加，每码限用一次，订单 ¥0 入账）；
4. **权益验证**：回到儿童端 → U2 图形与空间 / U3 逻辑与推理 12 课解锁（新题型：形状点选/拼搭拖拽/方位/规律/对称/分类/推理/排序）；训练不限量；舒尔特出现 6×6 挑战、视觉追踪出现高阶路径；
5. **取消续费**：订阅页「取消自动续费」≤3 步；订单记录/退款政策同页可见。

数据全部存于浏览器 `localStorage`（键 `lezhi_lelexue_v1`），不上传任何服务器。

## 页面与 PRD 对照

### 儿童端（Unity 容器在正式实现中承载 C02–C09，本原型以 Web 页面等价实现）

| 路由 | PRD 页面 | 说明 |
| --- | --- | --- |
| `/` | C01 启动页 | 合规闸门：适龄提示 + 备案公示 + 状态分流 |
| `/kid/map` | C02 学习地图 | 今日计划卡（热身→课程）、3 单元解锁地图、星级 |
| `/kid/focus` | C03 专注力训练馆 | 热身卡（专注加成 ×1.2）、玩法卡（每日上限）、我的专注曲线、基线测评入口 |
| `/kid/schulte` | C04 舒尔特方格 | 3×3–6×6、图案/数字模式、3-2-1 倒计时、分心事件（切后台）、每日上限 6 盘 |
| `/kid/visual` | C05 视觉训练 | 找不同（4×4 场景 3 处不同/90s/2 提示/主题皮肤）+ 视觉追踪（20s 跟随率） |
| `/kid/assessment` | §6.1 基线测评 | 4 关游戏化测评 → 训练起点（不给儿童分数标签） |
| `/kid/lesson/:id` | C06 微课 | 认-学-练-测四段、3 类题型（选择/点选全部/计数选择）、提示与降档、全语音引导 |
| `/kid/settle` | C07 结算页 | 星级动画、乐智币 + 专注加成、新徽章、离线「同步中」态 |
| `/kid/badges` | C08 徽章与图鉴 | 知识/专注双系列 12 枚 + 装扮图鉴 |
| `/kid/shop` | C09 商店 | 头像框/服饰/场景主题 12 SKU、二次确认兑换、纯虚拟声明 |
| `/kid/settings` | C10 设置 | 音效/语音开关、时长规则只读、备案公示、监护密码退出 |

### 家长端（原生/小程序，本原型以 Web 实现）

| 路由 | PRD 页面 | 说明 |
| --- | --- | --- |
| `/parent/signup` | P01 注册与监护人同意 | 手机号 + 实名（脱敏存储）+ 双协议单独勾选 + 同意留痕 |
| `/parent/profile` | P02 儿童档案 | 昵称/年龄段/性别（最小化收集声明） |
| `/parent/home` | P03 家长首页 | 今日时长/课程/训练、本周快照、入口网格 |
| `/parent/report` | P04 学习报告 | 概览/知识掌握/专注曲线/模板化家长留言/下周建议 + 口径说明 |
| `/parent/controls` | P05 管控设置 | 单次/每日/护眼/宵禁/自动升档/学习日 + 演示模式 + 变更留痕 |
| `/parent/subscription` | P06 订阅与账单 | 三档套餐、模拟支付、自动续费显著提示、≤3 步取消、订单 |
| `/parent/privacy` | P07 数据与隐私中心 | 数据总览/导出 JSON/删除请求（7 天冷静期）/撤回同意/权限清单 |
| `/parent/about` | P08 关于与合规 | 备案公示、协议摘要、SDK 清单、零广告声明、重置数据 |

## 代码结构

```text
frontapp/
  src/
    main.ts            # 入口：startGuard + 挂载
    router.ts          # 路由 + /kid 前置守卫（未同意/无档案 → 家长端）
    store.ts           # 全局状态（localStorage 持久化、账本、每日滚动、幂等键存储）
    guard.ts           # 时长管控（模拟原生壳：单次/日累计/宵禁/护眼，demo ×0.1）
    api.ts             # 业务入口：后端优先（appBackend 权威裁决），离线/后端不可达降级本地模拟；契约对齐 Unity 蓝图 §7
    backendClient.ts   # 后端接入：探测/token/apiCall（永不 throw，401 清 token，网络失败标记离线）
    sync.ts            # 状态同步：bootSync/权威状态合并/结算回填/埋点增量上报/outbox 服务端补交
    logic.ts           # 解锁/计划/连击/徽章评估/周报构建（后端 domain.mjs 镜像同源；本地兜底路径）
    voice.ts           # WebAudio 音效 + speechSynthesis 中文语音引导
    data/              # config（合规配置）/ lessons（U1 六课）/ badges / shop
    components/        # KidTopBar / KidNav / Overlays / QuestionCard
    views/kid/         # C01–C10
    views/parent/      # P01–P08
```

## 与 Unity 游戏化蓝图的关系

| 蓝图概念 | 原型中的等价实现 |
| --- | --- |
| 宿主桥接协议（§2.3） | `guard.ts`（时长/宵禁事件）+ `api.createSession`（会话）；正式版由原生壳实现 |
| 结果申报契约（§7.4） | `api.submitLessonResult` → `POST /lessons/submit`：`clientRunId` 幂等、时长下限校验、服务端复算星级/币数 |
| 服务端权威（§7.5） | 星级/乐智币/徽章/门禁全部由 **`appBackend/`（真实后端）** 裁决，客户端只展示回执 |
| 离线 outbox（§7.6） | `navigator.onLine === false` 时入队，`online` 事件触发 `flushOutbox()`（在线时走 `POST /outbox` 服务端 replay） |
| 时长硬管控（§3.1 红线） | `guard.ts` 独立于页面组件运行；演示模式可重置 |

正式实现时：C02–C09 迁移进 Unity 容器（UaaL），家长端保持原生，本原型的 `api.ts` 契约已由 `appBackend/` 实现（前端改走 `/api` 相对路径），正式后端按同契约扩展。

> **游戏容器技术路线更新（评估稿）**：见 `plans/lezhi-lelexue-cocos-upgrade-blueprint.md`（双引擎混合架构：本 Vue 版为宿主/合规壳，Cocos 为儿童端游戏容器）。
> C0 技术验证工程已落地：**`frontapp/cocos/`**（Creator 3.8.8，桥接契约 + 舒尔特容器 Demo，用 Cocos Dashboard 打开即跑），接入方式见其 README §4。

## 已知原型边界（非生产实现）

- 支付/短信/实名/推送均为模拟；SDK 未接入；
- BGM、宠物养成（C3）、听觉记忆（A4）、打卡（C5）、排行榜（C6）按 PRD 属 P1/P2，未实现；
- 语音引导使用浏览器 `speechSynthesis`（依赖系统中文语音包，缺失时静默降级为音效）；
- U2/U3 单元为锁定占位（M2 内容）。
