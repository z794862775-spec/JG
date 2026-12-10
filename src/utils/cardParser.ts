import type { CharacterCard, WorldBook, WorldBookEntry } from '../types';
import { createId } from './storage';
import { normalizeWorldBookEntry } from './pluginParser';

export interface ParsedCardResult {
  character: CharacterCard;
  embeddedBook?: WorldBook;
}

// 将 UTF-8 Base64 正确解码为中文字符串
function decodeBase64Utf8(b64: string): string {
  const binary = atob(b64.trim());
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder('utf-8').decode(bytes);
}

// 解析 PNG 二进制块中的 tEXt (chara / ccv3) 字段
function extractCharaFromPng(buffer: ArrayBuffer): string | null {
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);

  // 校验 PNG 魔数 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes.length < 8 ||
    bytes[0] !== 0x89 ||
    bytes[1] !== 0x50 ||
    bytes[2] !== 0x4e ||
    bytes[3] !== 0x47
  ) {
    return null;
  }

  let offset = 8;
  let charaV2: string | null = null;
  let charaV3: string | null = null;
  const asciiDecoder = new TextDecoder('latin1');

  while (offset + 8 <= bytes.length) {
    const length = view.getUint32(offset, false);
    const type = asciiDecoder.decode(bytes.subarray(offset + 4, offset + 8));
    const dataStart = offset + 8;
    const dataEnd = dataStart + length;

    if (dataEnd > bytes.length) break;

    if (type === 'tEXt') {
      // keyword \0 text
      let nulIdx = dataStart;
      while (nulIdx < dataEnd && bytes[nulIdx] !== 0) {
        nulIdx++;
      }
      const keyword = asciiDecoder.decode(bytes.subarray(dataStart, nulIdx)).toLowerCase();
      if (keyword === 'ccv3' || keyword === 'chara') {
        const text = asciiDecoder.decode(bytes.subarray(nulIdx + 1, dataEnd));
        if (keyword === 'ccv3') charaV3 = text;
        if (keyword === 'chara') charaV2 = text;
      }
    }

    offset = dataEnd + 4; // 跳过 CRC
    if (type === 'IEND') break;
  }

  const raw = charaV3 || charaV2;
  if (!raw) return null;
  return decodeBase64Utf8(raw);
}

// 压缩头像为轻量 DataURL（最大 256px）
async function createAvatarDataUrl(file: File): Promise<string> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxSide = 256;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result || ''));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/webp', 0.85));
      };
      img.onerror = () => resolve(String(reader.result || ''));
      img.src = String(reader.result || '');
    };
    reader.onerror = () => resolve('');
    reader.readAsDataURL(file);
  });
}

// 解析角色卡内嵌的 character_book（兼容 V2/V3 故事书结构）
function parseEmbeddedBook(rawBook: unknown, charName: string): WorldBook | undefined {
  if (!rawBook || typeof rawBook !== 'object') return undefined;
  const bookObj = rawBook as Record<string, unknown>;
  const rawEntries = bookObj.entries;
  const entryList: Record<string, unknown>[] = Array.isArray(rawEntries)
    ? rawEntries
    : rawEntries && typeof rawEntries === 'object'
      ? Object.values(rawEntries as Record<string, Record<string, unknown>>)
      : [];

  if (entryList.length === 0) return undefined;

  const entries: WorldBookEntry[] = entryList
    .filter((e) => e && typeof e === 'object' && typeof e.content === 'string')
    .map((e, idx) => normalizeWorldBookEntry(e, idx))
    .filter((e) => e.content.trim().length > 0);

  if (entries.length === 0) return undefined;

  return {
    id: createId('wb'),
    name: String(bookObj.name || `${charName} · 附属故事书`),
    description: String(bookObj.description || '随角色卡自动导入'),
    enabled: true,
    scanDepth: Number(bookObj.scan_depth ?? 4),
    recursiveScanning: Boolean(bookObj.recursive_scanning),
    entries,
  };
}

function normalizeCharacterJson(raw: Record<string, unknown>, avatar: string): ParsedCardResult {
  // V2 / V3 卡片通常把主体放在 data 字段中
  const d =
    raw.data && typeof raw.data === 'object'
      ? (raw.data as Record<string, unknown>)
      : raw;

  const name = String(d.name || '未命名角色').trim();
  const embeddedBook = parseEmbeddedBook(d.character_book, name);

  const altGreetings = Array.isArray(d.alternate_greetings)
    ? d.alternate_greetings.map((s) => String(s || '').trim()).filter(Boolean)
    : [];

  const character: CharacterCard = {
    id: createId('char'),
    name,
    avatar,
    description: String(d.description || ''),
    personality: String(d.personality || ''),
    scenario: String(d.scenario || ''),
    first_mes: String(d.first_mes || `你好，我是 ${name}。`),
    alternate_greetings: altGreetings,
    mes_example: String(d.mes_example || ''),
    system_prompt: String(d.system_prompt || ''),
    creator_notes: String(d.creator_notes || ''),
    tags: Array.isArray(d.tags) ? d.tags.map(String) : [],
    createdAt: Date.now(),
    embeddedBookId: embeddedBook?.id,
  };

  return { character, embeddedBook };
}

// 导出为 SillyTavern Character Card V2 标准 JSON
export function exportCharacterToJson(char: CharacterCard): string {
  return JSON.stringify(
    {
      spec: 'chara_card_v2',
      spec_version: '2.0',
      data: {
        name: char.name,
        description: char.description,
        personality: char.personality,
        scenario: char.scenario,
        first_mes: char.first_mes,
        alternate_greetings: char.alternate_greetings || [],
        mes_example: char.mes_example,
        system_prompt: char.system_prompt,
        creator_notes: char.creator_notes,
        tags: char.tags,
      },
    },
    null,
    2
  );
}

export async function parseCharacterFile(file: File): Promise<ParsedCardResult> {
  const lower = file.name.toLowerCase();

  if (lower.endsWith('.json')) {
    const text = await file.text();
    const json = JSON.parse(text) as Record<string, unknown>;
    return normalizeCharacterJson(json, '');
  }

  if (lower.endsWith('.png') || file.type === 'image/png') {
    const buffer = await file.arrayBuffer();
    const jsonStr = extractCharaFromPng(buffer);
    if (!jsonStr) {
      throw new Error('这张 PNG 图片里未检测到 SillyTavern / 类脑角色卡元数据（chara/ccv3）。');
    }
    const json = JSON.parse(jsonStr) as Record<string, unknown>;
    const avatar = await createAvatarDataUrl(file);
    return normalizeCharacterJson(json, avatar);
  }

  throw new Error('仅支持导入 .png（类脑/酒馆角色卡）或 .json 角色文件。');
}
