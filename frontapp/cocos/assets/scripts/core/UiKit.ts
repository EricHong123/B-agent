import {
    Node, Layers, UITransform, Graphics, Label, Color, Size, Vec3, UIOpacity, tween,
    HorizontalTextAlignment, VerticalTextAlignment,
} from 'cc';
import { Theme } from './Theme';
import { Sfx } from './Sfx';

/**
 * 纯代码 UI 工具库 —— 全部用 Graphics 绘制，工程零二进制资源依赖。
 * 视觉规范对齐宿主设计系统 v2（糖果厚底边按钮 / 圆角卡片 / 品牌三色）。
 * 坐标约定：节点锚点 0.5，绘制以节点中心为原点。
 */

export function mkNode(parent: Node | null, name: string, w = 0, h = 0, x = 0, y = 0): Node {
    const n = new Node(name);
    n.layer = Layers.Enum.UI_2D;
    const ut = n.addComponent(UITransform);
    if (w > 0 && h > 0) { ut.setContentSize(new Size(w, h)); }
    if (parent) { parent.addChild(n); }
    n.setPosition(x, y, 0);
    return n;
}

export interface LabelOpts {
    w?: number; h?: number; x?: number; y?: number;
    bold?: boolean;
    align?: HorizontalTextAlignment;
    valign?: VerticalTextAlignment;
}

export function mkLabel(
    parent: Node | null, text: string, size: number, color: Color, o: LabelOpts = {},
): { node: Node; label: Label } {
    const node = mkNode(parent, 'label', o.w ?? 0, o.h ?? 0, o.x ?? 0, o.y ?? 0);
    const label = node.addComponent(Label);
    label.string = text;
    label.fontSize = size;
    label.lineHeight = Math.round(size * 1.3);
    label.color = color;
    label.isBold = !!o.bold;
    label.horizontalAlign = o.align ?? HorizontalTextAlignment.CENTER;
    label.verticalAlign = o.valign ?? VerticalTextAlignment.CENTER;
    return { node, label };
}

/** 圆角面板，返回节点与 Graphics（便于重绘换色） */
export function mkRound(
    parent: Node, w: number, h: number, color: Color, radius = 24, x = 0, y = 0,
): { node: Node; g: Graphics } {
    const node = mkNode(parent, 'round', w, h, x, y);
    const g = node.addComponent(Graphics);
    repaintRound(g, w, h, color, radius);
    return { node, g };
}

export function repaintRound(g: Graphics, w: number, h: number, color: Color, radius = 24): void {
    g.clear();
    g.fillColor = color;
    g.roundRect(-w / 2, -h / 2, w, h, radius);
    g.fill();
}

export interface ButtonOpts {
    w?: number; h?: number; x?: number; y?: number;
    bg?: Color; fg?: Color; fontSize?: number; radius?: number;
    onClick?: () => void;
}

/** 糖果按钮：厚底边 + 按压下沉反馈 + 点击音 */
export function mkButton(parent: Node, text: string, o: ButtonOpts = {}): Node {
    const w = o.w ?? 300;
    const h = o.h ?? 92;
    const r = o.radius ?? Math.min(h / 2 - 4, 28);
    const bg = o.bg ?? Theme.fox;
    const fg = o.fg ?? Theme.white;
    const edge = Theme.darken(bg, 0.78);
    const node = mkNode(parent, 'btn:' + text, w, h, o.x ?? 0, o.y ?? 0);
    const g = node.addComponent(Graphics);
    g.fillColor = edge;
    g.roundRect(-w / 2, -h / 2 - 6, w, h, r);
    g.fill();
    g.fillColor = bg;
    g.roundRect(-w / 2, -h / 2, w, h, r);
    g.fill();
    const { label } = mkLabel(node, text, o.fontSize ?? 36, fg, { w, h, bold: true });
    label.node.setPosition(0, -3, 0); // 视觉补偿厚底边
    node.on(Node.EventType.TOUCH_START, () => {
        node.setScale(0.95, 0.95, 1);
        Sfx.click();
    });
    const restore = (): void => { node.setScale(1, 1, 1); };
    node.on(Node.EventType.TOUCH_CANCEL, restore);
    node.on(Node.EventType.TOUCH_END, () => {
        restore();
        if (o.onClick) { o.onClick(); }
    });
    return node;
}

/** 三星行：filled 颗点亮（星星黄），其余浅线色 */
export function mkStarRow(parent: Node, filled: number, size = 64, x = 0, y = 0): Node {
    const row = mkNode(parent, 'stars', 0, 0, x, y);
    const gap = size * 1.15;
    for (let i = 0; i < 3; i++) {
        mkLabel(row, '★', size, i < filled ? Theme.star : Theme.line, { x: (i - 1) * gap });
    }
    return row;
}

/** 庆祝彩带：Graphics 小纸屑 + tween 抛物线 + 淡出自毁 */
export function confetti(parent: Node, count = 30): void {
    const colors = [Theme.fox, Theme.sky, Theme.star, Theme.success, new Color(255, 150, 180, 255)];
    for (let i = 0; i < count; i++) {
        const n = mkNode(parent, 'cf', 16, 16);
        const g = n.addComponent(Graphics);
        g.fillColor = colors[i % colors.length];
        const r = 4 + Math.random() * 5;
        if (Math.random() < 0.5) { g.circle(0, 0, r); } else { g.roundRect(-r, -r, r * 2, r * 2, 2); }
        g.fill();
        const op = n.addComponent(UIOpacity);
        const x0 = (Math.random() - 0.5) * 160;
        const dx = (Math.random() - 0.5) * 460;
        const up = 240 + Math.random() * 280;
        const t1 = 0.32 + Math.random() * 0.16;
        const t2 = 0.65 + Math.random() * 0.35;
        n.setPosition(x0, -40, 0);
        tween(n)
            .to(t1, { position: new Vec3(x0 + dx * 0.45, -40 + up, 0) }, { easing: 'quadOut' })
            .call(() => {
                tween(n).to(t2, { position: new Vec3(x0 + dx, -40 - 640, 0) }, { easing: 'quadIn' }).start();
                tween(op).to(t2, { opacity: 0 }, { easing: 'quadIn' }).start();
                tween(n).delay(t2).call(() => { if (n.isValid) { n.destroy(); } }).start();
            })
            .start();
    }
}
