import { Color } from 'cc';

/**
 * 设计系统 Tokens —— 与宿主 frontapp/src/styles.css（设计系统 v2）一一对应。
 * Cocos 容器内所有颜色必须取自这里，保证双引擎视觉一致。
 */
export class Theme {
    /** 品牌主色 · 小狐狸橙 #ff8a3d */
    static readonly fox = new Color(255, 138, 61, 255);
    /** 狐狸橙压深（按钮厚底边/按下态） */
    static readonly foxDeep = new Color(224, 106, 26, 255);
    /** 天空蓝 #8ecdf7 */
    static readonly sky = new Color(142, 205, 247, 255);
    /** 页面天空底色 #dff1fd */
    static readonly skyBg = new Color(223, 241, 253, 255);
    /** 星星黄 #ffd166 */
    static readonly star = new Color(255, 209, 102, 255);
    /** 卡片米白 */
    static readonly card = new Color(255, 252, 245, 255);
    /** 正文深棕 */
    static readonly ink = new Color(74, 55, 40, 255);
    /** 次级文字棕灰 */
    static readonly inkSoft = new Color(150, 128, 106, 255);
    /** 成功绿 */
    static readonly success = new Color(88, 201, 138, 255);
    /** 成功浅底 */
    static readonly successBg = new Color(223, 243, 228, 255);
    /** 危险红 */
    static readonly danger = new Color(255, 107, 107, 255);
    /** 纯白 */
    static readonly white = new Color(255, 255, 255, 255);
    /** 分隔线/浅描边 */
    static readonly line = new Color(240, 228, 210, 255);
    /** 腮粉 */
    static readonly blush = new Color(255, 150, 150, 110);
    /** 夜空（结果弹层遮罩） */
    static readonly mask = new Color(40, 30, 22, 140);

    /** 颜色压深工具（k<1 变暗） */
    static darken(c: Color, k = 0.8): Color {
        return new Color(
            Math.round(c.r * k),
            Math.round(c.g * k),
            Math.round(c.b * k),
            c.a,
        );
    }
}
