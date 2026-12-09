export interface ApiConfig {
  baseUrl: string;
  apiKey: string;
  model: string;
  temperature: number;
  topP: number;
  maxTokens: number;
  stream: boolean;
  userName: string;
  userPersona: string;
}

export interface WorldBookEntry {
  id: string;
  title: string;
  keys: string[];
  content: string;
  enabled: boolean;
  constant: boolean; // 常驻条目（无需关键词触发）
  position: 'before_char' | 'after_char';
  order: number;
}

export interface WorldBook {
  id: string;
  name: string;
  description?: string;
  enabled: boolean;
  scanDepth: number; // 扫描最近 N 条消息
  entries: WorldBookEntry[];
}

export interface PresetConfig {
  id: string;
  name: string;
  systemPrompt: string;
  postHistoryInstructions: string; // 相当于酒馆 JB / 结尾指令
  temperature: number;
  topP: number;
  maxTokens: number;
}

export interface RegexRule {
  id: string;
  name: string;
  pattern: string;
  flags: string;
  replacement: string;
  enabled: boolean;
  scope: 'display' | 'prompt'; // 仅渲染美化 或 影响发送提示词
}

export interface CharacterCard {
  id: string;
  name: string;
  avatar: string; // DataURL 或空字符串
  description: string;
  personality: string;
  scenario: string;
  first_mes: string;
  mes_example: string;
  system_prompt: string;
  creator_notes: string;
  tags: string[];
  createdAt: number;
  // 若角色卡内嵌了世界书，关联其 ID
  embeddedBookId?: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  swipes: string[];
  activeSwipe: number;
  timestamp: number;
}

export interface ChatSession {
  id: string;
  characterId: string;
  title: string;
  messages: ChatMessage[];
  updatedAt: number;
}

export type MainTab = 'chat' | 'characters' | 'plugins' | 'settings';
