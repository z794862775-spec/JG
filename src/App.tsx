import { useEffect, useRef, useState } from 'react';
import { BookOpen, MessageSquare, Settings, Users } from 'lucide-react';
import type {
  ApiConfig,
  ApiProfile,
  CharacterCard,
  ChatMessage,
  ChatSession,
  LittleWhiteBoxConfig,
  LittleWhiteBoxData,
  MainTab,
  MemoryItem,
  PresetConfig,
  RegexRule,
  RoleplayState,
  SaveSlot,
  WorldBook,
} from './types';
import {
  DEFAULT_CHARACTER,
  DEFAULT_PRESETS,
  DEFAULT_REGEX_RULES,
  DEFAULT_WORLD_BOOKS,
  NY_FULL_PRESET,
  NY_PRESET,
} from './data/defaultData';
import { DEFAULT_API_CONFIG, streamChatCompletion } from './utils/apiClient';
import {
  DEFAULT_LWB_CONFIG,
  EMPTY_LWB_DATA,
  extractAndMergeState,
  generatePlotSummary,
  getCharMemories,
  getCharState,
} from './utils/littleWhiteBox';
import { buildChatMessages, getActiveMessageText, inspectPromptPayload } from './utils/promptBuilder';
import { createId, dbGet, dbSet } from './utils/storage';
import ChatView from './components/ChatView';
import CharactersView from './components/CharactersView';
import PluginsView from './components/PluginsView';
import SettingsView from './components/SettingsView';
import LittleWhiteBoxDrawer from './components/LittleWhiteBoxDrawer';
import PromptInspectorModal from './components/PromptInspectorModal';

function createInitialSession(char: CharacterCard): ChatSession {
  const greetings = [
    char.first_mes || `你好，我是 ${char.name}。`,
    ...(char.alternate_greetings || []).filter((g) => g.trim()),
  ];
  return {
    id: createId('sess'),
    characterId: char.id,
    title: char.name,
    messages: [
      {
        id: createId('msg'),
        role: 'assistant',
        swipes: greetings,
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
  const [apiProfiles, setApiProfiles] = useState<ApiProfile[]>([]);
  const [characters, setCharacters] = useState<CharacterCard[]>([DEFAULT_CHARACTER]);
  const [activeCharId, setActiveCharId] = useState<string>(DEFAULT_CHARACTER.id);
  const [sessions, setSessions] = useState<Record<string, ChatSession>>({});
  const [worldBooks, setWorldBooks] = useState<WorldBook[]>(DEFAULT_WORLD_BOOKS);
  const [presets, setPresets] = useState<PresetConfig[]>(DEFAULT_PRESETS);
  const [activePresetId, setActivePresetId] = useState<string>(DEFAULT_PRESETS[0].id);
  const [regexRules, setRegexRules] = useState<RegexRule[]>(DEFAULT_REGEX_RULES);
  const [lwbConfig, setLwbConfig] = useState<LittleWhiteBoxConfig>(DEFAULT_LWB_CONFIG);
  const [lwbData, setLwbData] = useState<LittleWhiteBoxData>(EMPTY_LWB_DATA);
  const [lwbOpen, setLwbOpen] = useState(false);
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [summarizing, setSummarizing] = useState(false);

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
        savedLwbConfig,
        savedLwbData,
        savedProfiles,
      ] = await Promise.all([
        dbGet<ApiConfig>('apiConfig', DEFAULT_API_CONFIG),
        dbGet<CharacterCard[]>('characters', [DEFAULT_CHARACTER]),
        dbGet<string>('activeCharId', DEFAULT_CHARACTER.id),
        dbGet<Record<string, ChatSession>>('sessions', {}),
        dbGet<WorldBook[]>('worldBooks', DEFAULT_WORLD_BOOKS),
        dbGet<PresetConfig[]>('presets', DEFAULT_PRESETS),
        dbGet<string>('activePresetId', DEFAULT_PRESETS[0].id),
        dbGet<RegexRule[]>('regexRules', DEFAULT_REGEX_RULES),
        dbGet<LittleWhiteBoxConfig>('lwbConfig', DEFAULT_LWB_CONFIG),
        dbGet<LittleWhiteBoxData>('lwbData', EMPTY_LWB_DATA),
        dbGet<ApiProfile[]>('apiProfiles', []),
      ]);

      const validChars = savedChars.length > 0 ? savedChars : [DEFAULT_CHARACTER];
      const targetChar = validChars.find((c) => c.id === savedActiveChar) || validChars[0];
      const basePresets = savedPresets.length > 0 ? savedPresets : DEFAULT_PRESETS;
      // 确保内置 Ny 完整大预设与精简预设对已有本地缓存的用户也自动可见
      let validPresets = basePresets.map((p) =>
        p.id === NY_PRESET.id && !p.entries ? NY_PRESET : p
      );
      if (!validPresets.some((p) => p.id === NY_PRESET.id)) {
        validPresets = [NY_PRESET, ...validPresets];
      }
      if (!validPresets.some((p) => p.id === NY_FULL_PRESET.id)) {
        validPresets = [NY_FULL_PRESET, ...validPresets];
      }
      const targetPreset = validPresets.find((p) => p.id === savedActivePresetId) || validPresets[0];

      setApiConfig({ ...DEFAULT_API_CONFIG, ...savedApi });
      setCharacters(validChars);
      setActiveCharId(targetChar.id);
      setSessions(savedSessions);
      setWorldBooks(savedBooks);
      setPresets(validPresets);
      setActivePresetId(targetPreset.id);
      setRegexRules(savedRegex);
      setLwbConfig({ ...DEFAULT_LWB_CONFIG, ...savedLwbConfig });
      setLwbData({ ...EMPTY_LWB_DATA, ...savedLwbData });
      setApiProfiles(savedProfiles);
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

  useEffect(() => {
    if (!hydrated) return;
    dbSet('lwbConfig', lwbConfig);
  }, [lwbConfig, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    dbSet('lwbData', lwbData);
  }, [lwbData, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    dbSet('apiProfiles', apiProfiles);
  }, [apiProfiles, hydrated]);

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
    const currentMemories = getCharMemories(lwbData, charId);
    const currentState = getCharState(lwbData, charId);

    const promptMessages = buildChatMessages({
      character: char,
      apiConfig,
      messages: historyForPrompt,
      worldBooks,
      activePreset,
      regexRules,
      lwbConfig,
      memories: currentMemories,
      roleplayState: currentState,
    });

    try {
      const fullReply = await streamChatCompletion({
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

      // 解析并自动合并小白X 状态栏更新
      if (lwbConfig.enabled && fullReply) {
        const { cleanText, nextState, updated } = extractAndMergeState(fullReply, currentState);
        if (updated) {
          setLwbData((prev) => ({
            ...prev,
            stateByChar: { ...prev.stateByChar, [charId]: nextState },
          }));
          updateSessionMessages(charId, (prev) =>
            prev.map((m) => {
              if (m.id !== targetAssistantMsgId) return m;
              const nextSwipes = [...m.swipes];
              nextSwipes[swipeIndex] = cleanText;
              return { ...m, swipes: nextSwipes };
            })
          );
        }
      }

      // 若开启自动总结且达到间隔层数，后台用独立后勤模型总结
      const totalMsgsAfter = historyForPrompt.length + 1;
      if (
        lwbConfig.enabled &&
        lwbConfig.autoSummarizeEvery > 0 &&
        totalMsgsAfter >= lwbConfig.autoSummarizeEvery &&
        totalMsgsAfter % lwbConfig.autoSummarizeEvery === 0
      ) {
        handleRunSummarize(charId, [
          ...historyForPrompt,
          {
            id: targetAssistantMsgId,
            role: 'assistant',
            swipes: [fullReply],
            activeSwipe: 0,
            timestamp: Date.now(),
          },
        ]);
      }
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

  // 继续生成（Continue）：在当前 AI 回复末尾接着往后续写
  const handleContinue = async (messageId: string) => {
    const target = activeSession.messages.find((m) => m.id === messageId);
    if (!target || isGenerating) return;

    const existingText = getActiveMessageText(target);
    const swipeIndex = target.activeSwipe;
    const charId = activeCharacter.id;

    setErrorText('');
    setIsGenerating(true);
    const controller = new AbortController();
    abortRef.current = controller;

    const baseMessages = buildChatMessages({
      character: activeCharacter,
      apiConfig,
      messages: activeSession.messages,
      worldBooks,
      activePreset,
      regexRules,
      lwbConfig,
      memories: getCharMemories(lwbData, charId),
      roleplayState: getCharState(lwbData, charId),
    });

    baseMessages.push({
      role: 'user',
      content:
        '请紧接上一条回复的最后一句继续往下自然续写，不要重复已经写过的内容，保持同一人称与文风。',
    });

    try {
      await streamChatCompletion({
        config: apiConfig,
        messages: baseMessages,
        signal: controller.signal,
        onDelta: (_chunk, fullAdded) => {
          updateSessionMessages(charId, (prev) =>
            prev.map((m) => {
              if (m.id !== messageId) return m;
              const nextSwipes = [...m.swipes];
              nextSwipes[swipeIndex] = `${existingText}${existingText.endsWith('\n') ? '' : '\n'}${fullAdded}`;
              return { ...m, swipes: nextSwipes };
            })
          );
        },
      });
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError') {
        setErrorText(err instanceof Error ? err.message : '续写失败');
      }
    } finally {
      setIsGenerating(false);
      abortRef.current = null;
    }
  };

  // 从某条消息回溯（截断其后所有楼层）
  const handleRewindTo = (messageId: string) => {
    updateSessionMessages(activeCharacter.id, (prev) => {
      const idx = prev.findIndex((m) => m.id === messageId);
      return idx >= 0 ? prev.slice(0, idx + 1) : prev;
    });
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

  const handleRunSummarize = async (
    targetCharId = activeCharacter.id,
    overrideMessages?: ChatMessage[]
  ) => {
    if (summarizing) return;
    setSummarizing(true);
    try {
      const char = characters.find((c) => c.id === targetCharId) || activeCharacter;
      const msgs = overrideMessages || (sessions[targetCharId]?.messages ?? activeSession.messages);
      const existing = getCharMemories(lwbData, targetCharId);
      const item = await generatePlotSummary({
        apiConfig,
        lwbConfig,
        character: char,
        messages: msgs,
        existingMemories: existing,
      });
      setLwbData((prev) => ({
        ...prev,
        memoriesByChar: {
          ...prev.memoriesByChar,
          [targetCharId]: [...getCharMemories(prev, targetCharId), item],
        },
      }));
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : '剧情总结失败');
    } finally {
      setSummarizing(false);
    }
  };

  const handleCreateSave = (name: string) => {
    const charId = activeCharacter.id;
    const slot: SaveSlot = {
      id: createId('save'),
      name,
      savedAt: Date.now(),
      messages: JSON.parse(JSON.stringify(activeSession.messages)),
      state: JSON.parse(JSON.stringify(getCharState(lwbData, charId))),
      memories: JSON.parse(JSON.stringify(getCharMemories(lwbData, charId))),
    };
    setLwbData((prev) => ({
      ...prev,
      savesByChar: {
        ...prev.savesByChar,
        [charId]: [slot, ...(prev.savesByChar[charId] || [])],
      },
    }));
  };

  const handleLoadSave = (slot: SaveSlot) => {
    const charId = activeCharacter.id;
    setSessions((prev) => ({
      ...prev,
      [charId]: {
        ...(prev[charId] || createInitialSession(activeCharacter)),
        messages: JSON.parse(JSON.stringify(slot.messages)),
        updatedAt: Date.now(),
      },
    }));
    setLwbData((prev) => ({
      ...prev,
      stateByChar: { ...prev.stateByChar, [charId]: JSON.parse(JSON.stringify(slot.state)) },
      memoriesByChar: {
        ...prev.memoriesByChar,
        [charId]: JSON.parse(JSON.stringify(slot.memories)),
      },
    }));
  };

  const handleExportBackup = () => {
    const payload = {
      app: 'mobile-tavern',
      version: 1,
      exportedAt: Date.now(),
      characters,
      activeCharId,
      sessions,
      worldBooks,
      presets,
      activePresetId,
      regexRules,
      lwbConfig,
      lwbData,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mobile-tavern-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportBackup = async (file: File) => {
    const raw = JSON.parse(await file.text()) as Record<string, unknown>;
    if (raw.app !== 'mobile-tavern') {
      throw new Error('不是有效的暗夜酒馆整库备份文件');
    }
    if (Array.isArray(raw.characters) && raw.characters.length > 0) {
      setCharacters(raw.characters as CharacterCard[]);
    }
    if (typeof raw.activeCharId === 'string') setActiveCharId(raw.activeCharId);
    if (raw.sessions && typeof raw.sessions === 'object') {
      setSessions(raw.sessions as Record<string, ChatSession>);
    }
    if (Array.isArray(raw.worldBooks)) setWorldBooks(raw.worldBooks as WorldBook[]);
    if (Array.isArray(raw.presets) && raw.presets.length > 0) {
      setPresets(raw.presets as PresetConfig[]);
    }
    if (typeof raw.activePresetId === 'string') setActivePresetId(raw.activePresetId);
    if (Array.isArray(raw.regexRules)) setRegexRules(raw.regexRules as RegexRule[]);
    if (raw.lwbConfig && typeof raw.lwbConfig === 'object') {
      setLwbConfig({ ...DEFAULT_LWB_CONFIG, ...(raw.lwbConfig as LittleWhiteBoxConfig) });
    }
    if (raw.lwbData && typeof raw.lwbData === 'object') {
      setLwbData({ ...EMPTY_LWB_DATA, ...(raw.lwbData as LittleWhiteBoxData) });
    }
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
            onContinue={handleContinue}
            onRewindTo={handleRewindTo}
            onSwipe={handleSwipe}
            onEditMessage={handleEditMessage}
            onDeleteMessage={handleDeleteMessage}
            onNewChat={handleNewChat}
            onOpenSettings={() => setTab('settings')}
            onOpenLittleWhiteBox={() => setLwbOpen(true)}
            onOpenPromptInspector={() => setInspectorOpen(true)}
            lwbBadgeText={
              getCharMemories(lwbData, activeCharacter.id).length > 0
                ? `${getCharMemories(lwbData, activeCharacter.id).length}记`
                : undefined
            }
            ttsEnabled={lwbConfig.ttsEnabled}
            ttsRate={lwbConfig.ttsRate}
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

        {tab === 'settings' && (
          <SettingsView
            config={apiConfig}
            profiles={apiProfiles}
            onChange={setApiConfig}
            onChangeProfiles={setApiProfiles}
            onExportBackup={handleExportBackup}
            onImportBackup={handleImportBackup}
          />
        )}
      </main>

      {inspectorOpen && (
        <PromptInspectorModal
          inspection={inspectPromptPayload({
            character: activeCharacter,
            apiConfig,
            messages: activeSession.messages,
            worldBooks,
            activePreset,
            regexRules,
            lwbConfig,
            memories: getCharMemories(lwbData, activeCharacter.id),
            roleplayState: getCharState(lwbData, activeCharacter.id),
          })}
          modelName={apiConfig.model}
          presetName={activePreset?.name || '默认预设'}
          onClose={() => setInspectorOpen(false)}
        />
      )}

      {lwbOpen && (
        <LittleWhiteBoxDrawer
          characterName={activeCharacter.name}
          config={lwbConfig}
          memories={getCharMemories(lwbData, activeCharacter.id)}
          state={getCharState(lwbData, activeCharacter.id)}
          saves={lwbData.savesByChar[activeCharacter.id] || []}
          summarizing={summarizing}
          onClose={() => setLwbOpen(false)}
          onChangeConfig={setLwbConfig}
          onRunSummarize={() => handleRunSummarize()}
          onChangeMemories={(next: MemoryItem[]) =>
            setLwbData((prev) => ({
              ...prev,
              memoriesByChar: { ...prev.memoriesByChar, [activeCharacter.id]: next },
            }))
          }
          onChangeState={(next: RoleplayState) =>
            setLwbData((prev) => ({
              ...prev,
              stateByChar: { ...prev.stateByChar, [activeCharacter.id]: next },
            }))
          }
          onCreateSave={handleCreateSave}
          onLoadSave={handleLoadSave}
          onDeleteSave={(slotId) =>
            setLwbData((prev) => ({
              ...prev,
              savesByChar: {
                ...prev.savesByChar,
                [activeCharacter.id]: (prev.savesByChar[activeCharacter.id] || []).filter(
                  (s) => s.id !== slotId
                ),
              },
            }))
          }
        />
      )}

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
