import { useRef, useState } from 'react';
import { Edit3, MessageSquare, Plus, Trash2, Upload } from 'lucide-react';
import type { CharacterCard, WorldBook } from '../types';
import { parseCharacterFile } from '../utils/cardParser';
import { createId } from '../utils/storage';

interface CharactersViewProps {
  characters: CharacterCard[];
  activeCharacterId: string;
  onSelectCharacter: (charId: string) => void;
  onSaveCharacter: (char: CharacterCard, embeddedBook?: WorldBook) => void;
  onDeleteCharacter: (charId: string) => void;
}

const EMPTY_FORM: CharacterCard = {
  id: '',
  name: '',
  avatar: '',
  description: '',
  personality: '',
  scenario: '',
  first_mes: '',
  mes_example: '',
  system_prompt: '',
  creator_notes: '',
  tags: [],
  createdAt: 0,
};

export default function CharactersView({
  characters,
  activeCharacterId,
  onSelectCharacter,
  onSaveCharacter,
  onDeleteCharacter,
}: CharactersViewProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [editing, setEditing] = useState<CharacterCard | null>(null);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const handleImportFile = async (file: File) => {
    setNotice(null);
    try {
      const { character, embeddedBook } = await parseCharacterFile(file);
      onSaveCharacter(character, embeddedBook);
      setNotice({
        type: 'ok',
        text: embeddedBook
          ? `已导入角色「${character.name}」，并自动提取附属故事书（${embeddedBook.entries.length} 条目）！`
          : `已成功导入角色「${character.name}」！`,
      });
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : '导入角色卡失败',
      });
    }
  };

  return (
    <>
      <header className="top-bar">
        <div className="top-bar-title">
          <h2>角色卡库（{characters.length}）</h2>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <input
            ref={fileInputRef}
            type="file"
            accept=".png,.json,image/png,application/json"
            style={{ display: 'none' }}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) handleImportFile(file);
              e.target.value = '';
            }}
          />
          <button
            className="btn btn-primary"
            style={{ padding: '7px 11px' }}
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload size={15} /> 导入 PNG/JSON
          </button>
          <button
            className="icon-btn"
            title="手动新建角色"
            onClick={() =>
              setEditing({
                ...EMPTY_FORM,
                id: createId('char'),
                createdAt: Date.now(),
              })
            }
          >
            <Plus size={18} />
          </button>
        </div>
      </header>

      <div className="scroll-body">
        {notice && (
          <div
            className={notice.type === 'ok' ? 'banner-success' : 'banner-error'}
            style={{ margin: '0 0 12px' }}
          >
            {notice.text}
          </div>
        )}

        <div className="card" style={{ padding: '10px 12px', fontSize: 12, color: '#b9a992' }}>
          直接支持导入 <strong>类脑 / SillyTavern PNG 角色卡</strong>（自动解析内嵌人设、开场白与附属故事书）及 JSON 角色卡。
        </div>

        {characters.map((char) => {
          const isActive = char.id === activeCharacterId;
          return (
            <div key={char.id} className={`card ${isActive ? 'card-active' : ''}`}>
              <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
                <div className="avatar avatar-lg">
                  {char.avatar ? (
                    <img src={char.avatar} alt={char.name} />
                  ) : (
                    char.name.slice(0, 1)
                  )}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 8,
                    }}
                  >
                    <strong style={{ fontSize: 15, color: '#f2e8d8' }}>{char.name}</strong>
                    {isActive && <span className="tag">当前对话</span>}
                  </div>
                  <p
                    style={{
                      margin: '6px 0 8px',
                      fontSize: 13,
                      color: '#b9a992',
                      display: '-webkit-box',
                      WebkitLineClamp: 2,
                      WebkitBoxOrient: 'vertical',
                      overflow: 'hidden',
                    }}
                  >
                    {char.description || char.first_mes || '暂无角色简介'}
                  </p>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
                    {char.tags.slice(0, 4).map((t) => (
                      <span key={t} className="tag">
                        {t}
                      </span>
                    ))}
                    {char.embeddedBookId && <span className="tag">含附属故事书</span>}
                  </div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button
                      className="btn btn-primary"
                      style={{ padding: '6px 12px', flex: 1 }}
                      onClick={() => onSelectCharacter(char.id)}
                    >
                      <MessageSquare size={14} /> 开始聊天
                    </button>
                    <button
                      className="btn"
                      style={{ padding: '6px 10px' }}
                      onClick={() => setEditing({ ...char })}
                    >
                      <Edit3 size={14} />
                    </button>
                    {characters.length > 1 && (
                      <button
                        className="btn btn-danger"
                        style={{ padding: '6px 10px' }}
                        onClick={() => {
                          if (window.confirm(`确定删除角色「${char.name}」吗？`)) {
                            onDeleteCharacter(char.id);
                          }
                        }}
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {editing && (
        <div className="modal-backdrop" onClick={() => setEditing(null)}>
          <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>{editing.name ? `编辑角色 · ${editing.name}` : '新建角色卡'}</h3>
              <button className="mini-btn" onClick={() => setEditing(null)}>
                关闭
              </button>
            </div>
            <div className="modal-body">
              <div className="field">
                <label>角色名称 *</label>
                <input
                  className="input"
                  value={editing.name}
                  placeholder="例如：阿莱莎"
                  onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                />
              </div>
              <div className="field">
                <label>角色设定（Description）</label>
                <textarea
                  className="textarea"
                  value={editing.description}
                  placeholder="外貌、身份、背景故事..."
                  onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                />
              </div>
              <div className="field">
                <label>性格特点（Personality）</label>
                <input
                  className="input"
                  value={editing.personality}
                  placeholder="例如：外冷内热、毒舌但细心"
                  onChange={(e) => setEditing({ ...editing, personality: e.target.value })}
                />
              </div>
              <div className="field">
                <label>开场场景（Scenario）</label>
                <textarea
                  className="textarea"
                  style={{ minHeight: 64 }}
                  value={editing.scenario}
                  placeholder="当前发生的时间、地点与氛围（支持 {{user}} / {{char}}）"
                  onChange={(e) => setEditing({ ...editing, scenario: e.target.value })}
                />
              </div>
              <div className="field">
                <label>开场白（First Message）</label>
                <textarea
                  className="textarea"
                  value={editing.first_mes}
                  placeholder="角色说的第一句话（动作可用 *斜体*）"
                  onChange={(e) => setEditing({ ...editing, first_mes: e.target.value })}
                />
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn" onClick={() => setEditing(null)}>
                取消
              </button>
              <button
                className="btn btn-primary"
                disabled={!editing.name.trim()}
                onClick={() => {
                  onSaveCharacter({
                    ...editing,
                    name: editing.name.trim(),
                    first_mes: editing.first_mes.trim() || `你好，我是 ${editing.name.trim()}。`,
                  });
                  setEditing(null);
                }}
              >
                保存角色卡
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
