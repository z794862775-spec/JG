import { useRef, useState } from 'react';
import {
  Backpack,
  Brain,
  Download,
  Heart,
  MapPin,
  MessageCircle,
  Plus,
  RotateCcw,
  Save,
  Sliders,
  Smartphone,
  Sparkles,
  Trash2,
  Upload,
  Wallet,
} from 'lucide-react';
import type {
  LittleWhiteBoxConfig,
  MemoryItem,
  RoleplayState,
  SaveSlot,
} from '../types';
import { createId } from '../utils/storage';

type LwbTab = 'memory' | 'state' | 'os' | 'saves';

interface LittleWhiteBoxDrawerProps {
  characterName: string;
  config: LittleWhiteBoxConfig;
  memories: MemoryItem[];
  state: RoleplayState;
  saves: SaveSlot[];
  summarizing: boolean;
  onClose: () => void;
  onChangeConfig: (next: LittleWhiteBoxConfig) => void;
  onRunSummarize: () => void;
  onChangeMemories: (next: MemoryItem[]) => void;
  onChangeState: (next: RoleplayState) => void;
  onCreateSave: (name: string) => void;
  onLoadSave: (slot: SaveSlot) => void;
  onDeleteSave: (slotId: string) => void;
}

export default function LittleWhiteBoxDrawer({
  characterName,
  config,
  memories,
  state,
  saves,
  summarizing,
  onClose,
  onChangeConfig,
  onRunSummarize,
  onChangeMemories,
  onChangeState,
  onCreateSave,
  onLoadSave,
  onDeleteSave,
}: LittleWhiteBoxDrawerProps) {
  const [tab, setTab] = useState<LwbTab>('memory');
  const [notice, setNotice] = useState('');
  const [newStatKey, setNewStatKey] = useState('');
  const [newStatVal, setNewStatVal] = useState('');
  const [newQuest, setNewQuest] = useState('');
  const [newItem, setNewItem] = useState('');
  const importRef = useRef<HTMLInputElement>(null);

  const handleExportMemories = () => {
    const blob = new Blob(
      [JSON.stringify({ characterName, exportedAt: Date.now(), memories }, null, 2)],
      { type: 'application/json' }
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `lwb-memory-${characterName}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setNotice('记忆包 JSON 已导出');
  };

  const handleImportMemories = async (file: File) => {
    try {
      const json = JSON.parse(await file.text()) as { memories?: MemoryItem[] } | MemoryItem[];
      const list = Array.isArray(json) ? json : json.memories || [];
      if (!Array.isArray(list) || list.length === 0) {
        setNotice('文件里未找到有效记忆条目');
        return;
      }
      const normalized: MemoryItem[] = list
        .filter((m) => m && typeof m.summary === 'string')
        .map((m) => ({
          id: createId('mem'),
          summary: m.summary,
          createdAt: m.createdAt || Date.now(),
          messageCount: m.messageCount || 0,
        }));
      onChangeMemories([...memories, ...normalized]);
      setNotice(`已导入 ${normalized.length} 条记忆`);
    } catch {
      setNotice('记忆包解析失败，请确认是有效的 JSON 文件');
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-sheet"
        style={{ maxHeight: '90%', height: '86%' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Sparkles size={16} color="#ecc98e" />
            <h3>小白X · {characterName}</h3>
          </div>
          <button className="mini-btn" onClick={onClose}>
            收起
          </button>
        </div>

        {/* 4 个子标签 */}
        <div className="seg-bar" style={{ gridTemplateColumns: 'repeat(4, 1fr)' }}>
          <button
            className={`seg-btn ${tab === 'memory' ? 'active' : ''}`}
            onClick={() => setTab('memory')}
          >
            <Brain size={13} /> 记忆
          </button>
          <button
            className={`seg-btn ${tab === 'state' ? 'active' : ''}`}
            onClick={() => setTab('state')}
          >
            <Heart size={13} /> 状态
          </button>
          <button
            className={`seg-btn ${tab === 'os' ? 'active' : ''}`}
            onClick={() => setTab('os')}
          >
            <Smartphone size={13} /> 小白OS
          </button>
          <button
            className={`seg-btn ${tab === 'saves' ? 'active' : ''}`}
            onClick={() => setTab('saves')}
          >
            <Save size={13} /> 存档/设
          </button>
        </div>

        <div className="modal-body" style={{ flex: 1 }}>
          {notice && (
            <div className="banner-success" style={{ marginBottom: 10 }}>
              {notice}
            </div>
          )}

          {/* ===== 1. 剧情记忆总结 ===== */}
          {tab === 'memory' && (
            <>
              <div className="card">
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 8,
                    marginBottom: 10,
                  }}
                >
                  <strong style={{ fontSize: 13, color: '#ecc98e' }}>
                    独立后勤总结（防忘设定 / 省 Token）
                  </strong>
                  <span className="tag">{config.utilityModel || '跟随主模型'}</span>
                </div>
                <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
                  <button
                    className="btn btn-primary"
                    style={{ flex: 1 }}
                    disabled={summarizing}
                    onClick={onRunSummarize}
                  >
                    <Sparkles size={14} /> {summarizing ? '后勤模型总结中...' : '立即总结近期剧情'}
                  </button>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    className="btn"
                    style={{ flex: 1, padding: '6px 10px', fontSize: 12 }}
                    onClick={handleExportMemories}
                  >
                    <Download size={13} /> 导出记忆包
                  </button>
                  <input
                    ref={importRef}
                    type="file"
                    accept=".json,application/json"
                    style={{ display: 'none' }}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleImportMemories(f);
                      e.target.value = '';
                    }}
                  />
                  <button
                    className="btn"
                    style={{ flex: 1, padding: '6px 10px', fontSize: 12 }}
                    onClick={() => importRef.current?.click()}
                  >
                    <Upload size={13} /> 导入记忆包
                  </button>
                </div>
              </div>

              {memories.length === 0 ? (
                <div className="card" style={{ textAlign: 'center', fontSize: 13, color: '#867663' }}>
                  暂无剧情记忆。聊几轮后点击「立即总结近期剧情」，将自动调用后勤模型（默认{' '}
                  <code>gpt-4.1-mini</code>）压缩剧情并持续注入后续对话。
                </div>
              ) : (
                memories
                  .slice()
                  .reverse()
                  .map((m, idx) => (
                    <div key={m.id} className="card">
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          marginBottom: 6,
                          fontSize: 11,
                          color: '#867663',
                        }}
                      >
                        <span>
                          记忆 #{memories.length - idx} ·{' '}
                          {new Date(m.createdAt).toLocaleTimeString('zh-CN', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                        <button
                          className="mini-btn"
                          onClick={() =>
                            onChangeMemories(memories.filter((item) => item.id !== m.id))
                          }
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                      <div style={{ fontSize: 13, color: '#efe5d5', lineHeight: 1.65 }}>
                        {m.summary}
                      </div>
                    </div>
                  ))
              )}
            </>
          )}

          {/* ===== 2. 变量、状态栏与任务 ===== */}
          {tab === 'state' && (
            <>
              <div className="card">
                <strong style={{ display: 'block', fontSize: 13, color: '#ecc98e', marginBottom: 10 }}>
                  角色属性与变量（AI 可自动更新）
                </strong>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {Object.entries(state.stats).map(([k, v]) => {
                    const num = typeof v === 'number' ? v : Number(v);
                    const isPercent = !Number.isNaN(num) && num >= 0 && num <= 100 && String(v).trim() !== '';
                    return (
                      <div key={k}>
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            fontSize: 13,
                            marginBottom: 4,
                          }}
                        >
                          <span style={{ color: '#bba992' }}>{k}</span>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <strong style={{ color: '#ecc98e' }}>{String(v)}</strong>
                            <button
                              className="mini-btn"
                              onClick={() => {
                                const nextStats = { ...state.stats };
                                delete nextStats[k];
                                onChangeState({ ...state, stats: nextStats });
                              }}
                            >
                              <Trash2 size={12} />
                            </button>
                          </div>
                        </div>
                        {isPercent && (
                          <div
                            style={{
                              height: 6,
                              borderRadius: 999,
                              background: 'var(--bg-deep)',
                              overflow: 'hidden',
                            }}
                          >
                            <div
                              style={{
                                width: `${num}%`,
                                height: '100%',
                                background: 'linear-gradient(90deg, #a57c42, #ecc98e)',
                              }}
                            />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                <div style={{ display: 'flex', gap: 6, marginTop: 12 }}>
                  <input
                    className="input"
                    style={{ flex: 1, padding: '7px 9px', fontSize: 12 }}
                    placeholder="变量名（如 体力）"
                    value={newStatKey}
                    onChange={(e) => setNewStatKey(e.target.value)}
                  />
                  <input
                    className="input"
                    style={{ width: 92, padding: '7px 9px', fontSize: 12 }}
                    placeholder="值（如 80）"
                    value={newStatVal}
                    onChange={(e) => setNewStatVal(e.target.value)}
                  />
                  <button
                    className="btn btn-primary"
                    style={{ padding: '7px 10px' }}
                    onClick={() => {
                      if (!newStatKey.trim()) return;
                      const parsed = Number(newStatVal);
                      onChangeState({
                        ...state,
                        stats: {
                          ...state.stats,
                          [newStatKey.trim()]:
                            newStatVal.trim() !== '' && !Number.isNaN(parsed)
                              ? parsed
                              : newStatVal.trim() || '正常',
                        },
                      });
                      setNewStatKey('');
                      setNewStatVal('');
                    }}
                  >
                    <Plus size={14} />
                  </button>
                </div>
              </div>

              <div className="card">
                <strong style={{ display: 'block', fontSize: 13, color: '#ecc98e', marginBottom: 10 }}>
                  当前任务清单（{state.quests.length}）
                </strong>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {state.quests.map((q) => (
                    <div
                      key={q.id}
                      style={{
                        display: 'flex',
                        alignItems: 'flex-start',
                        justifyContent: 'space-between',
                        gap: 8,
                        padding: 8,
                        borderRadius: 8,
                        background: 'var(--bg-deep)',
                      }}
                    >
                      <label style={{ display: 'flex', gap: 8, alignItems: 'flex-start', flex: 1, cursor: 'pointer' }}>
                        <input
                          type="checkbox"
                          checked={q.status === 'done'}
                          style={{ marginTop: 2, accentColor: '#d6b278' }}
                          onChange={(e) =>
                            onChangeState({
                              ...state,
                              quests: state.quests.map((it) =>
                                it.id === q.id
                                  ? { ...it, status: e.target.checked ? 'done' : 'active' }
                                  : it
                              ),
                            })
                          }
                        />
                        <div style={{ fontSize: 13 }}>
                          <div
                            style={{
                              color: q.status === 'done' ? '#867663' : '#f2e8d8',
                              textDecoration: q.status === 'done' ? 'line-through' : 'none',
                            }}
                          >
                            {q.title}
                          </div>
                          {q.note && (
                            <div style={{ fontSize: 11, color: '#867663', marginTop: 2 }}>
                              {q.note}
                            </div>
                          )}
                        </div>
                      </label>
                      <button
                        className="mini-btn"
                        onClick={() =>
                          onChangeState({
                            ...state,
                            quests: state.quests.filter((it) => it.id !== q.id),
                          })
                        }
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  ))}
                </div>
                <div style={{ display: 'flex', gap: 6, marginTop: 10 }}>
                  <input
                    className="input"
                    style={{ flex: 1, padding: '7px 9px', fontSize: 12 }}
                    placeholder="添加新任务目标..."
                    value={newQuest}
                    onChange={(e) => setNewQuest(e.target.value)}
                  />
                  <button
                    className="btn btn-primary"
                    style={{ padding: '7px 10px' }}
                    onClick={() => {
                      if (!newQuest.trim()) return;
                      onChangeState({
                        ...state,
                        quests: [
                          { id: createId('q'), title: newQuest.trim(), status: 'active' },
                          ...state.quests,
                        ],
                      });
                      setNewQuest('');
                    }}
                  >
                    <Plus size={14} />
                  </button>
                </div>
              </div>
            </>
          )}

          {/* ===== 3. 小白 OS（地图 / 钱包 / 背包 / 模拟私信） ===== */}
          {tab === 'os' && (
            <>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 12 }}>
                <div className="card" style={{ marginBottom: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: '#d6b278', fontSize: 12 }}>
                    <MapPin size={14} /> 当前位置
                  </div>
                  <input
                    className="input"
                    style={{ marginTop: 8, padding: '6px 8px', fontSize: 13 }}
                    value={state.location}
                    onChange={(e) => onChangeState({ ...state, location: e.target.value })}
                  />
                </div>
                <div className="card" style={{ marginBottom: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: '#d6b278', fontSize: 12 }}>
                    <Wallet size={14} /> 钱包（{state.currencyName}）
                  </div>
                  <input
                    className="input"
                    type="number"
                    style={{ marginTop: 8, padding: '6px 8px', fontSize: 13 }}
                    value={state.currencyAmount}
                    onChange={(e) =>
                      onChangeState({ ...state, currencyAmount: Number(e.target.value) || 0 })
                    }
                  />
                </div>
              </div>

              <div className="card">
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: '#ecc98e', fontSize: 13, marginBottom: 8 }}>
                  <Backpack size={14} /> 随身背包（{state.inventory.length}）
                </div>
                <div className="chip-row" style={{ marginBottom: 10 }}>
                  {state.inventory.map((item, i) => (
                    <span
                      key={`${item}_${i}`}
                      className="chip active"
                      style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                      onClick={() =>
                        onChangeState({
                          ...state,
                          inventory: state.inventory.filter((_, idx) => idx !== i),
                        })
                      }
                      title="点击移出背包"
                    >
                      {item} ×
                    </span>
                  ))}
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <input
                    className="input"
                    style={{ flex: 1, padding: '7px 9px', fontSize: 12 }}
                    placeholder="添加背包物品..."
                    value={newItem}
                    onChange={(e) => setNewItem(e.target.value)}
                  />
                  <button
                    className="btn btn-primary"
                    style={{ padding: '7px 10px' }}
                    onClick={() => {
                      if (!newItem.trim()) return;
                      onChangeState({
                        ...state,
                        inventory: [...state.inventory, newItem.trim()],
                      });
                      setNewItem('');
                    }}
                  >
                    <Plus size={14} />
                  </button>
                </div>
              </div>

              <div className="card">
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: '#ecc98e', fontSize: 13, marginBottom: 10 }}>
                  <MessageCircle size={14} /> 模拟终端 / 私人通讯
                </div>
                {state.osMessages.length === 0 ? (
                  <div style={{ fontSize: 12, color: '#867663' }}>暂无新通讯消息</div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {state.osMessages.map((msg) => (
                      <div
                        key={msg.id}
                        style={{
                          padding: 9,
                          borderRadius: 10,
                          background: 'var(--bg-deep)',
                          border: '1px solid var(--border-subtle)',
                        }}
                      >
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            fontSize: 11,
                            color: '#d6b278',
                            marginBottom: 4,
                          }}
                        >
                          <strong>{msg.sender}</strong>
                          <span style={{ color: '#867663' }}>{msg.timeLabel}</span>
                        </div>
                        <div style={{ fontSize: 13, color: '#efe5d5', lineHeight: 1.5 }}>
                          {msg.content}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}

          {/* ===== 4. 剧情存档 & 小白X 设置 ===== */}
          {tab === 'saves' && (
            <>
              <div className="card">
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginBottom: 10,
                  }}
                >
                  <strong style={{ fontSize: 13, color: '#ecc98e' }}>
                    多槽位剧情存档（含对话 + 状态 + 记忆）
                  </strong>
                </div>
                <button
                  className="btn btn-primary"
                  style={{ width: '100%', marginBottom: 10 }}
                  onClick={() => {
                    const name = window.prompt(
                      '输入存档名称：',
                      `节点 ${new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })}`
                    );
                    if (name?.trim()) {
                      onCreateSave(name.trim());
                      setNotice(`已保存剧情存档「${name.trim()}」`);
                    }
                  }}
                >
                  <Save size={14} /> 新建当前剧情存档
                </button>

                {saves.length === 0 ? (
                  <div style={{ fontSize: 12, color: '#867663', textAlign: 'center', padding: 8 }}>
                    还没有存档，遇到关键分支前可随时存一个档。
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {saves.map((s) => (
                      <div
                        key={s.id}
                        style={{
                          padding: 9,
                          borderRadius: 10,
                          background: 'var(--bg-deep)',
                          border: '1px solid var(--border-subtle)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 8,
                        }}
                      >
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontSize: 13, color: '#f2e8d8', fontWeight: 600 }}>
                            {s.name}
                          </div>
                          <div style={{ fontSize: 11, color: '#867663' }}>
                            {s.messages.length} 条消息 · {s.memories.length} 条记忆 ·{' '}
                            {new Date(s.savedAt).toLocaleString('zh-CN', {
                              month: '2-digit',
                              day: '2-digit',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </div>
                        </div>
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button
                            className="btn"
                            style={{ padding: '5px 8px', fontSize: 12 }}
                            onClick={() => {
                              if (window.confirm(`确定读取存档「${s.name}」并覆盖当前对话与状态？`)) {
                                onLoadSave(s);
                                setNotice(`已读档至「${s.name}」`);
                              }
                            }}
                          >
                            <RotateCcw size={12} /> 读档
                          </button>
                          <button
                            className="btn btn-danger"
                            style={{ padding: '5px 8px', fontSize: 12 }}
                            onClick={() => onDeleteSave(s.id)}
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="card">
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: '#ecc98e', fontSize: 13, marginBottom: 12 }}>
                  <Sliders size={14} /> 小白X 插件开关与后勤设置
                </div>

                <div className="field" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: 13, color: '#bba992' }}>启用小白X 记忆与状态注入</span>
                  <input
                    type="checkbox"
                    checked={config.enabled}
                    style={{ width: 18, height: 18, accentColor: '#d6b278' }}
                    onChange={(e) => onChangeConfig({ ...config, enabled: e.target.checked })}
                  />
                </div>

                <div className="field" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: 13, color: '#bba992' }}>允许 AI 自动更新状态栏/私信</span>
                  <input
                    type="checkbox"
                    checked={config.injectStateProtocol}
                    style={{ width: 18, height: 18, accentColor: '#d6b278' }}
                    onChange={(e) =>
                      onChangeConfig({ ...config, injectStateProtocol: e.target.checked })
                    }
                  />
                </div>

                <div className="field" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: 13, color: '#bba992' }}>显示一键语音朗读（TTS）按钮</span>
                  <input
                    type="checkbox"
                    checked={config.ttsEnabled}
                    style={{ width: 18, height: 18, accentColor: '#d6b278' }}
                    onChange={(e) => onChangeConfig({ ...config, ttsEnabled: e.target.checked })}
                  />
                </div>

                <div className="field">
                  <label>独立后勤总结模型（推荐 gpt-4.1-mini）</label>
                  <input
                    className="input"
                    value={config.utilityModel}
                    onChange={(e) => onChangeConfig({ ...config, utilityModel: e.target.value })}
                    placeholder="gpt-4.1-mini"
                  />
                </div>

                <div className="field">
                  <label>
                    <span>自动总结间隔（每 N 条消息，0 为仅手动）</span>
                    <span style={{ color: '#d6b278' }}>{config.autoSummarizeEvery}</span>
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={30}
                    step={2}
                    style={{ width: '100%', accentColor: '#d6b278' }}
                    value={config.autoSummarizeEvery}
                    onChange={(e) =>
                      onChangeConfig({ ...config, autoSummarizeEvery: Number(e.target.value) })
                    }
                  />
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
