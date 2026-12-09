import { useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  Code2,
  Edit3,
  Plus,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  PresetConfig,
  PresetPromptEntry,
  RegexRule,
  WorldBook,
  WorldBookEntry,
} from '../types';
import { parsePresetFile, parseRegexFile, parseWorldBookFile } from '../utils/pluginParser';
import { createId } from '../utils/storage';

type PluginSubTab = 'worldbooks' | 'presets' | 'regex';

interface PluginsViewProps {
  worldBooks: WorldBook[];
  presets: PresetConfig[];
  activePresetId: string;
  regexRules: RegexRule[];
  onChangeWorldBooks: (next: WorldBook[]) => void;
  onChangePresets: (next: PresetConfig[]) => void;
  onSelectPreset: (presetId: string) => void;
  onApplyPresetParams: (preset: PresetConfig) => void;
  onChangeRegexRules: (next: RegexRule[]) => void;
}

export default function PluginsView({
  worldBooks,
  presets,
  activePresetId,
  regexRules,
  onChangeWorldBooks,
  onChangePresets,
  onSelectPreset,
  onApplyPresetParams,
  onChangeRegexRules,
}: PluginsViewProps) {
  const [subTab, setSubTab] = useState<PluginSubTab>('worldbooks');
  const [expandedBookId, setExpandedBookId] = useState<string>(worldBooks[0]?.id || '');
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  const [editingEntry, setEditingEntry] = useState<{
    bookId: string;
    entry: WorldBookEntry;
    keysText: string;
  } | null>(null);
  const [editingPreset, setEditingPreset] = useState<PresetConfig | null>(null);
  const [editingPresetEntry, setEditingPresetEntry] = useState<{
    presetId: string;
    entry: PresetPromptEntry;
  } | null>(null);
  const [expandedPresetId, setExpandedPresetId] = useState<string>('');
  const [presetEntrySearch, setPresetEntrySearch] = useState('');
  const [presetOnlyEnabled, setPresetOnlyEnabled] = useState(false);
  const [editingRegex, setEditingRegex] = useState<RegexRule | null>(null);

  const wbInputRef = useRef<HTMLInputElement>(null);
  const presetInputRef = useRef<HTMLInputElement>(null);
  const regexInputRef = useRef<HTMLInputElement>(null);

  const showMsg = (ok: boolean, text: string) => setNotice({ ok, text });

  // ===== 故事书操作 =====
  const handleImportWorldBook = async (file: File) => {
    try {
      const book = await parseWorldBookFile(file);
      onChangeWorldBooks([book, ...worldBooks]);
      setExpandedBookId(book.id);
      showMsg(true, `已导入故事书「${book.name}」（共 ${book.entries.length} 条目）`);
    } catch (err) {
      showMsg(false, err instanceof Error ? err.message : '导入故事书失败');
    }
  };

  const handleCreateWorldBook = () => {
    const name = window.prompt('请输入新故事书名称：', '我的自定义世界书');
    if (!name?.trim()) return;
    const book: WorldBook = {
      id: createId('wb'),
      name: name.trim(),
      description: '手动创建的故事书',
      enabled: true,
      scanDepth: 4,
      entries: [],
    };
    onChangeWorldBooks([book, ...worldBooks]);
    setExpandedBookId(book.id);
  };

  const handleSaveEntry = () => {
    if (!editingEntry) return;
    const keys = editingEntry.keysText
      .split(/[,，]/)
      .map((k) => k.trim())
      .filter(Boolean);
    const updatedEntry: WorldBookEntry = {
      ...editingEntry.entry,
      title: editingEntry.entry.title.trim() || keys[0] || '未命名条目',
      keys,
    };

    onChangeWorldBooks(
      worldBooks.map((book) => {
        if (book.id !== editingEntry.bookId) return book;
        const exists = book.entries.some((e) => e.id === updatedEntry.id);
        return {
          ...book,
          entries: exists
            ? book.entries.map((e) => (e.id === updatedEntry.id ? updatedEntry : e))
            : [...book.entries, updatedEntry],
        };
      })
    );
    setEditingEntry(null);
  };

  // ===== 预设操作 =====
  const handleImportPreset = async (file: File) => {
    try {
      const preset = await parsePresetFile(file);
      onChangePresets([preset, ...presets]);
      onSelectPreset(preset.id);
      showMsg(true, `已导入并启用预设「${preset.name}」`);
    } catch (err) {
      showMsg(false, err instanceof Error ? err.message : '导入预设失败');
    }
  };

  const handleSavePreset = () => {
    if (!editingPreset || !editingPreset.name.trim()) return;
    const exists = presets.some((p) => p.id === editingPreset.id);
    const next = exists
      ? presets.map((p) => (p.id === editingPreset.id ? editingPreset : p))
      : [editingPreset, ...presets];
    onChangePresets(next);
    setEditingPreset(null);
  };

  // ===== 正则操作 =====
  const handleImportRegex = async (file: File) => {
    try {
      const rules = await parseRegexFile(file);
      onChangeRegexRules([...rules, ...regexRules]);
      showMsg(true, `已导入 ${rules.length} 条正则规则`);
    } catch (err) {
      showMsg(false, err instanceof Error ? err.message : '导入正则失败');
    }
  };

  const handleSaveRegex = () => {
    if (!editingRegex || !editingRegex.pattern.trim()) return;
    const exists = regexRules.some((r) => r.id === editingRegex.id);
    const next = exists
      ? regexRules.map((r) => (r.id === editingRegex.id ? editingRegex : r))
      : [editingRegex, ...regexRules];
    onChangeRegexRules(next);
    setEditingRegex(null);
  };

  return (
    <>
      <header className="top-bar">
        <div className="top-bar-title">
          <h2>故事书与插件</h2>
        </div>
        <div style={{ display: 'flex', gap: 6 }}>
          {subTab === 'worldbooks' && (
            <>
              <input
                ref={wbInputRef}
                type="file"
                accept=".json,application/json"
                style={{ display: 'none' }}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleImportWorldBook(f);
                  e.target.value = '';
                }}
              />
              <button
                className="btn btn-primary"
                style={{ padding: '7px 10px' }}
                onClick={() => wbInputRef.current?.click()}
              >
                <Upload size={14} /> 导入 JSON
              </button>
              <button className="icon-btn" title="新建故事书" onClick={handleCreateWorldBook}>
                <Plus size={18} />
              </button>
            </>
          )}

          {subTab === 'presets' && (
            <>
              <input
                ref={presetInputRef}
                type="file"
                accept=".json,application/json"
                style={{ display: 'none' }}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleImportPreset(f);
                  e.target.value = '';
                }}
              />
              <button
                className="btn btn-primary"
                style={{ padding: '7px 10px' }}
                onClick={() => presetInputRef.current?.click()}
              >
                <Upload size={14} /> 导入预设
              </button>
              <button
                className="icon-btn"
                title="新建预设"
                onClick={() =>
                  setEditingPreset({
                    id: createId('preset'),
                    name: '新文风预设',
                    systemPrompt: '',
                    postHistoryInstructions: '',
                    temperature: 0.85,
                    topP: 0.95,
                    maxTokens: 1200,
                  })
                }
              >
                <Plus size={18} />
              </button>
            </>
          )}

          {subTab === 'regex' && (
            <>
              <input
                ref={regexInputRef}
                type="file"
                accept=".json,application/json"
                style={{ display: 'none' }}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleImportRegex(f);
                  e.target.value = '';
                }}
              />
              <button
                className="btn btn-primary"
                style={{ padding: '7px 10px' }}
                onClick={() => regexInputRef.current?.click()}
              >
                <Upload size={14} /> 导入正则
              </button>
              <button
                className="icon-btn"
                title="新建正则规则"
                onClick={() =>
                  setEditingRegex({
                    id: createId('regex'),
                    name: '新正则规则',
                    pattern: '',
                    flags: 'gi',
                    replacement: '',
                    enabled: true,
                    scope: 'display',
                  })
                }
              >
                <Plus size={18} />
              </button>
            </>
          )}
        </div>
      </header>

      {/* 子标签分段栏 */}
      <div className="seg-bar">
        <button
          className={`seg-btn ${subTab === 'worldbooks' ? 'active' : ''}`}
          onClick={() => {
            setSubTab('worldbooks');
            setNotice(null);
          }}
        >
          <BookOpen size={14} /> 故事书 ({worldBooks.length})
        </button>
        <button
          className={`seg-btn ${subTab === 'presets' ? 'active' : ''}`}
          onClick={() => {
            setSubTab('presets');
            setNotice(null);
          }}
        >
          <Sparkles size={14} /> 预设 ({presets.length})
        </button>
        <button
          className={`seg-btn ${subTab === 'regex' ? 'active' : ''}`}
          onClick={() => {
            setSubTab('regex');
            setNotice(null);
          }}
        >
          <Code2 size={14} /> 正则 ({regexRules.length})
        </button>
      </div>

      <div className="scroll-body">
        {notice && (
          <div
            className={notice.ok ? 'banner-success' : 'banner-error'}
            style={{ margin: '0 0 12px' }}
          >
            {notice.text}
          </div>
        )}

        {/* ===== 1. 故事书面板 ===== */}
        {subTab === 'worldbooks' && (
          <>
            {worldBooks.map((book) => {
              const expanded = expandedBookId === book.id;
              return (
                <div key={book.id} className={`card ${book.enabled ? 'card-active' : ''}`}>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 8,
                    }}
                  >
                    <div
                      style={{ flex: 1, minWidth: 0, cursor: 'pointer' }}
                      onClick={() => setExpandedBookId(expanded ? '' : book.id)}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <strong style={{ fontSize: 14, color: '#f2e8d8' }}>{book.name}</strong>
                        <span className="tag">{book.entries.length} 条</span>
                      </div>
                      <div style={{ fontSize: 12, color: '#867663', marginTop: 3 }}>
                        扫描深度：最近 {book.scanDepth} 条消息
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <input
                        type="checkbox"
                        checked={book.enabled}
                        title="启用/停用该故事书"
                        style={{ width: 18, height: 18, accentColor: '#d6b278' }}
                        onChange={(e) =>
                          onChangeWorldBooks(
                            worldBooks.map((b) =>
                              b.id === book.id ? { ...b, enabled: e.target.checked } : b
                            )
                          )
                        }
                      />
                      <button
                        className="icon-btn"
                        style={{ width: 30, height: 30 }}
                        onClick={() => setExpandedBookId(expanded ? '' : book.id)}
                      >
                        {expanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                      </button>
                    </div>
                  </div>

                  {expanded && (
                    <div style={{ marginTop: 12, paddingTop: 10, borderTop: '1px solid var(--border-subtle)' }}>
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          marginBottom: 10,
                          gap: 8,
                        }}
                      >
                        <button
                          className="btn"
                          style={{ padding: '5px 10px', fontSize: 12 }}
                          onClick={() =>
                            setEditingEntry({
                              bookId: book.id,
                              entry: {
                                id: createId('wb_entry'),
                                title: '',
                                keys: [],
                                content: '',
                                enabled: true,
                                constant: false,
                                position: 'after_char',
                                order: 100,
                              },
                              keysText: '',
                            })
                          }
                        >
                          <Plus size={13} /> 添加条目
                        </button>
                        <button
                          className="btn btn-danger"
                          style={{ padding: '5px 10px', fontSize: 12 }}
                          onClick={() => {
                            if (window.confirm(`确定删除故事书「${book.name}」吗？`)) {
                              onChangeWorldBooks(worldBooks.filter((b) => b.id !== book.id));
                            }
                          }}
                        >
                          <Trash2 size={13} /> 删除整本
                        </button>
                      </div>

                      {book.entries.length === 0 ? (
                        <div style={{ fontSize: 12, color: '#867663', textAlign: 'center', padding: 12 }}>
                          暂无条目，点击上方「添加条目」开始编写设定。
                        </div>
                      ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                          {book.entries.map((entry) => (
                            <div
                              key={entry.id}
                              style={{
                                padding: 10,
                                borderRadius: 10,
                                background: 'var(--bg-deep)',
                                border: '1px solid var(--border-subtle)',
                              }}
                            >
                              <div
                                style={{
                                  display: 'flex',
                                  justifyContent: 'space-between',
                                  alignItems: 'center',
                                  gap: 8,
                                }}
                              >
                                <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                                  <input
                                    type="checkbox"
                                    checked={entry.enabled}
                                    style={{ accentColor: '#d6b278' }}
                                    onChange={(e) =>
                                      onChangeWorldBooks(
                                        worldBooks.map((b) =>
                                          b.id !== book.id
                                            ? b
                                            : {
                                                ...b,
                                                entries: b.entries.map((it) =>
                                                  it.id === entry.id
                                                    ? { ...it, enabled: e.target.checked }
                                                    : it
                                                ),
                                              }
                                        )
                                      )
                                    }
                                  />
                                  <strong style={{ fontSize: 13, color: '#efe5d5' }}>
                                    {entry.title}
                                  </strong>
                                  <span className="tag">
                                    {entry.constant ? '常驻' : '关键词'}
                                  </span>
                                </div>
                                <div style={{ display: 'flex', gap: 4 }}>
                                  <button
                                    className="mini-btn"
                                    onClick={() =>
                                      setEditingEntry({
                                        bookId: book.id,
                                        entry: { ...entry },
                                        keysText: entry.keys.join(', '),
                                      })
                                    }
                                  >
                                    <Edit3 size={13} />
                                  </button>
                                  <button
                                    className="mini-btn"
                                    onClick={() =>
                                      onChangeWorldBooks(
                                        worldBooks.map((b) =>
                                          b.id !== book.id
                                            ? b
                                            : {
                                                ...b,
                                                entries: b.entries.filter((it) => it.id !== entry.id),
                                              }
                                        )
                                      )
                                    }
                                  >
                                    <Trash2 size={13} />
                                  </button>
                                </div>
                              </div>
                              {!entry.constant && entry.keys.length > 0 && (
                                <div style={{ fontSize: 11, color: '#d6b278', marginTop: 4 }}>
                                  触发词：{entry.keys.join(' / ')}
                                </div>
                              )}
                              <div
                                style={{
                                  fontSize: 12,
                                  color: '#bba992',
                                  marginTop: 4,
                                  display: '-webkit-box',
                                  WebkitLineClamp: 2,
                                  WebkitBoxOrient: 'vertical',
                                  overflow: 'hidden',
                                }}
                              >
                                {entry.content}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </>
        )}

        {/* ===== 2. 预设面板 ===== */}
        {subTab === 'presets' && (
          <>
            {presets.map((preset) => {
              const isActive = preset.id === activePresetId;
              const entries = preset.entries || [];
              const enabledCount = entries.filter((e) => e.enabled).length;
              const isExpanded = expandedPresetId === preset.id;
              const filteredEntries = isExpanded
                ? entries.filter((e) => {
                    if (presetOnlyEnabled && !e.enabled) return false;
                    if (presetEntrySearch.trim()) {
                      const q = presetEntrySearch.trim().toLowerCase();
                      return (
                        e.name.toLowerCase().includes(q) ||
                        e.content.toLowerCase().includes(q)
                      );
                    }
                    return true;
                  })
                : [];

              return (
                <div key={preset.id} className={`card ${isActive ? 'card-active' : ''}`}>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 8,
                      marginBottom: 8,
                    }}
                  >
                    <strong style={{ fontSize: 15, color: '#f2e8d8' }}>{preset.name}</strong>
                    {isActive && <span className="tag">使用中</span>}
                  </div>
                  <div
                    style={{
                      fontSize: 12,
                      color: '#bba992',
                      marginBottom: 10,
                      display: '-webkit-box',
                      WebkitLineClamp: 2,
                      WebkitBoxOrient: 'vertical',
                      overflow: 'hidden',
                    }}
                  >
                    {entries.length > 0
                      ? `包含 ${entries.length} 条可勾选小预设（当前已开启 ${enabledCount} 条）`
                      : preset.systemPrompt || '（无系统提示词）'}
                  </div>
                  <div style={{ fontSize: 11, color: '#867663', marginBottom: 10 }}>
                    温度 {preset.temperature} · Top-P {preset.topP} · Max Tokens {preset.maxTokens}
                  </div>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button
                      className={`btn ${isActive ? '' : 'btn-primary'}`}
                      style={{ flex: 1, padding: '6px 10px' }}
                      onClick={() => {
                        onSelectPreset(preset.id);
                        onApplyPresetParams(preset);
                        showMsg(true, `已启用预设「${preset.name}」并同步采样参数`);
                      }}
                    >
                      <Check size={14} /> {isActive ? '重新同步参数' : '启用该预设'}
                    </button>
                    {entries.length > 0 && (
                      <button
                        className="btn"
                        style={{
                          padding: '6px 10px',
                          borderColor: isExpanded ? 'var(--border-accent)' : undefined,
                          color: isExpanded ? 'var(--accent-gold-strong)' : undefined,
                        }}
                        onClick={() => {
                          setExpandedPresetId(isExpanded ? '' : preset.id);
                          setPresetEntrySearch('');
                        }}
                      >
                        {isExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />} 小预设 ({enabledCount}/{entries.length})
                      </button>
                    )}
                    <button
                      className="btn"
                      style={{ padding: '6px 10px' }}
                      onClick={() => setEditingPreset({ ...preset })}
                    >
                      <Edit3 size={14} />
                    </button>
                    {presets.length > 1 && (
                      <button
                        className="btn btn-danger"
                        style={{ padding: '6px 10px' }}
                        onClick={() => {
                          const next = presets.filter((p) => p.id !== preset.id);
                          onChangePresets(next);
                          if (isActive && next[0]) onSelectPreset(next[0].id);
                        }}
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>

                  {isExpanded && entries.length > 0 && (
                    <div
                      style={{
                        marginTop: 12,
                        paddingTop: 10,
                        borderTop: '1px solid var(--border-subtle)',
                      }}
                    >
                      <div style={{ display: 'flex', gap: 6, marginBottom: 10 }}>
                        <input
                          className="input"
                          style={{ flex: 1, padding: '7px 10px', fontSize: 12 }}
                          placeholder="搜索小预设（如 时间框 / 心理 / 防抢话 / Sogon）..."
                          value={presetEntrySearch}
                          onChange={(e) => setPresetEntrySearch(e.target.value)}
                        />
                        <button
                          className={`chip ${presetOnlyEnabled ? 'active' : ''}`}
                          style={{ whiteSpace: 'nowrap' }}
                          onClick={() => setPresetOnlyEnabled((v) => !v)}
                        >
                          {presetOnlyEnabled ? '仅已开 ✓' : '仅已开'}
                        </button>
                      </div>

                      <div
                        style={{
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 6,
                          maxHeight: 360,
                          overflowY: 'auto',
                        }}
                      >
                        {filteredEntries.map((entry) => (
                          <div
                            key={entry.id}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              gap: 8,
                              padding: '8px 10px',
                              borderRadius: 9,
                              background: 'var(--bg-deep)',
                              border: `1px solid ${
                                entry.enabled ? 'var(--border-accent)' : 'var(--border-subtle)'
                              }`,
                            }}
                          >
                            <label
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: 8,
                                flex: 1,
                                minWidth: 0,
                                cursor: 'pointer',
                              }}
                            >
                              <input
                                type="checkbox"
                                checked={entry.enabled}
                                style={{ width: 16, height: 16, accentColor: '#d6b278', flexShrink: 0 }}
                                onChange={(e) => {
                                  const checked = e.target.checked;
                                  onChangePresets(
                                    presets.map((p) =>
                                      p.id !== preset.id
                                        ? p
                                        : {
                                            ...p,
                                            entries: (p.entries || []).map((it) =>
                                              it.id === entry.id ? { ...it, enabled: checked } : it
                                            ),
                                          }
                                    )
                                  );
                                }}
                              />
                              <span
                                style={{
                                  fontSize: 13,
                                  color: entry.enabled ? '#f2e8d8' : '#867663',
                                  whiteSpace: 'nowrap',
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                }}
                              >
                                {entry.name}
                              </span>
                            </label>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexShrink: 0 }}>
                              <span className="tag">
                                {entry.position === 'after_history' ? '后' : '前'}
                              </span>
                              <button
                                className="mini-btn"
                                title="查看或编辑该条目"
                                onClick={() =>
                                  setEditingPresetEntry({
                                    presetId: preset.id,
                                    entry: { ...entry },
                                  })
                                }
                              >
                                <Edit3 size={12} />
                              </button>
                            </div>
                          </div>
                        ))}
                        {filteredEntries.length === 0 && (
                          <div style={{ textAlign: 'center', fontSize: 12, color: '#867663', padding: 12 }}>
                            没有匹配的小预设条目
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </>
        )}

        {/* ===== 3. 正则面板 ===== */}
        {subTab === 'regex' && (
          <>
            {regexRules.map((rule) => (
              <div key={rule.id} className={`card ${rule.enabled ? 'card-active' : ''}`}>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 8,
                    marginBottom: 6,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <input
                      type="checkbox"
                      checked={rule.enabled}
                      style={{ width: 17, height: 17, accentColor: '#d6b278' }}
                      onChange={(e) =>
                        onChangeRegexRules(
                          regexRules.map((r) =>
                            r.id === rule.id ? { ...r, enabled: e.target.checked } : r
                          )
                        )
                      }
                    />
                    <strong style={{ fontSize: 14, color: '#f2e8d8' }}>{rule.name}</strong>
                  </div>
                  <span className="tag">
                    {rule.scope === 'display' ? '显示美化' : '发送前处理'}
                  </span>
                </div>
                <div
                  style={{
                    fontSize: 12,
                    color: '#d6b278',
                    fontFamily: 'monospace',
                    background: 'var(--bg-deep)',
                    padding: '6px 8px',
                    borderRadius: 8,
                    marginBottom: 10,
                    overflowX: 'auto',
                  }}
                >
                  /{rule.pattern}/{rule.flags}
                </div>
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                  <button
                    className="btn"
                    style={{ padding: '5px 10px', fontSize: 12 }}
                    onClick={() => setEditingRegex({ ...rule })}
                  >
                    <Edit3 size={13} /> 编辑
                  </button>
                  <button
                    className="btn btn-danger"
                    style={{ padding: '5px 10px', fontSize: 12 }}
                    onClick={() => onChangeRegexRules(regexRules.filter((r) => r.id !== rule.id))}
                  >
                    <Trash2 size={13} /> 删除
                  </button>
                </div>
              </div>
            ))}
          </>
        )}
      </div>

      {/* ===== 故事书条目编辑弹窗 ===== */}
      {editingEntry && (
        <div className="modal-backdrop" onClick={() => setEditingEntry(null)}>
          <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>编辑故事书条目</h3>
              <button className="mini-btn" onClick={() => setEditingEntry(null)}>
                关闭
              </button>
            </div>
            <div className="modal-body">
              <div className="field">
                <label>条目标题</label>
                <input
                  className="input"
                  value={editingEntry.entry.title}
                  onChange={(e) =>
                    setEditingEntry({
                      ...editingEntry,
                      entry: { ...editingEntry.entry, title: e.target.value },
                    })
                  }
                  placeholder="例如：琥珀灯酒馆规矩"
                />
              </div>
              <div
                className="field"
                style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}
              >
                <span style={{ fontSize: 13, color: '#bba992' }}>常驻注入（无需关键词即生效）</span>
                <input
                  type="checkbox"
                  checked={editingEntry.entry.constant}
                  style={{ width: 18, height: 18, accentColor: '#d6b278' }}
                  onChange={(e) =>
                    setEditingEntry({
                      ...editingEntry,
                      entry: { ...editingEntry.entry, constant: e.target.checked },
                    })
                  }
                />
              </div>
              {!editingEntry.entry.constant && (
                <div className="field">
                  <label>触发关键词（多个用逗号分隔）</label>
                  <input
                    className="input"
                    value={editingEntry.keysText}
                    onChange={(e) => setEditingEntry({ ...editingEntry, keysText: e.target.value })}
                    placeholder="例如：雾港, 琥珀灯, 码头"
                  />
                </div>
              )}
              <div className="field">
                <label>插入位置</label>
                <div className="chip-row">
                  <button
                    className={`chip ${editingEntry.entry.position === 'before_char' ? 'active' : ''}`}
                    onClick={() =>
                      setEditingEntry({
                        ...editingEntry,
                        entry: { ...editingEntry.entry, position: 'before_char' },
                      })
                    }
                  >
                    角色设定之前
                  </button>
                  <button
                    className={`chip ${editingEntry.entry.position === 'after_char' ? 'active' : ''}`}
                    onClick={() =>
                      setEditingEntry({
                        ...editingEntry,
                        entry: { ...editingEntry.entry, position: 'after_char' },
                      })
                    }
                  >
                    角色设定之后
                  </button>
                </div>
              </div>
              <div className="field">
                <label>设定内容（支持 {'{{char}}'} / {'{{user}}'}）</label>
                <textarea
                  className="textarea"
                  style={{ minHeight: 130 }}
                  value={editingEntry.entry.content}
                  onChange={(e) =>
                    setEditingEntry({
                      ...editingEntry,
                      entry: { ...editingEntry.entry, content: e.target.value },
                    })
                  }
                />
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn" onClick={() => setEditingEntry(null)}>
                取消
              </button>
              <button
                className="btn btn-primary"
                disabled={!editingEntry.entry.content.trim()}
                onClick={handleSaveEntry}
              >
                保存条目
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===== 预设编辑弹窗 ===== */}
      {editingPreset && (
        <div className="modal-backdrop" onClick={() => setEditingPreset(null)}>
          <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>编辑文风预设</h3>
              <button className="mini-btn" onClick={() => setEditingPreset(null)}>
                关闭
              </button>
            </div>
            <div className="modal-body">
              <div className="field">
                <label>预设名称</label>
                <input
                  className="input"
                  value={editingPreset.name}
                  onChange={(e) => setEditingPreset({ ...editingPreset, name: e.target.value })}
                />
              </div>
              <div className="field">
                <label>系统提示词（System Prompt）</label>
                <textarea
                  className="textarea"
                  style={{ minHeight: 130 }}
                  value={editingPreset.systemPrompt}
                  onChange={(e) =>
                    setEditingPreset({ ...editingPreset, systemPrompt: e.target.value })
                  }
                />
              </div>
              <div className="field">
                <label>结尾指令（Post-History Instructions）</label>
                <textarea
                  className="textarea"
                  style={{ minHeight: 80 }}
                  value={editingPreset.postHistoryInstructions}
                  onChange={(e) =>
                    setEditingPreset({
                      ...editingPreset,
                      postHistoryInstructions: e.target.value,
                    })
                  }
                />
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn" onClick={() => setEditingPreset(null)}>
                取消
              </button>
              <button className="btn btn-primary" onClick={handleSavePreset}>
                保存预设
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===== 小预设单条目编辑弹窗 ===== */}
      {editingPresetEntry && (
        <div className="modal-backdrop" onClick={() => setEditingPresetEntry(null)}>
          <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>小预设 · {editingPresetEntry.entry.name}</h3>
              <button className="mini-btn" onClick={() => setEditingPresetEntry(null)}>
                关闭
              </button>
            </div>
            <div className="modal-body">
              <div className="field">
                <label>条目名称</label>
                <input
                  className="input"
                  value={editingPresetEntry.entry.name}
                  onChange={(e) =>
                    setEditingPresetEntry({
                      ...editingPresetEntry,
                      entry: { ...editingPresetEntry.entry, name: e.target.value },
                    })
                  }
                />
              </div>
              <div className="field">
                <label>提示词内容</label>
                <textarea
                  className="textarea"
                  style={{ minHeight: 200 }}
                  value={editingPresetEntry.entry.content}
                  onChange={(e) =>
                    setEditingPresetEntry({
                      ...editingPresetEntry,
                      entry: { ...editingPresetEntry.entry, content: e.target.value },
                    })
                  }
                />
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn" onClick={() => setEditingPresetEntry(null)}>
                取消
              </button>
              <button
                className="btn btn-primary"
                onClick={() => {
                  onChangePresets(
                    presets.map((p) =>
                      p.id !== editingPresetEntry.presetId
                        ? p
                        : {
                            ...p,
                            entries: (p.entries || []).map((it) =>
                              it.id === editingPresetEntry.entry.id
                                ? editingPresetEntry.entry
                                : it
                            ),
                          }
                    )
                  );
                  setEditingPresetEntry(null);
                }}
              >
                保存条目
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===== 正则编辑弹窗 ===== */}
      {editingRegex && (
        <div className="modal-backdrop" onClick={() => setEditingRegex(null)}>
          <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>编辑正则规则</h3>
              <button className="mini-btn" onClick={() => setEditingRegex(null)}>
                关闭
              </button>
            </div>
            <div className="modal-body">
              <div className="field">
                <label>规则名称</label>
                <input
                  className="input"
                  value={editingRegex.name}
                  onChange={(e) => setEditingRegex({ ...editingRegex, name: e.target.value })}
                />
              </div>
              <div className="field">
                <label>作用域</label>
                <div className="chip-row">
                  <button
                    className={`chip ${editingRegex.scope === 'display' ? 'active' : ''}`}
                    onClick={() => setEditingRegex({ ...editingRegex, scope: 'display' })}
                  >
                    仅界面显示美化
                  </button>
                  <button
                    className={`chip ${editingRegex.scope === 'prompt' ? 'active' : ''}`}
                    onClick={() => setEditingRegex({ ...editingRegex, scope: 'prompt' })}
                  >
                    发送给模型前清洗
                  </button>
                </div>
              </div>
              <div className="field">
                <label>正则表达式（Pattern）</label>
                <input
                  className="input"
                  value={editingRegex.pattern}
                  onChange={(e) => setEditingRegex({ ...editingRegex, pattern: e.target.value })}
                  placeholder="例如：<think>([\\s\\S]*?)<\\/think>"
                />
              </div>
              <div className="field">
                <label>标志位（Flags）</label>
                <input
                  className="input"
                  value={editingRegex.flags}
                  onChange={(e) => setEditingRegex({ ...editingRegex, flags: e.target.value })}
                  placeholder="gi"
                />
              </div>
              <div className="field">
                <label>替换为（Replacement，支持 $1 与安全 HTML）</label>
                <textarea
                  className="textarea"
                  value={editingRegex.replacement}
                  onChange={(e) =>
                    setEditingRegex({ ...editingRegex, replacement: e.target.value })
                  }
                />
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn" onClick={() => setEditingRegex(null)}>
                取消
              </button>
              <button
                className="btn btn-primary"
                disabled={!editingRegex.pattern.trim()}
                onClick={handleSaveRegex}
              >
                保存规则
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
