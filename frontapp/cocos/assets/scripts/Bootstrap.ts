import {
    _decorator, Component, Node, Graphics, Color, Size, Label, UIOpacity, tween, view, ResolutionPolicy,
    HorizontalTextAlignment, VerticalTextAlignment,
} from 'cc';
const { ccclass } = _decorator;
import { Theme } from './core/Theme';
import { mkNode, mkLabel, mkRound, mkButton } from './core/UiKit';
import { GameBridge } from './bridge/GameBridge';
import { EnterGameParams } from './bridge/BridgeTypes';
import { SchulteGame } from './game/SchulteGame';

/**
 * 场景入口（挂在 main 场景 Canvas/Game 节点上）。
 *
 * 职责：
 *  1. 设定设计分辨率 750×1334（竖屏、宽度固定），并按可视区做「安全列」缩放
 *     —— 对齐宿主 App 的 520px 内容列策略，桌面宽窗口下内容完整居中不裁切；
 *  2. 初始化桥接（检测 window.LezhiHost，未注入则 MockHost 兜底）；
 *  3. 承载首页 ↔ 舒尔特游戏两个视图的切换与宿主生命周期转发。
 *
 * 全部 UI 运行时绘制（Graphics），工程零二进制资源 —— C0 技术验证刻意如此，
 * 正式版再引入图集/Spine（见蓝图 C3）。
 */
@ccclass('Bootstrap')
export class Bootstrap extends Component {
    private static readonly DESIGN_W = 750;
    private static readonly DESIGN_H = 1334;

    private stage!: Node;
    private homeView!: Node;
    private gameView!: Node;
    private game!: SchulteGame;
    private bridgeLogLabel!: Label;
    private foxNode!: Node;
    private t = 0;
    private entering = false;
    private clouds: { node: Node; baseX: number; speed: number; amp: number }[] = [];

    onLoad(): void {
        // 1) 设计分辨率：竖屏 750×1334，宽度固定（刘海屏/长屏自适应）
        try {
            view.setDesignResolutionSize(750, 1334, ResolutionPolicy.FIXED_WIDTH);
        } catch (e) { /* 某些环境不支持则维持编辑器默认 */ }

        // 2) 桥接初始化 + 生命周期统一转发（只注册一次，避免重开局重复订阅）
        GameBridge.init();
        GameBridge.host!.onLifecycle((e) => {
            if (this.game && this.gameView && this.gameView.active) {
                this.game.onHostLifecycle(e);
            }
            if (e === 'pause') { this.toast('宿主事件：切后台/锁屏 —— 计时已暂停'); }
            else if (e === 'resume') { this.toast('宿主事件：回到前台 —— 计时已恢复'); }
        });

        // 3) 背景（全屏，不参与安全列缩放）
        this.buildBg();

        // 4) 安全列舞台（桌面窗口 resize 时重算缩放）
        this.stage = mkNode(this.node, 'stage');
        this.layoutStage();
        try { view.on('canvas-resize', this.layoutStage, this); } catch (e) { /* 环境不支持则忽略 */ }

        // 5) 游戏组件 + 视图容器
        this.game = this.node.addComponent(SchulteGame);
        this.gameView = mkNode(this.stage, 'gameView');
        this.gameView.active = false;

        // 6) 首页
        this.buildHome();

        // 7) 桥接日志轮询刷新
        this.schedule(() => this.refreshBridgeLog(), 0.8);
    }

    update(dt: number): void {
        this.t += dt;
        // 小狐狸呼吸浮动
        if (this.foxNode && this.foxNode.isValid) {
            this.foxNode.setPosition(0, 380 + Math.sin(this.t * 1.8) * 8, 0);
        }
        // 云朵漂移
        for (const c of this.clouds) {
            if (c.node.isValid) {
                c.node.setPosition(c.baseX + Math.sin(this.t * c.speed) * c.amp, c.node.position.y, 0);
            }
        }
    }

    // ---------- 背景与安全列 ----------

    private safeVisibleSize(): Size {
        let vs: Size | null = null;
        try { vs = view.getVisibleSize(); } catch (e) { vs = null; }
        if (!vs || vs.width <= 0 || vs.height <= 0) {
            return new Size(Bootstrap.DESIGN_W, Bootstrap.DESIGN_H);
        }
        return vs;
    }

    private layoutStage(): void {
        const vs = this.safeVisibleSize();
        const s = Math.min(
            1,
            (vs.width - 16) / Bootstrap.DESIGN_W,
            (vs.height - 16) / Bootstrap.DESIGN_H,
        );
        this.stage.setScale(s, s, 1);
    }

    private buildBg(): void {
        const vs = this.safeVisibleSize();
        const bg = mkNode(this.node, 'bg');
        const g = bg.addComponent(Graphics);
        const w = vs.width + 8;
        const h = vs.height + 8;
        g.fillColor = Theme.skyBg;
        g.rect(-w / 2, -h / 2, w, h);
        g.fill();
        // 太阳（右上）
        const sx = vs.width / 2 - 130;
        const sy = vs.height / 2 - 170;
        g.fillColor = new Color(255, 214, 120, 70);
        g.circle(sx, sy, 110);
        g.fill();
        g.fillColor = Theme.star;
        g.circle(sx, sy, 62);
        g.fill();
        // 三朵云
        this.clouds = [];
        const spots: [number, number, number, number, number][] = [
            [-vs.width * 0.28, vs.height * 0.34, 1.0, 0.25, 26],
            [vs.width * 0.22, vs.height * 0.12, 0.72, 0.18, 20],
            [-vs.width * 0.16, -vs.height * 0.36, 0.85, 0.22, 24],
        ];
        for (const [x, y, s, speed, amp] of spots) {
            const cn = mkNode(bg, 'cloud');
            const cg = cn.addComponent(Graphics);
            this.drawCloud(cg, s);
            cn.setPosition(x, y, 0);
            this.clouds.push({ node: cn, baseX: x, speed, amp });
        }
    }

    private drawCloud(g: Graphics, s: number): void {
        g.fillColor = new Color(255, 255, 255, 235);
        g.circle(0, 0, 40 * s); g.fill();
        g.circle(38 * s, 6 * s, 30 * s); g.fill();
        g.circle(-38 * s, 8 * s, 28 * s); g.fill();
        g.circle(6 * s, 22 * s, 26 * s); g.fill();
    }

    // ---------- 首页 ----------

    private buildHome(): void {
        this.homeView = mkNode(this.stage, 'homeView');
        // 小狐狸（Graphics 手绘，C3 将升级为 Spine 骨骼动画）
        this.foxNode = mkNode(this.homeView, 'fox', 0, 0, 0, 380);
        this.drawFox(this.foxNode.addComponent(Graphics));
        mkLabel(this.homeView, '乐智乐学 · Cocos 容器', 58, Theme.ink, { y: 190, bold: true });
        mkLabel(this.homeView, '双引擎混合架构 · C0 技术验证 Demo', 30, Theme.inkSoft, { y: 118 });
        mkButton(this.homeView, '开始舒尔特专注', {
            w: 480, h: 110, y: -30, fontSize: 40,
            onClick: () => { void this.startSchulte(); },
        });
        mkButton(this.homeView, '模拟宿主切后台 / 回前台', {
            w: 480, h: 84, y: -172, fontSize: 30,
            bg: Theme.white, fg: Theme.ink,
            onClick: () => this.simulateHost(),
        });
        // 桥接日志面板
        const panel = mkRound(this.homeView, 660, 300, Theme.card, 28, 0, -424);
        mkLabel(panel.node, '宿主桥接调用日志', 28, Theme.inkSoft, {
            w: 560, x: -20, y: 112, bold: true,
            align: HorizontalTextAlignment.LEFT,
        });
        this.bridgeLogLabel = mkLabel(panel.node, '（等待调用…）', 23, Theme.ink, {
            w: 600, h: 210, x: -8, y: -22,
            align: HorizontalTextAlignment.LEFT, valign: VerticalTextAlignment.TOP,
        }).label;
    }

    private refreshBridgeLog(): void {
        if (this.bridgeLogLabel && this.bridgeLogLabel.isValid) {
            const lines = GameBridge.recent.slice(-6);
            this.bridgeLogLabel.string = lines.length ? lines.join('\n') : '（等待调用…）';
        }
    }

    private simulateHost(): void {
        const m = GameBridge.mock();
        if (m) {
            m.simulateToggle();
            this.toast('MockHost：1.2 秒后自动恢复前台');
        } else {
            this.toast('真实宿主模式：模拟按钮不可用');
        }
    }

    // ---------- 游戏流程 ----------

    private async startSchulte(): Promise<void> {
        if (this.entering) { return; }
        this.entering = true;
        const params: EnterGameParams = {
            gameId: 'schulte',
            mode: 'free',
            timeBudgetMs: 20 * 60 * 1000, // PRD：单次 20min 档，由宿主 guard 下发
            difficulty: 2,
            entry: 'cocos-c0-demo',
        };
        const ack = await GameBridge.enter(params);
        this.entering = false;
        if (!ack) { this.toast('宿主未接受进入请求，请稍后再试'); return; }
        if (!ack.accepted) { this.toast(`被宿主拒绝：${ack.reason ?? 'other'}`); return; }
        this.homeView.active = false;
        this.gameView.active = true;
        this.game.run(ack, this.gameView, params.difficulty ?? 2, {
            onExit: () => this.backHome(),
            onRestart: () => { this.game.dispose(); void this.startSchulte(); },
        });
    }

    private backHome(): void {
        this.game.dispose();
        this.gameView.removeAllChildren();
        this.gameView.active = false;
        this.homeView.active = true;
    }

    // ---------- 通用 ----------

    private toast(msg: string): void {
        const n = mkNode(this.stage, 'toast', 600, 88, 0, 560);
        mkRound(n, 600, 88, Theme.card, 44);
        mkLabel(n, msg, 28, Theme.ink, { w: 560 });
        const op = n.addComponent(UIOpacity);
        tween(op).delay(1.6).to(0.4, { opacity: 0 }).call(() => {
            if (n.isValid) { n.destroy(); }
        }).start();
    }

    /** 小狐狸：Graphics 手绘（头/耳/口鼻/腮红/眼睛），C3 换 Spine */
    private drawFox(g: Graphics): void {
        // 耳朵（先画，压在头后面）
        g.fillColor = Theme.fox;
        g.moveTo(-88, 52); g.lineTo(-112, 152); g.lineTo(-28, 96); g.close(); g.fill();
        g.moveTo(88, 52); g.lineTo(112, 152); g.lineTo(28, 96); g.close(); g.fill();
        // 内耳
        g.fillColor = Theme.foxDeep;
        g.moveTo(-82, 66); g.lineTo(-96, 126); g.lineTo(-46, 94); g.close(); g.fill();
        g.moveTo(82, 66); g.lineTo(96, 126); g.lineTo(46, 94); g.close(); g.fill();
        // 头
        g.fillColor = Theme.fox;
        g.circle(0, 0, 95); g.fill();
        // 口鼻白区
        g.fillColor = Theme.white;
        g.circle(0, -28, 56); g.fill();
        // 腮红
        g.fillColor = Theme.blush;
        g.circle(-64, -12, 15); g.fill();
        g.circle(64, -12, 15); g.fill();
        // 眼睛 + 高光
        g.fillColor = Theme.ink;
        g.circle(-36, 16, 11); g.fill();
        g.circle(36, 16, 11); g.fill();
        g.fillColor = Theme.white;
        g.circle(-32, 20, 4); g.fill();
        g.circle(40, 20, 4); g.fill();
        // 鼻子
        g.fillColor = new Color(107, 74, 50, 255);
        g.circle(0, -14, 12); g.fill();
    }
}
