package com.bestsms.app;

import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(RealSmsPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
