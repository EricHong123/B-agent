import { log, warn } from 'cc';
import {
    AckResult, BRIDGE_VERSION, EnterGameAck, EnterGameParams, GameResultPayload,
    HostApi, LifecycleEvent,
} from './BridgeTypes';

/**
 * 桥接门面：负责发现宿主（window.LezhiHost）或降级 MockHost，
 * 并对所有跨端调用做统一 trace（首页「桥接日志」面板实时展示，验证契约用）。
 */

function delay(ms: number): Promise<void> {
    return new Promise((resolve) => { setTimeout(resolve, ms); });
}

/**
 * MockHost：模拟宿主行为，仅供 Cocos 独立预览/开发使用。
 * 行为尽量逼近真实宿主：入场校验、会话下发、结果幂等发币、生命周期广播。
 */
export class MockHost implements HostApi {
    readonly version = 'mock-1.0.0';
    /** 今日剩余可用时长（演示初值 = PRD 日上限 40min） */
    private remainMs = 40 * 60 * 1000;
    private cbs: ((e: LifecycleEvent) => void)[] = [];
    private sessionSeq = 0;
    private reported = new Set<string>();

    async enterGame(p: EnterGameParams): Promise<EnterGameAck> {
        await delay(220); // 模拟宿主校验耗时（宵禁/日限/护眼）
        return {
            accepted: true,
            sessionId: 'mock-session-' + (++this.sessionSeq),
            remainTodayMs: this.remainMs,
        };
    }

    async emitResult(r: GameResultPayload): Promise<AckResult> {
        await delay(100);
        if (this.reported.has(r.sessionId)) {
            return { ok: true, deduped: true }; // 幂等：同会话重复上报不重复发币
        }
        this.reported.add(r.sessionId);
        this.remainMs = Math.max(0, this.remainMs - r.durationMs);
        const coins = [0, 5, 8, 12][r.stars] ?? 0; // PRD：1/2/3 星 = 5/8/12 乐智币
        return { ok: true, receivedCoins: coins };
    }

    reward(kind: 'coin' | 'badge', amount: number, reason: string): void {
        GameBridge.trace(`reward(${kind}, ${amount}) — ${reason}`);
    }

    onLifecycle(cb: (e: LifecycleEvent) => void): void {
        this.cbs.push(cb);
    }

    getRemainingTodayMs(): number {
        return this.remainMs;
    }

    /** 演示按钮：模拟宿主切后台 1.2s 再回前台 */
    simulateToggle(): void {
        this.fire('pause');
        setTimeout(() => this.fire('resume'), 1200);
    }

    private fire(e: LifecycleEvent): void {
        for (const cb of this.cbs) {
            try { cb(e); } catch (err) { warn('[MockHost] lifecycle cb error', err); }
        }
    }
}

export class GameBridge {
    static host: HostApi | null = null;
    /** true=未检测到宿主注入，运行于演示模式 */
    static isMock = true;
    /** 最近桥接调用轨迹（HUD 展示，上限 30 条） */
    static recent: string[] = [];

    static init(): HostApi {
        let host: HostApi | null = null;
        try {
            const w: any = typeof window !== 'undefined' ? window : undefined;
            const cand = w && w.LezhiHost;
            if (cand && typeof cand.enterGame === 'function' && typeof cand.emitResult === 'function') {
                host = cand as HostApi;
            }
        } catch (e) { /* 某些原生容器无 window：走 MockHost */ }
        if (host) {
            GameBridge.host = host;
            GameBridge.isMock = false;
        } else {
            GameBridge.host = new MockHost();
            GameBridge.isMock = true;
        }
        GameBridge.trace(
            `bridge v${BRIDGE_VERSION} init → ` +
            (GameBridge.isMock ? 'MockHost（未注入 window.LezhiHost，演示模式）' : `真实宿主 v${host.version}`),
        );
        return GameBridge.host;
    }

    static mock(): MockHost | null {
        return GameBridge.isMock && GameBridge.host instanceof MockHost ? GameBridge.host : null;
    }

    /** 申请进入游戏；失败/拒绝返回 null（调用方负责提示） */
    static async enter(p: EnterGameParams): Promise<EnterGameAck | null> {
        GameBridge.trace(`enterGame(${p.gameId}, ${p.mode}, 预算${Math.round(p.timeBudgetMs / 60000)}min)`);
        try {
            const ack = await GameBridge.host!.enterGame(p);
            GameBridge.trace(ack.accepted
                ? `ack 接受 · session=${ack.sessionId} · 今日余${Math.round(ack.remainTodayMs / 60000)}min`
                : `ack 拒绝 · reason=${ack.reason ?? 'other'}`);
            return ack;
        } catch (e) {
            GameBridge.trace('enterGame 异常：' + String(e));
            return null;
        }
    }

    /** 上报结果；异常时返回 {ok:false}，容器按「本地暂存待重发」处理（正式版） */
    static async result(r: GameResultPayload): Promise<AckResult> {
        GameBridge.trace(`emitResult(${r.gameId}, ${Math.round(r.durationMs / 1000)}s, ${r.stars}星, 失误${r.mistakes})`);
        try {
            const ack = await GameBridge.host!.emitResult(r);
            GameBridge.trace(ack.deduped
                ? 'ack 幂等去重（重复会话不重复发币）'
                : `ack ok · 乐智币 +${ack.receivedCoins ?? 0}`);
            return ack;
        } catch (e) {
            GameBridge.trace('emitResult 异常：' + String(e));
            return { ok: false };
        }
    }

    static trace(s: string): void {
        const d = new Date();
        const p = (n: number): string => (n < 10 ? '0' + n : '' + n);
        GameBridge.recent.push(`${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())} ${s}`);
        if (GameBridge.recent.length > 30) { GameBridge.recent.shift(); }
        log('[Bridge]', s);
    }
}
