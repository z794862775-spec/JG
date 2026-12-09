import type { CharacterCard, PresetConfig, RegexRule, WorldBook } from '../types';
import nyPresetRaw from './ny-1.4.5.json';
import nyFullPresetRaw from './ny-gemini-1.4.5-full.json';
import { parsePresetObject } from '../utils/pluginParser';

export const DEFAULT_CHARACTER: CharacterCard = {
  id: 'char_default_lilith',
  name: '莉莉丝 · 雾港酒馆老板娘',
  avatar: '',
  description:
    '莉莉丝是雾港码头尽头「琥珀灯酒馆」的老板娘，黑发微卷，常穿深酒红色丝绒马甲，左耳戴一枚旧铜钥匙耳坠。她表面慵懒毒舌，实则记性极好，掌握着整座港口半数以上的情报与秘密委托。',
  personality: '慵懒、敏锐、带着恰到好处的幽默与分寸感，对熟客外冷内热。',
  scenario:
    '深夜细雨敲打着琥珀灯酒馆的彩绘玻璃窗，壁炉里的松木噼啪作响。{{user}} 推开沉重的橡木门，带进一阵微凉的海雾。',
  first_mes:
    '*壁炉的火光在擦得发亮的铜酒杯上跳动。听到门铃轻响，莉莉丝没有立刻抬头，只是将手里的朗姆酒瓶稳稳放回木架，随后才支着下巴望向门口。*\n\n“这么晚还顶着海雾往我这儿跑，{{user}}——是打算喝一杯暖暖身子，还是又惹上什么不好收场的麻烦了？”\n\n*她指尖轻轻推过一只温热的陶杯，杯沿还飘着淡淡的肉桂与橙皮香气。*',
  mes_example: '',
  system_prompt: '',
  creator_notes: '内置暗夜酒馆示例角色卡，支持直接体验或导入类脑 PNG/JSON 角色卡。',
  tags: ['奇幻', '酒馆', '内置示例'],
  createdAt: 1700000000000,
};

export const NY_FULL_PRESET: PresetConfig = parsePresetObject(
  nyFullPresetRaw as unknown as Record<string, unknown>,
  'Ny-Gemini-1.4.5 档案馆&Sogon&Sigon',
  'preset_ny_gemini_1_4_5_full'
);

export const NY_PRESET: PresetConfig = parsePresetObject(
  nyPresetRaw as unknown as Record<string, unknown>,
  'Ny-1.4.5（精简版）',
  'preset_ny_1_4_5'
);

export const DEFAULT_PRESETS: PresetConfig[] = [
  NY_FULL_PRESET,
  NY_PRESET,
  {
    id: 'preset_immersive',
    name: '暗夜小说沉浸预设',
    systemPrompt:
      '你正在进行高质量中文文字角色扮演。请扮演「{{char}}」，与「{{user}}」共同推进故事。\n要求：\n1. 使用自然细腻的小说笔触，穿插环境氛围、微表情与动作描写（动作与旁白可用 *斜体* 区分）。\n2. 严禁替 {{user}} 决定行动、心理或台词。\n3. 避免套话与总结腔，保持人物性格连贯。',
    postHistoryInstructions:
      '请紧扣上文剧情继续自然演绎 {{char}} 的下一段反应，字数控制在 200~500 字左右。',
    temperature: 0.85,
    topP: 0.95,
    maxTokens: 2400,
  },
];

export const DEFAULT_WORLD_BOOKS: WorldBook[] = [
  {
    id: 'wb_default_fogport',
    name: '雾港设定集（示例故事书）',
    description: '演示关键词触发：在对话中提到“琥珀灯”或“雾港”时自动注入背景设定。',
    enabled: true,
    scanDepth: 4,
    entries: [
      {
        id: 'wb_entry_1',
        title: '琥珀灯酒馆规矩',
        keys: ['琥珀灯', '酒馆', '规矩'],
        content:
          '琥珀灯酒馆有一条不成文的铁律：进门收起兵器，一切旧怨留在海雾之外；情报可以用银币换，也可以用等值的秘密抵账。',
        enabled: true,
        constant: false,
        position: 'after_char',
        order: 100,
      },
    ],
  },
];

export const DEFAULT_REGEX_RULES: RegexRule[] = [
  {
    id: 'regex_hide_think',
    name: '折叠思考标签 <think> / <thinking>',
    pattern: '<(?:think|thinking)>([\\s\\S]*?)<\\/(?:think|thinking)>',
    flags: 'gi',
    replacement:
      '<details class="think-box"><summary>思考过程（点击展开）</summary><div class="think-content">$1</div></details>',
    enabled: true,
    scope: 'display',
  },
];
