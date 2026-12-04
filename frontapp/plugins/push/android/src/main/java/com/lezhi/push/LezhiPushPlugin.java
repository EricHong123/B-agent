package com.lezhi.push;

import android.Manifest;
import android.content.pm.PackageManager;
import android.os.Build;

import androidx.core.content.ContextCompat;

import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.firebase.FirebaseApp;
import com.google.firebase.messaging.FirebaseMessaging;

/**
 * FCM 推送插件（PRD §2.3 桥接表「推送」项）。
 *
 * 业务场景（仅家长端订阅，儿童端零营销推送）：
 *   - 周报生成完成提醒（P04）
 *   - 学习日提醒（家长在 P05 配置学习日后）
 *   - 自动续费到期前 5 日 / 1 日提醒（P06 合规要求）
 *
 * 降级策略：未配置 google-services.json 或无 GMS 时，getToken 返回
 * {available:false, reason}，H5 侧自动隐藏推送开关或标注不可用。
 */
@CapacitorPlugin(name = "LezhiPush",
        permissions = {
                @Permission(alias = "notifications", strings = { Manifest.permission.POST_NOTIFICATIONS })
        })
public class LezhiPushPlugin extends Plugin {

    private static final String ALIAS = "notifications";

    @PluginMethod
    public void ensurePermissions(PluginCall call) {
        if (Build.VERSION.SDK_INT < 33) {
            JSObject out = new JSObject();
            out.put("granted", true);
            call.resolve(out);
            return;
        }
        if (getPermissionState(ALIAS) == PermissionState.GRANTED) {
            JSObject out = new JSObject();
            out.put("granted", true);
            call.resolve(out);
            return;
        }
        requestPermissionForAlias(ALIAS, call, "permCallback");
    }

    @PermissionCallback(ALIAS)
    private void permCallback(PluginCall call) {
        JSObject out = new JSObject();
        out.put("granted", getPermissionState(ALIAS) == PermissionState.GRANTED);
        call.resolve(out);
    }

    @PluginMethod
    public void getToken(PluginCall call) {
        try {
            FirebaseApp app;
            try {
                app = FirebaseApp.initializeApp(getContext());
            } catch (IllegalStateException e) {
                app = FirebaseApp.getInstance();
            }
            if (app == null) {
                resolveUnavailable(call, "firebase not initialized (google-services.json missing?)");
                return;
            }
            FirebaseMessaging.getInstance().getToken()
                    .addOnCompleteListener(task -> {
                        JSObject out = new JSObject();
                        if (task.isSuccessful() && task.getResult() != null) {
                            out.put("available", true);
                            out.put("token", task.getResult());
                        } else {
                            out.put("available", false);
                            out.put("reason", task.getException() == null
                                    ? "unknown" : String.valueOf(task.getException().getMessage()));
                        }
                        call.resolve(out);
                    });
        } catch (Exception e) {
            resolveUnavailable(call, String.valueOf(e.getMessage()));
        }
    }

    @PluginMethod
    public void deleteToken(PluginCall call) {
        try {
            FirebaseMessaging.getInstance().deleteToken().addOnCompleteListener(task -> {
                JSObject out = new JSObject();
                out.put("ok", task.isSuccessful());
                call.resolve(out);
            });
        } catch (Exception e) {
            resolveUnavailable(call, String.valueOf(e.getMessage()));
        }
    }

    private void resolveUnavailable(PluginCall call, String reason) {
        JSObject out = new JSObject();
        out.put("available", false);
        out.put("reason", reason == null ? "unavailable" : reason);
        call.resolve(out);
    }
}