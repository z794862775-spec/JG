import { Capacitor } from '@capacitor/core';
import type { ApiConfig } from '../types';

export interface OpenAIMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export const AZURE_DEFAULT_BASE_URL =
  'https://zheng-ruiqi-01-1760-resource.services.ai.azure.com/openai/v1';

export const QUICK_MODELS = [
  { id: 'gpt-oss-120b', label: 'gpt-oss-120b（酒馆主力 · 5M TPM）' },
  { id: 'gpt-4.1-mini', label: 'gpt-4.1-mini（稳设定/状态栏 · 200K TPM）' },
];

export const DEFAULT_API_CONFIG: ApiConfig = {
  baseUrl: AZURE_DEFAULT_BASE_URL,
  apiKey: '',
  model: 'gpt-oss-120b',
  temperature: 0.85,
  topP: 0.95,
  maxTokens: 1200,
  stream: true,
  userName: '旅人',
  userPersona: '',
};

function buildCompletionsUrl(baseUrl: string): string {
  const clean = baseUrl.trim().replace(/\/+$/, '');
  if (clean.endsWith('/chat/completions')) return clean;
  return `${clean}/chat/completions`;
}

// 决定请求目标：开发模式走 Vite /__proxy__ 避免 CORS；安卓原生 CapacitorHttp 自动绕过 CORS
function resolveFetchRequest(targetUrl: string, apiKey: string, body: unknown) {
  const isNative = Capacitor.isNativePlatform();
  const useDevProxy = !isNative && import.meta.env.DEV;

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${apiKey}`,
    'api-key': apiKey,
  };

  if (useDevProxy) {
    headers['x-target-url'] = targetUrl;
    return {
      url: '/__proxy__',
      headers,
      body: JSON.stringify(body),
    };
  }

  return {
    url: targetUrl,
    headers,
    body: JSON.stringify(body),
  };
}

export async function streamChatCompletion(params: {
  config: ApiConfig;
  messages: OpenAIMessage[];
  signal?: AbortSignal;
  onDelta: (chunkText: string, fullText: string) => void;
}): Promise<string> {
  const { config, messages, signal, onDelta } = params;
  if (!config.apiKey.trim()) {
    throw new Error('请先在底部「API 设置」页填入你的 Azure Foundry API Key。');
  }

  const targetUrl = buildCompletionsUrl(config.baseUrl);
  // 安卓原生 CapacitorHttp 拦截 fetch 时以整包返回更稳定，因此原生平台默认关闭 SSE 流式以防截断
  const enableStream = config.stream && !Capacitor.isNativePlatform();

  const payload = {
    model: config.model.trim(),
    messages,
    temperature: config.temperature,
    top_p: config.topP,
    max_tokens: config.maxTokens,
    stream: enableStream,
  };

  const req = resolveFetchRequest(targetUrl, config.apiKey.trim(), payload);

  const response = await fetch(req.url, {
    method: 'POST',
    headers: req.headers,
    body: req.body,
    signal,
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new Error(`API 请求失败 (${response.status})：${errText.slice(0, 300) || response.statusText}`);
  }

  const contentType = response.headers.get('content-type') || '';

  // 非流式 JSON 响应
  if (!enableStream || !contentType.includes('text/event-stream') || !response.body) {
    const data = await response.json();
    const content: string =
      data?.choices?.[0]?.message?.content ??
      data?.choices?.[0]?.text ??
      '';
    if (!content) {
      throw new Error('模型返回为空（可能触发了 Azure 内容过滤，请尝试调整提示词或重试）。');
    }
    onDelta(content, content);
    return content;
  }

  // SSE 流式读取
  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';
  let fullText = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line || !line.startsWith('data:')) continue;
      const dataStr = line.slice(5).trim();
      if (dataStr === '[DONE]') continue;

      try {
        const parsed = JSON.parse(dataStr);
        const delta = parsed?.choices?.[0]?.delta?.content;
        if (typeof delta === 'string' && delta.length > 0) {
          fullText += delta;
          onDelta(delta, fullText);
        }
      } catch {
        // 忽略不完整的半截 JSON 行
      }
    }
  }

  if (!fullText) {
    throw new Error('流式响应结束但未收到文本（可能触发了内容过滤）。');
  }
  return fullText;
}

export async function testApiConnection(config: ApiConfig): Promise<string> {
  if (!config.apiKey.trim()) {
    throw new Error('请先输入 API Key');
  }
  const targetUrl = buildCompletionsUrl(config.baseUrl);
  const req = resolveFetchRequest(targetUrl, config.apiKey.trim(), {
    model: config.model.trim(),
    messages: [{ role: 'user', content: 'Hi, reply with OK only.' }],
    max_tokens: 16,
    stream: false,
  });

  const res = await fetch(req.url, {
    method: 'POST',
    headers: req.headers,
    body: req.body,
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`连接失败 (${res.status})：${errText.slice(0, 220)}`);
  }

  const json = await res.json();
  const reply = json?.choices?.[0]?.message?.content || 'OK';
  return `连接成功！模型返回：${String(reply).trim()}`;
}
