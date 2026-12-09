# Checkpoint

## 当前状态
- 已内置完整版 **`Ny-Gemini-1.4.5 档案馆&Sogon&Sigon`** 大预设（完整还原 88 条可勾选小预设，支持搜索/只看已开启/逐条勾选开闭/单条编辑）。
- 升级了 `parsePresetObject`（优先选取 `character_id=100001` 或条目最多的 `prompt_order`）与 `buildChatMessages`（动态按勾选条目组装提示词）。
- 顺手优化了推理模型输出：对 `gpt-oss` / `o` 系列默认传 `reasoning_effort: "low"`，并将 `Max Tokens` 上限扩至 `8192`。
- 已构建、同步安卓工程并推送至 GitHub 触发新版 APK 编译。

## 本次已改/已建文件
- `src/data/ny-gemini-1.4.5-full.json`
- `src/data/defaultData.ts`
- `src/types.ts`
- `src/utils/pluginParser.ts`
- `src/utils/promptBuilder.ts`
- `src/utils/apiClient.ts`
- `src/components/PluginsView.tsx`
- `src/components/SettingsView.tsx`
- `src/App.tsx`
- `checkpoint.md`

## 下一步
- 等待 GitHub Actions 编译完成下载最新 APK，或在本地 `http://localhost:5173/` 的「故事书 → 预设」中展开并自由勾选 88 条小预设体验。
