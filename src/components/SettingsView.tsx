import { useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  RotateCcw,
  Save,
  Trash2,
  Upload,
  Wifi,
} from 'lucide-react';
import type { ApiConfig, ApiProfile } from '../types';
import { AZURE_DEFAULT_BASE_URL, QUICK_MODELS, testApiConnection } from '../utils/apiClient';
import { createId } from '../utils/storage';

interface SettingsViewProps {
  config: ApiConfig;
  profiles: ApiProfile[];
  onChange: (next: ApiConfig) => void;
  onChangeProfiles: (next: ApiProfile[]) => void;
  onExportBackup: () => void;
  onImportBackup: (file: File) => Promise<void>;
}

export default function SettingsView({
  config,
  profiles,
  onChange,
  onChangeProfiles,
  onExportBackup,
  onImportBackup,
}: SettingsViewProps) {
  const [showKey, setShowKey] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; msg: string } | null>(null);
  const [backupNotice, setBackupNotice] = useState<{ ok: boolean; msg: string } | null>(null);
  const backupInputRef = useRef<HTMLInputElement>(null);

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const msg = await testApiConnection(config);
      setTestResult({ ok: true, msg });
    } catch (err) {
      setTestResult({
        ok: false,
        msg: err instanceof Error ? err.message : '连接测试失败',
      });
    } finally {
      setTesting(false);
    }
  };

  return (
    <>
      <header className="top-bar">
        <div className="top-bar-title">
          <h2>API 与人设设置</h2>
        </div>
      </header>

      <div className="scroll-body">
        {/* 多套 API 配置档一键切换 */}
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 10 }}>
            <strong style={{ color: '#ecc98e', fontSize: 14 }}>API 配置档（一键切换）</strong>
            <button
              className="mini-btn"
              onClick={() => {
                const name = window.prompt('给当前 API 配置起个名字：', config.model || '新配置档');
                if (!name?.trim()) return;
                const item: ApiProfile = {
                  id: createId('prof'),
                  name: name.trim(),
                  baseUrl: config.baseUrl,
                  apiKey: config.apiKey,
                  model: config.model,
                };
                onChangeProfiles([item, ...profiles]);
              }}
            >
              <Save size={12} /> 存为配置档
            </button>
          </div>
          {profiles.length === 0 ? (
            <div style={{ fontSize: 12, color: '#867663' }}>
              可把 Azure / DeepSeek / OpenRouter 等不同接口存成配置档，随时一键秒切。
            </div>
          ) : (
            <div className="chip-row">
              {profiles.map((p) => {
                const isCurrent = p.baseUrl === config.baseUrl && p.model === config.model;
                return (
                  <div
                    key={p.id}
                    className={`chip ${isCurrent ? 'active' : ''}`}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                  >
                    <span
                      onClick={() =>
                        onChange({
                          ...config,
                          baseUrl: p.baseUrl,
                          apiKey: p.apiKey,
                          model: p.model,
                        })
                      }
                    >
                      {p.name}
                    </span>
                    <Trash2
                      size={11}
                      style={{ opacity: 0.7 }}
                      onClick={() => onChangeProfiles(profiles.filter((x) => x.id !== p.id))}
                    />
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 12 }}>
            <strong style={{ color: '#ecc98e', fontSize: 14 }}>Azure / OpenAI 兼容接口</strong>
            <button
              className="mini-btn"
              onClick={() =>
                onChange({ ...config, baseUrl: AZURE_DEFAULT_BASE_URL, model: 'gpt-oss-120b' })
              }
            >
              <RotateCcw size={12} /> 恢复默认
            </button>
          </div>

          <div className="field">
            <label>Base URL（OpenAI v1 兼容端点）</label>
            <input
              className="input"
              value={config.baseUrl}
              onChange={(e) => onChange({ ...config, baseUrl: e.target.value })}
              placeholder="https://xxx.services.ai.azure.com/openai/v1"
            />
          </div>

          <div className="field">
            <label>
              <span>API Key（仅保存在本机，不上传）</span>
              <button className="mini-btn" onClick={() => setShowKey((v) => !v)}>
                {showKey ? <EyeOff size={13} /> : <Eye size={13} />} {showKey ? '隐藏' : '显示'}
              </button>
            </label>
            <input
              className="input"
              type={showKey ? 'text' : 'password'}
              value={config.apiKey}
              onChange={(e) => onChange({ ...config, apiKey: e.target.value })}
              placeholder="粘贴从 Azure AI Foundry 复制的 Key"
            />
          </div>

          <div className="field">
            <label>快捷切换已部署模型</label>
            <div className="chip-row" style={{ marginBottom: 8 }}>
              {QUICK_MODELS.map((m) => (
                <button
                  key={m.id}
                  className={`chip ${config.model === m.id ? 'active' : ''}`}
                  onClick={() => onChange({ ...config, model: m.id })}
                >
                  {m.label}
                </button>
              ))}
            </div>
            <input
              className="input"
              value={config.model}
              onChange={(e) => onChange({ ...config, model: e.target.value })}
              placeholder="或输入自定义 Deployment / Model ID"
            />
          </div>

          <button
            className="btn btn-primary"
            style={{ width: '100%' }}
            disabled={testing || !config.apiKey.trim()}
            onClick={handleTest}
          >
            <Wifi size={15} /> {testing ? '正在测试连接...' : '测试 API 连接'}
          </button>

          {testResult && (
            <div
              className={testResult.ok ? 'banner-success' : 'banner-error'}
              style={{ marginTop: 10, marginLeft: 0, marginRight: 0 }}
            >
              {testResult.ok && <CheckCircle2 size={14} style={{ verticalAlign: -2, marginRight: 6 }} />}
              {testResult.msg}
            </div>
          )}
        </div>

        <div className="card">
          <strong style={{ display: 'block', color: '#ecc98e', fontSize: 14, marginBottom: 12 }}>
            生成参数
          </strong>

          <div className="field">
            <label>
              <span>温度（Temperature · 越高越有文采/发散）</span>
              <span style={{ color: '#d6b278' }}>{config.temperature.toFixed(2)}</span>
            </label>
            <input
              type="range"
              min={0}
              max={2}
              step={0.05}
              style={{ width: '100%', accentColor: '#d6b278' }}
              value={config.temperature}
              onChange={(e) => onChange({ ...config, temperature: Number(e.target.value) })}
            />
          </div>

          <div className="field">
            <label>
              <span>Top-P（核采样）</span>
              <span style={{ color: '#d6b278' }}>{config.topP.toFixed(2)}</span>
            </label>
            <input
              type="range"
              min={0.1}
              max={1}
              step={0.05}
              style={{ width: '100%', accentColor: '#d6b278' }}
              value={config.topP}
              onChange={(e) => onChange({ ...config, topP: Number(e.target.value) })}
            />
          </div>

          <div className="field">
            <label>
              <span>频率惩罚（Frequency Penalty · 减少车轱辘话）</span>
              <span style={{ color: '#d6b278' }}>{(config.frequencyPenalty ?? 0).toFixed(2)}</span>
            </label>
            <input
              type="range"
              min={-1}
              max={2}
              step={0.05}
              style={{ width: '100%', accentColor: '#d6b278' }}
              value={config.frequencyPenalty ?? 0}
              onChange={(e) => onChange({ ...config, frequencyPenalty: Number(e.target.value) })}
            />
          </div>

          <div className="field">
            <label>
              <span>存在惩罚（Presence Penalty · 鼓励引入新话题）</span>
              <span style={{ color: '#d6b278' }}>{(config.presencePenalty ?? 0).toFixed(2)}</span>
            </label>
            <input
              type="range"
              min={-1}
              max={2}
              step={0.05}
              style={{ width: '100%', accentColor: '#d6b278' }}
              value={config.presencePenalty ?? 0}
              onChange={(e) => onChange({ ...config, presencePenalty: Number(e.target.value) })}
            />
          </div>

          <div className="field">
            <label>
              <span>最大输出长度（Max Tokens）</span>
              <span style={{ color: '#d6b278' }}>{config.maxTokens}</span>
            </label>
            <input
              type="range"
              min={200}
              max={8192}
              step={100}
              style={{ width: '100%', accentColor: '#d6b278' }}
              value={config.maxTokens}
              onChange={(e) => onChange({ ...config, maxTokens: Number(e.target.value) })}
            />
          </div>

          <div className="field" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontSize: 13, color: '#bba992' }}>开启流式输出（打字机效果）</span>
            <input
              type="checkbox"
              checked={config.stream}
              onChange={(e) => onChange({ ...config, stream: e.target.checked })}
              style={{ width: 18, height: 18, accentColor: '#d6b278' }}
            />
          </div>
        </div>

        <div className="card">
          <strong style={{ display: 'block', color: '#ecc98e', fontSize: 14, marginBottom: 12 }}>
            我的人设（替换 {'{{user}}'}）
          </strong>
          <div className="field">
            <label>玩家昵称</label>
            <input
              className="input"
              value={config.userName}
              onChange={(e) => onChange({ ...config, userName: e.target.value })}
              placeholder="例如：旅人"
            />
          </div>
          <div className="field">
            <label>玩家背景设定（可选）</label>
            <textarea
              className="textarea"
              value={config.userPersona}
              onChange={(e) => onChange({ ...config, userPersona: e.target.value })}
              placeholder="写下你的身份、外貌或性格，角色会在对话中记住这些信息..."
            />
          </div>
        </div>

        {/* 整库数据备份与恢复 */}
        <div className="card">
          <strong style={{ display: 'block', color: '#ecc98e', fontSize: 14, marginBottom: 8 }}>
            整库数据备份与迁移
          </strong>
          <p style={{ margin: '0 0 12px', fontSize: 12, color: '#867663', lineHeight: 1.55 }}>
            一键导出全部角色卡、聊天记录、世界书、预设、正则与小白X 记忆存档（出于安全默认不包含 API Key）。
          </p>
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn" style={{ flex: 1 }} onClick={onExportBackup}>
              <Download size={14} /> 导出整库备份
            </button>
            <input
              ref={backupInputRef}
              type="file"
              accept=".json,application/json"
              style={{ display: 'none' }}
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                try {
                  await onImportBackup(f);
                  setBackupNotice({ ok: true, msg: '整库备份已恢复成功！' });
                } catch (err) {
                  setBackupNotice({
                    ok: false,
                    msg: err instanceof Error ? err.message : '导入备份失败',
                  });
                }
                e.target.value = '';
              }}
            />
            <button
              className="btn btn-primary"
              style={{ flex: 1 }}
              onClick={() => backupInputRef.current?.click()}
            >
              <Upload size={14} /> 导入恢复备份
            </button>
          </div>
          {backupNotice && (
            <div
              className={backupNotice.ok ? 'banner-success' : 'banner-error'}
              style={{ marginTop: 10, marginLeft: 0, marginRight: 0 }}
            >
              {backupNotice.msg}
            </div>
          )}
        </div>
      </div>
    </>
  );
}
