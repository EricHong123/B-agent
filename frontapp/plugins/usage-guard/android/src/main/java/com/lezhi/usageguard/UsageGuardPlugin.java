package com.lezhi.usageguard;

import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/**
 * 时长/宵禁硬管控（PRD §3.1、§2.3 桥接表）。
 *
 * 设计要点：
 * - 计量在原生生命周期完成（handleOnResume/handleOnPause 累加前台时长），
 *   WebView 崩溃、被系统杀死、JS 定时器停止都不会丢失计费（合规红线）；
 * - 宵禁/日上限触发时启动原生 BlockingActivity 全屏拦截，H5 无绕过入口；
 * - 单次会话上限由 H5 弹强制休息页（G03），但时长同样在原生累计——
 *   崩溃重启后剩余时长按原生值恢复；
 * - 家长端 P05 修改管控参数后由 H5 调 syncSettings 实时下发（变更留痕在 H5 侧）。
 *
 * 时段语义：curfewStart/curfewEnd 为「允许学习时段」（默认 07:00–21:00），
 * 该时段之外拦截；跨夜区间按「hm < start || hm >= end 拦截」判定。
 */
@CapacitorPlugin(name = "LezhiUsageGuard")
public class UsageGuardPlugin extends Plugin {

    private static final String PREFS = "lezhi_usage_guard";

    // 当前连续会话的起点（毫秒时间戳；-1 = 未在会话中）
    private long sessionStartMs = -1;

    private SharedPreferences prefs() {
        return getContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    // ------------------------------------------------------------------
    // JS API
    // ------------------------------------------------------------------

    /** 家长端同步管控参数（P05 实时下发）。 */
    @PluginMethod
    public void syncSettings(PluginCall call) {
        JSObject s = call.getData();
        SharedPreferences.Editor ed = prefs().edit();
        if (s.has("sessionLimitSec")) ed.putLong("sessionLimitSec", (long) s.getDouble("sessionLimitSec"));
        if (s.has("dailyLimitSec")) ed.putLong("dailyLimitSec", (long) s.getDouble("dailyLimitSec"));
        if (s.has("eyeCareMin")) ed.putLong("eyeCareMin", (long) s.getDouble("eyeCareMin"));
        if (s.has("curfewEnabled")) ed.putBoolean("curfewEnabled", s.getBoolean("curfewEnabled"));
        if (s.has("curfewStart")) ed.putString("curfewStart", s.getString("curfewStart"));
        if (s.has("curfewEnd")) ed.putString("curfewEnd", s.getString("curfewEnd"));
        if (s.has("demoMode")) ed.putBoolean("demoMode", s.getBoolean("demoMode"));
        ed.apply();
        JSObject out = new JSObject();
        out.put("ok", true);
        call.resolve(out);
    }

    /** H5 查询当前准入状态（启动时/恢复前台时）。 */
    @PluginMethod
    public void checkAccess(PluginCall call) {
        call.resolve(evaluate());
    }

    /** 强制休息结束（G03 休息页「继续」），重置当前会话计时。 */
    @PluginMethod
    public void endSession(PluginCall call) {
        sessionStartMs = System.currentTimeMillis();
        JSObject out = new JSObject();
        out.put("ok", true);
        call.resolve(out);
    }

    /** 演示模式重置今日已用时长（对应 H5 demoResetToday）。 */
    @PluginMethod
    public void resetToday(PluginCall call) {
        prefs().edit().putString("date", today()).putLong("usedSec", 0).apply();
        call.resolve();
    }

    // ------------------------------------------------------------------
    // 原生生命周期：计量与拦截
    // ------------------------------------------------------------------

    @Override
    protected void handleOnResume() {
        super.handleOnResume();
        JSObject state = evaluate();
        if (!state.optBoolean("allowed", true)) {
            launchBlocking(state.optString("reason", ""));
        } else if (sessionStartMs < 0) {
            sessionStartMs = System.currentTimeMillis();
        }
    }

    @Override
    protected void handleOnPause() {
        // 前后台切换：把本次前台时长累计进「今日已用」，立即持久化
        if (sessionStartMs > 0) {
            long addSec = (System.currentTimeMillis() - sessionStartMs) / 1000;
            if (addSec > 0) {
                SharedPreferences p = prefs();
                p.edit().putLong("usedSec", p.getLong("usedSec", 0) + addSec).apply();
            }
        }
        sessionStartMs = -1;
        super.handleOnPause();
    }

    // ------------------------------------------------------------------
    // 内部逻辑（与 H5 guard.ts 同口径）
    // ------------------------------------------------------------------

    private JSObject evaluate() {
        rollDaily();
        SharedPreferences p = prefs();
        boolean demo = p.getBoolean("demoMode", false);

        long used = p.getLong("usedSec", 0);
        long dailyLimit = Math.max(60, p.getLong("dailyLimitSec", 2400));
        long sessionLimit = Math.max(30, p.getLong("sessionLimitSec", 1200));
        if (demo) { // 演示模式：限制缩短为 1/10（与 H5 一致）
            dailyLimit = Math.max(60, dailyLimit / 10);
            sessionLimit = Math.max(30, sessionLimit / 10);
        }

        long sessionElapsed = sessionStartMs > 0 ? (System.currentTimeMillis() - sessionStartMs) / 1000 : 0;

        JSObject r = new JSObject();
        r.put("usedSec", used);
        r.put("remainingDailySec", Math.max(0, dailyLimit - used));
        r.put("remainingSessionSec", Math.max(0, sessionLimit - sessionElapsed));

        if (inCurfew(p)) {
            r.put("allowed", false);
            r.put("reason", "curfew");
        } else if (used >= dailyLimit) {
            r.put("allowed", false);
            r.put("reason", "daily");
        } else {
            r.put("allowed", true);
            r.put("reason", "");
        }
        return r;
    }

    /** 跨自然日滚动：日期变更即清零（原生侧独立判定，不依赖 H5）。 */
    private void rollDaily() {
        SharedPreferences p = prefs();
        String today = today();
        if (!today.equals(p.getString("date", ""))) {
            p.edit().putString("date", today).putLong("usedSec", 0).apply();
        }
    }

    /** curfewStart/End 为允许时段（如 07:00–21:00），时段外拦截。 */
    private boolean inCurfew(SharedPreferences p) {
        if (!p.getBoolean("curfewEnabled", true) || p.getBoolean("demoMode", false)) return false;
        String start = p.getString("curfewStart", "07:00");
        String end = p.getString("curfewEnd", "21:00");
        java.util.Calendar c = java.util.Calendar.getInstance();
        int hm = c.get(java.util.Calendar.HOUR_OF_DAY) * 60 + c.get(java.util.Calendar.MINUTE);
        int sm = toMinutes(start, 7 * 60);
        int em = toMinutes(end, 21 * 60);
        return hm < sm || hm >= em;
    }

    private int toMinutes(String hhmm, int fallback) {
        try {
            String[] parts = hhmm.split(":");
            return Integer.parseInt(parts[0]) * 60 + Integer.parseInt(parts[1]);
        } catch (Exception e) {
            return fallback;
        }
    }

    private String today() {
        return new SimpleDateFormat("yyyyMMdd", Locale.US).format(new Date());
    }

    private void launchBlocking(String reason) {
        if (getActivity() == null) return;
        Intent intent = new Intent(getContext(), BlockingActivity.class);
        intent.putExtra("reason", reason);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(intent);

        // 通知 H5（若 WebView 存活）展示对应文案
        JSObject ev = new JSObject();
        ev.put("type", "blocked");
        ev.put("reason", reason);
        notifyListeners("usageGuardEvent", ev);
    }
}