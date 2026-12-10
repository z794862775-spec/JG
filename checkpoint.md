# Checkpoint

## 当前状态
- **酒馆完整化全部完成并推送至 GitHub 编译最新 APK**：
  - 完整版世界书引擎与细节面板（含主/次关键词 `{{user}}`/`{{char}}` 宏替换、4 种逻辑、蓝/绿灯、`@D` 深度插入、递归扫描、全文展开与导出 JSON）。
  - Prompt 实时透视弹窗（命中世界书 + 实际发送完整 Prompt + Token 估算）+ 续写/回溯。
  - 角色卡 V2/V3 多开场白（`alternate_greetings`）与完整细节、多套 API 配置档、高级采样参数、一键整库备份。

## 本次已改文件
- `src/utils/promptBuilder.ts`
- `checkpoint.md`

## 下一步
- 从 GitHub Actions 下载最新完整版 `app-debug.apk` 安装到手机，导入 `1.png` 角色卡开玩。
