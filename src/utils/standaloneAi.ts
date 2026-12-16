import { AiConfig, LedgerCategory, MemoryCategory, MemoryItem, TodoPriority, TodoTag } from '../types';

export function isNativeFileBundle() {
  if (typeof window === 'undefined') return false;
  const w = window as unknown as { webkit?: { messageHandlers?: Record<string, unknown> } };
  return (
    window.location.protocol === 'file:' ||
    Boolean(w.webkit?.messageHandlers?.appleHealth || w.webkit?.messageHandlers?.saveMedia)
  );
}

export function computeSleepScoreClient({
  inBedMinutes = 460,
  asleepMinutes = 420,
  deepMinutes = 85,
  remMinutes = 85,
  awakeCount = 1,
}: {
  inBedMinutes?: number;
  asleepMinutes?: number;
  deepMinutes?: number;
  remMinutes?: number;
  awakeCount?: number;
}) {
  const asleepH = asleepMinutes / 60;
  let durationScore = 50;
  if (asleepH < 7.5) durationScore = Math.max(12, Math.round(50 - (7.5 - asleepH) * 11));
  else if (asleepH > 9) durationScore = Math.max(35, Math.round(50 - (asleepH - 9) * 6));
  const efficiency = inBedMinutes > 0 ? asleepMinutes / inBedMinutes : 0.88;
  const effScore = Math.min(20, Math.max(6, Math.round((efficiency / 0.9) * 20)));
  const stageRatio = asleepMinutes > 0 ? (deepMinutes + remMinutes) / asleepMinutes : 0.35;
  const stageScore = Math.min(20, Math.max(6, Math.round((stageRatio / 0.38) * 20)));
  const contScore = Math.max(2, 10 - awakeCount * 2);
  const score = Math.min(100, Math.max(35, durationScore + effScore + stageScore + contScore));
  const summary =
    score >= 88
      ? `睡眠效率 ${Math.round(efficiency * 100)}%，深睡充沛，今天元气满满！`
      : score >= 75
      ? `整体睡眠还不错（效率 ${Math.round(efficiency * 100)}%），早睡半小时会更好~`
      : `昨晚睡得有点浅或时长偏短，今晚早点放下手机好好休息哦~`;
  return { score, summary };
}

function classifyClientLedger(text: string): { category: LedgerCategory; type: 'expense' | 'income' } {
  if (/咖啡|拿铁|美式|奶茶|外卖|饭|面|吃|喝|沙拉|餐饮/.test(text)) return { category: '餐饮美食', type: 'expense' };
  if (/滴滴|打车|地铁|公交|高铁|车/.test(text)) return { category: '交通出行', type: 'expense' };
  if (/淘宝|京东|拼多多|超市|日用|买/.test(text)) return { category: '日用购物', type: 'expense' };
  if (/电影|游戏|盲盒|宠物|猫|娱乐/.test(text)) return { category: '休闲娱乐', type: 'expense' };
  if (/医院|药|体检/.test(text)) return { category: '健康医疗', type: 'expense' };
  if (/工资|奖金|报销|收款|红包|收入/.test(text)) return { category: '工资收入', type: 'income' };
  return { category: '其他', type: 'expense' };
}

function localClientChat(text: string, memories: MemoryItem[], petName: string) {
  const extractedMemories: Array<{ category: MemoryCategory; content: string }> = [];
  const ledgerEntries: Array<{ type: 'expense' | 'income'; amount: number; category: LedgerCategory; note: string }> = [];
  const todoItems: Array<{ title: string; priority: TodoPriority; tag: TodoTag; dueTime?: string }> = [];
  const labUpdates: { coffeeCups?: number; coffeeTime?: string; sleepLatency?: number } = {};

  if (/提醒我|待办|别忘了|记得去/.test(text)) {
    const title = text.replace(/^(请)?(提醒我|待办[:：]?|别忘了|记得)/, '').trim();
    if (title) {
      let tag: TodoTag = '日常';
      if (/舞|运动|健身/.test(title)) tag = '练舞';
      else if (/工作|会议/.test(title)) tag = '工作';
      else if (/钱|买|账/.test(title)) tag = '省钱';
      const tm = text.match(/(\d{1,2})\s*[:点]\s*(\d{2})?/);
      let dueTime: string | undefined;
      if (tm) {
        let h = Number(tm[1]);
        if (/晚上|下午|傍晚/.test(text) && h < 12) h += 12;
        dueTime = `${String(h).padStart(2, '0')}:${(tm[2] || '00').padStart(2, '0')}`;
      }
      todoItems.push({ title, priority: '中', tag, dueTime });
    }
  }

  const m = text.match(/([+-]?\s*\d+(?:\.\d{1,2})?)\s*(?:元|块|￥|¥)/);
  if (m) {
    const amt = Math.abs(Number(m[1].replace(/\s+/g, '')));
    if (amt > 0) {
      const { category, type } = classifyClientLedger(text);
      ledgerEntries.push({ type, amount: amt, category, note: text.slice(0, 24) });
    }
  }

  if (/喜欢|偏爱|讨厌/.test(text)) extractedMemories.push({ category: 'preference', content: text.trim() });
  else if (/累|困|开心|焦虑|压力/.test(text)) extractedMemories.push({ category: 'state', content: text.trim() });

  if (/咖啡|拿铁|美式/.test(text)) labUpdates.coffeeCups = 1;

  let reply = `收到啦喵！${petName}已经陪你记好啦~`;
  if (todoItems.length > 0) reply = `已加入待办清单✅：「${todoItems[0].title}」`;
  else if (ledgerEntries.length > 0) reply = `已记入账本💰：【${ledgerEntries[0].category}】¥${ledgerEntries[0].amount.toFixed(2)}`;
  else if (memories.length > 0) reply = `喵~ 我一直记着关于你的事呢，随时跟我聊天、记账或练舞哦 ♡`;

  return {
    reply,
    extractedMemories,
    labUpdates,
    ledgerEntries,
    todoItems,
    tokensUsed: Math.max(40, text.length * 3),
  };
}

export async function sendChatSmart(params: {
  messages: Array<{ role: string; content: string }>;
  aiConfig: AiConfig;
  memories: MemoryItem[];
  petName: string;
  userName: string;
}) {
  const lastText = [...params.messages].reverse().find((m) => m.role === 'user')?.content || '';

  if (!isNativeFileBundle()) {
    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: params.messages,
          provider: params.aiConfig.provider,
          apiKey: params.aiConfig.apiKey,
          baseUrl: params.aiConfig.baseUrl,
          model: params.aiConfig.model,
          memories: params.memories,
          petName: params.petName,
          userName: params.userName,
        }),
      });
      if (res.ok) {
        const contentType = res.headers.get('content-type') || '';
        if (contentType.includes('application/json')) {
          return await res.json();
        }
      }
      if (res.status !== 404) {
        const contentType = res.headers.get('content-type') || '';
        if (contentType.includes('application/json')) {
          const data = await res.json();
          throw new Error(data.error || '请求失败');
        }
      }
    } catch (err) {
      // Fall through cleanly when running without local Node backend (e.g., iOS LocalWebServer / static bundle)
      if (err instanceof Error && err.message !== 'Failed to fetch' && !/JSON|Unexpected token/i.test(err.message)) {
        // Still allow fallback to direct API / local client mode
      }
    }
  }

  // Standalone TestFlight iOS App mode (file://)
  if (params.aiConfig.provider !== 'demo' && params.aiConfig.apiKey && params.aiConfig.baseUrl) {
    try {
      const baseUrl = params.aiConfig.baseUrl.replace(/\/+$/, '');
      const memSummary = params.memories.slice(0, 15).map((m) => `- [${m.category}] ${m.content}`).join('\n');
      const res = await fetch(`${baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${params.aiConfig.apiKey}`,
        },
        body: JSON.stringify({
          model: params.aiConfig.model,
          messages: [
            {
              role: 'system',
              content: `你是住在 iPhone 里的可爱 AI 宠物「${params.petName}」，主人是「${params.userName}」。已知记忆：\n${memSummary}`,
            },
            ...params.messages.slice(-10),
          ],
          temperature: 0.75,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        const local = localClientChat(lastText, params.memories, params.petName);
        return {
          ...local,
          reply: data?.choices?.[0]?.message?.content || local.reply,
          tokensUsed: data?.usage?.total_tokens || local.tokensUsed,
        };
      }
    } catch {
      // fallback cleanly to local client mode
    }
  }

  return localClientChat(lastText, params.memories, params.petName);
}
