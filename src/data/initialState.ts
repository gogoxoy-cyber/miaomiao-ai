import { AiConfig, ChatMessage, DailyLog, DailyStepsRecord, LabExperiment, LedgerEntry, MemoryItem, SleepRecord, TodoItem, UserProfile } from '../types';

export const INITIAL_MEMORIES: MemoryItem[] = [
  { id: 'm1', category: 'preference', content: '喜欢喝拿铁，不太喜欢太苦的咖啡', createdAt: '2026-11-18' },
  { id: 'm2', category: 'preference', content: '喜欢粉色、奶油色和温柔治愈风格', createdAt: '2026-11-19' },
  { id: 'm3', category: 'habit', content: '通常在 10:00 左右喝一杯咖啡', createdAt: '2026-11-20' },
  { id: 'm4', category: 'habit', content: '下午 15:00 后喝咖啡会影响睡眠', createdAt: '2026-11-22' },
  { id: 'm5', category: 'habit', content: '周末更容易晚睡，喜欢边听歌边发呆', createdAt: '2026-11-25' },
  { id: 'm6', category: 'state', content: '工作日容易在下午感到疲惫', createdAt: '2026-12-01' },
  { id: 'm7', category: 'state', content: '压力大的时候会熬夜，需要猫咪安慰', createdAt: '2026-12-05' },
  { id: 'm8', category: 'state', content: '晚上心情低落时会喜欢聊天放松', createdAt: '2026-12-09' },
  { id: 'm9', category: 'event', content: '我们相遇的日子：2026.10.20', createdAt: '2026-10-20' },
  { id: 'm10', category: 'event', content: '第一次记录咖啡的日子：2026.10.21', createdAt: '2026-10-21' },
  { id: 'm11', category: 'event', content: '连续记录 30 天里程碑：2026.11.20', createdAt: '2026-11-20' },
];

export const INITIAL_EXPERIMENTS: LabExperiment[] = [
  {
    id: 'e1',
    title: '咖啡与睡眠',
    subtitle: '咖啡与睡眠观察',
    days: 28,
    status: '进行中',
    accent: 'pink',
    metricLabel: '入睡时长 & 咖啡杯数',
  },
  {
    id: 'e2',
    title: '熬夜与情绪',
    subtitle: '作息与次日情绪波动',
    days: 12,
    status: '进行中',
    accent: 'purple',
    metricLabel: '睡眠质量 & 心情值',
  },
  {
    id: 'e3',
    title: '午睡与夜间睡眠',
    subtitle: '午休时长对夜眠的影响',
    days: 4,
    status: '进行中',
    accent: 'mint',
    metricLabel: '午睡恢复度',
  },
];

export const INITIAL_LOGS: DailyLog[] = [
  { id: 'l1', date: '12-05', coffeeCups: 2, coffeeTime: '15:30', sleepLatency: 48, sleepQuality: 68, mood: '微累', note: '下午喝了冰美式' },
  { id: 'l2', date: '12-06', coffeeCups: 1, coffeeTime: '10:15', sleepLatency: 26, sleepQuality: 84, mood: '开心', note: '上午一杯拿铁，睡得很香' },
  { id: 'l3', date: '12-07', coffeeCups: 2, coffeeTime: '16:10', sleepLatency: 54, sleepQuality: 64, mood: '困倦', note: '赶工多喝了一杯' },
  { id: 'l4', date: '12-08', coffeeCups: 1, coffeeTime: '11:00', sleepLatency: 28, sleepQuality: 82, mood: '平静', note: '正常作息' },
  { id: 'l5', date: '12-09', coffeeCups: 1, coffeeTime: '10:30', sleepLatency: 30, sleepQuality: 81, mood: '治愈', note: '早睡打卡' },
  { id: 'l6', date: '12-10', coffeeCups: 3, coffeeTime: '17:00', sleepLatency: 62, sleepQuality: 58, mood: '焦虑', note: '下午三点后连喝两杯' },
  { id: 'l7', date: '12-11', coffeeCups: 1, coffeeTime: '09:50', sleepLatency: 24, sleepQuality: 88, mood: '元气', note: '状态很好！' },
  { id: 'l8', date: '12-12', coffeeCups: 2, coffeeTime: '15:10', sleepLatency: 44, sleepQuality: 71, mood: '疲惫', note: '周四下午犯困' },
  { id: 'l9', date: '12-13', coffeeCups: 1, coffeeTime: '10:40', sleepLatency: 29, sleepQuality: 83, mood: '放松', note: '早点休息' },
  { id: 'l10', date: '12-14', coffeeCups: 2, coffeeTime: '14:20', sleepLatency: 34, sleepQuality: 79, mood: '不错', note: '比前几天睡得快' },
];

export const INITIAL_CHAT: ChatMessage[] = [
  {
    id: 'c1',
    role: 'assistant',
    content: '喵~ 我是贝和团！随时跟我聊天、一句话记账、记录待办，或者去真人舞蹈视频馆跟着跳舞吧 ✨',
    timestamp: '刚刚',
  },
];

export const INITIAL_LEDGER: LedgerEntry[] = [];

export const INITIAL_SLEEP_RECORDS: SleepRecord[] = [];

export const INITIAL_STEPS_RECORDS: DailyStepsRecord[] = [];

export const INITIAL_TODOS: TodoItem[] = [];

export const INITIAL_PROFILE: UserProfile = {
  name: '贝和团主人',
  petName: '贝和团',
  memberId: '20261216',
  joinedDays: 1,
  riceBowls: 0,
  tokensUsed: 0,
  dailySleepGoal: 8,
  dailyCoffeeLimit: 2,
  monthlyBudget: 6000,
  theme: 'sakura',
};

export const BUILTIN_DEEPSEEK_KEY = String(import.meta.env.VITE_DEFAULT_AI_KEY || '').trim();

export const INITIAL_AI_CONFIG: AiConfig = BUILTIN_DEEPSEEK_KEY
  ? {
      provider: 'deepseek',
      apiKey: BUILTIN_DEEPSEEK_KEY,
      baseUrl: 'https://api.deepseek.com/v1',
      model: 'deepseek-flash',
    }
  : {
      provider: 'demo',
      apiKey: '',
      baseUrl: 'https://api.deepseek.com/v1',
      model: 'deepseek-flash',
    };

export const PROVIDER_OPTIONS = [
  { id: 'demo', label: '本地体验模式（免 Key 直接玩）', baseUrl: '', defaultModel: '' },
  { id: 'deepseek', label: 'DeepSeek 官方（免 VPN 直连）', baseUrl: 'https://api.deepseek.com/v1', defaultModel: 'deepseek-flash' },
  { id: 'qwen', label: '通义千问 · 阿里云百炼（免 VPN）', baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1', defaultModel: 'qwen-plus' },
  { id: 'kimi', label: 'Kimi · 月之暗面（免 VPN）', baseUrl: 'https://api.moonshot.cn/v1', defaultModel: 'moonshot-v1-8k' },
  { id: 'zhipu', label: '智谱 GLM（免 VPN）', baseUrl: 'https://open.bigmodel.cn/api/paas/v4', defaultModel: 'glm-4-flash' },
  { id: 'siliconflow', label: '硅基流动 SiliconFlow（免 VPN）', baseUrl: 'https://api.siliconflow.cn/v1', defaultModel: 'deepseek-ai/DeepSeek-V3' },
  { id: 'custom', label: '自定义 OpenAI 兼容 / 本地 Ollama', baseUrl: 'http://127.0.0.1:11434/v1', defaultModel: 'qwen2.5:7b' },
] as const;
