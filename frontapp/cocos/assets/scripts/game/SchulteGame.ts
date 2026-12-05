import { _decorator, Component, Node, Graphics, Label, Color, Vec3, tween } from 'cc';
const { ccclass } = _decorator;
import { EnterGameAck, GameResultPayload, LifecycleEvent } from '../bridge/BridgeTypes';
import { GameBridge } from '../bridge/GameBridge';
import { Theme } from '../core/Theme';
import { Sfx } from '../core/Sfx';
import {
    mkNode, mkLabel, mkRound, mkButton, mkStarRow, repaintRound, confetti,
} from '../core/UiKit';

interface Cell {
    node: Node;
    g: Graphics;
    label: Label;
    num: number;
    bx: number;
    by: number;
    done: boolean;
}

export interface SchulteHooks {
    onExit: () => void;
    onRestart: () => void;
}

const N = 5;              // 5×5
const CELL = 122;
const GAP = 12;
const STEP = CELL + GAP;  // 134
const GRID_CY = -60;
const WHITE_CARD = new Color(255, 255, 255, 255);
const WRONG_BG = new Color(255, 216, 216, 255);

/**
 * 舒尔特专注表（PRD C04）—— Cocos 容器版。
 * 验证目标（蓝图 C1）：
 *  1. 桥接契约全链路：enterGame → 会话 → emitResult（幂等）→ 发币回执；
 *  2. 宿主生命周期：切后台暂停计时、回前台恢复、timeSync 时钟校正；
 *  3. 引擎级体验：60fps tween、Graphics 即时绘制、庆祝彩带、音效反馈；
 *  4. 计时用 Date.now() 差值（对齐 PRD §8.1 性能口径，不用累加器）。
 */
@ccclass('SchulteGame')
export class SchulteGame extends Component {
    private ack: EnterGameAck | null = null;
    private hooks: SchulteHooks | null = null;
    private container: Node | null = null;
    private difficulty = 2;

    private cells: Cell[] = [];
    private expected = 1;
    private mistakes = 0;
    private doneCount = 0;

    private startTs = 0;
    private pausedAccum = 0;
    private pauseTs = 0;
    private paused = false;
    private finished = false;

    private timeLabel: Label | null = null;
    private missLabel: Label | null = null;
    private targetLabel: Label | null = null;
    private progressLabel: Label | null = null;
    private tickCb: (() => void) | null = null;

    // ---------- 生命周期 ----------

    run(ack: EnterGameAck, container: Node, difficulty: number, hooks: SchulteHooks): void {
        this.ack = ack;
        this.hooks = hooks;
        this.container = container;
        this.difficulty = difficulty;
        this.resetState();
        this.buildUi();
        this.scheduleRound();
    }

    /** 退出/重开局前调用：停计时器、清空调度（节点由 Bootstrap 销毁） */
    dispose(): void {
        if (this.tickCb) { this.unschedule(this.tickCb); this.tickCb = null; }
        this.timeLabel = null;
        this.missLabel = null;
        this.targetLabel = null;
        this.progressLabel = null;
        this.cells = [];
        this.container = null;
        this.hooks = null;
    }

    private resetState(): void {
        this.expected = 1;
        this.mistakes = 0;
        this.doneCount = 0;
        this.startTs = Date.now();
        this.pausedAccum = 0;
        this.pauseTs = 0;
        this.paused = false;
        this.finished = false;
    }

    private elapsedMs(): number {
        const now = this.paused ? this.pauseTs : Date.now();
        return Math.max(0, now - this.startTs - this.pausedAccum);
    }

    // ---------- 宿主生命周期 / 时钟同步 ----------

    onHostLifecycle(e: LifecycleEvent): void {
        if (!this.container) { return; }
        if (e === 'pause') { this.setPaused(true); }
        else if (e === 'resume') { this.setPaused(false); }
        else if (e === 'exit' && this.hooks) { this.hooks.onExit(); }
    }

    private setPaused(p: boolean): void {
        if (this.finished || this.paused === p) { return; }
        if (p) {
            this.paused = true;
            this.pauseTs = Date.now();
        } else {
            this.pausedAccum += Date.now() - this.pauseTs;
            this.paused = false;
        }
    }

    /** 宿主时钟校正：deltaMs>0 表示容器计时偏快，需要回拨 */
    applyTimeSync(deltaMs: number): void {
        this.startTs -= deltaMs;
    }

    // ---------- UI 搭建 ----------

    private buildUi(): void {
        const root = this.container!;
        // 顶栏
        mkButton(root, '← 返回', {
            w: 132, h: 68, x: -292, y: 596, fontSize: 30,
            bg: Theme.white, fg: Theme.ink,
            onClick: () => { if (this.hooks) { this.hooks.onExit(); } },
        });
        mkLabel(root, '舒尔特专注表', 40, Theme.ink, { y: 596, bold: true });
        // HUD
        this.targetLabel = mkLabel(root, '找 1', 96, Theme.foxDeep, { y: 452, bold: true }).label;
        mkLabel(root, '用时', 28, Theme.inkSoft, { x: -216, y: 372 });
        this.timeLabel = mkLabel(root, '0:00', 44, Theme.ink, { x: -216, y: 322, bold: true }).label;
        mkLabel(root, '失误', 28, Theme.inkSoft, { x: 216, y: 372 });
        this.missLabel = mkLabel(root, '0', 44, Theme.ink, { x: 216, y: 322, bold: true }).label;
        // 5×5 网格
        const nums = this.shuffled();
        for (let r = 0; r < N; r++) {
            for (let c = 0; c < N; c++) {
                const bx = (c - (N - 1) / 2) * STEP;
                const by = GRID_CY + ((N - 1) / 2 - r) * STEP;
                const node = mkNode(root, 'cell', CELL, CELL, bx, by);
                const g = node.addComponent(Graphics);
                repaintRound(g, CELL, CELL, WHITE_CARD, 22);
                const num = nums[r * N + c];
                const label = mkLabel(node, String(num), 54, Theme.ink, { bold: true }).label;
                const cell: Cell = { node, g, label, num, bx, by, done: false };
                node.on(Node.EventType.TOUCH_END, () => this.tap(cell));
                this.cells.push(cell);
            }
        }
        // 底部信息
        this.progressLabel = mkLabel(root, '已点亮 0 / 25', 32, Theme.inkSoft, { y: -478 }).label;
        mkLabel(root, `难度 ${this.difficulty} · 按 1 → 25 顺序点击`, 26, Theme.inkSoft, { y: -548 });
    }

    private shuffled(): number[] {
        const a: number[] = [];
        for (let i = 1; i <= N * N; i++) { a.push(i); }
        for (let i = a.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            const t = a[i]; a[i] = a[j]; a[j] = t;
        }
        return a;
    }

    private scheduleRound(): void {
        this.tickCb = () => {
            if (this.timeLabel && !this.finished && !this.paused) {
                this.timeLabel.string = this.fmt(this.elapsedMs());
            }
        };
        this.schedule(this.tickCb, 0.2);
    }

    private fmt(ms: number): string {
        const total = Math.floor(ms / 1000);
        const m = Math.floor(total / 60);
        const s = total % 60;
        return `${m}:${s < 10 ? '0' + s : s}`;
    }

    // ---------- 交互 ----------

    private tap(cell: Cell): void {
        if (this.finished || this.paused || cell.done) { return; }
        if (cell.num === this.expected) {
            cell.done = true;
            this.doneCount++;
            repaintRound(cell.g, CELL, CELL, Theme.successBg, 22);
            cell.label.color = Theme.success;
            Sfx.good();
            tween(cell.node).to(0.09, { scale: new Vec3(1.12, 1.12, 1) })
                .to(0.12, { scale: new Vec3(1, 1, 1) }).start();
            if (this.targetLabel) {
                this.expected++;
                this.targetLabel.string = this.expected > N * N ? '完成!' : `找 ${this.expected}`;
            }
            if (this.progressLabel) {
                this.progressLabel.string = `已点亮 ${this.doneCount} / ${N * N}`;
            }
            if (this.doneCount >= N * N) { this.finish(); }
        } else {
            this.mistakes++;
            if (this.missLabel) { this.missLabel.string = String(this.mistakes); }
            Sfx.bad();
            repaintRound(cell.g, CELL, CELL, WRONG_BG, 22);
            const bx = cell.bx;
            const by = cell.by;
            tween(cell.node)
                .to(0.05, { position: new Vec3(bx + 10, by, 0) })
                .to(0.05, { position: new Vec3(bx - 10, by, 0) })
                .to(0.05, { position: new Vec3(bx + 6, by, 0) })
                .to(0.05, { position: new Vec3(bx, by, 0) })
                .start();
            this.scheduleOnce(() => {
                if (cell.node.isValid && !cell.done) { repaintRound(cell.g, CELL, CELL, WHITE_CARD, 22); }
            }, 0.22);
        }
    }

    // ---------- 结算 ----------

    private finish(): void {
        this.finished = true;
        if (this.tickCb) { this.unschedule(this.tickCb); this.tickCb = null; }
        Sfx.win();
        const elapsed = this.elapsedMs();
        const tSec = elapsed / 1000;
        let stars: 0 | 1 | 2 | 3 = 1;
        if (this.mistakes === 0 && tSec <= 20) { stars = 3; }
        else if (tSec <= 40) { stars = 2; }
        const accuracy = (N * N) / (N * N + this.mistakes);
        const score = Math.max(0, Math.min(100, Math.round(
            100 - this.mistakes * 4 - Math.max(0, tSec - 45) * 0.8,
        )));
        const payload: GameResultPayload = {
            gameId: 'schulte',
            sessionId: this.ack ? this.ack.sessionId : 'none',
            durationMs: elapsed,
            score,
            stars,
            accuracy,
            mistakes: this.mistakes,
            extra: { difficulty: this.difficulty },
        };
        void this.settle(payload, stars, elapsed);
    }

    private async settle(payload: GameResultPayload, stars: number, elapsed: number): Promise<void> {
        const ack = await GameBridge.result(payload);
        if (!this.container || !this.container.isValid) { return; }
        this.showResult(stars, elapsed, ack.receivedCoins ?? 0);
    }

    private showResult(stars: number, elapsed: number, coins: number): void {
        const root = this.container!;
        const mask = mkNode(root, 'resultMask', 750, 1334);
        const mg = mask.addComponent(Graphics);
        mg.fillColor = Theme.mask;
        mg.rect(-375, -667, 750, 1334);
        mg.fill();
        const card = mkRound(root, 620, 760, Theme.card, 40, 0, -10);
        mkLabel(card.node, '专注完成！', 56, Theme.ink, { y: 290, bold: true });
        mkStarRow(card.node, stars, 88, 0, 170);
        mkLabel(card.node,
            `用时 ${(elapsed / 1000).toFixed(1)} 秒 · 失误 ${this.mistakes} 次`,
            32, Theme.inkSoft, { y: 60 });
        const pill = mkRound(card.node, 340, 84, Theme.star, 42, 0, -40);
        mkLabel(pill.node, `乐智币 +${coins}`, 40, Theme.ink, { bold: true });
        mkLabel(card.node, coins > 0 ? '已入账（纯虚拟，无现金价值）' : '本轮未获得乐智币',
            24, Theme.inkSoft, { y: -110 });
        mkButton(card.node, '再玩一次', {
            w: 460, h: 96, y: -220, fontSize: 38,
            onClick: () => { const h = this.hooks; if (h) { h.onRestart(); } },
        });
        mkButton(card.node, '返回首页', {
            w: 460, h: 80, y: -330, fontSize: 30,
            bg: new Color(245, 238, 228, 255), fg: Theme.ink,
            onClick: () => { const h = this.hooks; if (h) { h.onExit(); } },
        });
        confetti(root, 36);
    }
}
