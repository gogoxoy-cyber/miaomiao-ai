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
    content: '喵~ 我是大肥鱼喵！我已经把你的喜好和日常习惯都记在「记忆中心」啦。不用开 VPN，随时跟我聊天、记录咖啡和睡眠，或者喂我一碗白饭吧 🍚✨',
    timestamp: '00:20',
  },
];

export const INITIAL_LEDGER: LedgerEntry[] = [
  { id: 'tx1', type: 'expense', amount: 58, category: '餐饮美食', note: '沙拉轻食 · 冰拿铁', date: '2026-12-15', time: '12:40' },
  { id: 'tx2', type: 'expense', amount: 126.3, category: '日用购物', note: '超市购物', date: '2026-12-15', time: '10:15' },
  { id: 'tx3', type: 'expense', amount: 6, category: '交通出行', note: '地铁 · 通勤', date: '2026-12-15', time: '08:30' },
  { id: 'tx4', type: 'expense', amount: 68, category: '休闲娱乐', note: '电影票', date: '2026-12-14', time: '20:18' },
  { id: 'tx5', type: 'income', amount: 8600, category: '工资收入', note: '工资到账', date: '2026-12-10', time: '09:00' },
];

export const INITIAL_SLEEP_RECORDS: SleepRecord[] = [
  {
    id: 'sl1',
    date: '2026-12-15',
    bedTime: '23:35',
    wakeTime: '07:20',
    inBedMinutes: 465,
    asleepMinutes: 432,
    deepMinutes: 98,
    remMinutes: 92,
    awakeCount: 1,
    score: 88,
    source: 'apple-shortcut',
    summary: '睡眠效率 93%，深睡充足，今天状态很棒！',
  },
  {
    id: 'sl2',
    date: '2026-12-14',
    bedTime: '00:25',
    wakeTime: '07:30',
    inBedMinutes: 425,
    asleepMinutes: 376,
    deepMinutes: 74,
    remMinutes: 78,
    awakeCount: 2,
    score: 76,
    source: 'apple-screenshot',
    summary: '入睡偏晚，深睡略少，建议今晚 23:30 前躺下~',
  },
  {
    id: 'sl3',
    date: '2026-12-13',
    bedTime: '23:15',
    wakeTime: '07:15',
    inBedMinutes: 480,
    asleepMinutes: 452,
    deepMinutes: 110,
    remMinutes: 98,
    awakeCount: 0,
    score: 94,
    source: 'apple-health',
    summary: '黄金 7.5 小时高质量连续睡眠！',
  },
];

export const INITIAL_STEPS_RECORDS: DailyStepsRecord[] = [
  { date: '2026-12-15', steps: 6840, distanceKm: 4.82, activeKcal: 215, source: 'apple-health' },
  { date: '2026-12-14', steps: 9120, distanceKm: 6.45, activeKcal: 298, source: 'apple-health' },
  { date: '2026-12-13', steps: 7650, distanceKm: 5.38, activeKcal: 244, source: 'apple-health' },
  { date: '2026-12-12', steps: 5420, distanceKm: 3.79, activeKcal: 172, source: 'apple-health' },
  { date: '2026-12-11', steps: 8390, distanceKm: 5.91, activeKcal: 268, source: 'apple-health' },
  { date: '2026-12-10', steps: 6180, distanceKm: 4.35, activeKcal: 196, source: 'apple-health' },
  { date: '2026-12-09', steps: 10240, distanceKm: 7.21, activeKcal: 334, source: 'apple-health' },
];

export const INITIAL_TODOS: TodoItem[] = [
  { id: 'td1', title: '练 15 分钟古典舞山膀与沉肩', done: false, priority: '高', tag: '练舞', dueTime: '20:00', createdAt: '2026-12-15' },
  { id: 'td2', title: '14:00 前喝完今天的冰拿铁', done: true, priority: '中', tag: '日常', dueTime: '14:00', createdAt: '2026-12-15' },
  { id: 'td3', title: '上传本周支付截图核对记账分类', done: false, priority: '中', tag: '省钱', dueTime: '21:30', createdAt: '2026-12-15' },
  { id: 'td4', title: '23:30 准时放下手机准备睡觉', done: false, priority: '高', tag: '日常', dueTime: '23:30', createdAt: '2026-12-15' },
];

export const INITIAL_PROFILE: UserProfile = {
  name: '喵喵少女',
  petName: '大肥鱼喵',
  memberId: '20261020',
  joinedDays: 56,
  riceBowls: 18,
  tokensUsed: 1240,
  dailySleepGoal: 8,
  dailyCoffeeLimit: 2,
  monthlyBudget: 6000,
  theme: 'sakura',
};

export const INITIAL_AI_CONFIG: AiConfig = {
  provider: 'demo',
  apiKey: '',
  baseUrl: 'https://api.deepseek.com/v1',
  model: 'deepseek-chat',
};

export const PROVIDER_OPTIONS = [
  { id: 'demo', label: '本地体验模式（免 Key 直接玩）', baseUrl: '', defaultModel: '' },
  { id: 'deepseek', label: 'DeepSeek 官方（免 VPN 直连）', baseUrl: 'https://api.deepseek.com/v1', defaultModel: 'deepseek-chat' },
  { id: 'qwen', label: '通义千问 · 阿里云百炼（免 VPN）', baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1', defaultModel: 'qwen-plus' },
  { id: 'kimi', label: 'Kimi · 月之暗面（免 VPN）', baseUrl: 'https://api.moonshot.cn/v1', defaultModel: 'moonshot-v1-8k' },
  { id: 'zhipu', label: '智谱 GLM（免 VPN）', baseUrl: 'https://open.bigmodel.cn/api/paas/v4', defaultModel: 'glm-4-flash' },
  { id: 'siliconflow', label: '硅基流动 SiliconFlow（免 VPN）', baseUrl: 'https://api.siliconflow.cn/v1', defaultModel: 'deepseek-ai/DeepSeek-V3' },
  { id: 'custom', label: '自定义 OpenAI 兼容 / 本地 Ollama', baseUrl: 'http://127.0.0.1:11434/v1', defaultModel: 'qwen2.5:7b' },
] as const;
