# 乐智乐学 · Cocos 容器（C0 技术验证工程）

> 状态：C0 工程侧完成（2026-12-04）· 对应蓝图：`plans/lezhi-lelexue-cocos-upgrade-blueprint.md`
> 引擎：Cocos Creator **3.8.8 LTS**（工程按 3.8.x 序列化格式手工构建并经引擎源码逐项核验）

这是「双引擎混合架构」的 Cocos 侧容器 Demo：**现有 Vue 版（`frontapp/` 根目录）原样保留**，
本工程只验证儿童端游戏容器所需的四件事——桥接契约、生命周期、引擎级动效体验、竖屏安全列布局。
**全部 UI 由 Graphics 运行时绘制，工程零二进制资源**，打开即用。

## 1. 快速开始

1. 安装 [Cocos Dashboard](https://www.cocos.com/creator-download)，装 **Creator 3.8.x（LTS）** 编辑器；
2. Dashboard → 项目 → 添加 → 选中本目录（`frontapp/cocos`）→ 打开；
3. 首次打开会导入资产并生成 `library/`、`temp/`（已在 `.gitignore` 中）；
4. 点编辑器右上 **预览（浏览器）**，即见首页：小狐狸呼吸浮动、云朵漂移、糖果按钮。

> 场景 `assets/scenes/main.scene` 为手写序列化文件（结构与 3.8 编辑器导出逐字段对齐），
> `Bootstrap` 脚本组件通过压缩 UUID 挂载；若你的编辑器版本导入异常，删除该场景新建空场景、
> 在 Canvas 下任意节点挂 `assets/scripts/Bootstrap.ts` 即可，其余全部代码自举。

## 2. Demo 验证什么（对齐蓝图 C0/C1 验收点）

| 验证项 | 操作 | 预期 |
| --- | --- | --- |
| 桥接契约全链路 | 点「开始舒尔特专注」 | 首页底部日志面板实时显示 `enterGame → ack(session) → emitResult → 乐智币+8` |
| 结果幂等 | 结算后点「再玩一次」再打完 | 新会话正常发币；同会话重复上报会被 MockHost 去重（日志可见） |
| 宿主生命周期 | 点「模拟宿主切后台 / 回前台」 | 计时暂停 1.2s 后恢复，toast 提示，`pause/resume` 事件入日志 |
| 引擎级体验 | 对/错点击、通关 | 60fps tween 缩放/抖动、彩带庆祝、WebAudio 反馈音（无 AudioContext 环境静默降级） |
| 竖屏安全列 | 桌面宽窗口预览 | 内容按 750×1334 设计稿整体缩放居中，不裁切（对齐宿主 520px 内容列策略） |
| 计时口径 | 结算用时 | `Date.now()` 差值计时（PRD §8.1 性能口径），暂停不计时 |

## 3. 工程结构

```
cocos/
├── assets/
│   ├── scenes/main.scene          # 唯一场景：Canvas + Camera + Game(Bootstrap)
│   └── scripts/
│       ├── Bootstrap.ts           # 入口：设计分辨率/安全列/首页/视图切换/生命周期转发
│       ├── bridge/
│       │   ├── BridgeTypes.ts     # 宿主↔容器契约 v1.0.0（与 Unity 蓝图 §2.3 同构）
│       │   └── GameBridge.ts      # 宿主发现 + MockHost 兜底 + 调用 trace
│       ├── core/
│       │   ├── Theme.ts           # 设计系统 v2 Tokens（与 styles.css 一致）
│       │   ├── Sfx.ts             # WebAudio 合成音效（零资源）
│       │   └── UiKit.ts           # 纯代码 UI 库（糖果按钮/圆角面板/星星/彩带）
│       └── game/SchulteGame.ts    # 舒尔特专注表（PRD C04 规则 + 结算发币）
├── settings/v2/packages/          # 工程设置桩（编辑器会自动补全）
├── package.json                   # creator.version = 3.8.8
└── tsconfig.json                  # extends 编辑器生成的 temp/tsconfig.cocos.json
```

## 4. 宿主集成（正式版接入方式）

容器以 **Web 构建产物**运行在宿主 WebView（Capacitor）内。宿主页面在加载 Cocos bundle **之前**
注入 `window.LezhiHost`（实现 `BridgeTypes.HostApi`），容器启动时自动握手；未注入则落入 MockHost 演示模式：

```html
<!-- 宿主 index.html：先注入桥，再加载 Cocos bundle -->
<script>
  window.LezhiHost = {
    version: 'lezhi-host-1.0.0',
    enterGame: (p) => nativeGuard.checkAndStart(p),   // 宵禁/日限/护眼校验 → {accepted, sessionId, remainTodayMs}
    emitResult: (r) => nativeIap.report(r),           // 幂等入库 + 发乐智币 → {ok, receivedCoins}
    reward: (k, n, why) => nativeIap.grant(k, n, why),
    onLifecycle: (cb) => document.addEventListener('visibilitychange', () =>
      cb(document.hidden ? 'pause' : 'resume')),
    getRemainingTodayMs: () => guardStore.remainMs,
  };
</script>
<script src="./cocos/index.js"></script>
```

容器→宿主的合规硬职责边界不变：**时长管控/账单/实名全部留在宿主与原生壳，容器零合规职责**；
容器只消费 `timeBudgetMs`、上报 `GameResultPayload`、转发生命周期。

## 5. 构建

- **Web Mobile**：编辑器 → 构建发布面板 → Web Mobile → 构建。产物为独立静态目录，可直接被宿主 WebView 加载；
- **Android 原生**（C2 阶段）：构建面板发布原生工程后用 Android Studio 打包；
  3.8.8 已含 Google Play 16KB 页面对齐（上架硬性要求，见蓝图 §6 风险表）。

## 6. 已知边界（Demo 刻意从简，正式版清单见蓝图）

- MockHost 状态在内存中，刷新即重置（正式版由宿主持久化）；
- 桌面宽窗口下安全列整体缩放（字号变小）——真机竖屏为主要目标；
- 全部视觉为 Graphics 绘制，正式版引入图集/Spine 小狐狸（C3）与预录语音包（M1）；
- 窗口 resize 不重排布局（真机竖屏固定，预览时刷新页面即可）；
- 低端机真机内存/帧率实测（C0 DoD 第 3 条）需在真机进行，沙箱无法完成。
