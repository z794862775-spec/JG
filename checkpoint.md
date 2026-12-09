# Checkpoint

## 当前状态
- **全部 4 个子任务已完成**，工程位于 `C:\Users\song_\.gemini\antigravity\scratch\mobile-tavern`：
  1. React + Vite + TypeScript + Capacitor 安卓原生工程（`android/`）与 GitHub Actions 云端打包工作流就绪。
  2. 暗夜羊皮纸手机聊天界面、预置 Azure AI Foundry API（`gpt-oss-120b` / `gpt-4.1-mini`）、类脑/酒馆 PNG & JSON 角色卡解析导入与 IndexedDB 持久化完成。
  3. 故事书（世界书）导入/编辑、文风预设导入/切换、正则替换插件管理全部完成。
  4. 已在手机竖屏（390×844）完成浏览器视觉验收，修复了 3 处排版与滚动条瑕疵，并通过 `npm run build` 与 `npx cap sync android` 同步。

## 已改/已建文件
- `package.json`, `tsconfig.json`, `vite.config.ts`, `capacitor.config.ts`, `index.html`
- `src/types.ts`, `src/vite-env.d.ts`, `src/main.tsx`, `src/App.tsx`, `src/index.css`
- `src/data/defaultData.ts`
- `src/utils/storage.ts`, `src/utils/cardParser.ts`, `src/utils/pluginParser.ts`, `src/utils/apiClient.ts`, `src/utils/promptBuilder.ts`
- `src/components/ChatView.tsx`, `src/components/CharactersView.tsx`, `src/components/PluginsView.tsx`, `src/components/SettingsView.tsx`
- `.github/workflows/build-apk.yml`
- `android/`

## 下一步（由用户自行操作或按需扩展）
- 在「API 设置」页粘贴 Azure AI Foundry Key 并点击「测试 API 连接」。
- 如需生成 `.apk`：将项目推送到 GitHub 仓库触发 Actions 云端自动构建，或用 Android Studio 打开 `android/` 目录构建。
