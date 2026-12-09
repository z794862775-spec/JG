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

export interface PresetPromptEntry {
  id: string;
  name: string;
  role: 'system' | 'user' | 'assistant';
  content: string;
  enabled: boolean;
  position: 'before_history' | 'after_history';
}

export interface PresetConfig {
  id: string;
  name: string;
  systemPrompt: string;
  postHistoryInstructions: string; // 相当于酒馆 JB / 结尾指令
  temperature: number;
  topP: number;
  maxTokens: number;
  // 完整 SillyTavern 预设的可勾选小条目列表
  entries?: PresetPromptEntry[];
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

// ===== 小白X（LittleWhiteBox）插件数据结构 =====

export interface MemoryItem {
  id: string;
  summary: string;
  createdAt: number;
  messageCount: number;
}

export interface QuestItem {
  id: string;
  title: string;
  status: 'active' | 'done';
  note?: string;
}

export interface OsMessage {
  id: string;
  sender: string;
  content: string;
  timeLabel: string;
}

export interface RoleplayState {
  location: string;
  currencyName: string;
  currencyAmount: number;
  stats: Record<string, string | number>;
  inventory: string[];
  quests: QuestItem[];
  osMessages: OsMessage[];
}

export interface SaveSlot {
  id: string;
  name: string;
  savedAt: number;
  messages: ChatMessage[];
  state: RoleplayState;
  memories: MemoryItem[];
}

export interface LittleWhiteBoxData {
  // 按 characterId 分角色隔离存储
  memoriesByChar: Record<string, MemoryItem[]>;
  stateByChar: Record<string, RoleplayState>;
  savesByChar: Record<string, SaveSlot[]>;
}

export interface LittleWhiteBoxConfig {
  enabled: boolean;
  utilityModel: string; // 独立后勤模型（默认 gpt-4.1-mini）
  autoSummarizeEvery: number; // 每隔多少轮自动总结（0 表示仅手动）
  injectStateProtocol: boolean; // 是否要求 AI 在回复末尾附带 <lwb_state> 状态更新
  ttsEnabled: boolean; // 是否在消息操作栏显示一键朗读按钮
  ttsRate: number;
}

export type MainTab = 'chat' | 'characters' | 'plugins' | 'settings';
