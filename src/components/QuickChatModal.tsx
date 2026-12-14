import React, { useState } from 'react';
import { Mic, Send, Sparkles, X } from 'lucide-react';

interface QuickChatModalProps {
  petName: string;
  isSending: boolean;
  lastReply?: string;
  onSend: (text: string) => Promise<void>;
  onClose: () => void;
}

export const QuickChatModal: React.FC<QuickChatModalProps> = ({
  petName,
  isSending,
  lastReply,
  onSend,
  onClose,
}) => {
  const [text, setText] = useState('');
  const [listening, setListening] = useState(false);

  const startVoice = () => {
    const SpeechRec =
      (window as unknown as { webkitSpeechRecognition?: new () => unknown; SpeechRecognition?: new () => unknown })
        .webkitSpeechRecognition ||
      (window as unknown as { SpeechRecognition?: new () => unknown }).SpeechRecognition;

    if (!SpeechRec) {
      setText('今天下午三点喝了一杯冰美式');
      return;
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const recognition = new (SpeechRec as any)();
    recognition.lang = 'zh-CN';
    recognition.interimResults = false;
    setListening(true);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    recognition.onresult = (event: any) => {
      const spoken = event.results?.[0]?.[0]?.transcript || '';
      setText((prev) => (prev ? `${prev} ${spoken}` : spoken));
      setListening(false);
    };
    recognition.onerror = () => setListening(false);
    recognition.onend = () => setListening(false);
    recognition.start();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim() || isSending) return;
    const msg = text.trim();
    setText('');
    await onSend(msg);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/35 backdrop-blur-xs flex items-end sm:items-center justify-center p-4">
      <div className="w-full max-w-md bg-gradient-to-b from-[#FFF8F6] to-white rounded-3xl p-5 space-y-4 shadow-2xl border border-pink-100">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <img src="./images/cat-avatar.jpg" alt={petName} className="w-10 h-10 rounded-full object-cover border border-pink-200" />
            <div>
              <h3 className="text-sm font-bold text-[#3A2E33] flex items-center gap-1">
                呼叫 {petName} <Sparkles className="w-3.5 h-3.5 text-[#F45D7D]" />
              </h3>
              <p className="text-[11px] text-[#8E7F85]">随手记一句话，自动帮你分类记忆与实验室</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-full bg-white text-[#8E7F85]">
            <X className="w-4 h-4" />
          </button>
        </div>

        {lastReply && (
          <div className="bg-white rounded-2xl p-3.5 text-xs text-[#4E3F45] leading-relaxed border border-pink-100 shadow-xs">
            {lastReply}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3">
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={3}
            placeholder="例如：记住我不喜欢吃香菜 / 今天喝了1杯拿铁，昨晚30分钟睡着..."
            className="w-full rounded-2xl bg-white border border-pink-100 p-3 text-sm focus:outline-none focus:border-[#FF7E97]"
          />
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={startVoice}
              className={`px-3.5 py-2.5 rounded-2xl text-xs font-medium flex items-center gap-1 border transition ${
                listening
                  ? 'bg-[#FFEAF0] border-[#FF7E97] text-[#F45D7D]'
                  : 'bg-white border-pink-100 text-[#6B5B61]'
              }`}
            >
              <Mic className="w-4 h-4" />
              {listening ? '正在听...' : '语音输入'}
            </button>
            <button
              type="submit"
              disabled={!text.trim() || isSending}
              className="flex-1 py-2.5 rounded-2xl bg-gradient-to-r from-[#FF8DA1] to-[#F45D7D] text-white text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-45"
            >
              <Send className="w-3.5 h-3.5" />
              {isSending ? '思考中...' : '发送给猫咪'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
