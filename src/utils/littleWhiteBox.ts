import type {
  ApiConfig,
  CharacterCard,
  ChatMessage,
  LittleWhiteBoxConfig,
  LittleWhiteBoxData,
  MemoryItem,
  RoleplayState,
} from '../types';
import { streamChatCompletion } from './apiClient';
import { createId } from './storage';

export const DEFAULT_LWB_CONFIG: LittleWhiteBoxConfig = {
  enabled: true,
  utilityModel: 'gpt-4.1-mini',
  autoSummarizeEvery: 10,
  injectStateProtocol: true,
  ttsEnabled: true,
  ttsRate: 1.0,
};

export const DEFAULT_ROLEPLAY_STATE: RoleplayState = {
  location: '琥珀灯酒馆 · 吧台前',
  currencyName: '银币',
  currencyAmount: 50,
  stats: {
    好感度: 25,
    心情: '慵懒好奇',
    信任度: 20,
  },
  inventory: ['旧铜钥匙', '微温的肉桂朗姆酒'],
  quests: [
    {
      id: 'q_default_1',
      title: '打听雾港码头的深夜传闻',
      status: 'active',
      note: '向老板娘莉莉丝套取线索',
    },
  ],
  osMessages: [
    {
      id: 'os_default_1',
      sender: '酒馆公告板',
      content: '今晚海雾较重，所有进港船只延迟至明早靠岸。',
      timeLabel: '23:15',
    },
  ],
};

export const EMPTY_LWB_DATA: LittleWhiteBoxData = {
  memoriesByChar: {},
  stateByChar: {},
  savesByChar: {},
};

export function getCharState(data: LittleWhiteBoxData, charId: string): RoleplayState {
  return data.stateByChar[charId] || DEFAULT_ROLEPLAY_STATE;
}

export function getCharMemories(data: LittleWhiteBoxData, charId: string): MemoryItem[] {
  return data.memoriesByChar[charId] || [];
}

// 从 AI 回复中提取 <lwb_state>{...}</lwb_state> 并合并进当前状态
export function extractAndMergeState(
  rawReply: string,
  current: RoleplayState
): { cleanText: string; nextState: RoleplayState; updated: boolean } {
  const regex = /<lwb_state>([\s\S]*?)<\/lwb_state>/i;
  const match = rawReply.match(regex);
  if (!match) {
    return { cleanText: rawReply, nextState: current, updated: false };
  }

  const cleanText = rawReply.replace(/<lwb_state>[\s\S]*?<\/lwb_state>/gi, '').trim();

  try {
    const jsonStr = match[1].trim().replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
    const patch = JSON.parse(jsonStr) as Record<string, unknown>;
    const next: RoleplayState = {
      ...current,
      stats: { ...current.stats },
      inventory: [...current.inventory],
      quests: [...current.quests],
      osMessages: [...current.osMessages],
    };

    if (typeof patch.location === 'string' && patch.location.trim()) {
      next.location = patch.location.trim();
    }
    if (typeof patch.currencyAmount === 'number' && Number.isFinite(patch.currencyAmount)) {
      next.currencyAmount = patch.currencyAmount;
    }
    if (patch.stats && typeof patch.stats === 'object') {
      for (const [k, v] of Object.entries(patch.stats as Record<string, unknown>)) {
        if (typeof v === 'string' || typeof v === 'number') {
          next.stats[k] = v;
        }
      }
    }
    if (Array.isArray(patch.inventory)) {
      next.inventory = patch.inventory.map(String).filter(Boolean).slice(0, 30);
    }
    if (Array.isArray(patch.quests)) {
      next.quests = (patch.quests as Record<string, unknown>[])
        .filter((q) => q && typeof q.title === 'string')
        .map((q) => ({
          id: createId('q'),
          title: String(q.title),
          status: q.status === 'done' ? 'done' : 'active',
          note: typeof q.note === 'string' ? q.note : undefined,
        }));
    }
    if (patch.newOsMessage && typeof patch.newOsMessage === 'object') {
      const m = patch.newOsMessage as Record<string, unknown>;
      if (typeof m.content === 'string' && m.content.trim()) {
        next.osMessages = [
          {
            id: createId('os'),
            sender: String(m.sender || '未知联系人'),
            content: m.content.trim(),
            timeLabel: new Date().toLocaleTimeString('zh-CN', {
              hour: '2-digit',
              minute: '2-digit',
            }),
          },
          ...next.osMessages,
        ].slice(0, 30);
      }
    }

    return { cleanText, nextState: next, updated: true };
  } catch {
    return { cleanText, nextState: current, updated: false };
  }
}

// 渲染时隐藏未闭合或已闭合的 <lwb_state> 标签，避免流式输出时正文闪出 JSON
export function stripLwbStateTags(text: string): string {
  return text
    .replace(/<lwb_state>[\s\S]*?<\/lwb_state>/gi, '')
    .replace(/<lwb_state>[\s\S]*$/gi, '')
    .trim();
}

// 使用独立后勤模型（默认 gpt-4.1-mini）对近期剧情进行智能压缩总结
export async function generatePlotSummary(params: {
  apiConfig: ApiConfig;
  lwbConfig: LittleWhiteBoxConfig;
  character: CharacterCard;
  messages: ChatMessage[];
  existingMemories: MemoryItem[];
}): Promise<MemoryItem> {
  const { apiConfig, lwbConfig, character, messages, existingMemories } = params;
  const recent = messages.slice(-16);
  const transcript = recent
    .map((m) => {
      const text = stripLwbStateTags(m.swipes[m.activeSwipe] ?? m.swipes[0] ?? '');
      const speaker = m.role === 'user' ? apiConfig.userName || '旅人' : character.name;
      return `${speaker}：${text}`;
    })
    .join('\n\n');

  const prevMemo = existingMemories
    .slice(-3)
    .map((m, i) => `前情记忆 ${i + 1}：${m.summary}`)
    .join('\n');

  const utilityConfig: ApiConfig = {
    ...apiConfig,
    model: lwbConfig.utilityModel.trim() || apiConfig.model,
    temperature: 0.3,
    maxTokens: 450,
    stream: false,
  };

  let summaryText = '';
  await streamChatCompletion({
    config: utilityConfig,
    messages: [
      {
        role: 'system',
        content:
          '你是角色扮演剧情记录官。请将以下对话精准浓缩为 120~220 字的中文剧情摘要，重点保留：关键事件、地点变化、承诺与伏笔、人物关系变化、重要物品。不要输出多余开场白。',
      },
      {
        role: 'user',
        content: `${prevMemo ? `${prevMemo}\n\n---\n\n` : ''}最新对话记录：\n${transcript}`,
      },
    ],
    onDelta: (_c, full) => {
      summaryText = full.trim();
    },
  });

  return {
    id: createId('mem'),
    summary: summaryText || '（本次总结为空）',
    createdAt: Date.now(),
    messageCount: messages.length,
  };
}

// 浏览器 / 安卓 WebView 原生 TTS 朗读
export function speakText(rawText: string, rate = 1.0): boolean {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return false;
  }
  window.speechSynthesis.cancel();
  const clean = stripLwbStateTags(rawText)
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/<[^>]+>/g, '')
    .replace(/[*_`#>~]/g, '')
    .trim();
  if (!clean) return false;

  const utter = new SpeechSynthesisUtterance(clean);
  utter.lang = 'zh-CN';
  utter.rate = Math.max(0.6, Math.min(1.8, rate));
  window.speechSynthesis.speak(utter);
  return true;
}

export function stopSpeaking(): void {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}
