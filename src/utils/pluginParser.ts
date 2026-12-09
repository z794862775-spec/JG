import type { PresetConfig, RegexRule, WorldBook, WorldBookEntry } from '../types';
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

// 导入酒馆预设 JSON（兼容 SillyTavern OpenAI Chat Completion Preset 与简易预设）
export async function parsePresetFile(file: File): Promise<PresetConfig> {
  const text = await file.text();
  const raw = JSON.parse(text) as Record<string, unknown>;
  const baseName = file.name.replace(/\.json$/i, '');

  let systemPrompt = String(raw.systemPrompt || raw.system_prompt || '');
  let postHistoryInstructions = String(
    raw.postHistoryInstructions || raw.post_history_instructions || raw.jailbreak || ''
  );

  // 兼容 SillyTavern 的 prompts 数组格式
  if (Array.isArray(raw.prompts)) {
    const enabledPrompts = (raw.prompts as Record<string, unknown>[]).filter(
      (p) => p && typeof p === 'object' && p.enabled !== false && typeof p.content === 'string' && p.content.trim()
    );
    const sysParts: string[] = [];
    const postParts: string[] = [];

    for (const p of enabledPrompts) {
      const id = String(p.identifier || p.name || '').toLowerCase();
      const content = String(p.content).trim();
      if (id.includes('jailbreak') || id.includes('post') || id.includes('nsfw')) {
        postParts.push(content);
      } else if (!p.marker) {
        sysParts.push(content);
      }
    }

    if (sysParts.length > 0 && !systemPrompt) {
      systemPrompt = sysParts.join('\n\n');
    }
    if (postParts.length > 0 && !postHistoryInstructions) {
      postHistoryInstructions = postParts.join('\n\n');
    }
  }

  return {
    id: createId('preset'),
    name: String(raw.name || baseName || '导入的预设'),
    systemPrompt:
      systemPrompt ||
      '你正在扮演「{{char}}」，与「{{user}}」进行沉浸式文字角色扮演，保持细腻的文风与人物一致性。',
    postHistoryInstructions,
    temperature: Number(raw.temperature ?? 0.85),
    topP: Number(raw.top_p ?? raw.topP ?? 0.95),
    maxTokens: Number(raw.openai_max_tokens ?? raw.maxTokens ?? raw.max_tokens ?? 1200),
  };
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
