import type {
  ApiConfig,
  CharacterCard,
  ChatMessage,
  LittleWhiteBoxConfig,
  MemoryItem,
  PresetConfig,
  RegexRule,
  RoleplayState,
  TriggeredWorldEntry,
  WorldBook,
  WorldBookEntry,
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

// 估算文本 Token 数（中文约 1.5 token/字，英文约 0.28 token/字符）
export function estimateTokens(text: string): number {
  if (!text) return 0;
  let cjk = 0;
  let other = 0;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code >= 0x4e00 && code <= 0x9fff) cjk++;
    else other++;
  }
  return Math.ceil(cjk * 1.5 + other * 0.28);
}

function matchKey(text: string, key: string, caseSensitive: boolean): boolean {
  const k = key.trim();
  if (!k) return false;
  if (caseSensitive) return text.includes(k);
  return text.toLowerCase().includes(k.toLowerCase());
}

function evaluateEntryMatch(
  entry: WorldBookEntry,
  haystack: string,
  charName: string,
  userName: string
): { matched: boolean; matchedKeys: string[] } {
  if (entry.constant) {
    return { matched: true, matchedKeys: ['常驻(蓝灯)'] };
  }
  const cs = Boolean(entry.caseSensitive);
  const expand = (k: string) => replaceMacros(k, charName, userName);
  const primaryMatched = entry.keys
    .map(expand)
    .filter((k) => matchKey(haystack, k, cs));
  if (primaryMatched.length === 0) {
    return { matched: false, matchedKeys: [] };
  }

  const secondary = (entry.secondaryKeys || []).map(expand).filter((k) => k.trim());
  if (secondary.length === 0) {
    return { matched: true, matchedKeys: primaryMatched };
  }

  const secHits = secondary.filter((k) => matchKey(haystack, k, cs));
  const logic = entry.selectiveLogic || 'and_any';
  let secOk = true;
  if (logic === 'and_any') secOk = secHits.length > 0;
  else if (logic === 'and_all') secOk = secHits.length === secondary.length;
  else if (logic === 'not_any') secOk = secHits.length === 0;
  else if (logic === 'not_all') secOk = secHits.length < secondary.length;

  return {
    matched: secOk,
    matchedKeys: secOk ? [...primaryMatched, ...secHits] : [],
  };
}

// 匹配已启用的世界书条目（支持主次关键词宏替换与逻辑、概率、递归扫描、@D 深度插入与角色绑定）
export function collectTriggeredWorldEntries(
  worldBooks: WorldBook[],
  messages: ChatMessage[],
  characterId?: string,
  ignoreProbability = false,
  charName = '',
  userName = '旅人'
): {
  beforeChar: string[];
  afterChar: string[];
  atDepth: { depth: number; order: number; role: 'system' | 'user' | 'assistant'; content: string }[];
  triggeredDetails: TriggeredWorldEntry[];
} {
  const triggeredDetails: TriggeredWorldEntry[] = [];
  const triggeredIds = new Set<string>();

  for (const book of worldBooks) {
    if (!book.enabled) continue;
    if (book.boundCharacterId && characterId && book.boundCharacterId !== characterId) continue;

    const scanDepth = Math.max(1, book.scanDepth || 4);
    const baseText = messages
      .slice(-scanDepth)
      .map((m) => replaceMacros(stripLwbStateTags(getActiveMessageText(m)), charName, userName))
      .join('\n');

    // 第一轮扫描对话文本
    let recursionBuffer = '';
    for (const entry of book.entries) {
      if (!entry.enabled || !entry.content.trim()) continue;
      const { matched, matchedKeys } = evaluateEntryMatch(entry, baseText, charName, userName);
      if (!matched) continue;
      const prob = entry.probability ?? 100;
      if (!ignoreProbability && prob < 100 && Math.random() * 100 > prob) continue;

      triggeredIds.add(entry.id);
      triggeredDetails.push({
        bookId: book.id,
        bookName: book.name,
        entry,
        matchedKeys,
        viaRecursion: false,
      });
      if (!entry.excludeRecursion) {
        recursionBuffer += `\n${replaceMacros(entry.content, charName, userName)}`;
      }
    }

    // 递归扫描（最多 2 轮，让命中的世界书条目可继续触发其他关联条目）
    if (book.recursiveScanning && recursionBuffer.trim()) {
      for (let step = 0; step < 2; step++) {
        let added = '';
        for (const entry of book.entries) {
          if (!entry.enabled || !entry.content.trim() || triggeredIds.has(entry.id)) continue;
          if (entry.excludeRecursion) continue;
          const { matched, matchedKeys } = evaluateEntryMatch(
            entry,
            recursionBuffer,
            charName,
            userName
          );
          if (!matched) continue;
          const prob = entry.probability ?? 100;
          if (!ignoreProbability && prob < 100 && Math.random() * 100 > prob) continue;

          triggeredIds.add(entry.id);
          triggeredDetails.push({
            bookId: book.id,
            bookName: book.name,
            entry,
            matchedKeys,
            viaRecursion: true,
          });
          added += `\n${entry.content}`;
        }
        if (!added) break;
        recursionBuffer += added;
      }
    }
  }

  const beforeList = triggeredDetails
    .filter((d) => d.entry.position === 'before_char')
    .sort((a, b) => a.entry.order - b.entry.order);
  const afterList = triggeredDetails
    .filter((d) => d.entry.position === 'after_char')
    .sort((a, b) => a.entry.order - b.entry.order);
  const depthList = triggeredDetails
    .filter((d) => d.entry.position === 'at_depth')
    .sort((a, b) => a.entry.order - b.entry.order)
    .map((d) => ({
      depth: d.entry.depth ?? 4,
      order: d.entry.order,
      role: d.entry.role || 'system',
      content: d.entry.content.trim(),
    }));

  return {
    beforeChar: beforeList.map((d) => d.entry.content.trim()),
    afterChar: afterList.map((d) => d.entry.content.trim()),
    atDepth: depthList,
    triggeredDetails,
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

  const triggered = collectTriggeredWorldEntries(
    worldBooks,
    messages,
    character.id,
    false,
    charName,
    userName
  );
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

  // 取最近 30 条历史对话，并按 @D 深度插入世界书条目
  const history = messages.slice(-30);
  const historyMsgs: OpenAIMessage[] = [];
  for (const m of history) {
    const raw = stripLwbStateTags(getActiveMessageText(m));
    const processed = applyRegexRules(macro(raw), regexRules, 'prompt');
    if (processed.trim()) {
      historyMsgs.push({ role: m.role, content: processed });
    }
  }

  // 按 depth 从后往前插入 @D 世界书条目
  for (const dItem of triggered.atDepth) {
    const insertIdx = Math.max(0, historyMsgs.length - Math.max(0, dItem.depth));
    historyMsgs.splice(insertIdx, 0, {
      role: dItem.role,
      content: macro(dItem.content),
    });
  }

  result.push(...historyMsgs);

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

export interface PromptInspectionResult {
  messages: OpenAIMessage[];
  triggeredWorldEntries: TriggeredWorldEntry[];
  totalTokens: number;
  messageTokens: number[];
}

// 供「Prompt 实时透视」弹窗调用：查看实际发送的消息数组、命中的世界书及 Token 估算
export function inspectPromptPayload(params: {
  character: CharacterCard;
  apiConfig: ApiConfig;
  messages: ChatMessage[];
  worldBooks?: WorldBook[];
  activePreset?: PresetConfig;
  regexRules?: RegexRule[];
  lwbConfig?: LittleWhiteBoxConfig;
  memories?: MemoryItem[];
  roleplayState?: RoleplayState;
}): PromptInspectionResult {
  const triggered = collectTriggeredWorldEntries(
    params.worldBooks || [],
    params.messages,
    params.character.id,
    true,
    params.character.name,
    params.apiConfig.userName || '旅人'
  );
  const built = buildChatMessages(params);
  const messageTokens = built.map((m) => estimateTokens(m.content));
  const totalTokens = messageTokens.reduce((a, b) => a + b, 0);

  return {
    messages: built,
    triggeredWorldEntries: triggered.triggeredDetails,
    totalTokens,
    messageTokens,
  };
}
