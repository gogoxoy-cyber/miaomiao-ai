import React, { useEffect, useRef, useState } from 'react';
import { FlaskConical, Heart, Home, User } from 'lucide-react';
import {
  BUILTIN_DEEPSEEK_KEY,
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
  ChatSession,
  DailyLog,
  DailyStepsRecord,
  DailyWaterLog,
  LabExperiment,
  LedgerCategory,
  LedgerEntry,
  MealType,
  MemoryCategory,
  MemoryItem,
  NutritionEntry,
  NutritionGoals,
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
import { NutritionView } from './components/NutritionView';
import { ProfileView } from './components/ProfileView';
import { SleepHealthView } from './components/SleepHealthView';
import { TodoView } from './components/TodoView';
import { WeeklyReportView } from './components/WeeklyReportView';
import { QuickChatModal } from './components/QuickChatModal';
import { CallExecutedActions, CallTurnLog, VoiceVideoCallView } from './components/VoiceVideoCallView';
import { ClickEffectsLayer } from './components/ClickEffectsLayer';
import {
  cancelNativeReminder,
  computeSleepScoreClient,
  getLocalDateStr,
  getLocalMonthStr,
  getLocalTimeStr,
  scheduleNativeTodoReminder,
  sendChatSmart,
  triggerHaptic,
} from './utils/standaloneAi';

const DEFAULT_NUTRITION_GOALS: NutritionGoals = {
  calories: 1800,
  protein: 75,
  carbs: 210,
  fat: 55,
  waterCups: 8,
};

function makeWelcomeSession(petName = '贝和团'): ChatSession {
  const now = new Date();
  const timeStr = getLocalTimeStr(now);
  return {
    id: `chat-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    title: '新聊天',
    createdAt: getLocalDateStr(now),
    updatedAt: timeStr,
    messages: [
      {
        id: `welcome-${Date.now()}`,
        role: 'assistant',
        content: `喵~ 我是${petName}！可以直接发照片让我看图分析，或者跟我说「帮我加个待办 / 记一餐营养 / 记一笔账」，我都能立刻帮你安排好 ✨`,
        timestamp: timeStr,
      },
    ],
  };
}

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
  const [activeTab, setActiveTab] = useState<ActiveTab>('home');
  const [showReport, setShowReport] = useState(false);
  const [showLedger, setShowLedger] = useState(false);
  const [showDance, setShowDance] = useState(false);
  const [showTodos, setShowTodos] = useState(false);
  const [showSleep, setShowSleep] = useState(false);
  const [showCare, setShowCare] = useState(false);
  const [showNutrition, setShowNutrition] = useState(false);
  const [showQuickChat, setShowQuickChat] = useState(false);
  const [callMode, setCallMode] = useState<null | 'voice' | 'video'>(null);
  const [showAiModal, setShowAiModal] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [streamingReply, setStreamingReply] = useState('');
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const chatAbortRef = useRef<AbortController | null>(null);
  const streamingReplyRef = useRef<string>('');

  const [memories, setMemories] = usePersistedState<MemoryItem[]>('mm_memories_v1', INITIAL_MEMORIES);
  const [experiments, setExperiments] = usePersistedState<LabExperiment[]>('mm_experiments_v1', INITIAL_EXPERIMENTS);
  const [logs, setLogs] = usePersistedState<DailyLog[]>('mm_logs_v1', INITIAL_LOGS);
  const [ledgerEntries, setLedgerEntries] = usePersistedState<LedgerEntry[]>('mm_ledger_v1', INITIAL_LEDGER);
  const [todos, setTodos] = usePersistedState<TodoItem[]>('mm_todos_v1', INITIAL_TODOS);
  const [sleepRecords, setSleepRecords] = usePersistedState<SleepRecord[]>('mm_sleep_v1', INITIAL_SLEEP_RECORDS);
  const [stepsRecords, setStepsRecords] = usePersistedState<DailyStepsRecord[]>('mm_steps_v1', INITIAL_STEPS_RECORDS);
  const [workoutRecords, setWorkoutRecords] = usePersistedState<WorkoutRecord[]>('mm_workouts_v1', []);
  const [nutritionEntries, setNutritionEntries] = usePersistedState<NutritionEntry[]>('mm_nutrition_v1', []);
  const [waterLogs, setWaterLogs] = usePersistedState<DailyWaterLog[]>('mm_water_v1', []);
  const [nutritionGoals, setNutritionGoals] = usePersistedState<NutritionGoals>(
    'mm_nutrition_goals_v1',
    DEFAULT_NUTRITION_GOALS
  );
  const [chatSessions, setChatSessions] = useState<ChatSession[]>(() => {
    try {
      const saved = localStorage.getItem('mm_chat_sessions_v1');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed as ChatSession[];
      }
      // Migrate legacy single chat history into first session if present
      const legacy = localStorage.getItem('mm_chat_v1');
      if (legacy) {
        const parsedLegacy = JSON.parse(legacy);
        if (Array.isArray(parsedLegacy) && parsedLegacy.length > 0) {
          const firstUser = parsedLegacy.find((m: ChatMessage) => m.role === 'user');
          return [
            {
              id: 'chat-default',
              title: firstUser?.content?.slice(0, 14) || '默认聊天',
              createdAt: getLocalDateStr(),
              updatedAt: parsedLegacy[parsedLegacy.length - 1]?.timestamp || '刚刚',
              messages: parsedLegacy as ChatMessage[],
            },
          ];
        }
      }
    } catch {
      // ignore storage errors
    }
    return [
      {
        id: 'chat-default',
        title: '默认聊天',
        createdAt: getLocalDateStr(),
        updatedAt: '刚刚',
        messages: INITIAL_CHAT,
      },
    ];
  });
  const [activeChatId, setActiveChatId] = usePersistedState<string>('mm_active_chat_id_v1', 'chat-default');
  const [profile, setProfile] = usePersistedState<UserProfile>('mm_profile_v1', INITIAL_PROFILE);
  const [aiConfig, setAiConfig] = usePersistedState<AiConfig>('mm_ai_config_v1', INITIAL_AI_CONFIG);
  const [clickFxEnabled, setClickFxEnabled] = usePersistedState<boolean>('mm_click_fx_v1', true);
  const [webSearchEnabled, setWebSearchEnabled] = usePersistedState<boolean>('mm_web_search_v1', true);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  // Quota-safe persistence for multi-session chats (strips old heavy images if storage approaches limit)
  useEffect(() => {
    try {
      localStorage.setItem('mm_chat_sessions_v1', JSON.stringify(chatSessions));
    } catch {
      try {
        const slim = chatSessions.map((s, sIdx) => ({
          ...s,
          messages: s.messages.map((m, mIdx) =>
            sIdx === 0 && mIdx >= s.messages.length - 4 ? m : { ...m, images: undefined }
          ),
        }));
        localStorage.setItem('mm_chat_sessions_v1', JSON.stringify(slim));
      } catch {
        // ignore if still full
      }
    }
  }, [chatSessions]);

  // One-time cleanup of old hardcoded demo sample records cached in localStorage
  // + auto-activate built-in DeepSeek API when upgrading from demo mode
  // (keeps any real records the user manually added!)
  useEffect(() => {
    try {
      if (localStorage.getItem('mm_demo_cleaned_v3') !== '1') {
        const demoLedgerIds = new Set(['tx1', 'tx2', 'tx3', 'tx4', 'tx5']);
        const demoSleepIds = new Set(['sl1', 'sl2', 'sl3']);
        const demoTodoIds = new Set(['td1', 'td2', 'td3', 'td4']);
        const demoWorkoutIds = new Set(['w1']);
        const demoStepDates = new Set([
          '2026-12-15',
          '2026-12-14',
          '2026-12-13',
          '2026-12-12',
          '2026-12-11',
          '2026-12-10',
          '2026-12-09',
        ]);

        setLedgerEntries((prev) => prev.filter((e) => !demoLedgerIds.has(e.id)));
        setSleepRecords((prev) => prev.filter((s) => !demoSleepIds.has(s.id)));
        setTodos((prev) => prev.filter((t) => !demoTodoIds.has(t.id)));
        setWorkoutRecords((prev) => prev.filter((w) => !demoWorkoutIds.has(w.id)));
        setStepsRecords((prev) =>
          prev.filter((s) => !(demoStepDates.has(s.date) && [6840, 9120, 7650, 5420, 8390, 6180, 10240].includes(s.steps)))
        );
        setProfile((prev) => ({
          ...prev,
          petName: prev.petName === '大肥鱼喵' ? '贝和团' : prev.petName,
          name: prev.name === '喵喵少女' ? '贝和团主人' : prev.name,
          riceBowls: prev.riceBowls === 18 && prev.tokensUsed === 1280 ? 0 : prev.riceBowls,
          tokensUsed: prev.riceBowls === 18 && prev.tokensUsed === 1280 ? 0 : prev.tokensUsed,
          joinedDays: prev.joinedDays === 56 ? 1 : prev.joinedDays,
        }));
        localStorage.setItem('mm_demo_cleaned_v3', '1');
      }

      if (BUILTIN_DEEPSEEK_KEY) {
        setAiConfig((prev) => {
          if (prev.provider === 'demo' || !prev.apiKey.trim()) {
            return {
              provider: 'deepseek',
              apiKey: BUILTIN_DEEPSEEK_KEY,
              baseUrl: 'https://api.deepseek.com/v1',
              model: 'deepseek-flash',
            };
          }
          if (prev.provider === 'deepseek' && (!prev.model || prev.model === 'deepseek-chat')) {
            return { ...prev, model: 'deepseek-flash' };
          }
          return prev;
        });
      }
      // Track real companion days since first launch
      const todayStr = getLocalDateStr();
      let firstOpen = localStorage.getItem('mm_first_open_date_v1');
      if (!firstOpen) {
        firstOpen = todayStr;
        localStorage.setItem('mm_first_open_date_v1', firstOpen);
      }
      const startMs = new Date(`${firstOpen}T00:00:00`).getTime();
      const nowMs = new Date(`${todayStr}T00:00:00`).getTime();
      const realDays = Math.max(1, Math.floor((nowMs - startMs) / 86400000) + 1);
      setProfile((prev) => (prev.joinedDays !== realDays ? { ...prev, joinedDays: realDays } : prev));
    } catch {
      // ignore storage errors
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Silent Apple Health auto-sync on iOS launch so Home dashboard shows live steps & sleep immediately
  useEffect(() => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const hkBridge = (window as any)?.webkit?.messageHandlers?.appleHealth;
    if (!hkBridge) return;

    const onHealthSync = (ev: Event) => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const detail = (ev as CustomEvent).detail as any;
      if (!detail || detail.error) return;
      if (Array.isArray(detail.dailySteps) && detail.dailySteps.length > 0) {
        const mappedSteps: DailyStepsRecord[] = detail.dailySteps.map((s: Record<string, unknown>) => ({
          date: String(s.date || getLocalDateStr()),
          steps: Number(s.steps) || 0,
          distanceKm: Number(s.distanceKm) || 0,
          activeKcal: Number(s.activeKcal) || 0,
          source: 'apple-health',
        }));
        handleMergeSteps(mappedSteps);
      }
      if (Array.isArray(detail.sleepRecords) && detail.sleepRecords.length > 0) {
        const mappedSleep: SleepRecord[] = detail.sleepRecords.map((item: Record<string, unknown>, idx: number) => {
          const asleepMinutes = Math.max(0, Math.round(Number(item.asleepMinutes) || 0));
          const deepMinutes = Math.max(0, Math.round(Number(item.deepMinutes) || 0));
          const coreMinutes = Math.max(0, Math.round(Number(item.coreMinutes) || 0));
          const remMinutes = Math.max(0, Math.round(Number(item.remMinutes) || 0));
          const awakeMinutes = Math.max(0, Math.round(Number(item.awakeMinutes) || 0));
          const rawInBed = Math.max(0, Math.round(Number(item.inBedMinutes) || 0));
          const inBedMinutes = Math.max(asleepMinutes, rawInBed > 0 ? rawInBed : asleepMinutes + awakeMinutes);
          const awake = Math.max(0, Math.round(Number(item.awakeCount) || 0));
          const hasStageData =
            typeof item.hasStageData === 'boolean'
              ? item.hasStageData
              : deepMinutes > 0 || coreMinutes > 0 || remMinutes > 0;
          const { score, summary, scoreBreakdown } = computeSleepScoreClient({
            inBedMinutes,
            asleepMinutes,
            deepMinutes,
            coreMinutes,
            remMinutes,
            awakeMinutes,
            awakeCount: awake,
            hasStageData,
          });
          return {
            id: `hk-${String(item.date || idx)}`,
            date: String(item.date || getLocalDateStr()),
            bedTime: String(item.bedTime || '23:30'),
            wakeTime: String(item.wakeTime || '07:20'),
            inBedMinutes,
            asleepMinutes,
            deepMinutes,
            coreMinutes,
            remMinutes,
            awakeMinutes,
            awakeCount: awake,
            hasStageData,
            sourceName: typeof item.sourceName === 'string' && item.sourceName.trim() ? item.sourceName.trim() : '苹果健康',
            scoreBreakdown,
            score,
            source: 'apple-health',
            summary,
          };
        });
        setSleepRecords((prev) => {
          const dates = new Set(mappedSleep.map((s) => s.date));
          return [...mappedSleep, ...prev.filter((p) => !dates.has(p.date))].sort((a, b) => (a.date < b.date ? 1 : -1));
        });
      }
    };

    window.addEventListener('appleHealthData', onHealthSync);
    const t = window.setTimeout(() => {
      try {
        hkBridge.postMessage('fetch');
      } catch {
        // ignore
      }
    }, 600);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener('appleHealthData', onHealthSync);
    };
  }, []);

  const pushToast = (msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2600);
  };

  const handleAddMemory = (category: MemoryCategory, content: string) => {
    const newItem: MemoryItem = {
      id: `m-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      category,
      content,
      createdAt: getLocalDateStr(),
    };
    setMemories((prev) => [newItem, ...prev]);
    triggerHaptic('light');
    pushToast('已保存到记忆中心 💕');
  };

  const handleDeleteMemory = (id: string) => {
    setMemories((prev) => prev.filter((m) => m.id !== id));
  };

  const handleUpdateMemory = (id: string, patch: { category: MemoryCategory; content: string }) => {
    setMemories((prev) => prev.map((m) => (m.id === id ? { ...m, ...patch } : m)));
    pushToast('记忆已更新 💕');
  };

  const handleAddLog = (log: Omit<DailyLog, 'id'>) => {
    setLogs((prev) => [...prev, { ...log, id: `l-${Date.now()}` }]);
    pushToast('实验记录已更新 🧪');
  };

  const handleDeleteLog = (id: string) => {
    setLogs((prev) => prev.filter((l) => l.id !== id));
    pushToast('已删除该条实验记录');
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

  const handleDeleteExperiment = (id: string) => {
    setExperiments((prev) => prev.filter((e) => e.id !== id));
    pushToast('已移除该实验');
  };

  const handleAddLedgerEntry = (entry: Omit<LedgerEntry, 'id'>) => {
    setLedgerEntries((prev) => [{ ...entry, id: `tx-${Date.now()}-${Math.random().toString(36).slice(2, 5)}` }, ...prev]);
    pushToast(`已入账：${entry.category} ${entry.type === 'income' ? '+' : '-'}¥${entry.amount.toFixed(2)} 💰`);
  };

  const handleUpdateLedgerEntry = (id: string, patch: Omit<LedgerEntry, 'id'>) => {
    setLedgerEntries((prev) => prev.map((e) => (e.id === id ? { ...patch, id } : e)));
    pushToast('账单记录已修改 ✓');
  };

  const handleDeleteLedgerEntry = (id: string) => {
    setLedgerEntries((prev) => prev.filter((e) => e.id !== id));
  };

  const handleAddTodo = (item: Omit<TodoItem, 'id' | 'done' | 'createdAt'>) => {
    const newId = `td-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    setTodos((prev) => [
      {
        ...item,
        id: newId,
        done: false,
        createdAt: getLocalDateStr(),
      },
      ...prev,
    ]);
    if (item.dueTime) {
      scheduleNativeTodoReminder(newId, item.title, item.dueTime);
    }
    triggerHaptic('success');
    pushToast(item.dueTime ? `已添加待办并定时 ${item.dueTime} 提醒 ⏰` : `已添加待办：${item.title} ✅`);
  };

  const handleSetTodoStatus = (id: string, done: boolean) => {
    setTodos((prev) =>
      prev.map((t) => {
        if (t.id !== id) return t;
        if (t.done !== done) {
          triggerHaptic(done ? 'success' : 'light');
          if (done) {
            cancelNativeReminder(`todo-${id}`);
          } else if (t.dueTime) {
            scheduleNativeTodoReminder(id, t.title, t.dueTime);
          }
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
        triggerHaptic(nextDone ? 'success' : 'light');
        if (nextDone) {
          cancelNativeReminder(`todo-${id}`);
          pushToast(`完成待办「${t.title}」🎉`);
        } else if (t.dueTime) {
          scheduleNativeTodoReminder(id, t.title, t.dueTime);
        }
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

  const handleAddNutritionEntry = (entry: Omit<NutritionEntry, 'id'>) => {
    setNutritionEntries((prev) => [
      { ...entry, id: `nut-${Date.now()}-${Math.random().toString(36).slice(2, 5)}` },
      ...prev,
    ]);
    pushToast(`已记录营养：${entry.foodName}（${entry.calories} kcal）🥗`);
  };

  const handleUpdateNutritionEntry = (id: string, patch: Partial<NutritionEntry>) => {
    setNutritionEntries((prev) => prev.map((e) => (e.id === id ? { ...e, ...patch } : e)));
    pushToast('饮食记录已修改 🥗');
  };

  const handleDeleteNutritionEntry = (id: string) => {
    setNutritionEntries((prev) => prev.filter((e) => e.id !== id));
  };

  const handleUpdateWater = (date: string, cups: number) => {
    setWaterLogs((prev) => [
      { date, cups },
      ...prev.filter((w) => w.date !== date),
    ]);
  };

  const handleCreateChatSession = () => {
    const fresh = makeWelcomeSession(profile.petName);
    setChatSessions((prev) => [fresh, ...prev]);
    setActiveChatId(fresh.id);
    pushToast('已创建新聊天 ✨');
  };

  const handleDeleteChatSession = (id: string) => {
    setChatSessions((prev) => {
      const remaining = prev.filter((s) => s.id !== id);
      if (remaining.length === 0) {
        const fresh = makeWelcomeSession(profile.petName);
        setActiveChatId(fresh.id);
        return [fresh];
      }
      if (activeChatId === id) {
        setActiveChatId(remaining[0].id);
      }
      return remaining;
    });
  };

  const currentChatSession =
    chatSessions.find((s) => s.id === activeChatId) || chatSessions[0];

  const handleStopSending = () => {
    chatAbortRef.current?.abort();
    chatAbortRef.current = null;
    triggerHaptic('light');
  };

  const handleSendMessage = async (text: string, images?: string[]) => {
    const now = new Date();
    const timeStr = getLocalTimeStr(now);
    const targetSession = currentChatSession || makeWelcomeSession(profile.petName);
    const targetSessionId = targetSession.id;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: text,
      images: images && images.length > 0 ? images : undefined,
      timestamp: timeStr,
    };

    const nextHistory = [...targetSession.messages, userMsg];
    const autoTitle =
      targetSession.title === '新聊天' || targetSession.title === '默认聊天'
        ? (text.trim() || '图片识图聊天').slice(0, 14)
        : targetSession.title;

    setChatSessions((prev) =>
      prev.map((s) =>
        s.id === targetSessionId
          ? { ...s, title: autoTitle, updatedAt: timeStr, messages: nextHistory }
          : s
      )
    );
    chatAbortRef.current?.abort();
    const controller = new AbortController();
    chatAbortRef.current = controller;
    streamingReplyRef.current = '';
    setStreamingReply('');
    setIsSending(true);

    try {
      const data = await sendChatSmart({
        messages: nextHistory.map((m) => ({ role: m.role, content: m.content, images: m.images })),
        aiConfig,
        memories,
        petName: profile.petName,
        userName: profile.name,
        webSearchEnabled,
        signal: controller.signal,
        onPartialText: (soFar) => {
          streamingReplyRef.current = soFar;
          setStreamingReply(soFar);
        },
      });

      if ((data as { aborted?: boolean }).aborted) {
        const partial = streamingReplyRef.current.trim();
        if (partial) {
          setChatSessions((prev) =>
            prev.map((s) =>
              s.id === targetSessionId
                ? {
                    ...s,
                    updatedAt: timeStr,
                    messages: [
                      ...s.messages,
                      { id: `a-${Date.now()}`, role: 'assistant', content: `${partial}（已停止生成）`, timestamp: timeStr },
                    ],
                  }
                : s
            )
          );
        }
        return;
      }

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
              createdAt: getLocalDateStr(),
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

      const fullDate = getLocalDateStr(now);

      const extractedLedger: Array<{
        type: 'expense' | 'income';
        amount: number;
        category: LedgerCategory;
        note: string;
      }> = Array.isArray(data.ledgerEntries) ? data.ledgerEntries : [];

      if (extractedLedger.length > 0) {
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
        const nowStamp = Date.now();
        const createdTodos: TodoItem[] = extractedTodos.map((t, idx) => ({
          id: `td-${nowStamp}-${idx}`,
          title: t.title,
          done: false,
          priority: t.priority || '中',
          tag: t.tag || '日常',
          dueTime: t.dueTime,
          createdAt: fullDate,
        }));
        createdTodos.forEach((td) => {
          if (td.dueTime) scheduleNativeTodoReminder(td.id, td.title, td.dueTime);
        });
        setTodos((prev) => [...createdTodos, ...prev]);
      }

      const extractedNutrition: Array<{
        mealType: MealType;
        foodName: string;
        detectedItems?: string[];
        nutrients?: string[];
        calories: number;
        protein: number;
        carbs: number;
        fat: number;
        fiber?: number;
        aiTip?: string;
      }> = Array.isArray(data.nutritionEntries) ? data.nutritionEntries : [];

      if (extractedNutrition.length > 0) {
        setNutritionEntries((prev) => [
          ...extractedNutrition.map((n, idx) => ({
            id: `nut-${Date.now()}-${idx}`,
            date: fullDate,
            time: timeStr,
            mealType: n.mealType || '加餐',
            foodName: n.foodName,
            detectedItems: n.detectedItems,
            nutrients: n.nutrients,
            calories: n.calories || 0,
            protein: n.protein || 0,
            carbs: n.carbs || 0,
            fat: n.fat || 0,
            fiber: n.fiber || 0,
            photoUrl: images?.[0],
            aiTip: n.aiTip,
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
        addedTodos: extractedTodos.length > 0 ? extractedTodos.map((t) => t.title) : undefined,
        addedLedger:
          extractedLedger.length > 0
            ? extractedLedger.map((l) => `${l.category} ¥${Number(l.amount).toFixed(2)}`)
            : undefined,
        addedNutrition:
          extractedNutrition.length > 0
            ? extractedNutrition.map((n) => `${n.foodName}(${n.calories}kcal)`)
            : undefined,
        webSources:
          Array.isArray(data.webSources) && data.webSources.length > 0 ? data.webSources : undefined,
      };
      setChatSessions((prev) =>
        prev.map((s) =>
          s.id === targetSessionId
            ? { ...s, updatedAt: timeStr, messages: [...s.messages, assistantMsg] }
            : s
        )
      );

      if (extractedTodos.length > 0) {
        pushToast(`已加入待办：${extractedTodos[0].title} ✅`);
      } else if (extractedNutrition.length > 0) {
        pushToast(`已记录营养：${extractedNutrition[0].foodName} 🥗`);
      } else if (extractedLedger.length > 0) {
        const first = extractedLedger[0];
        pushToast(`已记账：${first.category} ¥${Number(first.amount).toFixed(2)} 💰`);
      } else if (extractedList.length > 0) {
        pushToast(`猫咪悄悄记住了 ${extractedList.length} 条新记忆 💕`);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : '连接出错了';
      setChatSessions((prev) =>
        prev.map((s) =>
          s.id === targetSessionId
            ? {
                ...s,
                updatedAt: timeStr,
                messages: [
                  ...s.messages,
                  {
                    id: `err-${Date.now()}`,
                    role: 'assistant',
                    content: `喵呜...接口连接遇到了一点小问题（${msg}），稍后再试一次哦~`,
                    timestamp: timeStr,
                  },
                ],
              }
            : s
        )
      );
    } finally {
      chatAbortRef.current = null;
      streamingReplyRef.current = '';
      setStreamingReply('');
      setIsSending(false);
    }
  };

  // Build live personal App context snapshot so Voice & Video Call truly knows your real data!
  const buildPersonalCallContext = () => {
    const todayDate = getLocalDateStr();
    const curMonth = getLocalMonthStr();
    const latestSleep = sleepRecords[0];
    const todaySteps = stepsRecords.find((s) => s.date === todayDate)?.steps ?? stepsRecords[0]?.steps ?? 0;
    const todayMeals = nutritionEntries.filter((n) => n.date === todayDate);
    const todayKcal = todayMeals.reduce((s, n) => s + n.calories, 0);
    const todayProtein = todayMeals.reduce((s, n) => s + n.protein, 0);
    const todayWater = waterLogs.find((w) => w.date === todayDate)?.cups ?? 0;
    const monthExp = ledgerEntries
      .filter((e) => e.type === 'expense' && e.date.startsWith(curMonth))
      .reduce((s, e) => s + e.amount, 0);
    const budget = Number(profile.monthlyBudget) || 6000;
    const remainBudget = Math.max(0, budget - monthExp);
    const openTodos = todos.filter((t) => !t.done).slice(0, 6);

    return [
      latestSleep
        ? `最近睡眠(${latestSleep.date})：评分 ${latestSleep.score}分，实际睡 ${Math.floor(latestSleep.asleepMinutes / 60)}小时${latestSleep.asleepMinutes % 60}分，深睡 ${latestSleep.deepMinutes}分钟，REM ${latestSleep.remMinutes}分钟。`
        : '最近睡眠：暂未同步苹果健康记录。',
      `今日步数：${todaySteps}步。`,
      `今日营养：已记 ${todayMeals.length}餐，热量 ${todayKcal}/${nutritionGoals.calories}千卡，蛋白质 ${todayProtein}克，饮水 ${todayWater}/${nutritionGoals.waterCups}杯。`,
      `本月账本：已支出 ¥${monthExp.toFixed(0)}，本月预算 ¥${budget}，剩余预算 ¥${remainBudget.toFixed(0)}。`,
      openTodos.length > 0
        ? `未完成待办(${openTodos.length}项)：${openTodos.map((t) => (t.dueTime ? `${t.dueTime} ${t.title}` : t.title)).join('；')}。`
        : '未完成待办：暂无。',
    ].join('\n');
  };

  const handleCallActions = (actions: CallExecutedActions) => {
    const now = new Date();
    const fullDate = getLocalDateStr(now);
    const timeStr = getLocalTimeStr(now);

    if (actions.todos && actions.todos.length > 0) {
      const nowStamp = Date.now();
      const createdCallTodos: TodoItem[] = actions.todos.map((t, idx) => ({
        id: `td-call-${nowStamp}-${idx}`,
        title: t.title,
        done: false,
        priority: t.priority || '中',
        tag: t.tag || '日常',
        dueTime: t.dueTime,
        createdAt: fullDate,
      }));
      createdCallTodos.forEach((td) => {
        if (td.dueTime) scheduleNativeTodoReminder(td.id, td.title, td.dueTime);
      });
      setTodos((prev) => [...createdCallTodos, ...prev]);
      pushToast(`通话已加入待办：${actions.todos[0].title} ✅`);
    }

    if (actions.ledger && actions.ledger.length > 0) {
      setLedgerEntries((prev) => [
        ...actions.ledger!.map((item, idx) => ({
          id: `tx-call-${Date.now()}-${idx}`,
          type: item.type,
          amount: Number(item.amount) || 0,
          category: item.category || '其他',
          note: item.note || '通话记账',
          date: fullDate,
          time: timeStr,
        })),
        ...prev,
      ]);
      pushToast(`通话已记账：¥${actions.ledger[0].amount} 💰`);
    }

    if (actions.nutrition && actions.nutrition.length > 0) {
      setNutritionEntries((prev) => [
        ...actions.nutrition!.map((n, idx) => ({
          id: `nut-call-${Date.now()}-${idx}`,
          date: fullDate,
          time: timeStr,
          mealType: n.mealType || '加餐',
          foodName: n.foodName,
          detectedItems: n.detectedItems,
          nutrients: n.nutrients,
          calories: n.calories || 0,
          protein: n.protein || 0,
          carbs: n.carbs || 0,
          fat: n.fat || 0,
          fiber: n.fiber || 0,
          photoUrl: n.photoUrl,
          aiTip: n.aiTip,
        })),
        ...prev,
      ]);
      pushToast(`通话已记营养：${actions.nutrition[0].foodName} 🥗`);
    }

    if (actions.memories && actions.memories.length > 0) {
      setMemories((prev) => {
        const existing = new Set(prev.map((m) => m.content));
        const fresh = actions.memories!
          .filter((m) => m.content && !existing.has(m.content))
          .map((m, idx) => ({
            id: `m-call-${Date.now()}-${idx}`,
            category: m.category,
            content: m.content,
            createdAt: fullDate,
          }));
        return [...fresh, ...prev];
      });
    }
  };

  const handleSaveCallTranscript = (turns: CallTurnLog[], wasVideo: boolean) => {
    if (turns.length === 0) return;
    const now = new Date();
    const timeStr = getLocalTimeStr(now);
    const newSession: ChatSession = {
      id: `call-${Date.now()}`,
      title: `${wasVideo ? '📹 视频通话' : '📞 语音通话'} · ${timeStr}`,
      createdAt: getLocalDateStr(now),
      updatedAt: timeStr,
      messages: turns.map((t, idx) => ({
        id: `cm-${Date.now()}-${idx}`,
        role: t.role,
        content: t.content,
        images: t.image ? [t.image] : undefined,
        timestamp: t.timestamp,
      })),
    };
    setChatSessions((prev) => [newSession, ...prev]);
    setActiveChatId(newSession.id);
    pushToast('通话记录已自动保存到 AI 聊天历史 ✨');
  };

  const handleUpdateTodo = (
    id: string,
    patch: Partial<Pick<TodoItem, 'title' | 'tag' | 'priority' | 'dueTime'>>
  ) => {
    setTodos((prev) =>
      prev.map((t) => {
        if (t.id !== id) return t;
        const next = { ...t, ...patch };
        cancelNativeReminder(`todo-${id}`);
        if (!next.done && next.dueTime) {
          scheduleNativeTodoReminder(id, next.title, next.dueTime);
        }
        return next;
      })
    );
    pushToast('待办事项已更新 ✅');
  };

  const handleExportFullBackup = () => ({
    version: 2,
    exportedAt: new Date().toISOString(),
    profile,
    memories,
    logs,
    experiments,
    todos,
    ledgerEntries,
    nutritionEntries,
    waterLogs,
    nutritionGoals,
    sleepRecords,
    stepsRecords,
    workoutRecords,
  });

  const handleRestoreFullBackup = (data: Record<string, unknown>): boolean => {
    let restoredAny = false;
    if (data.profile && typeof data.profile === 'object' && !Array.isArray(data.profile)) {
      setProfile((prev) => ({ ...prev, ...(data.profile as Partial<UserProfile>) }));
      restoredAny = true;
    }
    if (Array.isArray(data.memories)) {
      setMemories(data.memories as MemoryItem[]);
      restoredAny = true;
    }
    if (Array.isArray(data.logs)) {
      setLogs(data.logs as DailyLog[]);
      restoredAny = true;
    }
    if (Array.isArray(data.experiments)) {
      setExperiments(data.experiments as LabExperiment[]);
      restoredAny = true;
    }
    if (Array.isArray(data.todos)) {
      setTodos(data.todos as TodoItem[]);
      restoredAny = true;
    }
    if (Array.isArray(data.ledgerEntries)) {
      setLedgerEntries(data.ledgerEntries as LedgerEntry[]);
      restoredAny = true;
    }
    if (Array.isArray(data.nutritionEntries)) {
      setNutritionEntries(data.nutritionEntries as NutritionEntry[]);
      restoredAny = true;
    }
    if (Array.isArray(data.waterLogs)) {
      setWaterLogs(data.waterLogs as DailyWaterLog[]);
      restoredAny = true;
    }
    if (data.nutritionGoals && typeof data.nutritionGoals === 'object' && !Array.isArray(data.nutritionGoals)) {
      setNutritionGoals((prev) => ({ ...prev, ...(data.nutritionGoals as Partial<NutritionGoals>) }));
      restoredAny = true;
    }
    if (Array.isArray(data.sleepRecords)) {
      setSleepRecords(data.sleepRecords as SleepRecord[]);
      restoredAny = true;
    }
    if (Array.isArray(data.stepsRecords)) {
      setStepsRecords(data.stepsRecords as DailyStepsRecord[]);
      restoredAny = true;
    }
    if (Array.isArray(data.workoutRecords)) {
      setWorkoutRecords(data.workoutRecords as WorkoutRecord[]);
      restoredAny = true;
    }
    if (restoredAny) {
      pushToast('全量数据备份恢复成功 ✨');
    }
    return restoredAny;
  };

  return (
    <div className={`min-h-dvh bg-gradient-to-b ${THEME_BG[profile.theme]} flex justify-center`}>
      <ClickEffectsLayer enabled={clickFxEnabled} />
      <div className="w-full max-w-md min-h-dvh relative flex flex-col px-4 pt-safe">
        {/* Toast (safe-area aware & above Voice/Video call overlay!) */}
        {toast && (
          <div
            style={{ top: 'calc(env(safe-area-inset-top, 0px) + 12px)' }}
            className="fixed left-1/2 -translate-x-1/2 z-[95] bg-[#3A2E33]/92 backdrop-blur-md text-white text-xs px-4 py-2 rounded-full shadow-lg whitespace-nowrap animate-pop-in"
          >
            {toast}
          </div>
        )}

        {/* Active Screen */}
        <main className="flex-1">
          {/* Offline Network Indicator (inside main so hidden automatically under native video camera) */}
          {!isOnline && (
            <div className="mt-1 mb-2 rounded-2xl bg-amber-50 border border-amber-200 px-3 py-1.5 text-[11px] font-medium text-amber-800 text-center">
              📶 当前处于离线状态 · 本地记录仍可正常保存，联网后恢复 AI 对话
            </div>
          )}
          {activeTab === 'home' && (
            <HomeView
              profile={profile}
              aiConfig={aiConfig}
              memories={memories}
              ledgerEntries={ledgerEntries}
              todos={todos}
              sleepRecords={sleepRecords}
              stepsRecords={stepsRecords}
              nutritionEntries={nutritionEntries}
              todayWaterCups={waterLogs.find((w) => w.date === getLocalDateStr())?.cups ?? 0}
              waterGoalCups={nutritionGoals.waterCups}
              onQuickAddWater={() => {
                const today = getLocalDateStr();
                const cur = waterLogs.find((w) => w.date === today)?.cups ?? 0;
                handleUpdateWater(today, cur + 1);
                pushToast(`喝水打卡 ${cur + 1}/${nutritionGoals.waterCups} 杯 💧`);
              }}
              onSendMessage={handleSendMessage}
              onFeedRice={() => {
                triggerHaptic('success');
                setProfile((p) => ({ ...p, riceBowls: p.riceBowls + 1 }));
                pushToast('投喂成功！白饭 +1 碗 🍚');
              }}
              onOpenQuickChat={() => setShowQuickChat(true)}
              onOpenVoiceCall={() => setCallMode('voice')}
              onOpenVideoCall={() => setCallMode('video')}
              onOpenReport={() => setShowReport(true)}
              onOpenLedger={() => setShowLedger(true)}
              onOpenDance={() => setShowDance(true)}
              onOpenTodos={() => setShowTodos(true)}
              onOpenSleep={() => setShowSleep(true)}
              onOpenCare={() => setShowCare(true)}
              onOpenNutrition={() => setShowNutrition(true)}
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
              onDeleteLog={handleDeleteLog}
              onAddExperiment={handleAddExperiment}
              onDeleteExperiment={handleDeleteExperiment}
              onOpenReport={() => setShowReport(true)}
              onOpenSleep={() => setShowSleep(true)}
            />
          )}

          {activeTab === 'memory' && (
            <MemoryView
              memories={memories}
              onAddMemory={handleAddMemory}
              onUpdateMemory={handleUpdateMemory}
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
              onOpenNutrition={() => setShowNutrition(true)}
              onOpenQuickChat={() => setShowQuickChat(true)}
              onJumpLab={() => setActiveTab('lab')}
              onExportFullBackup={handleExportFullBackup}
              onRestoreFullBackup={handleRestoreFullBackup}
              clickFxEnabled={clickFxEnabled}
              onToggleClickFx={() => {
                setClickFxEnabled((v) => {
                  const next = !v;
                  pushToast(next ? '点击动画特效已开启 ✨' : '点击动画特效已关闭');
                  return next;
                });
              }}
            />
          )}
        </main>

        {/* Bottom 5-Item Navigation Bar with Center Mascot Button */}
        <nav className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-md z-30 bg-white/92 backdrop-blur-md border-t border-pink-100/80 px-3 pt-1.5 pb-safe rounded-t-3xl shadow-[0_-4px_24px_rgba(244,152,170,0.12)]">
          <div className="grid grid-cols-5 items-end">
            <button
              onClick={() => setActiveTab('home')}
              className={`flex flex-col items-center py-1 gap-0.5 text-[10px] font-medium ${
                activeTab === 'home' ? 'text-[#F45D7D] animate-tab-bounce' : 'text-[#9A8990]'
              }`}
            >
              <Home className="w-5 h-5" />
              <span>首页</span>
            </button>

            <button
              onClick={() => setActiveTab('lab')}
              className={`flex flex-col items-center py-1 gap-0.5 text-[10px] font-medium ${
                activeTab === 'lab' ? 'text-[#F45D7D] animate-tab-bounce' : 'text-[#9A8990]'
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
                title="快速呼叫贝和团"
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
                activeTab === 'memory' ? 'text-[#F45D7D] animate-tab-bounce' : 'text-[#9A8990]'
              }`}
            >
              <Heart className={`w-5 h-5 ${activeTab === 'memory' ? 'fill-[#FFEAF0]' : ''}`} />
              <span>记忆</span>
            </button>

            <button
              onClick={() => setActiveTab('profile')}
              className={`flex flex-col items-center py-1 gap-0.5 text-[10px] font-medium ${
                activeTab === 'profile' ? 'text-[#F45D7D] animate-tab-bounce' : 'text-[#9A8990]'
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
            nutritionEntries={nutritionEntries}
            waterLogs={waterLogs}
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
            onUpdateEntry={handleUpdateLedgerEntry}
            onDeleteEntry={handleDeleteLedgerEntry}
            onClearAllEntries={() => {
              setLedgerEntries([]);
              pushToast('已清空全部账单记录');
            }}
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
            onUpdateTodo={handleUpdateTodo}
            onSetTodoStatus={handleSetTodoStatus}
            onDeleteTodo={(id) => {
              cancelNativeReminder(`todo-${id}`);
              setTodos((prev) => prev.filter((t) => t.id !== id));
            }}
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
            aiConfig={aiConfig}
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
            onAskAiFromCare={(prompt) => {
              setShowCare(false);
              setShowQuickChat(true);
              handleSendMessage(prompt);
            }}
            onClose={() => setShowCare(false)}
          />
        )}

        {/* Nutrition Screen (AI Food Photo -> Ingredients & Nutrients) */}
        {showNutrition && (
          <NutritionView
            entries={nutritionEntries}
            waterLogs={waterLogs}
            goals={nutritionGoals}
            aiConfig={aiConfig}
            onAddEntry={handleAddNutritionEntry}
            onUpdateEntry={handleUpdateNutritionEntry}
            onDeleteEntry={handleDeleteNutritionEntry}
            onUpdateWater={handleUpdateWater}
            onUpdateGoals={(nextGoals) => {
              setNutritionGoals(nextGoals);
              pushToast('每日营养目标已更新 🥗');
            }}
            onClose={() => setShowNutrition(false)}
          />
        )}

        {/* Center Mascot Full AI Chat (Vision + Live Web Search + Multi-Session + Auto Todos/Nutrition/Ledger) */}
        {showQuickChat && (
          <QuickChatModal
            petName={profile.petName}
            aiConfig={aiConfig}
            isSending={isSending}
            streamingReply={streamingReply}
            onStopSending={handleStopSending}
            webSearchEnabled={webSearchEnabled}
            onToggleWebSearch={() => {
              setWebSearchEnabled((v) => {
                const next = !v;
                pushToast(next ? 'AI 实时联网搜索已开启 🌐' : 'AI 联网搜索已关闭');
                return next;
              });
            }}
            sessions={chatSessions}
            activeSessionId={currentChatSession?.id || activeChatId}
            onSelectSession={(id) => setActiveChatId(id)}
            onCreateSession={handleCreateChatSession}
            onDeleteSession={handleDeleteChatSession}
            onSend={handleSendMessage}
            onOpenTodos={() => setShowTodos(true)}
            onOpenLedger={() => setShowLedger(true)}
            onOpenNutrition={() => setShowNutrition(true)}
            onStartVoiceCall={() => setCallMode('voice')}
            onStartVideoCall={() => setCallMode('video')}
            onClose={() => setShowQuickChat(false)}
          />
        )}

        {/* Full-Screen Doubao-Plus AI Voice & Video Call */}
        {callMode && (
          <VoiceVideoCallView
            initialVideo={callMode === 'video'}
            petName={profile.petName}
            userName={profile.name}
            aiConfig={aiConfig}
            memories={memories}
            personalContext={buildPersonalCallContext()}
            webSearchEnabled={webSearchEnabled}
            onToggleWebSearch={() => {
              setWebSearchEnabled((v) => {
                const next = !v;
                pushToast(next ? '通话联网搜索已开启 🌐' : '通话联网搜索已关闭');
                return next;
              });
            }}
            onExecuteActions={handleCallActions}
            onFinishCall={handleSaveCallTranscript}
            onClose={() => setCallMode(null)}
          />
        )}
      </div>
    </div>
  );
}

export default App;
