import { useEffect, useRef, useState } from 'react';
import { BookOpen, MessageSquare, Settings, Users } from 'lucide-react';
import type {
  ApiConfig,
  CharacterCard,
  ChatMessage,
  ChatSession,
  MainTab,
  PresetConfig,
  RegexRule,
  WorldBook,
} from './types';
import {
  DEFAULT_CHARACTER,
  DEFAULT_PRESETS,
  DEFAULT_REGEX_RULES,
  DEFAULT_WORLD_BOOKS,
} from './data/defaultData';
import { DEFAULT_API_CONFIG, streamChatCompletion } from './utils/apiClient';
import { buildChatMessages } from './utils/promptBuilder';
import { createId, dbGet, dbSet } from './utils/storage';
import ChatView from './components/ChatView';
import CharactersView from './components/CharactersView';
import PluginsView from './components/PluginsView';
import SettingsView from './components/SettingsView';

function createInitialSession(char: CharacterCard): ChatSession {
  return {
    id: createId('sess'),
    characterId: char.id,
    title: char.name,
    messages: [
      {
        id: createId('msg'),
        role: 'assistant',
        swipes: [char.first_mes || `你好，我是 ${char.name}。`],
        activeSwipe: 0,
        timestamp: Date.now(),
      },
    ],
    updatedAt: Date.now(),
  };
}

export default function App() {
  const [hydrated, setHydrated] = useState(false);
  const [tab, setTab] = useState<MainTab>('chat');

  const [apiConfig, setApiConfig] = useState<ApiConfig>(DEFAULT_API_CONFIG);
  const [characters, setCharacters] = useState<CharacterCard[]>([DEFAULT_CHARACTER]);
  const [activeCharId, setActiveCharId] = useState<string>(DEFAULT_CHARACTER.id);
  const [sessions, setSessions] = useState<Record<string, ChatSession>>({});
  const [worldBooks, setWorldBooks] = useState<WorldBook[]>(DEFAULT_WORLD_BOOKS);
  const [presets, setPresets] = useState<PresetConfig[]>(DEFAULT_PRESETS);
  const [activePresetId, setActivePresetId] = useState<string>(DEFAULT_PRESETS[0].id);
  const [regexRules, setRegexRules] = useState<RegexRule[]>(DEFAULT_REGEX_RULES);

  const [isGenerating, setIsGenerating] = useState(false);
  const [errorText, setErrorText] = useState('');
  const abortRef = useRef<AbortController | null>(null);

  // 初始化加载 IndexedDB 数据
  useEffect(() => {
    (async () => {
      const [
        savedApi,
        savedChars,
        savedActiveChar,
        savedSessions,
        savedBooks,
        savedPresets,
        savedActivePresetId,
        savedRegex,
      ] = await Promise.all([
        dbGet<ApiConfig>('apiConfig', DEFAULT_API_CONFIG),
        dbGet<CharacterCard[]>('characters', [DEFAULT_CHARACTER]),
        dbGet<string>('activeCharId', DEFAULT_CHARACTER.id),
        dbGet<Record<string, ChatSession>>('sessions', {}),
        dbGet<WorldBook[]>('worldBooks', DEFAULT_WORLD_BOOKS),
        dbGet<PresetConfig[]>('presets', DEFAULT_PRESETS),
        dbGet<string>('activePresetId', DEFAULT_PRESETS[0].id),
        dbGet<RegexRule[]>('regexRules', DEFAULT_REGEX_RULES),
      ]);

      const validChars = savedChars.length > 0 ? savedChars : [DEFAULT_CHARACTER];
      const targetChar = validChars.find((c) => c.id === savedActiveChar) || validChars[0];
      const validPresets = savedPresets.length > 0 ? savedPresets : DEFAULT_PRESETS;
      const targetPreset = validPresets.find((p) => p.id === savedActivePresetId) || validPresets[0];

      setApiConfig({ ...DEFAULT_API_CONFIG, ...savedApi });
      setCharacters(validChars);
      setActiveCharId(targetChar.id);
      setSessions(savedSessions);
      setWorldBooks(savedBooks);
      setPresets(validPresets);
      setActivePresetId(targetPreset.id);
      setRegexRules(savedRegex);
      setHydrated(true);
    })();
  }, []);

  // 自动持久化
  useEffect(() => {
    if (!hydrated) return;
    dbSet('apiConfig', apiConfig);
  }, [apiConfig, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    dbSet('characters', characters);
  }, [characters, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    dbSet('activeCharId', activeCharId);
  }, [activeCharId, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    dbSet('sessions', sessions);
  }, [sessions, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    dbSet('worldBooks', worldBooks);
  }, [worldBooks, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    dbSet('presets', presets);
  }, [presets, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    dbSet('activePresetId', activePresetId);
  }, [activePresetId, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    dbSet('regexRules', regexRules);
  }, [regexRules, hydrated]);

  const activeCharacter =
    characters.find((c) => c.id === activeCharId) || characters[0] || DEFAULT_CHARACTER;

  const activeSession: ChatSession =
    sessions[activeCharacter.id] || createInitialSession(activeCharacter);

  const activePreset = presets.find((p) => p.id === activePresetId) || presets[0];

  const updateSessionMessages = (
    charId: string,
    updater: (prev: ChatMessage[]) => ChatMessage[]
  ) => {
    setSessions((prev) => {
      const char = characters.find((c) => c.id === charId) || activeCharacter;
      const base = prev[charId] || createInitialSession(char);
      return {
        ...prev,
        [charId]: {
          ...base,
          messages: updater(base.messages),
          updatedAt: Date.now(),
        },
      };
    });
  };

  const runAssistantReply = async (
    charId: string,
    historyForPrompt: ChatMessage[],
    targetAssistantMsgId: string,
    swipeIndex: number
  ) => {
    setErrorText('');
    setIsGenerating(true);
    const controller = new AbortController();
    abortRef.current = controller;

    const char = characters.find((c) => c.id === charId) || activeCharacter;
    const promptMessages = buildChatMessages({
      character: char,
      apiConfig,
      messages: historyForPrompt,
      worldBooks,
      activePreset,
      regexRules,
    });

    try {
      await streamChatCompletion({
        config: apiConfig,
        messages: promptMessages,
        signal: controller.signal,
        onDelta: (_chunk, fullText) => {
          updateSessionMessages(charId, (prev) =>
            prev.map((m) => {
              if (m.id !== targetAssistantMsgId) return m;
              const nextSwipes = [...m.swipes];
              nextSwipes[swipeIndex] = fullText;
              return { ...m, swipes: nextSwipes, activeSwipe: swipeIndex };
            })
          );
        },
      });
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError') {
        setErrorText(err instanceof Error ? err.message : '生成失败，请检查网络或 API Key');
      }
    } finally {
      setIsGenerating(false);
      abortRef.current = null;
    }
  };

  const handleSendMessage = async (text: string) => {
    const userMsg: ChatMessage = {
      id: createId('msg'),
      role: 'user',
      swipes: [text],
      activeSwipe: 0,
      timestamp: Date.now(),
    };
    const assistantMsg: ChatMessage = {
      id: createId('msg'),
      role: 'assistant',
      swipes: [''],
      activeSwipe: 0,
      timestamp: Date.now() + 1,
    };

    const nextHistory = [...activeSession.messages, userMsg];
    updateSessionMessages(activeCharacter.id, () => [...nextHistory, assistantMsg]);

    await runAssistantReply(activeCharacter.id, nextHistory, assistantMsg.id, 0);
  };

  const handleRegenerate = async (messageId: string) => {
    const idx = activeSession.messages.findIndex((m) => m.id === messageId);
    if (idx <= 0) return;

    const target = activeSession.messages[idx];
    const newSwipeIndex = target.swipes.length;
    const historyBefore = activeSession.messages.slice(0, idx);

    updateSessionMessages(activeCharacter.id, (prev) =>
      prev.map((m) =>
        m.id === messageId
          ? { ...m, swipes: [...m.swipes, ''], activeSwipe: newSwipeIndex }
          : m
      )
    );

    await runAssistantReply(activeCharacter.id, historyBefore, messageId, newSwipeIndex);
  };

  const handleSwipe = (messageId: string, delta: number) => {
    updateSessionMessages(activeCharacter.id, (prev) =>
      prev.map((m) => {
        if (m.id !== messageId) return m;
        const next = Math.max(0, Math.min(m.swipes.length - 1, m.activeSwipe + delta));
        return { ...m, activeSwipe: next };
      })
    );
  };

  const handleEditMessage = (messageId: string, newText: string) => {
    updateSessionMessages(activeCharacter.id, (prev) =>
      prev.map((m) => {
        if (m.id !== messageId) return m;
        const nextSwipes = [...m.swipes];
        nextSwipes[m.activeSwipe] = newText;
        return { ...m, swipes: nextSwipes };
      })
    );
  };

  const handleDeleteMessage = (messageId: string) => {
    updateSessionMessages(activeCharacter.id, (prev) =>
      prev.filter((m) => m.id !== messageId)
    );
  };

  const handleNewChat = () => {
    setSessions((prev) => ({
      ...prev,
      [activeCharacter.id]: createInitialSession(activeCharacter),
    }));
  };

  const handleSaveCharacter = (char: CharacterCard, embeddedBook?: WorldBook) => {
    setCharacters((prev) => {
      const exists = prev.some((c) => c.id === char.id);
      return exists ? prev.map((c) => (c.id === char.id ? char : c)) : [char, ...prev];
    });
    if (embeddedBook) {
      setWorldBooks((prev) => [embeddedBook, ...prev]);
    }
  };

  const handleDeleteCharacter = (charId: string) => {
    setCharacters((prev) => {
      const next = prev.filter((c) => c.id !== charId);
      if (activeCharId === charId && next[0]) {
        setActiveCharId(next[0].id);
      }
      return next;
    });
  };

  if (!hydrated) {
    return (
      <div className="app-shell" style={{ alignItems: 'center', justifyContent: 'center' }}>
        <span style={{ color: '#d6b278' }}>正在点亮酒馆油灯...</span>
      </div>
    );
  }

  return (
    <div className="app-shell">
      <main className="app-content">
        {tab === 'chat' && (
          <ChatView
            character={activeCharacter}
            apiConfig={apiConfig}
            messages={activeSession.messages}
            regexRules={regexRules}
            isGenerating={isGenerating}
            errorText={errorText}
            onClearError={() => setErrorText('')}
            onSendMessage={handleSendMessage}
            onStopGenerating={() => abortRef.current?.abort()}
            onRegenerate={handleRegenerate}
            onSwipe={handleSwipe}
            onEditMessage={handleEditMessage}
            onDeleteMessage={handleDeleteMessage}
            onNewChat={handleNewChat}
            onOpenSettings={() => setTab('settings')}
          />
        )}

        {tab === 'characters' && (
          <CharactersView
            characters={characters}
            activeCharacterId={activeCharacter.id}
            onSelectCharacter={(id) => {
              setActiveCharId(id);
              setTab('chat');
            }}
            onSaveCharacter={handleSaveCharacter}
            onDeleteCharacter={handleDeleteCharacter}
          />
        )}

        {tab === 'plugins' && (
          <PluginsView
            worldBooks={worldBooks}
            presets={presets}
            activePresetId={activePresetId}
            regexRules={regexRules}
            onChangeWorldBooks={setWorldBooks}
            onChangePresets={setPresets}
            onSelectPreset={setActivePresetId}
            onApplyPresetParams={(preset) =>
              setApiConfig((prev) => ({
                ...prev,
                temperature: preset.temperature,
                topP: preset.topP,
                maxTokens: preset.maxTokens,
              }))
            }
            onChangeRegexRules={setRegexRules}
          />
        )}

        {tab === 'settings' && <SettingsView config={apiConfig} onChange={setApiConfig} />}
      </main>

      <nav className="bottom-nav">
        <button
          className={`nav-item ${tab === 'chat' ? 'active' : ''}`}
          onClick={() => setTab('chat')}
        >
          <MessageSquare size={20} />
          <span>聊天</span>
        </button>
        <button
          className={`nav-item ${tab === 'characters' ? 'active' : ''}`}
          onClick={() => setTab('characters')}
        >
          <Users size={20} />
          <span>角色</span>
        </button>
        <button
          className={`nav-item ${tab === 'plugins' ? 'active' : ''}`}
          onClick={() => setTab('plugins')}
        >
          <BookOpen size={20} />
          <span>故事书</span>
        </button>
        <button
          className={`nav-item ${tab === 'settings' ? 'active' : ''}`}
          onClick={() => setTab('settings')}
        >
          <Settings size={20} />
          <span>API 设置</span>
        </button>
      </nav>
    </div>
  );
}
