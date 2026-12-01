package com.yujin.desk;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Build;

public class ReminderReceiver extends BroadcastReceiver {
    public static final String CHANNEL_REMINDERS = "yujins_desk_reminders";
    public static final String CHANNEL_LIVE = "yujins_desk_live_class";
    public static final String EXTRA_ID = "yd_rem_id";
    public static final String EXTRA_TITLE = "yd_rem_title";
    public static final String EXTRA_BODY = "yd_rem_body";

    @Override
    public void onReceive(Context context, Intent intent) {
        String title = intent.getStringExtra(EXTRA_TITLE);
        String body = intent.getStringExtra(EXTRA_BODY);
        int notifId = intent.getIntExtra(EXTRA_ID, (int) (System.currentTimeMillis() & 0xFFFF));

        if (title == null || title.isEmpty()) title = "YUJIN's Desk Reminder";
        if (body == null) body = "";

        ensureChannels(context);
        showAlert(context, notifId, title, body);
    }

    public static void ensureChannels(Context ctx) {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;

        NotificationChannel remCh = new NotificationChannel(
                CHANNEL_REMINDERS,
                "Desk Reminders",
                NotificationManager.IMPORTANCE_HIGH
        );
        remCh.setDescription("Class lead-time alerts, deadline nudges, and custom YUJIN's Desk reminders");
        nm.createNotificationChannel(remCh);

        NotificationChannel liveCh = new NotificationChannel(
                CHANNEL_LIVE,
                "Next Class Status",
                NotificationManager.IMPORTANCE_LOW
        );
        liveCh.setDescription("Ongoing status-bar countdown to your next class");
        liveCh.setShowBadge(false);
        nm.createNotificationChannel(liveCh);
    }

    public static void showAlert(Context ctx, int id, String title, String body) {
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;

        Intent openIntent = new Intent(ctx, MainActivity.class);
        openIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
        PendingIntent pi = PendingIntent.getActivity(ctx, id, openIntent, flags);

        Notification.Builder b = (Build.VERSION.SDK_INT >= 26)
                ? new Notification.Builder(ctx, CHANNEL_REMINDERS)
                : new Notification.Builder(ctx);

        b.setSmallIcon(R.mipmap.ic_launcher)
                .setContentTitle(title)
                .setContentText(body)
                .setAutoCancel(true)
                .setContentIntent(pi);

        nm.notify(id, b.build());
    }
}
