import React, { useState } from 'react';
import { Activity, CalendarDays, Camera, CheckSquare, Droplets, MessageCircle, Moon, Phone, Salad, Send, Sparkles, Utensils, Video, Wallet, Wifi } from 'lucide-react';
import { AiConfig, DailyStepsRecord, LedgerEntry, MemoryItem, NutritionEntry, SleepRecord, TodoItem, UserProfile } from '../types';
import { getLocalDateStr, getLocalMonthStr, triggerHaptic } from '../utils/standaloneAi';

interface HomeViewProps {
  profile: UserProfile;
  aiConfig: AiConfig;
  memories: MemoryItem[];
  ledgerEntries: LedgerEntry[];
  todos: TodoItem[];
  sleepRecords: SleepRecord[];
  stepsRecords: DailyStepsRecord[];
  nutritionEntries: NutritionEntry[];
  todayWaterCups?: number;
  waterGoalCups?: number;
  onQuickAddWater?: () => void;
  onSendMessage: (text: string) => void;
  onFeedRice: () => void;
  onOpenQuickChat: () => void;
  onOpenVoiceCall: () => void;
  onOpenVideoCall: () => void;
  onOpenReport: () => void;
  onOpenLedger: () => void;
  onOpenDance: () => void;
  onOpenTodos: () => void;
  onOpenSleep: () => void;
  onOpenCare: () => void;
  onOpenNutrition: () => void;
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
  memories,
  ledgerEntries,
  todos,
  sleepRecords,
  stepsRecords,
  nutritionEntries,
  todayWaterCups = 0,
  waterGoalCups = 8,
  onQuickAddWater,
  onSendMessage,
  onFeedRice,
  onOpenQuickChat,
  onOpenVoiceCall,
  onOpenVideoCall,
  onOpenReport,
  onOpenLedger,
  onOpenDance,
  onOpenTodos,
  onOpenSleep,
  onOpenCare,
  onOpenNutrition,
  onToggleTodo,
  onOpenAiSettings,
}) => {
  const hourNow = new Date().getHours();
  const timeGreeting =
    hourNow < 6
      ? '夜深了，早点休息让身体好好修复呀~'
      : hourNow < 11
      ? '早安！今天也要元气满满，记得吃早饭和喝温水~'
      : hourNow < 14
      ? '午安！午饭拍给我看，顺便放松一下肩颈吧~'
      : hourNow < 18
      ? '下午好！工作学习辛苦啦，喝杯水歇两分钟~'
      : '晚上好！今天想记账、查睡眠，还是去跳支舞呀~';
  const [petSpeech, setPetSpeech] = useState(timeGreeting);
  const [feedBounce, setFeedBounce] = useState(false);
  const [quickInput, setQuickInput] = useState('');

  const handleQuickInputSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickInput.trim()) return;
    const msg = quickInput.trim();
    setQuickInput('');
    triggerHaptic('light');
    onOpenQuickChat();
    onSendMessage(msg);
  };

  const handlePetTap = () => {
    triggerHaptic('light');
    const next = PET_LINES[Math.floor(Math.random() * PET_LINES.length)];
    setPetSpeech(next);
  };

  const handleFeed = () => {
    setFeedBounce(true);
    setPetSpeech('哇！香喷喷的白饭🍚✨ 幸福感 +100！');
    onFeedRice();
    setTimeout(() => setFeedBounce(false), 600);
  };

  const handleQuickPrompt = (chip: string) => {
    onOpenQuickChat();
    onSendMessage(chip);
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
            已吃白饭 {profile.riceBowls} 碗 · 记住 {memories.length} 件事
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
          <div className="flex items-center flex-wrap gap-1.5">
            <button
              onClick={handleFeed}
              className="px-2.5 py-1 rounded-full bg-white text-[11px] font-semibold text-[#F45D7D] shadow-xs flex items-center gap-1 active:scale-95 transition"
            >
              <Utensils className="w-3 h-3" /> 喂白饭 🍚
            </button>
            <button
              onClick={onOpenVoiceCall}
              className="px-2.5 py-1 rounded-full bg-gradient-to-r from-[#8B6CE8] to-[#A78BFA] text-white text-[11px] font-semibold shadow-xs flex items-center gap-1 active:scale-95 transition"
            >
              <Phone className="w-3 h-3" /> 语音电话
            </button>
            <button
              onClick={onOpenVideoCall}
              className="px-2.5 py-1 rounded-full bg-gradient-to-r from-[#FF8DA1] to-[#F45D7D] text-white text-[11px] font-semibold shadow-xs flex items-center gap-1 active:scale-95 transition"
            >
              <Video className="w-3 h-3" /> 视频电话
            </button>
            <button
              onClick={onOpenQuickChat}
              className="px-2 py-1 rounded-full bg-white/90 text-[11px] font-semibold text-[#5A4B50] shadow-xs flex items-center gap-1"
            >
              <MessageCircle className="w-3 h-3 text-[#F45D7D]" /> 文字聊
            </button>
            <button
              onClick={onOpenAiSettings}
              className="px-2 py-1 rounded-full bg-white/80 text-[10px] text-[#7A6B70] hover:text-[#F45D7D]"
            >
              {isLive ? `${aiConfig.model}` : '配置 AI ↗'}
            </button>
          </div>
        </div>
      </div>

      {/* Mini Ledger + Todo + Sleep Quick Strip */}
      {(() => {
        const curMonth = getLocalMonthStr();
        const monthExp = ledgerEntries
          .filter((e) => e.type === 'expense' && e.date.startsWith(curMonth))
          .reduce((s, e) => s + e.amount, 0);
        const safeBudget = Number(profile.monthlyBudget) || 6000;
        const remain = Math.max(0, safeBudget - monthExp);
        const doneTodos = todos.filter((t) => t.done).length;
        const nextTodo = todos.find((t) => !t.done);
        const latestSleep = sleepRecords[0]?.score;
        const todayDate = getLocalDateStr();
        const todaySteps = stepsRecords.find((s) => s.date === todayDate)?.steps ?? stepsRecords[0]?.steps ?? 0;
        const todayMeals = nutritionEntries.filter((n) => n.date === todayDate);
        const todayKcal = todayMeals.reduce((s, n) => s + n.calories, 0);
        const todayProtein = todayMeals.reduce((s, n) => s + n.protein, 0);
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

            {/* Nutrition + One-Tap Water Quick Banner */}
            <div className="rounded-2xl bg-gradient-to-r from-[#FFF6EE] to-[#FFEFF4] border border-orange-100/90 px-3.5 py-2.5 flex items-center justify-between gap-2 shadow-xs">
              <button onClick={onOpenNutrition} className="flex-1 min-w-0 text-left">
                <p className="text-[11px] text-[#B86327] font-semibold flex items-center gap-1">
                  <Salad className="w-3.5 h-3.5 text-[#28A066]" /> 营养记录 · 喝水 {todayWaterCups}/{waterGoalCups} 杯
                </p>
                <p className="text-xs font-extrabold text-[#3A2E33] mt-0.5 truncate">
                  {todayMeals.length > 0
                    ? `今日 ${todayKcal} kcal · 蛋白 ${todayProtein}g · 已记 ${todayMeals.length} 餐`
                    : '把每天吃的拍给我，分析食材与营养 ›'}
                </p>
              </button>
              <div className="flex items-center gap-1.5 shrink-0">
                {onQuickAddWater && (
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic('light');
                      onQuickAddWater();
                    }}
                    className="px-2.5 py-1.5 rounded-full bg-[#EAF7FF] border border-sky-200 text-[#0E74B8] text-[11px] font-bold flex items-center gap-0.5 active:scale-95 transition"
                    title="快速喝水打卡 +1 杯"
                  >
                    <Droplets className="w-3 h-3" /> +1杯
                  </button>
                )}
                <button
                  type="button"
                  onClick={onOpenNutrition}
                  className="px-2.5 py-1.5 rounded-full bg-gradient-to-r from-[#FF8B5E] to-[#F45D7D] text-white text-[11px] font-bold active:scale-95 transition"
                >
                  📸 拍一餐
                </button>
              </div>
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
                    {latestSleep != null ? `${latestSleep}分` : '待同步'} · {todaySteps.toLocaleString()}步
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

      {/* One-Line Flash Capture Bar (Direct AI Chat / Quick Ledger / Quick Todo) */}
      <form
        onSubmit={handleQuickInputSubmit}
        className="flex items-center gap-2 bg-white/95 rounded-2xl border border-pink-100/90 px-3 py-1.5 shadow-xs"
      >
        <Sparkles className="w-4 h-4 text-[#F45D7D] shrink-0" />
        <input
          type="text"
          value={quickInput}
          onChange={(e) => setQuickInput(e.target.value)}
          placeholder="一句话闪记或提问：如「午饭35元」「查今天天气」..."
          className="flex-1 bg-transparent text-xs text-[#3A2E33] placeholder:text-[#B0A1A7] py-1 focus:outline-none"
        />
        <button
          type="submit"
          disabled={!quickInput.trim()}
          className="w-7 h-7 rounded-xl bg-gradient-to-r from-[#FF8DA1] to-[#F45D7D] text-white flex items-center justify-center shrink-0 disabled:opacity-35"
          aria-label="快捷发送"
        >
          <Send className="w-3.5 h-3.5" />
        </button>
      </form>

      {/* Quick Prompt Chips (tap to ask AI via bottom mascot modal) */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5">
        {[
          '今天喝冰拿铁花了28元',
          '提醒我晚上8点练古典舞',
          '今天下午2点喝了一杯冰拿铁',
          '记住我周末喜欢睡到十点',
        ].map((chip) => (
          <button
            key={chip}
            onClick={() => handleQuickPrompt(chip)}
            className="shrink-0 px-3 py-1.5 rounded-full bg-white border border-pink-100 text-[11px] text-[#6B5B61] hover:border-[#FF7E97] hover:text-[#F45D7D] transition"
          >
            ✨ {chip}
          </button>
        ))}
      </div>
    </div>
  );
};
