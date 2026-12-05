/**
 * 宿主 ↔ Cocos 容器桥接契约 v1.0.0
 *
 * 与《Cocos 双引擎混合架构蓝图》§4、《Unity 游戏化模块蓝图》§2.3 同构：
 * 未来若切换引擎，本契约可整体平移，宿主侧（Vue/Capacitor 壳）无需感知差异。
 *
 * 集成方式：宿主页面在加载 Cocos bundle 之前注入 `window.LezhiHost`（实现 HostApi）。
 * 未注入时容器自动降级为内置 MockHost（仅演示/开发用，生产环境必须注入）。
 */

/** 与宿主内容体系对齐的游戏 ID（PRD C04–C06） */
export type GameId = 'schulte' | 'trace' | 'spotdiff' | 'lesson';

/** free=自由练习 warmup=课前热身 assessment=摸底测评（宿主决定，容器不自行判级） */
export type GameMode = 'free' | 'warmup' | 'assessment';

export interface EnterGameParams {
    gameId: GameId;
    mode: GameMode;
    /** 单次时长预算（ms）。由宿主 guard 下发（默认 20min 档），容器不得自行放宽 */
    timeBudgetMs: number;
    /** 难度 1–5，由宿主依据摸底进度决定 */
    difficulty?: number;
    /** 溯源入口：从哪个内容页进入（埋点用，无 PII） */
    entry?: string;
}

export interface EnterGameAck {
    accepted: boolean;
    /** 本次会话 ID；emitResult 必须原样携带（宿主幂等去重键） */
    sessionId: string;
    /** 今日剩余可用时长（ms），供容器 HUD 展示 */
    remainTodayMs: number;
    /** 拒绝原因：curfew | dailyLimit | eyeCare | ageGate | other */
    reason?: string;
}

/**
 * 游戏结果上报。字段形状对齐宿主 TrainPayload（frontapp/src/api.ts），
 * 宿主按现有契约入库/发币，容器不直接记账。
 */
export interface GameResultPayload {
    gameId: GameId;
    sessionId: string;
    durationMs: number;
    /** 0–100 综合得分 */
    score: number;
    /** PRD 星级：1=完成 2=≥80% 3=全对零提示 */
    stars: 0 | 1 | 2 | 3;
    /** 0–1 正确率 */
    accuracy: number;
    mistakes: number;
    /** 玩法私有扩展（如舒尔特的行耗时分布），宿主透传存储 */
    extra?: Record<string, number | string | boolean>;
}

export interface AckResult {
    ok: boolean;
    /** 宿主实际发放的乐智币（纯虚拟、无现金价值、无抽奖——PRD 红线） */
    receivedCoins?: number;
    /** true=宿主判定为重复上报（幂等） */
    deduped?: boolean;
}

/** 宿主 → 容器生命周期事件（切后台/锁屏/被家长端打断） */
export type LifecycleEvent = 'pause' | 'resume' | 'exit';

/** 宿主必须实现的完整接口 */
export interface HostApi {
    /** 宿主桥接实现版本，握手用 */
    readonly version: string;
    /** 申请进入游戏。宿主校验宵禁/日限/护眼后下发会话与预算 */
    enterGame(p: EnterGameParams): Promise<EnterGameAck>;
    /** 上报结果并发币。宿主幂等、防篡改校验后返回实际发放数 */
    emitResult(r: GameResultPayload): Promise<AckResult>;
    /** 直接发奖（徽章等），与 emitResult 互补 */
    reward(kind: 'coin' | 'badge', amount: number, reason: string): void;
    /** 订阅生命周期事件 */
    onLifecycle(cb: (e: LifecycleEvent) => void): void;
    /** 同步查询今日剩余时长（HUD 用） */
    getRemainingTodayMs(): number;
}

export const BRIDGE_VERSION = '1.0.0';
