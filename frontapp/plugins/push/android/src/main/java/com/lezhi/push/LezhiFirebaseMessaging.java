package com.lezhi.push;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Intent;
import android.os.Build;

import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;

import com.getcapacitor.Bridge;
import com.getcapacitor.JSObject;
import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;

/**
 * FCM 消息接收入口。
 * - 系统通知：任何状态（前台/后台/被杀）都落系统通知栏；
 * - WebView 存活时同步转发 'pushReceived' 事件，H5 可做应用内提示与角标。
 *
 * 通知载荷约定（后端下发）：{ title, body, tag }，
 * 点击通知回到 App（家长端首页）。
 */
public class LezhiFirebaseMessaging extends FirebaseMessagingService {

    private static final String CHANNEL_ID = "lezhi_parent_push";

    @Override
    public void onMessageReceived(RemoteMessage message) {
        RemoteMessage.Notification n = message.getNotification();
        String title = n != null && n.getTitle() != null ? n.getTitle() : "乐智乐学";
        String body = n != null && n.getBody() != null ? n.getBody() : "";
        String tag = message.getData().containsKey("tag") ? message.getData().get("tag") : "lezhi";

        showNotification(title, body, tag);

        // 转发给 H5（若 WebView 存活）
        Bridge bridge = getBridge();
        if (bridge != null && bridge.getWebView() != null) {
            try {
                JSObject data = new JSObject();
                data.put("title", title);
                data.put("body", body);
                data.put("tag", tag);
                data.put("receivedAt", System.currentTimeMillis());
                bridge.notifyListeners("pushReceived", data);
            } catch (Exception ignored) {
                // WebView 正在销毁等场景：系统通知已兜底
            }
        }
    }

    @Override
    public void onNewToken(String token) {
        Bridge bridge = getBridge();
        if (bridge != null && bridge.getWebView() != null) {
            try {
                JSObject data = new JSObject();
                data.put("token", token);
                bridge.notifyListeners("pushTokenRefreshed", data);
            } catch (Exception ignored) { }
        }
    }

    private void showNotification(String title, String body, String tag) {
        NotificationManagerCompat nm = NotificationManagerCompat.from(this);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel(
                    CHANNEL_ID, "学习提醒与报告", NotificationManager.IMPORTANCE_DEFAULT);
            channel.setDescription("周报完成、学习提醒与订阅到期提醒");
            nm.createNotificationChannel(channel);
        }
        Intent launch = getPackageManager().getLaunchIntentForPackage(getPackageName());
        PendingIntent pi = launch == null ? null
                : PendingIntent.getActivity(this, 0, launch,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

        // 无 POST_NOTIFICATIONS 权限时静默失败，不影响主流程
        try {
            nm.notify(tag, 1001, new NotificationCompat.Builder(this, CHANNEL_ID)
                    .setSmallIcon(getApplicationInfo().icon)
                    .setContentTitle(title)
                    .setContentText(body)
                    .setAutoCancel(true)
                    .setContentIntent(pi)
                    .build());
        } catch (SecurityException ignored) { }
    }
}