# Checkpoint

## 当前状态
- 已修复 `src/utils/apiClient.ts` 流式/非流式解析：完整兼容推理模型的 `reasoning_content` / `reasoning` 字段（自动包 `<think>` 折叠显示），处理 SSE 末尾缓冲区，并在空响应时精确显示 `finish_reason`（如 `content_filter` / `length`）与上游报错详情；默认 `maxTokens` 提升至 `2400`。
- 已构建、同步安卓工程并推送至 GitHub 触发新版 APK 编译。

## 本次已改文件
- `src/utils/apiClient.ts`
- `checkpoint.md`

## 下一步
- 在本地浏览器刷新 `http://localhost:5173/` 或下载新版 APK 测试 `gpt-oss-120b` / `gpt-4.1-mini` 回复效果。
