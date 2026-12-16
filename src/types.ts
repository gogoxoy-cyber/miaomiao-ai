export type MemoryCategory = 'preference' | 'habit' | 'state' | 'event';

export interface MemoryItem {
  id: string;
  category: MemoryCategory;
  content: string;
  createdAt: string;
}

export interface DailyLog {
  id: string;
  date: string; // MM-DD
  coffeeCups: number;
  coffeeTime?: string;
  sleepLatency: number; // minutes
  sleepQuality: number; // 0-100
  mood: string;
  note?: string;
}

export interface LabExperiment {
  id: string;
  title: string;
  subtitle: string;
  days: number;
  status: '进行中' | '已完成';
  accent: 'pink' | 'purple' | 'mint';
  metricLabel: string;
}

export interface WebSearchSource {
  title: string;
  url: string;
  source?: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  images?: string[];
  timestamp: string;
  extractedCount?: number;
  addedTodos?: string[];
  addedLedger?: string[];
  addedNutrition?: string[];
  webSources?: WebSearchSource[];
}

export interface ChatSession {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  messages: ChatMessage[];
}

export type AiProvider = 'demo' | 'deepseek' | 'qwen' | 'kimi' | 'zhipu' | 'siliconflow' | 'custom';

export interface AiConfig {
  provider: AiProvider;
  apiKey: string;
  baseUrl: string;
  model: string;
}

export type ThemeKey = 'sakura' | 'cream' | 'mint' | 'lavender';

export type LedgerCategory =
  | '餐饮美食'
  | '日用购物'
  | '交通出行'
  | '休闲娱乐'
  | '健康医疗'
  | '工资收入'
  | '其他';

export interface LedgerEntry {
  id: string;
  type: 'expense' | 'income';
  amount: number;
  category: LedgerCategory;
  note: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
}

export interface WorkoutRecord {
  id: string;
  courseTitle: string;
  durationSec: number;
  score: number;
  reps: number;
  calories: number;
  date: string;
}

export type TodoPriority = '高' | '中' | '低';
export type TodoTag = '日常' | '工作' | '练舞' | '省钱';

export interface TodoItem {
  id: string;
  title: string;
  done: boolean;
  priority: TodoPriority;
  tag: TodoTag;
  dueTime?: string;
  createdAt: string;
}

export interface SleepScoreBreakdown {
  durationScore: number;
  deepScore: number;
  remScore: number;
  efficiencyScore: number;
  deepPct: number;
  remPct: number;
  corePct: number;
  efficiencyPct: number;
}

export interface SleepRecord {
  id: string;
  date: string; // YYYY-MM-DD
  bedTime: string; // HH:mm
  wakeTime: string; // HH:mm
  inBedMinutes: number;
  asleepMinutes: number;
  deepMinutes: number;
  coreMinutes?: number;
  remMinutes: number;
  awakeMinutes?: number;
  awakeCount: number;
  hasStageData?: boolean;
  sourceName?: string;
  score: number;
  scoreBreakdown?: SleepScoreBreakdown;
  source: 'apple-health' | 'apple-shortcut' | 'apple-screenshot' | 'manual';
  summary: string;
}

export interface DailyStepsRecord {
  date: string; // YYYY-MM-DD
  steps: number;
  distanceKm: number;
  activeKcal: number;
  source: 'apple-health' | 'manual';
}

export interface UserProfile {
  name: string;
  petName: string;
  memberId: string;
  joinedDays: number;
  riceBowls: number;
  tokensUsed: number;
  dailySleepGoal: number;
  dailyCoffeeLimit: number;
  monthlyBudget: number;
  theme: ThemeKey;
}

export type MealType = '早餐' | '午餐' | '晚餐' | '加餐';

export interface NutritionEntry {
  id: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  mealType: MealType;
  foodName: string;
  detectedItems?: string[]; // AI 识别出的每样食材/食物
  nutrients?: string[]; // 富含的维生素/矿物质/关键营养素标签
  calories: number; // kcal
  protein: number; // g
  carbs: number; // g
  fat: number; // g
  fiber?: number; // g
  note?: string;
  photoUrl?: string;
  aiTip?: string;
}

export interface NutritionGoals {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  waterCups: number;
}

export interface DailyWaterLog {
  date: string; // YYYY-MM-DD
  cups: number; // 1 cup = 250ml
}

export type ActiveTab = 'home' | 'lab' | 'memory' | 'profile';
