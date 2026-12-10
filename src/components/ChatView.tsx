import { useEffect, useRef, useState } from 'react';
import { marked } from 'marked';
import DOMPurify from 'dompurify';
import {
  ChevronLeft,
  ChevronRight,
  Edit3,
  Eye,
  FastForward,
  History,
  PlusCircle,
  RefreshCw,
  Send,
  Sparkles,
  Square,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { ApiConfig, CharacterCard, ChatMessage, RegexRule } from '../types';
import { applyRegexRules, getActiveMessageText, replaceMacros } from '../utils/promptBuilder';
import { speakText, stopSpeaking, stripLwbStateTags } from '../utils/littleWhiteBox';

interface ChatViewProps {
  character: CharacterCard;
  apiConfig: ApiConfig;
  messages: ChatMessage[];
  regexRules: RegexRule[];
  isGenerating: boolean;
  errorText: string;
  onClearError: () => void;
  onSendMessage: (text: string) => void;
  onStopGenerating: () => void;
  onRegenerate: (messageId: string) => void;
  onContinue: (messageId: string) => void;
  onRewindTo: (messageId: string) => void;
  onSwipe: (messageId: string, delta: number) => void;
  onEditMessage: (messageId: string, newText: string) => void;
  onDeleteMessage: (messageId: string) => void;
  onNewChat: () => void;
  onOpenSettings: () => void;
  onOpenLittleWhiteBox: () => void;
  onOpenPromptInspector: () => void;
  lwbBadgeText?: string;
  ttsEnabled?: boolean;
  ttsRate?: number;
}

marked.setOptions({ breaks: true, gfm: true });

function renderMessageHtml(
  rawText: string,
  charName: string,
  userName: string,
  regexRules: RegexRule[]
): string {
  const withoutState = stripLwbStateTags(rawText);
  const withMacros = replaceMacros(withoutState, charName, userName);
  const withRegex = applyRegexRules(withMacros, regexRules, 'display');
  const html = marked.parse(withRegex) as string;
  return DOMPurify.sanitize(html, {
    ADD_TAGS: ['details', 'summary'],
    ADD_ATTR: ['class', 'open'],
  });
}

export default function ChatView({
  character,
  apiConfig,
  messages,
  regexRules,
  isGenerating,
  errorText,
  onClearError,
  onSendMessage,
  onStopGenerating,
  onRegenerate,
  onContinue,
  onRewindTo,
  onSwipe,
  onEditMessage,
  onDeleteMessage,
  onNewChat,
  onOpenSettings,
  onOpenLittleWhiteBox,
  onOpenPromptInspector,
  lwbBadgeText,
  ttsEnabled = true,
  ttsRate = 1.0,
}: ChatViewProps) {
  const [input, setInput] = useState('');
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);
  const [editingMsg, setEditingMsg] = useState<{ id: string; text: string } | null>(null);
  const listEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    listEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, isGenerating]);

  const handleSend = () => {
    const trimmed = input.trim();
    if (!trimmed || isGenerating) return;
    setInput('');
    onSendMessage(trimmed);
  };

  const userName = apiConfig.userName || '旅人';

  return (
    <>
      <header className="top-bar">
        <div className="top-bar-title">
          <div className="avatar">
            {character.avatar ? (
              <img src={character.avatar} alt={character.name} />
            ) : (
              character.name.slice(0, 1)
            )}
          </div>
          <div style={{ minWidth: 0 }}>
            <h2>{character.name}</h2>
            <div className="top-bar-sub">
              {apiConfig.model} · {apiConfig.apiKey ? 'API 已配置' : '未填 API Key'}
            </div>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          <button
            className="btn"
            style={{
              padding: '6px 9px',
              fontSize: 12,
              borderColor: 'var(--border-accent)',
              color: 'var(--accent-gold-strong)',
            }}
            title="打开小白X（记忆/状态/OS/存档）"
            onClick={onOpenLittleWhiteBox}
          >
            <Sparkles size={14} /> 小白X{lwbBadgeText ? ` · ${lwbBadgeText}` : ''}
          </button>
          <button
            className="icon-btn"
            aria-label="Prompt 实时透视"
            title="查看当前 Prompt 与命中世界书"
            onClick={onOpenPromptInspector}
          >
            <Eye size={17} />
          </button>
          <button
            className="icon-btn"
            title="重开新对话"
            onClick={() => {
              if (window.confirm(`确定要与「${character.name}」重新开始一段新对话吗？`)) {
                onNewChat();
              }
            }}
          >
            <PlusCircle size={18} />
          </button>
        </div>
      </header>

      {!apiConfig.apiKey && (
        <div
          className="banner-error"
          style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}
        >
          <span>尚未填写 Azure Foundry API Key，填入后即可开始对话。</span>
          <button className="btn btn-primary" style={{ padding: '5px 10px' }} onClick={onOpenSettings}>
            去填写
          </button>
        </div>
      )}

      {errorText && (
        <div
          className="banner-error"
          style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}
        >
          <span>{errorText}</span>
          <button className="mini-btn" onClick={onClearError}>
            关闭
          </button>
        </div>
      )}

      <div className="scroll-body">
        <div className="chat-list">
          {messages.map((msg, idx) => {
            const isUser = msg.role === 'user';
            const isLastAssistant = !isUser && idx === messages.length - 1;
            const activeText = getActiveMessageText(msg);
            const html = renderMessageHtml(activeText, character.name, userName, regexRules);

            return (
              <div key={msg.id} className={`msg-row ${isUser ? 'user' : 'assistant'}`}>
                <div className="msg-header">
                  <span className="msg-sender">{isUser ? userName : character.name}</span>
                  <span>
                    {new Date(msg.timestamp).toLocaleTimeString('zh-CN', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>

                <div
                  className="msg-bubble"
                  dangerouslySetInnerHTML={{
                    __html: html || '<p style="color:#867663">（正在构思中...）</p>',
                  }}
                />

                <div className="msg-actions">
                  <div className="action-group">
                    {!isUser && msg.swipes.length > 1 && (
                      <>
                        <button
                          className="mini-btn"
                          onClick={() => onSwipe(msg.id, -1)}
                          disabled={msg.activeSwipe <= 0 || isGenerating}
                        >
                          <ChevronLeft size={14} />
                        </button>
                        <span style={{ fontSize: 11, color: '#867663' }}>
                          {msg.activeSwipe + 1}/{msg.swipes.length}
                        </span>
                        <button
                          className="mini-btn"
                          onClick={() => onSwipe(msg.id, 1)}
                          disabled={msg.activeSwipe >= msg.swipes.length - 1 || isGenerating}
                        >
                          <ChevronRight size={14} />
                        </button>
                      </>
                    )}
                  </div>

                  <div className="action-group">
                    {!isUser && ttsEnabled && (
                      <button
                        className="mini-btn"
                        aria-label="语音朗读"
                        onClick={() => {
                          if (speakingMsgId === msg.id) {
                            stopSpeaking();
                            setSpeakingMsgId(null);
                          } else {
                            const ok = speakText(
                              replaceMacros(activeText, character.name, userName),
                              ttsRate
                            );
                            if (ok) setSpeakingMsgId(msg.id);
                          }
                        }}
                      >
                        {speakingMsgId === msg.id ? <VolumeX size={13} /> : <Volume2 size={13} />}
                        {speakingMsgId === msg.id ? '停止' : '朗读'}
                      </button>
                    )}
                    {isLastAssistant && (
                      <button
                        className="mini-btn"
                        disabled={isGenerating}
                        title="在当前内容末尾继续往下续写"
                        onClick={() => onContinue(msg.id)}
                      >
                        <FastForward size={13} /> 续写
                      </button>
                    )}
                    {isLastAssistant && idx > 0 && (
                      <button
                        className="mini-btn"
                        disabled={isGenerating}
                        onClick={() => onRegenerate(msg.id)}
                      >
                        <RefreshCw size={13} /> 重生成
                      </button>
                    )}
                    {idx < messages.length - 1 && (
                      <button
                        className="mini-btn"
                        disabled={isGenerating}
                        title="保留到这条消息，删除之后的楼层"
                        onClick={() => {
                          if (window.confirm('确定回溯到这条消息（删除其后的所有回复）？')) {
                            onRewindTo(msg.id);
                          }
                        }}
                      >
                        <History size={13} />
                      </button>
                    )}
                    <button
                      className="mini-btn"
                      disabled={isGenerating}
                      onClick={() => setEditingMsg({ id: msg.id, text: activeText })}
                    >
                      <Edit3 size={13} /> 编辑
                    </button>
                    <button
                      className="mini-btn"
                      aria-label="删除消息"
                      disabled={isGenerating}
                      onClick={() => onDeleteMessage(msg.id)}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
          <div ref={listEndRef} />
        </div>
      </div>

      <div className="chat-composer">
        <textarea
          className="chat-input"
          rows={1}
          placeholder={`以「${userName}」的身份发言...`}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              handleSend();
            }
          }}
        />
        {isGenerating ? (
          <button className="send-btn stop" onClick={onStopGenerating} title="停止生成">
            <Square size={16} />
          </button>
        ) : (
          <button
            className="send-btn"
            onClick={handleSend}
            disabled={!input.trim()}
            title="发送"
          >
            <Send size={17} />
          </button>
        )}
      </div>

      {editingMsg && (
        <div className="modal-backdrop" onClick={() => setEditingMsg(null)}>
          <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>编辑消息</h3>
              <button className="mini-btn" onClick={() => setEditingMsg(null)}>
                取消
              </button>
            </div>
            <div className="modal-body">
              <textarea
                className="textarea"
                style={{ minHeight: 180 }}
                value={editingMsg.text}
                onChange={(e) => setEditingMsg({ ...editingMsg, text: e.target.value })}
              />
            </div>
            <div className="modal-footer">
              <button className="btn" onClick={() => setEditingMsg(null)}>
                取消
              </button>
              <button
                className="btn btn-primary"
                onClick={() => {
                  onEditMessage(editingMsg.id, editingMsg.text);
                  setEditingMsg(null);
                }}
              >
                保存修改
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
