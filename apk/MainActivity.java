package io.github.hmza101.heavyduty;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

/** Capacitor's own start-up file, plus one line that adds RestTimer. prepare.sh copies it into the Android project. */
public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(RestTimer.class);
        super.onCreate(savedInstanceState);
    }
}
