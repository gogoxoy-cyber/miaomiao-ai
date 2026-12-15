import React, { useEffect, useState } from 'react';
import { FlaskConical, Heart, Home, User } from 'lucide-react';
import {
  INITIAL_AI_CONFIG,
  INITIAL_CHAT,
  INITIAL_EXPERIMENTS,
  INITIAL_LEDGER,
  INITIAL_LOGS,
  INITIAL_MEMORIES,
  INITIAL_PROFILE,
  INITIAL_SLEEP_RECORDS,
  INITIAL_STEPS_RECORDS,
  INITIAL_TODOS,
} from './data/initialState';
import {
  ActiveTab,
  AiConfig,
  ChatMessage,
  DailyLog,
  DailyStepsRecord,
  LabExperiment,
  LedgerCategory,
  LedgerEntry,
  MemoryCategory,
  MemoryItem,
  SleepRecord,
  ThemeKey,
  TodoItem,
  TodoPriority,
  TodoTag,
  UserProfile,
  WorkoutRecord,
} from './types';
import { CareGuideView } from './components/CareGuideView';
import { DanceFitnessView } from './components/DanceFitnessView';
import { HomeView } from './components/HomeView';
import { LabView } from './components/LabView';
import { LedgerView } from './components/LedgerView';
import { MemoryView } from './components/MemoryView';
import { ProfileView } from './components/ProfileView';
import { SleepHealthView } from './components/SleepHealthView';
import { TodoView } from './components/TodoView';
import { WeeklyReportView } from './components/WeeklyReportView';
import { QuickChatModal } from './components/QuickChatModal';
import { sendChatSmart } from './utils/standaloneAi';

function usePersistedState<T>(key: string, fallback: T) {
  const [state, setState] = useState<T>(() => {
    try {
      const saved = localStorage.getItem(key);
      if (!saved) return fallback;
      const parsed = JSON.parse(saved);
      if (
        fallback &&
        typeof fallback === 'object' &&
        !Array.isArray(fallback) &&
        parsed &&
        typeof parsed === 'object' &&
        !Array.isArray(parsed)
      ) {
        return { ...fallback, ...parsed } as T;
      }
      return parsed as T;
    } catch {
      return fallback;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(state));
    } catch {
      // ignore storage quota errors
    }
  }, [key, state]);

  return [state, setState] as const;
}

const THEME_BG: Record<ThemeKey, string> = {
  sakura: 'from-[#FFF9F7] via-[#FFF4F6] to-[#FFEFF3]',
  cream: 'from-[#FFFDF8] via-[#FFF7EB] to-[#FFEFDC]',
  mint: 'from-[#F7FDF9] via-[#EDF9F3] to-[#E4F5EC]',
  lavender: 'from-[#FAF8FF] via-[#F3EEFF] to-[#ECE4FF]',
};

export function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('memory');
  const [showReport, setShowReport] = useState(false);
  const [showLedger, setShowLedger] = useState(false);
  const [showDance, setShowDance] = useState(false);
  const [showTodos, setShowTodos] = useState(false);
  const [showSleep, setShowSleep] = useState(false);
  const [showCare, setShowCare] = useState(false);
  const [showQuickChat, setShowQuickChat] = useState(false);
  const [showAiModal, setShowAiModal] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const [memories, setMemories] = usePersistedState<MemoryItem[]>('mm_memories_v1', INITIAL_MEMORIES);
  const [experiments, setExperiments] = usePersistedState<LabExperiment[]>('mm_experiments_v1', INITIAL_EXPERIMENTS);
  const [logs, setLogs] = usePersistedState<DailyLog[]>('mm_logs_v1', INITIAL_LOGS);
  const [ledgerEntries, setLedgerEntries] = usePersistedState<LedgerEntry[]>('mm_ledger_v1', INITIAL_LEDGER);
  const [todos, setTodos] = usePersistedState<TodoItem[]>('mm_todos_v1', INITIAL_TODOS);
  const [sleepRecords, setSleepRecords] = usePersistedState<SleepRecord[]>('mm_sleep_v1', INITIAL_SLEEP_RECORDS);
  const [stepsRecords, setStepsRecords] = usePersistedState<DailyStepsRecord[]>('mm_steps_v1', INITIAL_STEPS_RECORDS);
  const [workoutRecords, setWorkoutRecords] = usePersistedState<WorkoutRecord[]>('mm_workouts_v1', [
    {
      id: 'w1',
      courseTitle: '🪷 古典舞身韵 · 山膀与托掌',
      durationSec: 420,
      score: 94,
      reps: 12,
      calories: 41,
      date: '2026-12-14',
    },
  ]);
  const [messages, setMessages] = usePersistedState<ChatMessage[]>('mm_chat_v1', INITIAL_CHAT);
  const [profile, setProfile] = usePersistedState<UserProfile>('mm_profile_v1', INITIAL_PROFILE);
  const [aiConfig, setAiConfig] = usePersistedState<AiConfig>('mm_ai_config_v1', INITIAL_AI_CONFIG);

  const pushToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2600);
  };

  const handleAddMemory = (category: MemoryCategory, content: string) => {
    const newItem: MemoryItem = {
      id: `m-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      category,
      content,
      createdAt: new Date().toISOString().slice(0, 10),
    };
    setMemories((prev) => [newItem, ...prev]);
    pushToast('已保存到记忆中心 💕');
  };

  const handleDeleteMemory = (id: string) => {
    setMemories((prev) => prev.filter((m) => m.id !== id));
  };

  const handleAddLog = (log: Omit<DailyLog, 'id'>) => {
    setLogs((prev) => [...prev, { ...log, id: `l-${Date.now()}` }]);
    pushToast('实验记录已更新 🧪');
  };

  const handleAddExperiment = (title: string, subtitle: string) => {
    const next: LabExperiment = {
      id: `e-${Date.now()}`,
      title,
      subtitle,
      days: 1,
      status: '进行中',
      accent: 'pink',
      metricLabel: '每日观察记录',
    };
    setExperiments((prev) => [...prev, next]);
    pushToast(`新实验「${title}」已开始！`);
  };

  const handleAddLedgerEntry = (entry: Omit<LedgerEntry, 'id'>) => {
    setLedgerEntries((prev) => [{ ...entry, id: `tx-${Date.now()}-${Math.random().toString(36).slice(2, 5)}` }, ...prev]);
    pushToast(`已入账：${entry.category} ${entry.type === 'income' ? '+' : '-'}¥${entry.amount.toFixed(2)} 💰`);
  };

  const handleDeleteLedgerEntry = (id: string) => {
    setLedgerEntries((prev) => prev.filter((e) => e.id !== id));
  };

  const handleAddTodo = (item: Omit<TodoItem, 'id' | 'done' | 'createdAt'>) => {
    setTodos((prev) => [
      {
        ...item,
        id: `td-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        done: false,
        createdAt: new Date().toISOString().slice(0, 10),
      },
      ...prev,
    ]);
    pushToast(`已添加待办：${item.title} ✅`);
  };

  const handleSetTodoStatus = (id: string, done: boolean) => {
    setTodos((prev) =>
      prev.map((t) => {
        if (t.id !== id) return t;
        if (t.done !== done) {
          pushToast(done ? `已选完成：「${t.title}」🎉` : `已设为未完成：「${t.title}」`);
        }
        return { ...t, done };
      })
    );
  };

  const handleToggleTodo = (id: string) => {
    setTodos((prev) =>
      prev.map((t) => {
        if (t.id !== id) return t;
        const nextDone = !t.done;
        if (nextDone) pushToast(`完成待办「${t.title}」🎉`);
        return { ...t, done: nextDone };
      })
    );
  };

  const handleAddSleepRecord = (rec: Omit<SleepRecord, 'id'>) => {
    const newRec: SleepRecord = { ...rec, id: `sl-${Date.now()}` };
    setSleepRecords((prev) => [newRec, ...prev.filter((r) => r.date !== rec.date)]);
    setLogs((prev) => [
      ...prev,
      {
        id: `l-sl-${Date.now()}`,
        date: rec.date.slice(5),
        coffeeCups: 1,
        coffeeTime: '10:30',
        sleepLatency: Math.max(15, Math.round((rec.inBedMinutes - rec.asleepMinutes) * 0.7)),
        sleepQuality: rec.score,
        mood: rec.score >= 85 ? '元气' : '平静',
        note: `苹果睡眠评分 ${rec.score} 分`,
      },
    ]);
    pushToast(`今日苹果睡眠评分：${rec.score} 分 🌙`);
  };

  const handleMergeSteps = (synced: DailyStepsRecord[]) => {
    setStepsRecords((prev) => {
      const dates = new Set(synced.map((s) => s.date));
      const merged = [...synced, ...prev.filter((p) => !dates.has(p.date))];
      return merged.sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 14);
    });
  };

  const handleSendMessage = async (text: string) => {
    const now = new Date();
    const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: text,
      timestamp: timeStr,
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setIsSending(true);

    try {
      const data = await sendChatSmart({
        messages: nextHistory.map((m) => ({ role: m.role, content: m.content })),
        aiConfig,
        memories,
        petName: profile.petName,
        userName: profile.name,
      });

      const extractedList: Array<{ category: MemoryCategory; content: string }> = Array.isArray(
        data.extractedMemories
      )
        ? data.extractedMemories
        : [];

      if (extractedList.length > 0) {
        setMemories((prev) => {
          const existingTexts = new Set(prev.map((p) => p.content));
          const fresh = extractedList
            .filter((item) => item.content && !existingTexts.has(item.content))
            .map((item, idx) => ({
              id: `m-${Date.now()}-${idx}`,
              category: (['preference', 'habit', 'state', 'event'].includes(item.category)
                ? item.category
                : 'state') as MemoryCategory,
              content: item.content,
              createdAt: new Date().toISOString().slice(0, 10),
            }));
          return [...fresh, ...prev];
        });
      }

      if (data.labUpdates && (data.labUpdates.coffeeCups || data.labUpdates.sleepLatency)) {
        const today = `${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
        setLogs((prev) => [
          ...prev,
          {
            id: `l-${Date.now()}`,
            date: today,
            coffeeCups: data.labUpdates.coffeeCups ?? 1,
            coffeeTime: data.labUpdates.coffeeTime || '14:00',
            sleepLatency: data.labUpdates.sleepLatency ?? 32,
            sleepQuality: data.labUpdates.sleepQuality ?? 80,
            mood: '记录',
            note: text.slice(0, 24),
          },
        ]);
      }

      const extractedLedger: Array<{
        type: 'expense' | 'income';
        amount: number;
        category: LedgerCategory;
        note: string;
      }> = Array.isArray(data.ledgerEntries) ? data.ledgerEntries : [];

      if (extractedLedger.length > 0) {
        const fullDate = now.toISOString().slice(0, 10);
        setLedgerEntries((prev) => [
          ...extractedLedger.map((item, idx) => ({
            id: `tx-${Date.now()}-${idx}`,
            type: (item.type === 'income' ? 'income' : 'expense') as 'expense' | 'income',
            amount: Number(item.amount) || 0,
            category: item.category || '其他',
            note: item.note || text.slice(0, 20),
            date: fullDate,
            time: timeStr,
          })),
          ...prev,
        ]);
      }

      const extractedTodos: Array<{
        title: string;
        priority: TodoPriority;
        tag: TodoTag;
        dueTime?: string;
      }> = Array.isArray(data.todoItems) ? data.todoItems : [];

      if (extractedTodos.length > 0) {
        setTodos((prev) => [
          ...extractedTodos.map((t, idx) => ({
            id: `td-${Date.now()}-${idx}`,
            title: t.title,
            done: false,
            priority: t.priority || '中',
            tag: t.tag || '日常',
            dueTime: t.dueTime,
            createdAt: now.toISOString().slice(0, 10),
          })),
          ...prev,
        ]);
      }

      const assistantMsg: ChatMessage = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        content: data.reply,
        timestamp: timeStr,
        extractedCount: extractedList.length,
      };
      setMessages((prev) => [...prev, assistantMsg]);
      setProfile((prev) => ({
        ...prev,
        tokensUsed: prev.tokensUsed + (data.tokensUsed || 60),
      }));

      if (extractedTodos.length > 0) {
        pushToast(`已加入待办：${extractedTodos[0].title} ✅`);
      } else if (extractedLedger.length > 0) {
        const first = extractedLedger[0];
        pushToast(`已记账：${first.category} ¥${Number(first.amount).toFixed(2)} 💰`);
      } else if (extractedList.length > 0) {
        pushToast(`猫咪悄悄记住了 ${extractedList.length} 条新记忆 💕`);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : '连接出错了';
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'assistant',
          content: `喵呜...接口连接遇到了一点小问题（${msg}）。你可以检查一下「我的 → 配置接口」中的 API Key，或先切回「本地体验模式」哦~`,
          timestamp: timeStr,
        },
      ]);
    } finally {
      setIsSending(false);
    }
  };

  const lastAssistantReply = [...messages].reverse().find((m) => m.role === 'assistant')?.content;

  return (
    <div className={`min-h-dvh bg-gradient-to-b ${THEME_BG[profile.theme]} flex justify-center`}>
      <div className="w-full max-w-md min-h-dvh relative flex flex-col px-4 pt-safe">
        {/* Toast */}
        {toast && (
          <div className="fixed top-4 left-1/2 -translate-x-1/2 z-[60] bg-[#3A2E33]/90 text-white text-xs px-4 py-2 rounded-full shadow-lg whitespace-nowrap">
            {toast}
          </div>
        )}

        {/* Active Screen */}
        <main className="flex-1">
          {activeTab === 'home' && (
            <HomeView
              profile={profile}
              aiConfig={aiConfig}
              messages={messages}
              memories={memories}
              ledgerEntries={ledgerEntries}
              todos={todos}
              sleepRecords={sleepRecords}
              stepsRecords={stepsRecords}
              isSending={isSending}
              onSendMessage={handleSendMessage}
              onFeedRice={() => {
                setProfile((p) => ({ ...p, riceBowls: p.riceBowls + 1 }));
                pushToast('投喂成功！白饭 +1 碗 🍚');
              }}
              onOpenReport={() => setShowReport(true)}
              onOpenLedger={() => setShowLedger(true)}
              onOpenDance={() => setShowDance(true)}
              onOpenTodos={() => setShowTodos(true)}
              onOpenSleep={() => setShowSleep(true)}
              onOpenCare={() => setShowCare(true)}
              onToggleTodo={handleToggleTodo}
              onOpenAiSettings={() => {
                setActiveTab('profile');
                setShowAiModal(true);
              }}
            />
          )}

          {activeTab === 'lab' && (
            <LabView
              experiments={experiments}
              logs={logs}
              onAddLog={handleAddLog}
              onAddExperiment={handleAddExperiment}
              onOpenReport={() => setShowReport(true)}
              onOpenSleep={() => setShowSleep(true)}
            />
          )}

          {activeTab === 'memory' && (
            <MemoryView
              memories={memories}
              onAddMemory={handleAddMemory}
              onDeleteMemory={handleDeleteMemory}
            />
          )}

          {activeTab === 'profile' && (
            <ProfileView
              profile={profile}
              aiConfig={aiConfig}
              memories={memories}
              logs={logs}
              experiments={experiments}
              showAiModal={showAiModal}
              setShowAiModal={setShowAiModal}
              onUpdateProfile={(patch) => setProfile((prev) => ({ ...prev, ...patch }))}
              onUpdateAiConfig={(cfg) => {
                setAiConfig(cfg);
                pushToast('AI 接口设置已保存 ✨');
              }}
              onOpenReport={() => setShowReport(true)}
              onOpenLedger={() => setShowLedger(true)}
              onOpenDance={() => setShowDance(true)}
              onOpenTodos={() => setShowTodos(true)}
              onOpenSleep={() => setShowSleep(true)}
              onOpenCare={() => setShowCare(true)}
              onJumpLab={() => setActiveTab('lab')}
            />
          )}
        </main>

        {/* Bottom 5-Item Navigation Bar with Center Mascot Button */}
        <nav className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-md z-30 bg-white/92 backdrop-blur-md border-t border-pink-100/80 px-3 pt-1.5 pb-safe rounded-t-3xl shadow-[0_-4px_24px_rgba(244,152,170,0.12)]">
          <div className="grid grid-cols-5 items-end">
            <button
              onClick={() => setActiveTab('home')}
              className={`flex flex-col items-center py-1 gap-0.5 text-[10px] font-medium ${
                activeTab === 'home' ? 'text-[#F45D7D]' : 'text-[#9A8990]'
              }`}
            >
              <Home className="w-5 h-5" />
              <span>首页</span>
            </button>

            <button
              onClick={() => setActiveTab('lab')}
              className={`flex flex-col items-center py-1 gap-0.5 text-[10px] font-medium ${
                activeTab === 'lab' ? 'text-[#F45D7D]' : 'text-[#9A8990]'
              }`}
            >
              <FlaskConical className="w-5 h-5" />
              <span>实验室</span>
            </button>

            {/* Center Elevated Mascot Button */}
            <div className="flex justify-center -mt-6">
              <button
                onClick={() => setShowQuickChat(true)}
                className="w-14 h-14 rounded-full p-1 bg-white shadow-[0_6px_20px_rgba(255,126,151,0.38)] border-2 border-[#FFD2DC] active:scale-95 transition"
                title="快速呼叫大肥鱼喵"
              >
                <img
                  src="./images/cat-avatar.jpg"
                  alt="喵喵快捷入口"
                  className="w-full h-full rounded-full object-cover"
                />
              </button>
            </div>

            <button
              onClick={() => setActiveTab('memory')}
              className={`flex flex-col items-center py-1 gap-0.5 text-[10px] font-medium ${
                activeTab === 'memory' ? 'text-[#F45D7D]' : 'text-[#9A8990]'
              }`}
            >
              <Heart className={`w-5 h-5 ${activeTab === 'memory' ? 'fill-[#FFEAF0]' : ''}`} />
              <span>记忆</span>
            </button>

            <button
              onClick={() => setActiveTab('profile')}
              className={`flex flex-col items-center py-1 gap-0.5 text-[10px] font-medium ${
                activeTab === 'profile' ? 'text-[#F45D7D]' : 'text-[#9A8990]'
              }`}
            >
              <User className="w-5 h-5" />
              <span>我的</span>
            </button>
          </div>
        </nav>

        {/* Weekly Report Screen */}
        {showReport && (
          <WeeklyReportView
            logs={logs}
            memories={memories}
            workoutRecords={workoutRecords}
            sleepRecords={sleepRecords}
            stepsRecords={stepsRecords}
            ledgerEntries={ledgerEntries}
            todos={todos}
            aiConfig={aiConfig}
            onClose={() => setShowReport(false)}
          />
        )}

        {/* Ledger Screen */}
        {showLedger && (
          <LedgerView
            entries={ledgerEntries}
            monthlyBudget={profile.monthlyBudget}
            aiConfig={aiConfig}
            onAddEntry={handleAddLedgerEntry}
            onDeleteEntry={handleDeleteLedgerEntry}
            onUpdateBudget={(budget) => {
              setProfile((p) => ({ ...p, monthlyBudget: budget }));
              pushToast(`本月预算已更新为 ¥${budget}`);
            }}
            onClose={() => setShowLedger(false)}
          />
        )}

        {/* Dance & Fitness Coach Screen */}
        {showDance && (
          <DanceFitnessView
            records={workoutRecords}
            onSaveWorkout={(rec) => {
              setWorkoutRecords((prev) => [{ ...rec, id: `w-${Date.now()}` }, ...prev]);
              pushToast(`练习打卡成功！仪态评分 ${rec.score}% 🪷`);
            }}
            onClose={() => setShowDance(false)}
          />
        )}

        {/* Todo List Screen */}
        {showTodos && (
          <TodoView
            todos={todos}
            onAddTodo={handleAddTodo}
            onSetTodoStatus={handleSetTodoStatus}
            onDeleteTodo={(id) => setTodos((prev) => prev.filter((t) => t.id !== id))}
            onClearCompleted={() => setTodos((prev) => prev.filter((t) => !t.done))}
            onClose={() => setShowTodos(false)}
          />
        )}

        {/* Apple Health Sleep & Steps Screen */}
        {showSleep && (
          <SleepHealthView
            records={sleepRecords}
            stepsRecords={stepsRecords}
            workoutRecords={workoutRecords}
            logs={logs}
            onAddSleep={handleAddSleepRecord}
            onMergeSynced={(synced) => {
              setSleepRecords((prev) => {
                const dates = new Set(synced.map((s) => s.date));
                return [...synced, ...prev.filter((p) => !dates.has(p.date))].sort((a, b) => (a.date < b.date ? 1 : -1));
              });
              pushToast(`已直连同步 ${synced.length} 条苹果健康睡眠记录 🌙`);
            }}
            onMergeSteps={handleMergeSteps}
            onClose={() => setShowSleep(false)}
          />
        )}

        {/* Care Guide Screen */}
        {showCare && (
          <CareGuideView
            onAddTodoFromCare={(title) =>
              handleAddTodo({ title, priority: '中', tag: '日常' })
            }
            onClose={() => setShowCare(false)}
          />
        )}

        {/* Quick AI Chat Sheet */}
        {showQuickChat && (
          <QuickChatModal
            petName={profile.petName}
            isSending={isSending}
            lastReply={lastAssistantReply}
            onSend={handleSendMessage}
            onClose={() => setShowQuickChat(false)}
          />
        )}
      </div>
    </div>
  );
}

export default App;
