package io.github.hmza101.heavyduty;

import android.Manifest;
import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.os.Bundle;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

/**
 * The rest between exercises, while the app is not on screen: a notification that counts down, then one that says Go.
 * tempo.js calls start() and cancel(). While the app is on screen it does the counting itself and nothing shows here.
 * prepare.sh copies this file into the Android project.
 */
@CapacitorPlugin(
    name = "RestTimer",
    permissions = @Permission(alias = RestTimer.ALLOWED, strings = { Manifest.permission.POST_NOTIFICATIONS })
)
public class RestTimer extends Plugin {

    static final String ALLOWED = "notifications";
    private static final String COUNTING = "rest-timer", OVER = "rest-over"; // the two kinds in Android's notification settings
    private static final int ID = 1;

    private boolean onScreen;
    private long endsAt; // 0: not resting
    private String next = "";

    /** ms: how long the rest still takes. next: the exercise after it. */
    @PluginMethod
    public void start(PluginCall call) {
        endsAt = System.currentTimeMillis() + call.getInt("ms", 0);
        next = call.getString("next", "");
        if (!onScreen) show();
        // PROMPT means Android has never asked. After a "no" it is something else, so this asks only once.
        boolean ask = onScreen && Build.VERSION.SDK_INT >= 33 && getPermissionState(ALLOWED) == PermissionState.PROMPT;
        if (ask) requestPermissionForAlias(ALLOWED, call, "asked");
        else call.resolve();
    }

    @PermissionCallback
    private void asked(PluginCall call) {
        call.resolve();
    }

    @PluginMethod
    public void cancel(PluginCall call) {
        endsAt = 0;
        hide();
        call.resolve();
    }

    @Override
    protected void handleOnStart() {
        onScreen = true;
        hide();
    }

    @Override
    protected void handleOnStop() {
        onScreen = false;
        show();
    }

    private void show() {
        Context context = getContext();
        long left = endsAt - System.currentTimeMillis();
        if (left <= 0) return;
        // Asks newer phones to keep the timer at the very top. Older ones ignore it.
        Bundle top = new Bundle();
        top.putBoolean("android.requestPromotedOngoing", true);
        // Samsung's Now Bar skips apps that are not on Samsung's own list, unless the notification has this undocumented
        // label. Other phones ignore it. Do not add "ongoingActivityNoti.style": it is reported to cancel this one.
        top.putBoolean("android.ongoingActivityNoti.automation", true);
        top.putString("android.ongoingActivityNoti.automationPackage", context.getPackageName());
        // Normal importance with no sound. Low importance would make it "silent", and phones can keep those off the lock screen.
        NotificationChannel quiet = new NotificationChannel(COUNTING, "Rest timer", NotificationManager.IMPORTANCE_DEFAULT);
        quiet.setSound(null, null);
        quiet.enableVibration(false);
        notifications(context).deleteNotificationChannel("rest"); // the silent one from the first test APK
        Notification timer = builder(context, quiet)
            .setContentTitle("Rest")
            .setContentText("Next: " + next)
            .setWhen(endsAt)
            .setShowWhen(true)
            .setUsesChronometer(true)
            .setChronometerCountDown(true)
            .setOngoing(true)
            .setTimeoutAfter(left + 2000) // never left behind, even if the alarm below is late
            .addExtras(top)
            .build();
        notifications(context).notify(ID, timer);

        AlarmManager alarms = context.getSystemService(AlarmManager.class);
        PendingIntent over = over(context, next);
        if (Build.VERSION.SDK_INT < 31 || alarms.canScheduleExactAlarms()) {
            alarms.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, endsAt, over);
        } else {
            alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, endsAt, over);
        }
    }

    private void hide() {
        Context context = getContext();
        context.getSystemService(AlarmManager.class).cancel(over(context, ""));
        notifications(context).cancel(ID);
    }

    /** Android calls this when the rest is over, even if it has closed the app in the meantime. */
    public static class Over extends BroadcastReceiver {

        @Override
        public void onReceive(Context context, Intent intent) {
            NotificationChannel loud = new NotificationChannel(OVER, "Rest is over", NotificationManager.IMPORTANCE_HIGH);
            Notification go = builder(context, loud)
                .setContentTitle("Go")
                .setContentText(intent.getStringExtra("next"))
                .setAutoCancel(true)
                .build();
            notifications(context).notify(ID, go);
        }
    }

    private static PendingIntent over(Context context, String next) {
        Intent intent = new Intent(context, Over.class).putExtra("next", next);
        return PendingIntent.getBroadcast(context, 0, intent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static NotificationManager notifications(Context context) {
        return context.getSystemService(NotificationManager.class);
    }

    /** A notification with the plate icon that opens the app when tapped. The lock screen may show all of it. */
    private static Notification.Builder builder(Context context, NotificationChannel channel) {
        notifications(context).createNotificationChannel(channel);
        Intent open = context.getPackageManager().getLaunchIntentForPackage(context.getPackageName());
        return new Notification.Builder(context, channel.getId())
            .setVisibility(Notification.VISIBILITY_PUBLIC)
            .setSmallIcon(R.drawable.ic_rest)
            .setColor(0xfff0583a)
            .setContentIntent(PendingIntent.getActivity(context, 0, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
    }
}
