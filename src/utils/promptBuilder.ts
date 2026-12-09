import type {
  ApiConfig,
  CharacterCard,
  ChatMessage,
  LittleWhiteBoxConfig,
  MemoryItem,
  PresetConfig,
  RegexRule,
  RoleplayState,
  WorldBook,
} from '../types';
import type { OpenAIMessage } from './apiClient';
import { stripLwbStateTags } from './littleWhiteBox';

// 替换酒馆标准宏变量 {{char}} 和 {{user}}
export function replaceMacros(text: string, charName: string, userName: string): string {
  return text
    .replace(/\{\{char\}\}/gi, charName)
    .replace(/\{\{user\}\}/gi, userName || '旅人');
}

// 获取当前激活的对话文本
export function getActiveMessageText(msg: ChatMessage): string {
  return msg.swipes[msg.activeSwipe] ?? msg.swipes[0] ?? '';
}

// 匹配已启用的世界书条目
export function collectTriggeredWorldEntries(
  worldBooks: WorldBook[],
  messages: ChatMessage[]
): { beforeChar: string[]; afterChar: string[] } {
  const beforeList: { order: number; content: string }[] = [];
  const afterList: { order: number; content: string }[] = [];

  for (const book of worldBooks) {
    if (!book.enabled) continue;
    const scanDepth = Math.max(1, book.scanDepth || 4);
    const recentText = messages
      .slice(-scanDepth)
      .map((m) => getActiveMessageText(m))
      .join('\n')
      .toLowerCase();

    for (const entry of book.entries) {
      if (!entry.enabled || !entry.content.trim()) continue;
      const triggered =
        entry.constant ||
        entry.keys.some((k) => k.trim() && recentText.includes(k.trim().toLowerCase()));
      if (!triggered) continue;

      const item = { order: entry.order, content: entry.content.trim() };
      if (entry.position === 'before_char') {
        beforeList.push(item);
      } else {
        afterList.push(item);
      }
    }
  }

  beforeList.sort((a, b) => a.order - b.order);
  afterList.sort((a, b) => a.order - b.order);

  return {
    beforeChar: beforeList.map((i) => i.content),
    afterChar: afterList.map((i) => i.content),
  };
}

export function applyRegexRules(
  text: string,
  rules: RegexRule[],
  scope: 'display' | 'prompt'
): string {
  let result = text;
  for (const rule of rules) {
    if (!rule.enabled || rule.scope !== scope || !rule.pattern) continue;
    try {
      const reg = new RegExp(rule.pattern, rule.flags || 'g');
      result = result.replace(reg, rule.replacement);
    } catch {
      // 忽略无效正则，避免界面崩溃
    }
  }
  return result;
}

export function buildChatMessages(params: {
  character: CharacterCard;
  apiConfig: ApiConfig;
  messages: ChatMessage[];
  worldBooks?: WorldBook[];
  activePreset?: PresetConfig;
  regexRules?: RegexRule[];
  lwbConfig?: LittleWhiteBoxConfig;
  memories?: MemoryItem[];
  roleplayState?: RoleplayState;
}): OpenAIMessage[] {
  const {
    character,
    apiConfig,
    messages,
    worldBooks = [],
    activePreset,
    regexRules = [],
    lwbConfig,
    memories = [],
    roleplayState,
  } = params;

  const charName = character.name;
  const userName = apiConfig.userName || '旅人';
  const macro = (t: string) => replaceMacros(t, charName, userName);

  const triggered = collectTriggeredWorldEntries(worldBooks, messages);
  const systemParts: string[] = [];

  const hasPresetEntries = Boolean(activePreset?.entries && activePreset.entries.length > 0);
  const enabledBeforeEntries = hasPresetEntries
    ? activePreset!.entries!.filter(
        (e) => e.enabled && e.position === 'before_history' && e.content.trim()
      )
    : [];
  const enabledAfterEntries = hasPresetEntries
    ? activePreset!.entries!.filter(
        (e) => e.enabled && e.position === 'after_history' && e.content.trim()
      )
    : [];

  if (hasPresetEntries) {
    if (enabledBeforeEntries.length > 0) {
      systemParts.push(enabledBeforeEntries.map((e) => macro(e.content.trim())).join('\n\n'));
    }
  } else if (activePreset?.systemPrompt?.trim()) {
    systemParts.push(macro(activePreset.systemPrompt.trim()));
  } else {
    systemParts.push(
      macro(
        `你现在扮演角色「{{char}}」，与「{{user}}」进行沉浸式文字角色扮演。请始终保持角色人设、细腻的动作与神态描写，不要跳出角色，不要替 {{user}} 做决定或说台词。`
      )
    );
  }

  if (character.system_prompt.trim()) {
    systemParts.push(macro(character.system_prompt.trim()));
  }

  if (triggered.beforeChar.length > 0) {
    systemParts.push(`[世界设定]\n${triggered.beforeChar.map(macro).join('\n\n')}`);
  }

  const charCardBlock: string[] = [`角色名：${charName}`];
  if (character.description.trim()) {
    charCardBlock.push(`角色设定：\n${macro(character.description.trim())}`);
  }
  if (character.personality.trim()) {
    charCardBlock.push(`性格特点：${macro(character.personality.trim())}`);
  }
  if (character.scenario.trim()) {
    charCardBlock.push(`当前场景：\n${macro(character.scenario.trim())}`);
  }
  if (character.mes_example.trim()) {
    charCardBlock.push(`对话示例：\n${macro(character.mes_example.trim())}`);
  }
  systemParts.push(charCardBlock.join('\n\n'));

  if (triggered.afterChar.length > 0) {
    systemParts.push(`[补充背景]\n${triggered.afterChar.map(macro).join('\n\n')}`);
  }

  if (apiConfig.userPersona.trim()) {
    systemParts.push(`[关于 ${userName}]\n${macro(apiConfig.userPersona.trim())}`);
  }

  // 注入小白X 长期记忆总结
  if (lwbConfig?.enabled && memories.length > 0) {
    const memoText = memories
      .slice(-6)
      .map((m, idx) => `${idx + 1}. ${m.summary}`)
      .join('\n');
    systemParts.push(`[长期剧情记忆总结]\n${memoText}`);
  }

  // 注入小白X 当前角色状态、地点、背包与任务
  if (lwbConfig?.enabled && roleplayState) {
    const statsLine = Object.entries(roleplayState.stats)
      .map(([k, v]) => `${k}: ${v}`)
      .join(' | ');
    const questsLine = roleplayState.quests
      .map((q) => `- [${q.status === 'done' ? '已完成' : '进行中'}] ${q.title}${q.note ? `（${q.note}）` : ''}`)
      .join('\n');
    systemParts.push(
      [
        `[当前 RPG 状态栏]`,
        `地点：${roleplayState.location}`,
        `钱包：${roleplayState.currencyAmount} ${roleplayState.currencyName}`,
        statsLine ? `属性：${statsLine}` : '',
        roleplayState.inventory.length > 0 ? `背包：${roleplayState.inventory.join('、')}` : '',
        questsLine ? `任务：\n${questsLine}` : '',
      ]
        .filter(Boolean)
        .join('\n')
    );
  }

  const result: OpenAIMessage[] = [
    { role: 'system', content: systemParts.join('\n\n---\n\n') },
  ];

  // 取最近 30 条历史对话，避免超出 token 预算
  const history = messages.slice(-30);
  for (const m of history) {
    const raw = stripLwbStateTags(getActiveMessageText(m));
    const processed = applyRegexRules(macro(raw), regexRules, 'prompt');
    if (processed.trim()) {
      result.push({ role: m.role, content: processed });
    }
  }

  const postParts: string[] = [];
  if (hasPresetEntries) {
    for (const e of enabledAfterEntries) {
      result.push({ role: e.role, content: macro(e.content.trim()) });
    }
  } else if (activePreset?.postHistoryInstructions?.trim()) {
    postParts.push(macro(activePreset.postHistoryInstructions.trim()));
  }
  if (lwbConfig?.enabled && lwbConfig.injectStateProtocol) {
    postParts.push(
      `【状态同步协议】如本轮剧情引起地点、好感度/心情、金钱、背包、任务或手机私信变化，请在正文结束后另起一行附带一个合法 JSON 标签（不要用代码块包裹），格式如下：\n<lwb_state>{"location":"地点","currencyAmount":50,"stats":{"好感度":26,"心情":"愉悦"},"newOsMessage":{"sender":"发送人","content":"可选新私信"}}</lwb_state>\n只填写发生变化的字段即可；若无变化可省略该标签。`
    );
  }

  if (postParts.length > 0) {
    result.push({
      role: 'system',
      content: postParts.join('\n\n'),
    });
  }

  return result;
}
