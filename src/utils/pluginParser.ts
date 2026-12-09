import type {
  PresetConfig,
  PresetPromptEntry,
  RegexRule,
  WorldBook,
  WorldBookEntry,
} from '../types';
import { createId } from './storage';

// 导入酒馆 / 类脑世界书 JSON
export async function parseWorldBookFile(file: File): Promise<WorldBook> {
  const text = await file.text();
  const raw = JSON.parse(text) as Record<string, unknown>;

  const rawEntries = raw.entries;
  const entryList: Record<string, unknown>[] = Array.isArray(rawEntries)
    ? rawEntries
    : rawEntries && typeof rawEntries === 'object'
      ? Object.values(rawEntries as Record<string, Record<string, unknown>>)
      : [];

  if (entryList.length === 0) {
    throw new Error('未在该 JSON 中找到有效的世界书条目（entries）。');
  }

  const entries: WorldBookEntry[] = entryList
    .filter((e) => e && typeof e === 'object')
    .map((e, idx) => {
      const keysRaw = e.keys ?? e.key ?? [];
      const keys = Array.isArray(keysRaw)
        ? keysRaw.map(String).filter(Boolean)
        : typeof keysRaw === 'string'
          ? keysRaw
              .split(/[,，]/)
              .map((s) => s.trim())
              .filter(Boolean)
          : [];

      const enabled =
        e.enabled !== undefined
          ? Boolean(e.enabled)
          : e.disable !== undefined
            ? !Boolean(e.disable)
            : true;

      return {
        id: createId('wb_entry'),
        title: String(e.comment || e.name || keys[0] || `条目 ${idx + 1}`),
        keys,
        content: String(e.content || ''),
        enabled,
        constant: Boolean(e.constant),
        position: (e.position === 'before_char' || e.position === 0
          ? 'before_char'
          : 'after_char') as 'before_char' | 'after_char',
        order: Number(e.insertion_order ?? e.order ?? 100),
      };
    })
    .filter((e) => e.content.trim().length > 0);

  if (entries.length === 0) {
    throw new Error('世界书条目内容均为空，无法导入。');
  }

  const baseName = file.name.replace(/\.json$/i, '');
  return {
    id: createId('wb'),
    name: String(raw.name || baseName || '导入的故事书'),
    description: String(raw.description || `从 ${file.name} 导入`),
    enabled: true,
    scanDepth: Number(raw.scan_depth ?? 4),
    entries,
  };
}

// 同步解析酒馆预设 JSON 对象（兼容 SillyTavern prompt_order 与简易预设）
export function parsePresetObject(
  raw: Record<string, unknown>,
  fallbackName = '导入的预设',
  fixedId?: string
): PresetConfig {
  let systemPrompt = String(raw.systemPrompt || raw.system_prompt || '');
  let postHistoryInstructions = String(
    raw.postHistoryInstructions || raw.post_history_instructions || ''
  );
  let entries: PresetPromptEntry[] | undefined;

  // 兼容 SillyTavern 的 prompts + prompt_order 结构，优先选 character_id=100001 或条目最多的排序组
  if (Array.isArray(raw.prompts)) {
    const promptMap = new Map<string, Record<string, unknown>>();
    for (const p of raw.prompts as Record<string, unknown>[]) {
      if (p && typeof p === 'object' && typeof p.identifier === 'string') {
        promptMap.set(p.identifier, p);
      }
    }

    const orderGroups = Array.isArray(raw.prompt_order)
      ? (raw.prompt_order as { character_id?: number; order?: { identifier: string; enabled?: boolean }[] }[])
      : [];

    const bestGroup =
      orderGroups.find((g) => g.character_id === 100001 && Array.isArray(g.order) && g.order.length > 0) ||
      orderGroups.reduce<{ order?: { identifier: string; enabled?: boolean }[] } | undefined>(
        (best, cur) =>
          (cur.order?.length || 0) > (best?.order?.length || 0) ? cur : best,
        undefined
      );

    const parsedEntries: PresetPromptEntry[] = [];
    const seenIds = new Set<string>();
    let afterHistory = false;

    if (bestGroup?.order && bestGroup.order.length > 0) {
      for (const item of bestGroup.order) {
        const idLower = String(item.identifier || '').toLowerCase();
        if (idLower === 'chathistory') {
          afterHistory = true;
          continue;
        }
        const p = promptMap.get(item.identifier);
        if (!p || p.marker) continue;
        seenIds.add(item.identifier);

        const content = typeof p.content === 'string' ? p.content : '';
        const roleRaw = String(p.role || 'system').toLowerCase();
        const role: 'system' | 'user' | 'assistant' =
          roleRaw === 'user' || roleRaw === 'assistant' ? roleRaw : 'system';

        parsedEntries.push({
          id: String(item.identifier),
          name: String(p.name || item.identifier),
          role,
          content,
          enabled: item.enabled !== undefined ? Boolean(item.enabled) : p.enabled !== false,
          position: afterHistory || idLower === 'jailbreak' ? 'after_history' : 'before_history',
        });
      }
    } else {
      for (const p of raw.prompts as Record<string, unknown>[]) {
        if (!p || typeof p !== 'object' || p.marker) continue;
        const id = String(p.identifier || createId('pe'));
        const idLower = id.toLowerCase();
        const roleRaw = String(p.role || 'system').toLowerCase();
        const role: 'system' | 'user' | 'assistant' =
          roleRaw === 'user' || roleRaw === 'assistant' ? roleRaw : 'system';
        parsedEntries.push({
          id,
          name: String(p.name || id),
          role,
          content: typeof p.content === 'string' ? p.content : '',
          enabled: p.enabled !== false,
          position: idLower === 'jailbreak' ? 'after_history' : 'before_history',
        });
      }
    }

    if (parsedEntries.length > 0) {
      entries = parsedEntries;
      const enabledBefore = parsedEntries
        .filter((e) => e.enabled && e.position === 'before_history' && e.content.trim())
        .map((e) => e.content.trim());
      const enabledAfter = parsedEntries
        .filter((e) => e.enabled && e.position === 'after_history' && e.content.trim())
        .map((e) => e.content.trim());
      if (enabledBefore.length > 0 && !systemPrompt) {
        systemPrompt = enabledBefore.join('\n\n');
      }
      if (enabledAfter.length > 0 && !postHistoryInstructions) {
        postHistoryInstructions = enabledAfter.join('\n\n');
      }
    }
  }

  const rawMaxTokens = Number(raw.openai_max_tokens ?? raw.maxTokens ?? raw.max_tokens ?? 2400);
  // 限制在合理范围内（例如 20000 压到 4096 避免部分模型报错，用户可手动调至 8192）
  const safeMaxTokens = Number.isFinite(rawMaxTokens)
    ? Math.max(200, Math.min(8192, rawMaxTokens))
    : 2400;

  return {
    id: fixedId || createId('preset'),
    name: String(raw.name || fallbackName),
    systemPrompt:
      systemPrompt ||
      '你正在扮演「{{char}}」，与「{{user}}」进行沉浸式文字角色扮演，保持细腻的文风与人物一致性。',
    postHistoryInstructions,
    temperature: Number(raw.temperature ?? 0.85),
    topP: Number(raw.top_p ?? raw.topP ?? 0.95),
    maxTokens: safeMaxTokens,
    entries,
  };
}

// 导入酒馆预设 JSON 文件
export async function parsePresetFile(file: File): Promise<PresetConfig> {
  const text = await file.text();
  const raw = JSON.parse(text) as Record<string, unknown>;
  const baseName = file.name.replace(/\.json$/i, '');
  return parsePresetObject(raw, baseName || '导入的预设');
}

// 导入酒馆正则 JSON（兼容单条或数组）
export async function parseRegexFile(file: File): Promise<RegexRule[]> {
  const text = await file.text();
  const raw = JSON.parse(text) as unknown;
  const list = Array.isArray(raw) ? raw : [raw];

  const rules: RegexRule[] = [];
  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const rawPattern = String(obj.pattern || obj.findRegex || '').trim();
    if (!rawPattern) continue;

    // 兼容 /pattern/flags 写法
    let pattern = rawPattern;
    let flags = String(obj.flags || 'gi');
    const slashMatch = rawPattern.match(/^\/([\s\S]+)\/([gimsuy]*)$/);
    if (slashMatch) {
      pattern = slashMatch[1];
      flags = slashMatch[2] || 'gi';
    }

    rules.push({
      id: createId('regex'),
      name: String(obj.name || obj.scriptName || '导入的正则规则'),
      pattern,
      flags,
      replacement: String(obj.replacement ?? obj.replaceString ?? ''),
      enabled: obj.enabled !== undefined ? Boolean(obj.enabled) : !Boolean(obj.disabled),
      scope: obj.scope === 'prompt' ? 'prompt' : 'display',
    });
  }

  if (rules.length === 0) {
    throw new Error('未在该 JSON 中找到有效的正则规则（pattern / findRegex）。');
  }
  return rules;
}
