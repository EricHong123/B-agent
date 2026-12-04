/**
 * 轻量音效合成器：WebAudio 振荡器直接发声，零音频资源文件、零加载时延。
 *
 * 环境兼容性：
 *  - Web 预览 / WebView：正常发声；
 *  - 无 AudioContext 的环境（部分原生容器）：静默降级，不抛错、不影响游戏逻辑。
 *
 * 注意：正式版的角色语音应使用预录语音包（见升级蓝图 M1），
 * 这里只承担「点击 / 对错 / 胜利」三类反馈音。
 */
export class Sfx {
    private static ctx: any = null;
    private static dead = false;

    private static ensure(): any {
        if (Sfx.dead) { return null; }
        try {
            if (!Sfx.ctx) {
                const w: any = typeof window !== 'undefined' ? window : undefined;
                const AC = w && (w.AudioContext || w.webkitAudioContext);
                if (!AC) { Sfx.dead = true; return null; }
                Sfx.ctx = new AC();
            }
            if (Sfx.ctx.state === 'suspended') { Sfx.ctx.resume(); }
            return Sfx.ctx;
        } catch (e) {
            Sfx.dead = true;
            return null;
        }
    }

    /** 单音：freq 频率 / dur 秒 / type 波形 / gain 音量 / delayMs 延迟 */
    static tone(freq = 660, dur = 0.08, type = 'sine', gain = 0.12, delayMs = 0): void {
        const run = (): void => {
            const ctx = Sfx.ensure();
            if (!ctx) { return; }
            try {
                const osc = ctx.createOscillator();
                const g = ctx.createGain();
                osc.type = type;
                osc.frequency.value = freq;
                g.gain.setValueAtTime(gain, ctx.currentTime);
                g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
                osc.connect(g);
                g.connect(ctx.destination);
                osc.start();
                osc.stop(ctx.currentTime + dur + 0.02);
            } catch (e) { /* 忽略：音效失败不影响游戏 */ }
        };
        if (delayMs > 0) { setTimeout(run, delayMs); } else { run(); }
    }

    static click(): void { this.tone(720, 0.05, 'triangle', 0.1); }
    static good(): void { this.tone(880, 0.07, 'sine', 0.12); }
    static bad(): void { this.tone(200, 0.14, 'sawtooth', 0.06); }
    static win(): void {
        const notes = [523, 659, 784, 1047];
        for (let i = 0; i < notes.length; i++) {
            this.tone(notes[i], 0.14, 'triangle', 0.13, i * 110);
        }
    }
}
