package io.github.hmza101.heavyduty;

import android.Manifest;
import android.content.Context;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

/**
 * Connects tempo.js to WorkoutService. tempo.js does all the counting; it calls show() when the notification has to
 * change and end() when it has to go. Back to tempo.js come "pulse", ten times a second while counting, and "button",
 * when Stop or Start is tapped on the notification. prepare.sh copies this file into the Android project.
 */
@CapacitorPlugin(
    name = "RestTimer",
    permissions = @Permission(alias = RestTimer.ALLOWED, strings = { Manifest.permission.POST_NOTIFICATIONS })
)
public class RestTimer extends Plugin {

    static final String ALLOWED = "notifications";
    private static RestTimer current;
    private final Handler main = new Handler(Looper.getMainLooper());

    @Override
    public void load() {
        current = this;
    }

    /** title, text, chip (the few letters at the top of the screen), button ("stop", "start" or none), busy (counting now). */
    @PluginMethod
    public void show(PluginCall call) {
        WorkoutService.Look look = new WorkoutService.Look(
            call.getString("title", ""),
            call.getString("text", ""),
            call.getString("chip", ""),
            call.getString("button", ""),
            call.getBoolean("busy", false)
        );
        Context context = getContext();
        main.post(() -> WorkoutService.show(context, look));
        // PROMPT means Android has never asked. After a "no" it is something else, so this asks only once.
        boolean ask = Build.VERSION.SDK_INT >= 33 && getPermissionState(ALLOWED) == PermissionState.PROMPT;
        if (ask) requestPermissionForAlias(ALLOWED, call, "asked");
        else call.resolve();
    }

    @PermissionCallback
    private void asked(PluginCall call) {
        main.post(WorkoutService::redraw); // it could not be shown before the yes
        call.resolve();
    }

    @PluginMethod
    public void end(PluginCall call) {
        main.post(WorkoutService::end);
        call.resolve();
    }

    @Override
    protected void handleOnDestroy() {
        WorkoutService.end();
        if (current == this) current = null;
    }

    static void pulse() {
        if (current != null) current.notifyListeners("pulse", new JSObject());
    }

    static void button(String name) {
        if (current != null) current.notifyListeners("button", new JSObject().put("name", name));
    }
}
