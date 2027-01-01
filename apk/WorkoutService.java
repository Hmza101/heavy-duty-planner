package io.github.hmza101.heavyduty;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;

/**
 * Keeps the app running while the phone is locked or another app is open, so the beeps and the voice go on. Android
 * only allows that together with a notification, which has the Stop and Start buttons. Everything here runs on
 * Android's main thread. prepare.sh copies this file into the Android project.
 */
public class WorkoutService extends Service {

    /** What the notification says now. */
    static class Look {

        final String title, text, chip, button;
        final boolean busy;

        Look(String title, String text, String chip, String button, boolean busy) {
            this.title = title;
            this.text = text;
            this.chip = chip;
            this.button = button;
            this.busy = busy;
        }
    }

    private static final String CHANNEL = "rest-timer";
    private static final int ID = 1;
    private static final long LONGEST = 30 * 60 * 1000L; // the phone may sleep again after this, if a count is forgotten

    private static WorkoutService running;
    private static Look look; // null: nothing to show

    private final Handler clock = new Handler(Looper.getMainLooper());
    private PowerManager.WakeLock awake;
    private boolean pulsing;

    static void show(Context context, Look now) {
        look = now;
        if (running != null) {
            running.draw();
            return;
        }
        try {
            context.startForegroundService(new Intent(context, WorkoutService.class));
        } catch (RuntimeException e) {
            // Android said no: the count still works while the app is on screen.
        }
    }

    static void redraw() {
        if (running != null && look != null) running.draw();
    }

    static void end() {
        look = null;
        if (running != null) running.finish();
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String button = intent == null ? null : intent.getAction();
        if (button != null && running == this) {
            RestTimer.button(button);
            return START_NOT_STICKY;
        }
        // Android closes the app if a service started this way does not show its notification, even when it ends at once.
        running = this;
        Notification first = notification(look == null ? new Look("", "", "", "", false) : look);
        if (Build.VERSION.SDK_INT >= 29) startForeground(ID, first, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
        else startForeground(ID, first);
        if (look == null) finish();
        else draw();
        return START_NOT_STICKY;
    }

    private void draw() {
        getSystemService(NotificationManager.class).notify(ID, notification(look));
        if (look.busy && !pulsing) {
            pulsing = true;
            if (awake == null) awake = getSystemService(PowerManager.class).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "heavyduty:workout");
            awake.acquire(LONGEST);
            clock.post(this::pulse);
        } else if (!look.busy) {
            rest();
        }
    }

    /** Android slows a hidden page's own timers down, so this keeps its seconds exact. */
    private void pulse() {
        if (!pulsing) return;
        RestTimer.pulse();
        clock.postDelayed(this::pulse, 100);
    }

    private void rest() {
        pulsing = false;
        clock.removeCallbacksAndMessages(null);
        if (awake != null && awake.isHeld()) awake.release();
    }

    private void finish() {
        running = null;
        rest();
        stopForeground(STOP_FOREGROUND_REMOVE);
        stopSelf();
    }

    @Override
    public void onDestroy() {
        rest();
        if (running == this) running = null;
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    private Notification notification(Look now) {
        NotificationManager notifications = getSystemService(NotificationManager.class);
        // Normal importance with no sound. Low importance would make it "silent", and phones can keep those off the lock screen.
        NotificationChannel quiet = new NotificationChannel(CHANNEL, "Workout timer", NotificationManager.IMPORTANCE_DEFAULT);
        quiet.setSound(null, null);
        quiet.enableVibration(false);
        notifications.createNotificationChannel(quiet);
        notifications.deleteNotificationChannel("rest-over"); // from an earlier test APK
        // Asks newer phones to keep it at the very top, and in Samsung's Now Bar. Older ones ignore it.
        Bundle top = new Bundle();
        top.putBoolean("android.requestPromotedOngoing", true);
        Intent open = getPackageManager().getLaunchIntentForPackage(getPackageName());
        Notification.Builder builder = new Notification.Builder(this, CHANNEL)
            .setVisibility(Notification.VISIBILITY_PUBLIC)
            .setSmallIcon(R.drawable.ic_rest)
            .setColor(0xfff0583a)
            .setContentTitle(now.title)
            .setContentText(now.text)
            .setShowWhen(false)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .addExtras(top)
            .setContentIntent(PendingIntent.getActivity(this, 0, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        if (Build.VERSION.SDK_INT >= 31) builder.setForegroundServiceBehavior(Notification.FOREGROUND_SERVICE_IMMEDIATE);
        if (Build.VERSION.SDK_INT >= 36) builder.setShortCriticalText(now.chip);
        if (!now.button.isEmpty()) {
            Intent tap = new Intent(this, WorkoutService.class).setAction(now.button);
            PendingIntent tapped = PendingIntent.getService(this, 0, tap, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            String label = now.button.equals("stop") ? "Stop" : "Start";
            builder.addAction(new Notification.Action.Builder(null, label, tapped).build());
        }
        return builder.build();
    }
}
