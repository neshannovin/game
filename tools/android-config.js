/* Runs after `npx cap add android`: locks the game to landscape, enables fullscreen
 * immersive mode and keeps the screen awake. Safe to run multiple times. */
'use strict';
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..', 'android', 'app', 'src', 'main');
const manifest = path.join(root, 'AndroidManifest.xml');
if (!fs.existsSync(manifest)) { console.error('android/ not found — run `npx cap add android` first'); process.exit(1); }
let m = fs.readFileSync(manifest, 'utf8');
if (!m.includes('screenOrientation')) m = m.replace(/<activity(\s)/, '<activity android:screenOrientation="sensorLandscape"$1');
if (!m.includes('android.permission.VIBRATE')) m = m.replace('</manifest>', '    <uses-permission android:name="android.permission.VIBRATE" />\n</manifest>');
fs.writeFileSync(manifest, m);

const javaDir = path.join(root, 'java', 'com', 'xopert', 'tidebreak');
fs.mkdirSync(javaDir, { recursive: true });
fs.writeFileSync(path.join(javaDir, 'MainActivity.java'), `package com.xopert.tidebreak;

import android.os.Bundle;
import android.view.View;
import android.view.WindowManager;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        immersive();
    }
    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) immersive();
    }
    private void immersive() {
        getWindow().getDecorView().setSystemUiVisibility(
            View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
            | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_STABLE);
    }
}
`);
console.log('Android project configured: landscape + immersive fullscreen + keep-awake + vibration');
