import { useState } from 'react';
import { CheckCircle2, Eye, EyeOff, RotateCcw, Wifi } from 'lucide-react';
import type { ApiConfig } from '../types';
import { AZURE_DEFAULT_BASE_URL, QUICK_MODELS, testApiConnection } from '../utils/apiClient';

interface SettingsViewProps {
  config: ApiConfig;
  onChange: (next: ApiConfig) => void;
}

export default function SettingsView({ config, onChange }: SettingsViewProps) {
  const [showKey, setShowKey] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; msg: string } | null>(null);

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
              max={1.5}
              step={0.05}
              style={{ width: '100%', accentColor: '#d6b278' }}
              value={config.temperature}
              onChange={(e) => onChange({ ...config, temperature: Number(e.target.value) })}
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
              max={4096}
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
      </div>
    </>
  );
}
