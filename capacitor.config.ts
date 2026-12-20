import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.bestsms.app",
  appName: "BestSMS",
  webDir: "out",
  backgroundColor: "#f5f8fa",
  android: {
    allowMixedContent: false,
  },
};

export default config;
