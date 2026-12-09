import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.mobiletavern.app',
  appName: '暗夜酒馆',
  webDir: 'dist',
  plugins: {
    // 启用原生 HTTP 栈，安卓端直连 Azure OpenAI / 任意 OpenAI 兼容接口无 CORS 跨域限制
    CapacitorHttp: {
      enabled: true,
    },
  },
  android: {
    backgroundColor: '#14110f',
    allowMixedContent: true,
  },
};

export default config;
