import React, { useRef, useState } from 'react';
import { Activity, CalendarDays, Camera, CheckSquare, Moon, Send, Sparkles, Utensils, Wallet, Wifi } from 'lucide-react';
import { AiConfig, ChatMessage, DailyStepsRecord, LedgerEntry, MemoryItem, SleepRecord, TodoItem, UserProfile } from '../types';

interface HomeViewProps {
  profile: UserProfile;
  aiConfig: AiConfig;
  messages: ChatMessage[];
  memories: MemoryItem[];
  ledgerEntries: LedgerEntry[];
  todos: TodoItem[];
  sleepRecords: SleepRecord[];
  stepsRecords: DailyStepsRecord[];
  isSending: boolean;
  onSendMessage: (text: string) => void;
  onFeedRice: () => void;
  onOpenReport: () => void;
  onOpenLedger: () => void;
  onOpenDance: () => void;
  onOpenTodos: () => void;
  onOpenSleep: () => void;
  onOpenCare: () => void;
  onToggleTodo: (id: string) => void;
  onOpenAiSettings: () => void;
}

const PET_LINES = [
  '喵呜~ 今天也要元气满满呀，记得多喝水！',
  '哼，才不是特意在等你回来聊天呢…（耳朵动了动）',
  '刚刚又偷偷复习了一遍关于你的记忆，我可是超级靠谱的小猫咪！',
  '要是觉得累了，随时把烦恼倒给我听好不好？',
  '白饭真香！吃饱了继续帮你看着咖啡和睡眠数据~',
];

export const HomeView: React.FC<HomeViewProps> = ({
  profile,
  aiConfig,
  messages,
  memories,
  ledgerEntries,
  todos,
  sleepRecords,
  stepsRecords,
  isSending,
  onSendMessage,
  onFeedRice,
  onOpenReport,
  onOpenLedger,
  onOpenDance,
  onOpenTodos,
  onOpenSleep,
  onOpenCare,
  onToggleTodo,
  onOpenAiSettings,
}) => {
  const [input, setInput] = useState('');
  const [petSpeech, setPetSpeech] = useState('我会好好陪着你的，不需要开 VPN 也能随时找到我呀~');
  const [feedBounce, setFeedBounce] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  const handlePetTap = () => {
    const next = PET_LINES[Math.floor(Math.random() * PET_LINES.length)];
    setPetSpeech(next);
  };

  const handleFeed = () => {
    setFeedBounce(true);
    setPetSpeech('哇！香喷喷的白饭🍚✨ 幸福感 +100！');
    onFeedRice();
    setTimeout(() => setFeedBounce(false), 600);
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || isSending) return;
    onSendMessage(input.trim());
    setInput('');
    setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 80);
  };

  const isLive = aiConfig.provider !== 'demo' && (Boolean(aiConfig.apiKey) || aiConfig.provider === 'custom');

  return (
    <div className="flex flex-col space-y-3 pb-36">
      {/* Top Bar */}
      <div className="flex items-center justify-between pt-1">
        <div>
          <h1 className="text-[21px] font-bold text-[#3A2E33] flex items-center gap-1.5">
            {profile.petName}
            <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-[#E7F8F0] text-[#28A066] inline-flex items-center gap-1">
              <Wifi className="w-3 h-3" />
              {isLive ? '免VPN直连' : '本地体验'}
            </span>
          </h1>
          <p className="text-[11px] text-[#8E7F85]">
            已吃白饭 {profile.riceBowls} 碗 · 记住 {memories.length} 件事 · 消耗 {profile.tokensUsed} Token
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            onClick={onOpenLedger}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-[#FFF7DC] border border-[#3A2E33]/15 text-xs font-bold text-[#3A2E33] shadow-xs"
          >
            <Wallet className="w-3.5 h-3.5 text-[#D98218]" />
            记账本
          </button>
          <button
            onClick={onOpenReport}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-white border border-pink-100 text-xs font-medium text-[#F45D7D] shadow-xs"
          >
            <CalendarDays className="w-3.5 h-3.5" />
            周报
          </button>
        </div>
      </div>

      {/* Interactive Mascot Stage (大肥鱼-style Pet Companion) */}
      <div className="blush-banner p-3.5 flex items-center gap-3 relative overflow-hidden">
        <button
          onClick={handlePetTap}
          className={`shrink-0 relative transition-transform active:scale-95 ${
            feedBounce ? 'scale-110' : ''
          }`}
          title="摸摸猫咪"
        >
          <img
            src="./images/cat-avatar.jpg"
            alt={profile.petName}
            className="w-16 h-16 rounded-2xl object-cover shadow-sm border-2 border-white animate-float"
          />
          <span className="absolute -bottom-1 -right-1 text-xs bg-white rounded-full px-1.5 py-0.5 shadow-xs">
            🐾
          </span>
        </button>

        <div className="flex-1 min-w-0 space-y-2">
          <div className="bg-white/95 rounded-2xl rounded-tl-sm px-3 py-2 text-xs text-[#4E3F45] leading-relaxed shadow-xs">
            {petSpeech}
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handleFeed}
              className="px-2.5 py-1 rounded-full bg-white text-[11px] font-semibold text-[#F45D7D] shadow-xs flex items-center gap-1 active:scale-95 transition"
            >
              <Utensils className="w-3 h-3" /> 喂白饭 🍚
            </button>
            <button
              onClick={onOpenAiSettings}
              className="px-2.5 py-1 rounded-full bg-white/80 text-[11px] text-[#7A6B70] hover:text-[#F45D7D]"
            >
              {isLive ? `模型：${aiConfig.model}` : '配置 DeepSeek/Kimi ↗'}
            </button>
          </div>
        </div>
      </div>

      {/* Mini Ledger + Todo + Sleep Quick Strip */}
      {(() => {
        const curMonth = new Date().toISOString().slice(0, 7);
        const monthExp = ledgerEntries
          .filter((e) => e.type === 'expense' && e.date.startsWith(curMonth))
          .reduce((s, e) => s + e.amount, 0);
        const safeBudget = Number(profile.monthlyBudget) || 6000;
        const remain = Math.max(0, safeBudget - monthExp);
        const doneTodos = todos.filter((t) => t.done).length;
        const nextTodo = todos.find((t) => !t.done);
        const latestSleep = sleepRecords[0]?.score || 88;
        const todaySteps = stepsRecords[0]?.steps ?? 0;
        return (
          <div className="space-y-2">
            <div className="rounded-2xl bg-gradient-to-r from-[#FFF9E6] to-[#FFF2CF] border-[1.5px] border-[#3A2E33]/20 px-3.5 py-2.5 flex items-center justify-between gap-2 shadow-xs">
              <div onClick={onOpenLedger} className="cursor-pointer">
                <p className="text-[11px] text-[#7D6C4A] font-medium">本月消费 · 剩余预算 ¥{remain.toFixed(0)}</p>
                <p className="text-lg font-extrabold text-[#2F272B]">¥ {monthExp.toFixed(2)}</p>
              </div>
              <button
                onClick={onOpenLedger}
                className="px-3 py-1.5 rounded-full bg-[#24293E] text-white text-[11px] font-semibold flex items-center gap-1 shadow-xs active:scale-95 transition"
              >
                <Camera className="w-3.5 h-3.5 text-[#FDE08D]" />
                传图 / 记一笔
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="soft-card px-3 py-2 flex items-center justify-between gap-1.5">
                <button
                  onClick={() => (nextTodo ? onToggleTodo(nextTodo.id) : onOpenTodos())}
                  className="text-left min-w-0 flex-1"
                >
                  <p className="text-[10px] text-[#8E7F85] flex items-center gap-1">
                    <CheckSquare className="w-3 h-3 text-[#F45D7D]" /> 待办 {doneTodos}/{todos.length}
                  </p>
                  <p className="text-xs font-bold text-[#3A2E33] truncate">
                    {nextTodo ? `○ ${nextTodo.title}` : '全部完成啦 🎉'}
                  </p>
                </button>
                <button onClick={onOpenTodos} className="text-[10px] text-[#F45D7D] font-semibold shrink-0">
                  全部&gt;
                </button>
              </div>

              <button
                onClick={onOpenSleep}
                className="soft-card px-3 py-2 flex items-center justify-between text-left active:scale-[0.99] transition"
              >
                <div>
                  <p className="text-[10px] text-[#8E7F85] flex items-center gap-1">
                    <Moon className="w-3 h-3 text-[#8B6CE8]" /> 苹果健康 · 睡眠/步数
                  </p>
                  <p className="text-xs font-extrabold text-[#3A2E33]">
                    {latestSleep}分 · {todaySteps.toLocaleString()}步
                  </p>
                </div>
                <span className="text-xs font-bold text-[#8B6CE8]">&gt;</span>
              </button>

              <button
                onClick={onOpenDance}
                className="soft-card px-3 py-2 flex items-center justify-between text-left active:scale-[0.99] transition"
              >
                <div>
                  <p className="text-[10px] text-[#8E7F85] flex items-center gap-1">
                    <Activity className="w-3 h-3 text-[#F45D7D]" /> 运动跳舞教练
                  </p>
                  <p className="text-xs font-extrabold text-[#3A2E33]">古典舞 · 女团舞</p>
                </div>
                <span className="text-xs font-bold text-[#F45D7D]">&gt;</span>
              </button>

              <button
                onClick={onOpenCare}
                className="soft-card px-3 py-2 flex items-center justify-between text-left active:scale-[0.99] transition"
              >
                <div>
                  <p className="text-[10px] text-[#8E7F85] flex items-center gap-1">
                    <Sparkles className="w-3 h-3 text-[#D98218]" /> 变美护理图文
                  </p>
                  <p className="text-xs font-extrabold text-[#3A2E33]">面部 / 头发 / 身体</p>
                </div>
                <span className="text-xs font-bold text-[#D98218]">&gt;</span>
              </button>
            </div>
          </div>
        );
      })()}

      {/* Quick Prompt Chips */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5">
        {[
          '今天喝冰拿铁花了28元',
          '提醒我晚上8点练古典舞',
          '今天下午2点喝了一杯冰拿铁',
          '记住我周末喜欢睡到十点',
        ].map((chip) => (
          <button
            key={chip}
            onClick={() => onSendMessage(chip)}
            className="shrink-0 px-3 py-1.5 rounded-full bg-white border border-pink-100 text-[11px] text-[#6B5B61] hover:border-[#FF7E97] hover:text-[#F45D7D] transition"
          >
            ✨ {chip}
          </button>
        ))}
      </div>

      {/* Chat Stream */}
      <div className="soft-card p-3.5 min-h-[200px] max-h-[245px] overflow-y-auto space-y-3">
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
          >
            <div
              className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-[13px] leading-relaxed ${
                msg.role === 'user'
                  ? 'bg-gradient-to-r from-[#FF8DA1] to-[#F45D7D] text-white rounded-br-sm shadow-xs'
                  : 'bg-[#FFF5F7] text-[#3A2E33] rounded-bl-sm border border-pink-100/60'
              }`}
            >
              {msg.content}
            </div>
            <div className="flex items-center gap-2 mt-1 px-1">
              <span className="text-[10px] text-[#B0A1A7]">{msg.timestamp}</span>
              {msg.extractedCount && msg.extractedCount > 0 ? (
                <span className="text-[10px] text-[#F45D7D] bg-[#FFEAF0] px-1.5 py-0.5 rounded-full flex items-center gap-0.5">
                  <Sparkles className="w-2.5 h-2.5" /> 已同步 {msg.extractedCount} 条记忆
                </span>
              ) : null}
            </div>
          </div>
        ))}
        {isSending && (
          <div className="flex items-start">
            <div className="bg-[#FFF5F7] text-[#8E7F85] rounded-2xl rounded-bl-sm px-3.5 py-2 text-xs">
              大肥鱼喵正在思考并记笔记中... 🐾
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Input Bar */}
      <form onSubmit={submit} className="flex items-center gap-2 bg-white rounded-full p-1.5 pl-4 shadow-sm border border-pink-100">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="跟猫咪聊聊今天的事，或直接记一条习惯..."
          className="flex-1 text-sm bg-transparent focus:outline-none text-[#3A2E33] placeholder:text-[#B5A4AA]"
        />
        <button
          type="submit"
          disabled={!input.trim() || isSending}
          className="w-9 h-9 rounded-full bg-gradient-to-r from-[#FF8DA1] to-[#F45D7D] text-white flex items-center justify-center disabled:opacity-45 active:scale-95 transition"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
};
