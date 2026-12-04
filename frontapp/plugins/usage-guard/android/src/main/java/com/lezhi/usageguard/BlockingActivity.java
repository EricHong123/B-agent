package com.lezhi.usageguard;

import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

import androidx.appcompat.app.AppCompatActivity;

/**
 * 原生强制拦截屏（PRD G02/G03 的硬保障层）。
 * 触发条件：宵禁时段、当日累计时长达上限。
 * WebView 崩溃/被杀、H5 路由跳转均无法绕过——本 Activity 由原生生命周期直接拉起。
 */
public class BlockingActivity extends AppCompatActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        hideSystemBars();

        String reason = getIntent().getStringExtra("reason");
        boolean curfew = "curfew".equals(reason);

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setGravity(Gravity.CENTER);
        root.setBackgroundColor(Color.parseColor("#FFF7EC"));
        int pad = (int) (getResources().getDisplayMetrics().density * 32);
        root.setPadding(pad, pad, pad, pad);

        TextView emoji = text(curfew ? "🌙" : "🎉", 72);
        TextView title = text(curfew ? "现在是休息时间" : "今天的学习完成啦", 26);
        title.setTypeface(title.getTypeface(), android.graphics.Typeface.BOLD);
        TextView msg = text(
                curfew
                        ? "已经到了家长设置的休息时段，明天再来学习吧！"
                        : "今天的累计时长用完啦，休息一下眼睛，明天继续冒险！",
                16);
        msg.setTextColor(Color.parseColor("#8A6D3B"));

        Button ok = new Button(this);
        ok.setText("好的");
        ok.setAllCaps(false);
        ok.setTextSize(18);
        ok.setOnClickListener(v -> finish()); // 关闭后回到 App：插件 onResume 会重新判定，仍受限则再次拦截

        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT);
        lp.topMargin = pad;

        root.addView(emoji);
        root.addView(title, withTop(lp, pad / 2));
        root.addView(msg, withTop(lp, pad / 4));
        root.addView(ok, lp);
        setContentView(root);
    }

    private LinearLayout.LayoutParams withTop(LinearLayout.LayoutParams base, int margin) {
        LinearLayout.LayoutParams cp = new LinearLayout.LayoutParams(base);
        cp.topMargin = base.topMargin + margin;
        return cp;
    }

    private TextView text(String s, int sp) {
        TextView tv = new TextView(this);
        tv.setText(s);
        tv.setTextSize(sp);
        tv.setGravity(Gravity.CENTER);
        return tv;
    }

    @SuppressWarnings("deprecation")
    private void hideSystemBars() {
        getWindow().setFlags(
                WindowManager.LayoutParams.FLAG_FULLSCREEN,
                WindowManager.LayoutParams.FLAG_FULLSCREEN);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            getWindow().getAttributes().layoutInDisplayCutoutMode =
                    WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
        }
    }

    @Override
    public void onBackPressed() {
        // 拦截屏不可返回键退出（finish 后原生会立即重新判定并再次拉起）
        finish();
    }
}