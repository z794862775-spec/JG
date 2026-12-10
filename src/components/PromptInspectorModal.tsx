import { useState } from 'react';
import { BookOpen, Copy, Eye, FileCode2 } from 'lucide-react';
import type { PromptInspectionResult } from '../utils/promptBuilder';
import { estimateTokens } from '../utils/promptBuilder';

interface PromptInspectorModalProps {
  inspection: PromptInspectionResult;
  modelName: string;
  presetName: string;
  onClose: () => void;
}

export default function PromptInspectorModal({
  inspection,
  modelName,
  presetName,
  onClose,
}: PromptInspectorModalProps) {
  const [tab, setTab] = useState<'world' | 'messages'>('world');
  const [expandedIdx, setExpandedIdx] = useState<Record<number, boolean>>({ 0: true });
  const [copied, setCopied] = useState(false);

  const handleCopyJson = async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(inspection.messages, null, 2));
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // 忽略剪贴板权限拒绝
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
            <Eye size={16} color="#ecc98e" />
            <h3>Prompt 实时透视</h3>
          </div>
          <button className="mini-btn" onClick={onClose}>
            关闭
          </button>
        </div>

        {/* 顶部概览 */}
        <div
          style={{
            padding: '8px 14px',
            background: 'rgba(20, 16, 14, 0.85)',
            borderBottom: '1px solid var(--border-subtle)',
            display: 'flex',
            flexWrap: 'wrap',
            gap: 6,
            fontSize: 11,
          }}
        >
          <span className="tag">模型：{modelName}</span>
          <span className="tag">预设：{presetName}</span>
          <span className="tag">总计 ~{inspection.totalTokens} tok</span>
          <span className="tag">命中世界书 {inspection.triggeredWorldEntries.length} 条</span>
        </div>

        <div className="seg-bar" style={{ gridTemplateColumns: '1fr 1fr' }}>
          <button
            className={`seg-btn ${tab === 'world' ? 'active' : ''}`}
            onClick={() => setTab('world')}
          >
            <BookOpen size={13} /> 命中世界书 ({inspection.triggeredWorldEntries.length})
          </button>
          <button
            className={`seg-btn ${tab === 'messages' ? 'active' : ''}`}
            onClick={() => setTab('messages')}
          >
            <FileCode2 size={13} /> 实际发送 ({inspection.messages.length} 段)
          </button>
        </div>

        <div className="modal-body" style={{ flex: 1 }}>
          {tab === 'world' && (
            <>
              {inspection.triggeredWorldEntries.length === 0 ? (
                <div className="card" style={{ textAlign: 'center', fontSize: 13, color: '#867663' }}>
                  当前对话上下文未触发任何世界书条目。
                  <br />
                  可以在对话中提到设定关键词，或将重要条目设为 🔵 常驻蓝灯。
                </div>
              ) : (
                inspection.triggeredWorldEntries.map((hit, i) => {
                  const posLabel =
                    hit.entry.position === 'before_char'
                      ? '角色前'
                      : hit.entry.position === 'at_depth'
                        ? `@D${hit.entry.depth ?? 4} ${hit.entry.role || 'system'}`
                        : '角色后';
                  return (
                    <div key={`${hit.entry.id}_${i}`} className="card card-active">
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: 6,
                          marginBottom: 6,
                        }}
                      >
                        <strong style={{ fontSize: 14, color: '#f2e8d8' }}>
                          {hit.entry.constant ? '🔵' : '🟢'} {hit.entry.title}
                        </strong>
                        <span className="tag">~{estimateTokens(hit.entry.content)} tok</span>
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginBottom: 6 }}>
                        <span className="tag">书：{hit.bookName}</span>
                        <span className="tag">{posLabel}</span>
                        <span className="tag">序 {hit.entry.order}</span>
                        {hit.viaRecursion && <span className="tag">递归命中</span>}
                      </div>
                      <div style={{ fontSize: 11, color: '#9cc29f', marginBottom: 6 }}>
                        命中词：{hit.matchedKeys.join(' / ')}
                      </div>
                      <div
                        style={{
                          fontSize: 12,
                          color: '#bba992',
                          lineHeight: 1.55,
                          whiteSpace: 'pre-wrap',
                          padding: 8,
                          borderRadius: 8,
                          background: 'var(--bg-deep)',
                        }}
                      >
                        {hit.entry.content}
                      </div>
                    </div>
                  );
                })
              )}
            </>
          )}

          {tab === 'messages' && (
            <>
              <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 10 }}>
                <button
                  className="btn"
                  style={{ padding: '5px 10px', fontSize: 12 }}
                  onClick={handleCopyJson}
                >
                  <Copy size={13} /> {copied ? '已复制完整 JSON ✓' : '复制完整 Prompt JSON'}
                </button>
              </div>
              {inspection.messages.map((m, idx) => {
                const open = Boolean(expandedIdx[idx]);
                const tok = inspection.messageTokens[idx] || 0;
                return (
                  <div key={idx} className="card">
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        cursor: 'pointer',
                      }}
                      onClick={() => setExpandedIdx((prev) => ({ ...prev, [idx]: !prev[idx] }))}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <span className="tag">
                          #{idx + 1} · {m.role.toUpperCase()}
                        </span>
                        <span style={{ fontSize: 12, color: '#867663' }}>~{tok} tok</span>
                      </div>
                      <span style={{ fontSize: 11, color: '#d6b278' }}>
                        {open ? '收起' : '展开'}
                      </span>
                    </div>
                    <div
                      style={{
                        marginTop: 8,
                        fontSize: 12,
                        color: '#efe5d5',
                        lineHeight: 1.55,
                        whiteSpace: open ? 'pre-wrap' : undefined,
                        display: open ? 'block' : '-webkit-box',
                        WebkitLineClamp: open ? undefined : 3,
                        WebkitBoxOrient: 'vertical',
                        overflow: 'hidden',
                        wordBreak: 'break-word',
                        background: 'var(--bg-deep)',
                        padding: 8,
                        borderRadius: 8,
                      }}
                    >
                      {m.content}
                    </div>
                  </div>
                );
              })}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
