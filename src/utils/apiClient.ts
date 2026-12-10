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
  maxTokens: 2400,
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

  const modelId = config.model.trim();
  const payload: Record<string, unknown> = {
    model: modelId,
    messages,
    temperature: config.temperature,
    top_p: config.topP,
    max_tokens: config.maxTokens,
    stream: enableStream,
  };
  if (config.frequencyPenalty) {
    payload.frequency_penalty = config.frequencyPenalty;
  }
  if (config.presencePenalty) {
    payload.presence_penalty = config.presencePenalty;
  }
  // 对 gpt-oss / o 系列推理模型默认采用 low 思考强度，避免思考耗尽 max_tokens 导致正文为空
  if (/gpt-oss|^o[134]-/i.test(modelId)) {
    payload.reasoning_effort = 'low';
  }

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

  const formatEmptyError = (finishReason: string, upstreamErr: string, rawHint: string) => {
    if (upstreamErr) return `上游模型报错：${upstreamErr}`;
    if (finishReason === 'content_filter') {
      return '触发了 Azure 内容过滤（finish_reason: content_filter）。建议切回「暗夜小说沉浸预设」或避免敏感/越狱词。';
    }
    if (finishReason === 'length') {
      return '模型思考耗尽了最大输出长度（finish_reason: length）。请在「API 设置」把 Max Tokens 调大到 2500 以上重试。';
    }
    return `响应结束但未收到文本（finish_reason: ${finishReason || 'unknown'}${rawHint ? ` · ${rawHint}` : ''}）。`;
  };

  // 非流式 JSON 响应
  if (!enableStream || !contentType.includes('text/event-stream') || !response.body) {
    const data = await response.json();
    if (data?.error?.message) {
      throw new Error(`上游模型报错：${data.error.message}`);
    }
    const choice = data?.choices?.[0];
    const msg = choice?.message;
    const reasoning: string = msg?.reasoning_content ?? msg?.reasoning ?? '';
    const mainContent: string = msg?.content ?? choice?.text ?? '';
    const combined =
      reasoning && mainContent
        ? `<think>${reasoning}</think>\n\n${mainContent}`
        : mainContent || (reasoning ? `<think>${reasoning}</think>` : '');

    if (!combined.trim()) {
      throw new Error(formatEmptyError(String(choice?.finish_reason || ''), '', ''));
    }
    onDelta(combined, combined);
    return combined;
  }

  // SSE 流式读取（同时兼容 content 与 reasoning_content / reasoning）
  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';
  let reasoningText = '';
  let contentText = '';
  let finishReason = '';
  let upstreamErr = '';
  let lastDataPreview = '';

  const buildCombined = () => {
    if (reasoningText && contentText) {
      return `<think>${reasoningText}</think>\n\n${contentText}`;
    }
    if (contentText) return contentText;
    if (reasoningText) return `<think>${reasoningText}</think>`;
    return '';
  };

  const processLine = (rawLine: string) => {
    const line = rawLine.trim();
    if (!line || !line.startsWith('data:')) return;
    const dataStr = line.slice(5).trim();
    if (!dataStr || dataStr === '[DONE]') return;
    lastDataPreview = dataStr.slice(0, 120);

    try {
      const parsed = JSON.parse(dataStr);
      if (parsed?.error?.message) {
        upstreamErr = String(parsed.error.message);
        return;
      }
      const choice = parsed?.choices?.[0];
      if (!choice) return;
      if (choice.finish_reason) {
        finishReason = String(choice.finish_reason);
      }

      const deltaObj = choice.delta || choice.message || {};
      const rChunk: string =
        typeof deltaObj.reasoning_content === 'string'
          ? deltaObj.reasoning_content
          : typeof deltaObj.reasoning === 'string'
            ? deltaObj.reasoning
            : '';
      const cChunk: string =
        typeof deltaObj.content === 'string'
          ? deltaObj.content
          : typeof choice.text === 'string'
            ? choice.text
            : '';

      if (rChunk || cChunk) {
        reasoningText += rChunk;
        contentText += cChunk;
        const combined = buildCombined();
        onDelta(cChunk || rChunk, combined);
      }
    } catch {
      // 忽略不完整的半截 JSON 行
    }
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() ?? '';
    for (const rawLine of lines) {
      processLine(rawLine);
    }
  }

  // 处理末尾可能残留的无换行最后一行
  if (buffer.trim()) {
    processLine(buffer);
  }

  const finalText = buildCombined();
  if (!finalText.trim()) {
    throw new Error(formatEmptyError(finishReason, upstreamErr, lastDataPreview));
  }
  return finalText;
}

export async function testApiConnection(config: ApiConfig): Promise<string> {
  if (!config.apiKey.trim()) {
    throw new Error('请先输入 API Key');
  }
  const targetUrl = buildCompletionsUrl(config.baseUrl);
  const req = resolveFetchRequest(targetUrl, config.apiKey.trim(), {
    model: config.model.trim(),
    messages: [{ role: 'user', content: 'Hi, reply with OK only.' }],
    max_tokens: 64,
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
  const msg = json?.choices?.[0]?.message;
  const reply = msg?.content || msg?.reasoning_content || 'OK';
  return `连接成功！模型返回：${String(reply).trim().slice(0, 60)}`;
}
