import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronRight,
  Copy,
  Globe,
  History,
  ImagePlus,
  MessageSquarePlus,
  Mic,
  MicOff,
  Phone,
  Salad,
  Search,
  Send,
  Sparkles,
  Square,
  Trash2,
  Video,
  Volume2,
  VolumeX,
  Wallet,
  X,
} from 'lucide-react';
import { AiConfig, ChatSession } from '../types';
import { buildTtsUrl, compressImageFileToDataUrl, sanitizeTtsClause, triggerHaptic } from '../utils/standaloneAi';

function renderRichLines(content: string) {
  const lines = content.split('\n');
  return lines.map((line, lineIdx) => {
    const headingMatch = line.match(/^#{1,3}\s+(.+)$/);
    const bulletMatch = !headingMatch ? line.match(/^\s*[-*•]\s+(.+)$/) : null;
    const rawLine = headingMatch ? headingMatch[1] : bulletMatch ? bulletMatch[1] : line;
    const parts = rawLine.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
    const nodes = parts.map((part, i) => {
      if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
        return (
          <strong key={i} className="font-bold text-[#2F2429]">
            {part.slice(2, -2)}
          </strong>
        );
      }
      if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
        return (
          <code key={i} className="px-1 py-0.5 rounded bg-[#FFF2F5] text-[#D94B6A] font-mono text-[11px]">
            {part.slice(1, -1)}
          </code>
        );
      }
      return <React.Fragment key={i}>{part}</React.Fragment>;
    });
    if (headingMatch) {
      return (
        <div key={lineIdx} className="font-extrabold text-[#3A2E33] mt-1.5 mb-0.5">
          {nodes}
        </div>
      );
    }
    if (bulletMatch) {
      return (
        <div key={lineIdx} className="flex items-start gap-1.5 pl-0.5 my-0.5">
          <span className="text-[#F45D7D] font-bold shrink-0">•</span>
          <span className="flex-1">{nodes}</span>
        </div>
      );
    }
    return (
      <div key={lineIdx} className={lineIdx > 0 && rawLine === '' ? 'h-1.5' : ''}>
        {nodes}
      </div>
    );
  });
}

interface QuickChatModalProps {
  petName: string;
  aiConfig: AiConfig;
  isSending: boolean;
  streamingReply?: string;
  onStopSending?: () => void;
  webSearchEnabled: boolean;
  onToggleWebSearch: () => void;
  sessions: ChatSession[];
  activeSessionId: string;
  onSelectSession: (id: string) => void;
  onCreateSession: () => void;
  onDeleteSession: (id: string) => void;
  onSend: (text: string, images?: string[]) => Promise<void>;
  onOpenTodos: () => void;
  onOpenLedger: () => void;
  onOpenNutrition: () => void;
  onStartVoiceCall: () => void;
  onStartVideoCall: () => void;
  onClose: () => void;
}

const STARTER_CHIPS = [
  '查一下今天北京天气和穿搭建议',
  '帮我加个明天晚上8点练古典舞的待办',
  '今天最新的美元汇率是多少？',
  '帮我记一笔刚买咖啡花了28元',
];

export const QuickChatModal: React.FC<QuickChatModalProps> = ({
  petName,
  aiConfig,
  isSending,
  streamingReply,
  onStopSending,
  webSearchEnabled,
  onToggleWebSearch,
  sessions,
  activeSessionId,
  onSelectSession,
  onCreateSession,
  onDeleteSession,
  onSend,
  onOpenTodos,
  onOpenLedger,
  onOpenNutrition,
  onStartVoiceCall,
  onStartVideoCall,
  onClose,
}) => {
  const [text, setText] = useState('');
  const [pendingImages, setPendingImages] = useState<string[]>([]);
  const [uploadingImg, setUploadingImg] = useState(false);
  const [listening, setListening] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [showSessions, setShowSessions] = useState(false);
  const [previewImage, setPreviewImage] = useState<string | null>(null);
  const [expandedSourcesMsgId, setExpandedSourcesMsgId] = useState<string | null>(null);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);
  const [sessionSearch, setSessionSearch] = useState('');

  const fileInputRef = useRef<HTMLInputElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const voicePrefixRef = useRef<string>('');
  const listeningRef = useRef<boolean>(false);
  const switchingToCallRef = useRef<boolean>(false);
  const webRecRef = useRef<unknown>(null);
  const readAudioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    listeningRef.current = listening;
  }, [listening]);

  // Listen to native iOS SFSpeechRecognizer events for real-time speech-to-text in chat!
  useEffect(() => {
    const onNativeVoice = (ev: Event) => {
      if (!listeningRef.current) return;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const d = (ev as CustomEvent).detail as any;
      if (!d) return;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const bridge = (window as any)?.webkit?.messageHandlers?.voiceCall;
      if (d.type === 'ready') {
        bridge?.postMessage({ action: 'startListening', locale: 'zh-CN' });
      } else if (d.type === 'partial' && typeof d.text === 'string') {
        const prefix = voicePrefixRef.current;
        setText(prefix ? `${prefix} ${d.text}` : d.text);
      } else if (d.type === 'final' && typeof d.text === 'string') {
        const prefix = voicePrefixRef.current;
        const combined = prefix ? `${prefix} ${d.text.trim()}` : d.text.trim();
        setText(combined);
        setListening(false);
        bridge?.postMessage({ action: 'endCall' });
      } else if (d.type === 'idle') {
        setListening(false);
        bridge?.postMessage({ action: 'endCall' });
      } else if (d.type === 'error') {
        setVoiceError(String(d.message || '语音转文字失败'));
        setListening(false);
        bridge?.postMessage({ action: 'endCall' });
      }
    };

    window.addEventListener('nativeVoiceEvent', onNativeVoice);
    return () => {
      window.removeEventListener('nativeVoiceEvent', onNativeVoice);
      if (listeningRef.current && !switchingToCallRef.current) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (window as any)?.webkit?.messageHandlers?.voiceCall?.postMessage({ action: 'endCall' });
      }
      if (readAudioRef.current) {
        readAudioRef.current.pause();
        readAudioRef.current = null;
      }
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      try { (webRecRef.current as any)?.stop?.(); } catch {}
    };
  }, []);

  const handleCopyMessage = async (msgId: string, content: string) => {
    try {
      await navigator.clipboard.writeText(content);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = content;
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); } catch {}
      document.body.removeChild(ta);
    }
    triggerHaptic('light');
    setCopiedMsgId(msgId);
    setTimeout(() => setCopiedMsgId((cur) => (cur === msgId ? null : cur)), 1600);
  };

  const handleToggleReadAloud = (msgId: string, content: string) => {
    if (readAudioRef.current) {
      readAudioRef.current.pause();
      readAudioRef.current = null;
    }
    if (speakingMsgId === msgId) {
      setSpeakingMsgId(null);
      return;
    }
    const clean = sanitizeTtsClause(content);
    if (!clean) return;
    const savedVoice = localStorage.getItem('mm_call_voice_v1') || 'zh-CN-XiaoxiaoNeural';
    const audio = new Audio(buildTtsUrl(clean, savedVoice, '+8%'));
    readAudioRef.current = audio;
    setSpeakingMsgId(msgId);
    triggerHaptic('light');
    audio.onended = () => setSpeakingMsgId((cur) => (cur === msgId ? null : cur));
    audio.onerror = () => setSpeakingMsgId((cur) => (cur === msgId ? null : cur));
    audio.play().catch(() => setSpeakingMsgId(null));
  };

  const activeSession =
    sessions.find((s) => s.id === activeSessionId) || sessions[0];
  const messages = activeSession?.messages || [];
  const isLive =
    aiConfig.provider !== 'demo' && (Boolean(aiConfig.apiKey) || aiConfig.provider === 'custom');

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, isSending, streamingReply, activeSessionId]);

  const handlePickImages = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setUploadingImg(true);
    try {
      const remaining = Math.max(0, 4 - pendingImages.length);
      const selected = files.slice(0, remaining);
      const compressed = await Promise.all(
        selected.map((f) => compressImageFileToDataUrl(f, 1024, 0.82))
      );
      setPendingImages((prev) => [...prev, ...compressed].slice(0, 4));
    } finally {
      setUploadingImg(false);
      e.target.value = '';
    }
  };

  const toggleVoiceToText = () => {
    setVoiceError(null);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const bridge = (window as any)?.webkit?.messageHandlers?.voiceCall;

    if (listening) {
      if (bridge) {
        bridge.postMessage({ action: 'commitListening' });
      } else {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        try { (webRecRef.current as any)?.stop?.(); } catch {}
        setListening(false);
      }
      return;
    }

    voicePrefixRef.current = text.trim();

    if (bridge) {
      setListening(true);
      bridge.postMessage({ action: 'startCall', locale: 'zh-CN' });
      return;
    }

    const SpeechRec =
      (window as unknown as { webkitSpeechRecognition?: new () => unknown; SpeechRecognition?: new () => unknown })
        .webkitSpeechRecognition ||
      (window as unknown as { SpeechRecognition?: new () => unknown }).SpeechRecognition;

    if (!SpeechRec) {
      setVoiceError('当前浏览器不支持网页语音转文字，在 iPhone App 内已原生支持中文语音转文字~');
      return;
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const recognition = new (SpeechRec as any)();
    recognition.lang = 'zh-CN';
    recognition.interimResults = true;
    webRecRef.current = recognition;
    setListening(true);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    recognition.onresult = (event: any) => {
      let spoken = '';
      for (let i = 0; i < event.results.length; i++) {
        spoken += event.results[i][0]?.transcript || '';
      }
      const prefix = voicePrefixRef.current;
      setText(prefix ? `${prefix} ${spoken.trim()}` : spoken.trim());
    };
    recognition.onerror = () => setListening(false);
    recognition.onend = () => setListening(false);
    recognition.start();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if ((!text.trim() && pendingImages.length === 0) || isSending) return;
    const msg = text.trim();
    const imgs = pendingImages.length > 0 ? [...pendingImages] : undefined;
    setText('');
    setPendingImages([]);
    await onSend(msg, imgs);
  };

  const handleQuickSend = async (chip: string) => {
    if (isSending) return;
    await onSend(chip);
  };

  return (
    <div className="fixed inset-0 z-50 bg-gradient-to-b from-[#FFF9F7] via-[#FFF4F7] to-[#FFF0F4] flex justify-center animate-pop-in">
      <div className="w-full max-w-md h-dvh flex flex-col relative">
        {/* Top Bar */}
        <header className="px-4 pt-safe pb-2.5 bg-white/90 backdrop-blur-md border-b border-pink-100/80 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src="./images/cat-avatar.jpg"
              alt={petName}
              className="w-9 h-9 rounded-full object-cover border-2 border-[#FFD2DC] shrink-0"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h3 className="text-sm font-extrabold text-[#3A2E33] truncate">
                  {activeSession?.title || `${petName} AI 聊天`}
                </h3>
                <Sparkles className="w-3.5 h-3.5 text-[#F45D7D] shrink-0" />
              </div>
              <p className="text-[10px] text-[#8E7F85] truncate">
                {isLive
                  ? webSearchEnabled
                    ? 'DeepSeek Flash · 实时联网 + 看图极速'
                    : 'DeepSeek Flash · 看图极速（联网已关）'
                  : '本地模式 · 支持加待办与记账'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setShowSessions((v) => !v)}
              className={`px-2.5 py-1.5 rounded-full text-[11px] font-semibold flex items-center gap-1 border transition ${
                showSessions
                  ? 'bg-[#FFEAF0] border-[#FF8DA1] text-[#F45D7D]'
                  : 'bg-white border-pink-100 text-[#5A4B50]'
              }`}
              title="切换历史聊天"
            >
              <History className="w-3.5 h-3.5" />
              <span>{sessions.length}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onCreateSession();
                setShowSessions(false);
              }}
              className="px-2.5 py-1.5 rounded-full bg-gradient-to-r from-[#FF8DA1] to-[#F45D7D] text-white text-[11px] font-bold flex items-center gap-1 shadow-xs"
              title="创建新聊天"
            >
              <MessageSquarePlus className="w-3.5 h-3.5" />
              <span>新建</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-full bg-[#FFF4F6] text-[#7A6B70]"
              aria-label="关闭聊天"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Collapsible Sessions Drawer */}
        {showSessions && (
          <div className="bg-white/95 backdrop-blur-md border-b border-pink-100 px-4 py-3 space-y-2.5 shadow-md max-h-[45vh] overflow-y-auto shrink-0 animate-pop-in">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#3A2E33]">
                全部聊天记录（{sessions.length}）
              </span>
              <button
                type="button"
                onClick={() => {
                  onCreateSession();
                  setShowSessions(false);
                }}
                className="text-[11px] font-bold text-[#F45D7D] flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#FFEAF0]"
              >
                <MessageSquarePlus className="w-3.5 h-3.5" /> 创建新聊天
              </button>
            </div>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#9A8990] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={sessionSearch}
                onChange={(e) => setSessionSearch(e.target.value)}
                placeholder="搜索历史对话关键词..."
                className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-[#FFF8F6] border border-pink-100 text-[11px] focus:outline-none focus:border-[#FF7E97]"
              />
            </div>
            <div className="space-y-1.5">
              {sessions
                .filter((s) => {
                  const q = sessionSearch.trim().toLowerCase();
                  if (!q) return true;
                  return (
                    s.title.toLowerCase().includes(q) ||
                    s.messages.some((m) => m.content.toLowerCase().includes(q))
                  );
                })
                .map((s) => {
                const isActive = s.id === activeSession?.id;
                const lastMsg = s.messages[s.messages.length - 1];
                const preview = lastMsg
                  ? lastMsg.images?.length
                    ? `[图片] ${lastMsg.content || '发了一张图片'}`
                    : lastMsg.content
                  : '空白对话';
                return (
                  <div
                    key={s.id}
                    className={`flex items-center gap-2 rounded-2xl px-3 py-2 border transition ${
                      isActive
                        ? 'bg-[#FFF3F6] border-[#FF9EB2]'
                        : 'bg-[#FAF8F9] border-transparent hover:border-pink-100'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onSelectSession(s.id);
                        setShowSessions(false);
                      }}
                      className="flex-1 min-w-0 text-left"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#3A2E33] truncate">{s.title}</span>
                        <span className="text-[10px] text-[#9A8990] shrink-0">{s.updatedAt}</span>
                      </div>
                      <p className="text-[11px] text-[#7A6B70] truncate mt-0.5">{preview}</p>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteSession(s.id)}
                      className="p-1.5 rounded-full text-[#B5A4AA] hover:text-[#F45D7D] hover:bg-white shrink-0"
                      title="删除此聊天"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Messages Stream */}
        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3.5">
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
            >
              {/* Attached Images */}
              {msg.images && msg.images.length > 0 && (
                <div
                  className={`mb-1.5 grid gap-1.5 max-w-[82%] ${
                    msg.images.length === 1 ? 'grid-cols-1' : 'grid-cols-2'
                  }`}
                >
                  {msg.images.map((imgUrl, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => setPreviewImage(imgUrl)}
                      className="rounded-2xl overflow-hidden border-2 border-white shadow-sm bg-white"
                    >
                      <img
                        src={imgUrl}
                        alt={`聊天图片 ${i + 1}`}
                        className={`object-cover ${
                          msg.images!.length === 1 ? 'max-h-52 w-full' : 'w-28 h-28'
                        }`}
                      />
                    </button>
                  ))}
                </div>
              )}

              {/* Text Bubble */}
              {(msg.content || !msg.images?.length) && (
                <div
                  className={`max-w-[84%] rounded-2xl px-3.5 py-2.5 text-[13px] leading-relaxed break-words ${
                    msg.role === 'user'
                      ? 'bg-gradient-to-r from-[#FF8DA1] to-[#F45D7D] text-white rounded-br-sm shadow-xs whitespace-pre-wrap'
                      : 'bg-white text-[#3A2E33] rounded-bl-sm border border-pink-100/80 shadow-xs'
                  }`}
                >
                  {msg.role === 'assistant' ? renderRichLines(msg.content) : msg.content}
                </div>
              )}

              {/* Inline Action Confirmations (Todos / Nutrition / Ledger / Memory) */}
              {msg.role === 'assistant' &&
                ((msg.addedTodos && msg.addedTodos.length > 0) ||
                  (msg.addedNutrition && msg.addedNutrition.length > 0) ||
                  (msg.addedLedger && msg.addedLedger.length > 0)) && (
                  <div className="mt-1.5 space-y-1 max-w-[86%]">
                    {msg.addedTodos && msg.addedTodos.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenTodos();
                        }}
                        className="w-full rounded-xl bg-[#EBFBF3] border border-[#28A066]/25 px-3 py-1.5 text-[11px] text-[#1E7A4D] font-semibold flex items-center justify-between gap-2 text-left"
                      >
                        <span className="flex items-center gap-1.5 truncate">
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-[#28A066]" />
                          已加入待办：{msg.addedTodos.join('、')}
                        </span>
                        <span className="inline-flex items-center shrink-0 text-[#28A066]">
                          查看 <ChevronRight className="w-3 h-3" />
                        </span>
                      </button>
                    )}

                    {msg.addedNutrition && msg.addedNutrition.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenNutrition();
                        }}
                        className="w-full rounded-xl bg-[#FFF6EB] border border-[#F28C48]/25 px-3 py-1.5 text-[11px] text-[#B85D19] font-semibold flex items-center justify-between gap-2 text-left"
                      >
                        <span className="flex items-center gap-1.5 truncate">
                          <Salad className="w-3.5 h-3.5 shrink-0 text-[#E07A2E]" />
                          已记入营养：{msg.addedNutrition.join('、')}
                        </span>
                        <span className="inline-flex items-center shrink-0 text-[#E07A2E]">
                          查看 <ChevronRight className="w-3 h-3" />
                        </span>
                      </button>
                    )}

                    {msg.addedLedger && msg.addedLedger.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenLedger();
                        }}
                        className="w-full rounded-xl bg-[#FFF9E6] border border-[#D98218]/25 px-3 py-1.5 text-[11px] text-[#9A5B10] font-semibold flex items-center justify-between gap-2 text-left"
                      >
                        <span className="flex items-center gap-1.5 truncate">
                          <Wallet className="w-3.5 h-3.5 shrink-0 text-[#D98218]" />
                          已记入账本：{msg.addedLedger.join('、')}
                        </span>
                        <span className="inline-flex items-center shrink-0 text-[#D98218]">
                          查看 <ChevronRight className="w-3 h-3" />
                        </span>
                      </button>
                    )}
                  </div>
                )}

              {/* Collapsible Live Web Search Sources */}
              {msg.role === 'assistant' && msg.webSources && msg.webSources.length > 0 && (
                <div className="mt-1.5 max-w-[86%]">
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedSourcesMsgId((prev) => (prev === msg.id ? null : msg.id))
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#EEF7FF] border border-sky-200/70 text-[10px] font-semibold text-[#0E74B8]"
                  >
                    <Globe className="w-3 h-3" />
                    已联网检索 {msg.webSources.length} 条实时资料
                    <ChevronRight
                      className={`w-3 h-3 transition-transform ${
                        expandedSourcesMsgId === msg.id ? 'rotate-90' : ''
                      }`}
                    />
                  </button>
                  {expandedSourcesMsgId === msg.id && (
                    <div className="mt-1.5 rounded-2xl bg-white/95 border border-sky-100 p-2.5 space-y-1.5 shadow-xs">
                      {msg.webSources.map((src, i) => (
                        <a
                          key={i}
                          href={src.url}
                          target="_blank"
                          rel="noreferrer"
                          className="block text-[11px] text-[#0E74B8] hover:underline truncate"
                        >
                          {i + 1}. {src.title}
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div className="flex items-center gap-2 mt-1 px-1">
                <span className="text-[10px] text-[#B0A1A7]">{msg.timestamp}</span>
                {msg.role === 'assistant' && msg.content && (
                  <>
                    <button
                      type="button"
                      onClick={() => handleCopyMessage(msg.id, msg.content)}
                      className="text-[10px] text-[#9A8990] hover:text-[#F45D7D] inline-flex items-center gap-0.5"
                    >
                      {copiedMsgId === msg.id ? (
                        <>
                          <Check className="w-2.5 h-2.5 text-[#28A066]" /> 已复制
                        </>
                      ) : (
                        <>
                          <Copy className="w-2.5 h-2.5" /> 复制
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleReadAloud(msg.id, msg.content)}
                      className={`text-[10px] inline-flex items-center gap-0.5 ${
                        speakingMsgId === msg.id ? 'text-[#F45D7D] font-semibold' : 'text-[#9A8990] hover:text-[#F45D7D]'
                      }`}
                    >
                      {speakingMsgId === msg.id ? (
                        <>
                          <VolumeX className="w-2.5 h-2.5" /> 停播
                        </>
                      ) : (
                        <>
                          <Volume2 className="w-2.5 h-2.5" /> 朗读
                        </>
                      )}
                    </button>
                  </>
                )}
                {msg.extractedCount && msg.extractedCount > 0 ? (
                  <span className="text-[10px] text-[#F45D7D] bg-[#FFEAF0] px-1.5 py-0.5 rounded-full inline-flex items-center gap-0.5">
                    <Sparkles className="w-2.5 h-2.5" /> 记住 {msg.extractedCount} 条
                  </span>
                ) : null}
              </div>
            </div>
          ))}

          {isSending && (
            <div className="flex flex-col items-start gap-1.5">
              {streamingReply ? (
                <div className="max-w-[84%] rounded-2xl rounded-bl-sm px-3.5 py-2.5 text-[13px] leading-relaxed break-words bg-white text-[#3A2E33] border border-pink-100/80 shadow-xs">
                  {renderRichLines(streamingReply)}
                  <span className="inline-block w-1.5 h-3.5 bg-[#F45D7D] ml-0.5 align-middle animate-pulse rounded-xs" />
                </div>
              ) : (
                <div className="bg-white text-[#8E7F85] rounded-2xl rounded-bl-sm px-3.5 py-2.5 text-xs border border-pink-100 shadow-xs flex items-center gap-1.5">
                  {webSearchEnabled ? (
                    <>
                      <Globe className="w-3.5 h-3.5 text-[#0E8AD0] animate-spin" />
                      {petName} 正在实时联网搜索并思考...
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-3.5 h-3.5 text-[#F45D7D] animate-spin" />
                      {petName} 正在极速思考中...
                    </>
                  )}
                </div>
              )}
              {onStopSending && (
                <button
                  type="button"
                  onClick={onStopSending}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white border border-pink-200 text-[10px] font-bold text-[#F45D7D] shadow-xs"
                >
                  <Square className="w-2.5 h-2.5 fill-current" /> 停止生成
                </button>
              )}
            </div>
          )}

          {/* Starter chips on fresh conversation */}
          {messages.length <= 1 && !isSending && (
            <div className="pt-2 space-y-2">
              <p className="text-[11px] text-[#9A8990] px-1">试试直接跟我说，或点左下角发照片给我看：</p>
              <div className="flex flex-wrap gap-1.5">
                {STARTER_CHIPS.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => handleQuickSend(chip)}
                    className="px-3 py-1.5 rounded-full bg-white border border-pink-100 text-[11px] text-[#5A4B50] hover:border-[#FF7E97] hover:text-[#F45D7D] shadow-xs"
                  >
                    ✨ {chip}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div ref={bottomRef} />
        </div>

        {/* Bottom Input Dock */}
        <div className="bg-white/95 backdrop-blur-md border-t border-pink-100 px-3 pt-2 pb-safe shrink-0 space-y-2">
          {/* Web Search + Voice/Video Call Quick Strip */}
          <div className="flex items-center justify-between gap-1.5 px-0.5">
            <button
              type="button"
              onClick={onToggleWebSearch}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold border transition ${
                webSearchEnabled
                  ? 'bg-[#EAF6FF] border-[#7CC4FA] text-[#0B74B8]'
                  : 'bg-[#F5F3F4] border-gray-200 text-[#8E7F85]'
              }`}
            >
              <Globe className="w-3.5 h-3.5" />
              {webSearchEnabled ? '联网开 ✓' : '联网关'}
            </button>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  switchingToCallRef.current = true;
                  setListening(false);
                  if (readAudioRef.current) {
                    readAudioRef.current.pause();
                    readAudioRef.current = null;
                  }
                  onClose();
                  onStartVoiceCall();
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#F3EEFF] border border-purple-200/80 text-[11px] font-bold text-[#7A5AF8]"
              >
                <Phone className="w-3 h-3" /> 语音电话
              </button>
              <button
                type="button"
                onClick={() => {
                  switchingToCallRef.current = true;
                  setListening(false);
                  if (readAudioRef.current) {
                    readAudioRef.current.pause();
                    readAudioRef.current = null;
                  }
                  onClose();
                  onStartVideoCall();
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-gradient-to-r from-[#FF8DA1] to-[#F45D7D] text-white text-[11px] font-bold shadow-xs"
              >
                <Video className="w-3 h-3" /> 视频电话
              </button>
            </div>
          </div>

          {listening && (
            <div className="rounded-xl bg-[#FFF0F4] border border-pink-200 px-3 py-1.5 flex items-center justify-between text-[11px] text-[#E11D48] font-semibold">
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[#F43F5E] animate-ping" />
                正在实时语音转文字，直接说话即可...
              </span>
              <button type="button" onClick={toggleVoiceToText} className="underline">
                说完
              </button>
            </div>
          )}

          {voiceError && (
            <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-1.5 text-[11px] text-amber-800">
              {voiceError}
            </div>
          )}

          {/* Pending Image Previews */}
          {pendingImages.length > 0 && (
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {pendingImages.map((img, idx) => (
                <div key={idx} className="relative shrink-0">
                  <img
                    src={img}
                    alt={`待发送图片 ${idx + 1}`}
                    className="w-16 h-16 rounded-xl object-cover border border-pink-200"
                  />
                  <button
                    type="button"
                    onClick={() => setPendingImages((prev) => prev.filter((_, i) => i !== idx))}
                    className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-[#3A2E33] text-white flex items-center justify-center shadow"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              ))}
              {pendingImages.length < 4 && (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-16 h-16 rounded-xl border border-dashed border-pink-300 bg-[#FFF8FA] text-[#F45D7D] flex flex-col items-center justify-center text-[10px] shrink-0"
                >
                  <ImagePlus className="w-4 h-4 mb-0.5" />
                  再加图
                </button>
              )}
            </div>
          )}

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            multiple
            onChange={handlePickImages}
            className="hidden"
          />

          <form onSubmit={handleSubmit} className="flex items-end gap-1.5 pb-1">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploadingImg || pendingImages.length >= 4}
              className="w-10 h-10 rounded-2xl bg-[#FFF3F6] text-[#F45D7D] border border-pink-100 flex items-center justify-center shrink-0 disabled:opacity-45"
              title="发送照片或拍照"
            >
              <ImagePlus className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={toggleVoiceToText}
              className={`w-10 h-10 rounded-2xl border flex items-center justify-center shrink-0 transition ${
                listening
                  ? 'bg-[#F43F5E] border-[#F43F5E] text-white animate-pulse'
                  : 'bg-[#FAF8F9] border-pink-100 text-[#7A6B70]'
              }`}
              title={listening ? '点击结束语音转文字' : '语音转文字'}
            >
              {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </button>

            <input
              type="text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={
                pendingImages.length > 0
                  ? '补充想问的（可留空直接发送识图）...'
                  : '聊聊日常、发图提问，或说「帮我加个待办」...'
              }
              className="flex-1 h-10 rounded-2xl bg-[#FFF8F9] border border-pink-100 px-3.5 text-sm text-[#3A2E33] placeholder:text-[#B5A4AA] focus:outline-none focus:border-[#FF7E97]"
            />

            <button
              type="submit"
              disabled={(!text.trim() && pendingImages.length === 0) || isSending}
              className="w-10 h-10 rounded-2xl bg-gradient-to-r from-[#FF8DA1] to-[#F45D7D] text-white flex items-center justify-center shrink-0 shadow-sm disabled:opacity-40"
              aria-label="发送"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>

        {/* Fullscreen Image Lightbox */}
        {previewImage && (
          <div
            onClick={() => setPreviewImage(null)}
            className="fixed inset-0 z-[70] bg-black/90 flex items-center justify-center p-4"
          >
            <button
              type="button"
              onClick={() => setPreviewImage(null)}
              className="absolute top-12 right-5 w-9 h-9 rounded-full bg-white/15 text-white flex items-center justify-center"
            >
              <X className="w-5 h-5" />
            </button>
            <img
              src={previewImage}
              alt="放大预览"
              className="max-w-full max-h-[85vh] rounded-2xl object-contain"
            />
          </div>
        )}
      </div>
    </div>
  );
};
