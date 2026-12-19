import { AiConfig, LedgerCategory, MealType, MemoryCategory, MemoryItem, TodoPriority, TodoTag, WebSearchSource } from '../types';

const WEB_SEARCH_ENDPOINT = 'https://beihetuan.47-86-231-134.sslip.io/api/web-search';

/** Local YYYY-MM-DD (avoids UTC date drift between 00:00 and 08:00 Beijing time!) */
export function getLocalDateStr(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getLocalDateOffsetStr(daysAgo: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return getLocalDateStr(d);
}

export function getLocalMonthStr(d: Date = new Date()): string {
  return getLocalDateStr(d).slice(0, 7);
}

export function getLocalTimeStr(d: Date = new Date()): string {
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function triggerHaptic(style: 'light' | 'medium' | 'success' | 'warning' = 'light'): void {
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (window as any)?.webkit?.messageHandlers?.haptic?.postMessage(style);
  } catch {
    // ignore on web
  }
}

export function scheduleNativeTodoReminder(id: string, title: string, dueTime?: string): void {
  if (!dueTime || !/^\d{1,2}:\d{2}$/.test(dueTime)) return;
  const [hh, mm] = dueTime.split(':').map(Number);
  if (!Number.isFinite(hh) || !Number.isFinite(mm)) return;
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (window as any)?.webkit?.messageHandlers?.notifications?.postMessage({
      action: 'scheduleDaily',
      id: `todo-${id}`,
      title: '贝和团 · 待办时间到啦 🐾',
      body: title,
      hour: hh,
      minute: mm,
      repeats: false,
    });
  } catch {
    // ignore on web
  }
}

export function cancelNativeReminder(id: string): void {
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (window as any)?.webkit?.messageHandlers?.notifications?.postMessage({
      action: 'cancel',
      id,
    });
  } catch {
    // ignore on web
  }
}

export function scheduleNativeWeeklyReportReminder(enabled: boolean): void {
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const bridge = (window as any)?.webkit?.messageHandlers?.notifications;
    if (!bridge) return;
    if (!enabled) {
      bridge.postMessage({ action: 'cancel', id: 'weekly-report-sun' });
      return;
    }
    bridge.postMessage({
      action: 'scheduleWeekly',
      id: 'weekly-report-sun',
      title: '贝和团 · 本周健康分析图已生成 ✨',
      body: '来看看本周睡眠、练舞与营养总结，还可以一键保存到相册哦~',
      weekday: 1, // Sunday
      hour: 20,
      minute: 0,
    });
  } catch {
    // ignore on web
  }
}

export function scheduleNativeDailyReminder(
  id: string,
  title: string,
  body: string,
  hour: number,
  minute: number,
  enabled: boolean
): void {
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const bridge = (window as any)?.webkit?.messageHandlers?.notifications;
    if (!bridge) return;
    if (!enabled) {
      bridge.postMessage({ action: 'cancel', id });
      return;
    }
    bridge.postMessage({
      action: 'scheduleDaily',
      id,
      title,
      body,
      hour,
      minute,
      repeats: true,
    });
  } catch {
    // ignore on web
  }
}

export async function testAiConnection(
  aiConfig: AiConfig
): Promise<{ ok: boolean; latencyMs: number; model: string; message: string }> {
  const apiKey = cleanAsciiToken(aiConfig.apiKey);
  const baseUrl = cleanBaseUrl(aiConfig.baseUrl);
  const model = resolveVisionModel(baseUrl, aiConfig.model);
  if (aiConfig.provider === 'demo' || !baseUrl || (!apiKey && aiConfig.provider !== 'custom')) {
    return { ok: false, latencyMs: 0, model, message: '请先填写有效的 API Key 和接口地址' };
  }
  const t0 = Date.now();
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
      },
      body: JSON.stringify({
        model,
        ...deepSeekFastExtras(baseUrl, model),
        max_tokens: 8,
        messages: [{ role: 'user', content: 'hi' }],
      }),
    });
    clearTimeout(timer);
    const latencyMs = Date.now() - t0;
    if (res.ok) {
      return { ok: true, latencyMs, model, message: `连接成功 · ${model} · 延迟 ${latencyMs}ms` };
    }
    return { ok: false, latencyMs, model, message: `接口返回 HTTP ${res.status}，请检查 Key 或余额` };
  } catch (err) {
    return {
      ok: false,
      latencyMs: Date.now() - t0,
      model,
      message: err instanceof Error ? `连接失败：${err.message}` : '连接超时，请检查网络',
    };
  }
}

function formatLocalDateTime(): string {
  const now = new Date();
  const weekdays = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  return `${y}-${m}-${d} ${hh}:${mm} ${weekdays[now.getDay()]}`;
}

function shouldRunWebSearch(text: string): boolean {
  const t = text.trim();
  if (!t || t.length < 2) return false;
  // Explicit search/live-info keywords always trigger web search
  if (/联网|搜索|搜一下|查一下|帮我查|查下|最新|今天|今日|明天|现在|实时|新闻|热搜|天气|气温|下雨|汇率|金价|股价|价格|多少钱|门票|演唱会|攻略|推荐|排行|对比|哪里|怎么买|几点|上映|比赛|比分|百科|官网|地址|电话|是什么|怎么样|为什么|怎么|吗[？?]?$|[？?]/.test(t)) {
    return true;
  }
  // Skip web search for pure casual greetings or pure local todo/ledger/memory commands
  if (/^(你好|您好|哈喽|嗨|在吗|早安|晚安|谢谢|感谢|哈哈+|抱抱|摸摸|亲亲|拜拜|好的|收到|嗯嗯)[！!。.~～]*$/i.test(t)) {
    return false;
  }
  if (/^(请|帮我)?(加个|加一个|添加|记一笔|提醒我|记住我)/.test(t) && !/查|搜|天气|新闻|价格|最新/.test(t)) {
    return false;
  }
  // General informational queries >= 5 chars also benefit from web search when toggle is ON
  return t.length >= 5;
}

interface LiveWebSearchResponse {
  ok?: boolean;
  nowBeijing?: string;
  weather?: {
    city?: string;
    region?: string;
    currentC?: number;
    feelsLikeC?: number;
    humidityPct?: number;
    windKmh?: number;
    condition?: string;
    forecast?: Array<{ date: string; cond: string; minC: number; maxC: number; rainPct: number }>;
  } | null;
  fx?: {
    updated?: string;
    toCNY?: Record<string, number | null>;
  } | null;
  results?: Array<{ title?: string; snippet?: string; url?: string; source?: string; date?: string }>;
}

async function fetchLiveWebSearch(query: string): Promise<{ contextText: string; sources: WebSearchSource[] } | null> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6500);
    const url = `${WEB_SEARCH_ENDPOINT}?q=${encodeURIComponent(query.slice(0, 100))}`;
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) return null;
    const data = (await res.json()) as LiveWebSearchResponse;
    if (!data?.ok) return null;

    const lines: string[] = [];
    if (data.nowBeijing) {
      lines.push(`当前北京时间：${data.nowBeijing}`);
    }
    if (data.weather) {
      const w = data.weather;
      const fc = (w.forecast || [])
        .map((d) => `${d.date} ${d.cond} ${d.minC}~${d.maxC}°C(降水${d.rainPct}%)`)
        .join('；');
      lines.push(
        `【实时天气】${w.city || ''}（${w.region || ''}）：当前 ${w.condition || ''} ${w.currentC}°C（体感 ${w.feelsLikeC}°C），湿度 ${w.humidityPct}%，风速 ${w.windKmh}km/h。未来3天：${fc}`
      );
    }
    if (data.fx?.toCNY) {
      const fxPairs = Object.entries(data.fx.toCNY)
        .filter(([, v]) => typeof v === 'number')
        .map(([k, v]) => `${k}=${v}元`)
        .join('，');
      lines.push(`【实时汇率（兑人民币，更新 ${data.fx.updated || '今日'}）】${fxPairs}`);
    }

    const sources: WebSearchSource[] = [];
    const results = Array.isArray(data.results) ? data.results.slice(0, 6) : [];
    if (results.length > 0) {
      lines.push('【实时联网搜索结果】');
      results.forEach((r, idx) => {
        const title = String(r.title || '').trim();
        const snippet = String(r.snippet || '').trim();
        const link = String(r.url || '').trim();
        if (title) {
          lines.push(`${idx + 1}. ${title}${r.date ? ` (${r.date})` : ''}\n   摘要：${snippet}`);
          if (link) {
            sources.push({ title, url: link, source: r.source });
          }
        }
      });
    }

    if (lines.length === 0) return null;
    return { contextText: lines.join('\n'), sources: sources.slice(0, 5) };
  } catch {
    return null;
  }
}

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
  deepMinutes = 0,
  coreMinutes,
  remMinutes = 0,
  awakeMinutes = 0,
  awakeCount = 0,
  hasStageData,
}: {
  inBedMinutes?: number;
  asleepMinutes?: number;
  deepMinutes?: number;
  coreMinutes?: number;
  remMinutes?: number;
  awakeMinutes?: number;
  awakeCount?: number;
  hasStageData?: boolean;
}) {
  const safeAsleep = Math.max(1, asleepMinutes);
  const safeInBed = Math.max(safeAsleep, inBedMinutes);
  const stagesPresent = hasStageData ?? (deepMinutes > 0 || remMinutes > 0 || (coreMinutes ?? 0) > 0);
  const safeDeep = Math.max(0, Math.min(safeAsleep, deepMinutes));
  const safeRem = Math.max(0, Math.min(safeAsleep - safeDeep, remMinutes));
  const safeCore =
    typeof coreMinutes === 'number' && coreMinutes >= 0
      ? coreMinutes
      : stagesPresent
      ? Math.max(0, safeAsleep - safeDeep - safeRem)
      : 0;

  // 1. Duration Score (max 40 pts; optimal adult window 7.0h - 9.0h)
  const asleepH = safeAsleep / 60;
  let durationScore = 40;
  if (asleepH < 7.0) {
    durationScore = Math.max(8, Math.round(40 - (7.0 - asleepH) * 9.5));
  } else if (asleepH > 9.0) {
    durationScore = Math.max(26, Math.round(40 - (asleepH - 9.0) * 5));
  }

  // 2. Deep Sleep Score (max 25 pts; optimal 15% - 25% of total sleep)
  const deepPct = Math.round((safeDeep / safeAsleep) * 100);
  const remPct = Math.round((safeRem / safeAsleep) * 100);
  const corePct = stagesPresent ? Math.max(0, 100 - deepPct - remPct) : 0;

  let deepScore = 18;
  let remScore = 11;
  if (stagesPresent) {
    if (deepPct >= 18) deepScore = 25;
    else if (deepPct >= 13) deepScore = Math.round(18 + ((deepPct - 13) / 5) * 7);
    else deepScore = Math.max(5, Math.round((deepPct / 13) * 18));

    // 3. REM Score (max 15 pts; optimal 18% - 25%)
    if (remPct >= 18 && remPct <= 28) remScore = 15;
    else if (remPct < 18) remScore = Math.max(4, Math.round((remPct / 18) * 15));
    else remScore = Math.max(10, Math.round(15 - (remPct - 28) * 0.4));
  } else {
    // When no wearable stage data exists, scale neutral baseline from duration rather than faking deep/REM minutes
    const durRatio = durationScore / 40;
    deepScore = Math.round(20 * durRatio);
    remScore = Math.round(12 * durRatio);
  }

  // 4. Efficiency & Continuity Score (max 20 pts)
  const efficiency = Math.min(1, safeAsleep / safeInBed);
  const efficiencyPct = Math.round(efficiency * 100);
  const effPart = Math.min(14, Math.max(4, Math.round((efficiency / 0.92) * 14)));
  const awakePenalty = Math.min(6, awakeCount * 1.5 + Math.floor(Math.max(0, awakeMinutes) / 15));
  const continuityPart = Math.max(0, Math.round(6 - awakePenalty));
  const efficiencyScore = effPart + continuityPart;

  const score = Math.min(100, Math.max(25, durationScore + deepScore + remScore + efficiencyScore));

  let summary = '';
  if (!stagesPresent) {
    summary = `实际睡眠 ${(safeAsleep / 60).toFixed(1)} 小时（效率 ${efficiencyPct}%），未检测到手表深睡分期，佩戴 Apple Watch 可记录完整四阶段。`;
  } else if (score >= 88) {
    summary = `睡眠效率 ${efficiencyPct}%，深睡占 ${deepPct}%（${safeDeep}m）、REM 占 ${remPct}%，恢复状态极佳！`;
  } else if (score >= 75) {
    summary = `睡眠效率 ${efficiencyPct}%，深睡 ${safeDeep}m（${deepPct}%），${deepPct < 15 ? '深睡略偏少，建议早点放下手机' : '整体睡眠节奏不错~'}`;
  } else {
    summary = `昨晚实际睡眠 ${(safeAsleep / 60).toFixed(1)}h、深睡 ${safeDeep}m（${deepPct}%），今晚尽量提前 30 分钟休息补觉~`;
  }

  return {
    score,
    summary,
    scoreBreakdown: {
      durationScore,
      deepScore,
      remScore,
      efficiencyScore,
      deepPct,
      remPct,
      corePct,
      efficiencyPct,
    },
  };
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

  if (/提醒我|待办|别忘了|记得去|加个.*待办|加一[个条].*待办|添加到待办|加入待办/.test(text)) {
    const cleaned = text
      .replace(/^(请|帮我|帮忙|麻烦|能不能|可以)?\s*(加一?[个条项]?|添加|记一?[个条]?|放进|加入)?\s*(我的)?\s*(待办事项|待办清单|待办|提醒我|别忘了|记得)\s*[:：，,的]?\s*/g, '')
      .replace(/\s*(加[到入进]?(我的)?待办(事项|清单)?|的?待办(事项|清单)?)$/g, '')
      .trim();
    const title = cleaned || text.trim();
    if (title) {
      let tag: TodoTag = '日常';
      if (/舞|运动|健身|拉伸|跑步/.test(title)) tag = '练舞';
      else if (/工作|会议|汇报|邮件|客户|上班/.test(title)) tag = '工作';
      else if (/钱|买|账|还款|缴费/.test(title)) tag = '省钱';
      let priority: TodoPriority = '中';
      if (/紧急|重要|马上|千万|一定/.test(text)) priority = '高';
      const tm = text.match(/(\d{1,2})\s*[:：点]\s*(\d{1,2})?/);
      let dueTime: string | undefined;
      if (tm) {
        let h = Number(tm[1]);
        if (/晚上|下午|傍晚/.test(text) && h < 12) h += 12;
        dueTime = `${String(h).padStart(2, '0')}:${String(tm[2] || '00').padStart(2, '0')}`;
      }
      todoItems.push({ title, priority, tag, dueTime });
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
    nutritionEntries: [] as Array<{
      mealType: MealType;
      foodName: string;
      calories: number;
      protein: number;
      carbs: number;
      fat: number;
      aiTip?: string;
    }>,
  };
}

function cleanAsciiToken(raw: string): string {
  return String(raw || '')
    .trim()
    .replace(/[^\x21-\x7E]/g, '');
}

function cleanBaseUrl(raw: string): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/\s+/g, '')
    .replace(/\/+$/, '');
  if (!/^https?:\/\/[^/\s]+/i.test(cleaned)) return '';
  return cleaned;
}

/**
 * Use DeepSeek's fastest, lowest-cost non-thinking mode (`thinking: { type: 'disabled' }`)
 * on DeepSeek-V4.1-Flash (`deepseek-flash`), which natively supports both text & image vision.
 */
function deepSeekFastExtras(baseUrl: string, model: string): Record<string, unknown> {
  const isDeepSeek = /deepseek/i.test(baseUrl) || /^deepseek/i.test(model);
  if (!isDeepSeek) return {};
  return { thinking: { type: 'disabled' } };
}

function resolveVisionModel(baseUrl: string, rawModel: string): string {
  const cleaned = cleanAsciiToken(rawModel);
  const isDeepSeek = /deepseek/i.test(baseUrl) || /^deepseek/i.test(cleaned);
  if (isDeepSeek) {
    if (!cleaned || cleaned === 'deepseek-chat' || cleaned === 'deepseek-v4-pro') {
      return 'deepseek-flash';
    }
    return cleaned;
  }
  return cleaned || 'deepseek-flash';
}

export function compressImageFileToDataUrl(
  file: File,
  maxSide = 1024,
  quality = 0.82
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('读取图片失败'));
    reader.onload = () => {
      const rawUrl = String(reader.result || '');
      const img = new Image();
      img.onerror = () => resolve(rawUrl);
      img.onload = () => {
        const w = img.naturalWidth || img.width;
        const h = img.naturalHeight || img.height;
        const scale = Math.min(1, maxSide / Math.max(1, w, h));
        const targetW = Math.max(1, Math.round(w * scale));
        const targetH = Math.max(1, Math.round(h * scale));
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(rawUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, targetW, targetH);
        try {
          resolve(canvas.toDataURL('image/jpeg', quality));
        } catch {
          resolve(rawUrl);
        }
      };
      img.src = rawUrl;
    };
    reader.readAsDataURL(file);
  });
}

function extractJsonObject<T>(raw: string): T | null {
  const text = String(raw || '').trim();
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : text;
  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  if (start === -1 || end <= start) return null;
  try {
    return JSON.parse(candidate.slice(start, end + 1)) as T;
  } catch {
    return null;
  }
}

export async function parseReceiptWithAi(
  imageDataUrl: string,
  aiConfig: AiConfig
): Promise<{
  type: 'expense' | 'income';
  amount: string;
  category: LedgerCategory;
  note: string;
  date: string;
  time: string;
  reason: string;
} | null> {
  const apiKey = cleanAsciiToken(aiConfig.apiKey);
  const baseUrl = cleanBaseUrl(aiConfig.baseUrl);
  if (aiConfig.provider === 'demo' || !apiKey || !baseUrl) return null;

  const today = getLocalDateStr();
  const nowTime = getLocalTimeStr();
  const model = resolveVisionModel(baseUrl, aiConfig.model);

  try {
    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        ...deepSeekFastExtras(baseUrl, model),
        temperature: 0.1,
        max_tokens: 320,
        messages: [
          {
            role: 'user',
            content: [
              {
                type: 'text',
                text: `请识别这张支付/小票/账单截图，只返回 JSON，不要输出其他文字。格式：
{"type":"expense或income","amount":数字,"category":"餐饮美食|交通出行|日用购物|休闲娱乐|健康医疗|工资收入|其他","note":"简短商户或商品名(12字内)","date":"YYYY-MM-DD(找不到填${today})","time":"HH:MM(找不到填${nowTime})","reason":"一句话识别说明"}`,
              },
              {
                type: 'image_url',
                image_url: { url: imageDataUrl },
              },
            ],
          },
        ],
      }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    const content = data?.choices?.[0]?.message?.content || '';
    const parsed = extractJsonObject<{
      type?: string;
      amount?: number | string;
      category?: string;
      note?: string;
      date?: string;
      time?: string;
      reason?: string;
    }>(content);
    if (!parsed) return null;

    const validCats: LedgerCategory[] = [
      '餐饮美食',
      '交通出行',
      '日用购物',
      '休闲娱乐',
      '健康医疗',
      '工资收入',
      '其他',
    ];
    const amt = Number(parsed.amount);
    const cat = validCats.includes(parsed.category as LedgerCategory)
      ? (parsed.category as LedgerCategory)
      : '其他';

    return {
      type: parsed.type === 'income' ? 'income' : 'expense',
      amount: Number.isFinite(amt) && amt > 0 ? amt.toFixed(2) : '',
      category: cat,
      note: String(parsed.note || cat).slice(0, 24),
      date: /^\d{4}-\d{2}-\d{2}$/.test(String(parsed.date || '')) ? String(parsed.date) : today,
      time: /^\d{2}:\d{2}$/.test(String(parsed.time || '')) ? String(parsed.time) : nowTime,
      reason: String(parsed.reason || '已通过 DeepSeek 视觉自动识别账单'),
    };
  } catch {
    return null;
  }
}

export async function parseSleepScreenshotWithAi(
  imageDataUrl: string,
  aiConfig: AiConfig
): Promise<{
  date: string;
  bedTime: string;
  wakeTime: string;
  inBedMinutes: number;
  asleepMinutes: number;
  deepMinutes: number;
  coreMinutes: number;
  remMinutes: number;
  awakeMinutes: number;
  awakeCount: number;
  hasStageData: boolean;
} | null> {
  const apiKey = cleanAsciiToken(aiConfig.apiKey);
  const baseUrl = cleanBaseUrl(aiConfig.baseUrl);
  if (aiConfig.provider === 'demo' || !apiKey || !baseUrl) return null;

  const today = getLocalDateStr();
  const sleepModel = resolveVisionModel(baseUrl, aiConfig.model);
  try {
    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: sleepModel,
        ...deepSeekFastExtras(baseUrl, sleepModel),
        temperature: 0.1,
        max_tokens: 320,
        messages: [
          {
            role: 'user',
            content: [
              {
                type: 'text',
                text: `请识别这张苹果「健康」睡眠截图中的精确数值，只返回 JSON，不要编造未出现的分期数据（截图里没有的填 0，hasStageData 填 false）。格式：
{"date":"YYYY-MM-DD(找不到填${today})","bedTime":"HH:MM","wakeTime":"HH:MM","inBedMinutes":整数,"asleepMinutes":整数,"deepMinutes":整数,"coreMinutes":整数,"remMinutes":整数,"awakeMinutes":整数,"awakeCount":整数,"hasStageData":true或false}`,
              },
              {
                type: 'image_url',
                image_url: { url: imageDataUrl },
              },
            ],
          },
        ],
      }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    const content = data?.choices?.[0]?.message?.content || '';
    const p = extractJsonObject<Record<string, unknown>>(content);
    if (!p) return null;
    const num = (k: string) => {
      const v = Number(p[k]);
      return Number.isFinite(v) && v >= 0 ? Math.round(v) : 0;
    };
    const asleepMinutes = num('asleepMinutes');
    if (asleepMinutes <= 0) return null;
    const deepMinutes = num('deepMinutes');
    const coreMinutes = num('coreMinutes');
    const remMinutes = num('remMinutes');
    const awakeMinutes = num('awakeMinutes');
    const inBedMinutes = Math.max(asleepMinutes, num('inBedMinutes') || asleepMinutes + awakeMinutes);
    return {
      date: /^\d{4}-\d{2}-\d{2}$/.test(String(p.date || '')) ? String(p.date) : today,
      bedTime: /^\d{2}:\d{2}$/.test(String(p.bedTime || '')) ? String(p.bedTime) : '23:30',
      wakeTime: /^\d{2}:\d{2}$/.test(String(p.wakeTime || '')) ? String(p.wakeTime) : '07:20',
      inBedMinutes,
      asleepMinutes,
      deepMinutes,
      coreMinutes,
      remMinutes,
      awakeMinutes,
      awakeCount: num('awakeCount'),
      hasStageData: Boolean(p.hasStageData) || deepMinutes > 0 || coreMinutes > 0 || remMinutes > 0,
    };
  } catch {
    return null;
  }
}

export async function parseMealPhotoWithAi(
  imageDataUrl: string,
  aiConfig: AiConfig
): Promise<{
  foodName: string;
  mealType: MealType;
  detectedItems: string[];
  nutrients: string[];
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
  aiTip: string;
} | null> {
  const apiKey = cleanAsciiToken(aiConfig.apiKey);
  const baseUrl = cleanBaseUrl(aiConfig.baseUrl);
  if (aiConfig.provider === 'demo' || !apiKey || !baseUrl) return null;

  const hour = new Date().getHours();
  const guessMeal: MealType =
    hour < 10 ? '早餐' : hour < 15 ? '午餐' : hour < 21 ? '晚餐' : '加餐';
  const model = resolveVisionModel(baseUrl, aiConfig.model);

  try {
    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        ...deepSeekFastExtras(baseUrl, model),
        temperature: 0.2,
        max_tokens: 500,
        messages: [
          {
            role: 'user',
            content: [
              {
                type: 'text',
                text: `你是专业营养师。请仔细看这张餐食照片，识别图里具体有哪些食物/食材，并分析里面含有的主要营养成分，只返回 JSON，不要多余文字：
{"foodName":"这顿饭的简洁总称(14字内)","mealType":"早餐|午餐|晚餐|加餐(不确定填${guessMeal})","detectedItems":["食物1(估算份量)","食物2(估算份量)"],"nutrients":["优质蛋白","维生素C","膳食纤维","钙/铁/健康脂肪等具体营养亮点，3-6个"],"calories":总热量整数千卡,"protein":蛋白质整数克,"carbs":碳水整数克,"fat":脂肪整数克,"fiber":膳食纤维整数克,"aiTip":"40字内通俗营养点评：说明这餐营养优势与下一餐搭配建议"}`,
              },
              {
                type: 'image_url',
                image_url: { url: imageDataUrl },
              },
            ],
          },
        ],
      }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    const p = extractJsonObject<Record<string, unknown>>(data?.choices?.[0]?.message?.content || '');
    if (!p) return null;
    const num = (k: string) => {
      const v = Number(p[k]);
      return Number.isFinite(v) && v >= 0 ? Math.round(v) : 0;
    };
    const validMeals: MealType[] = ['早餐', '午餐', '晚餐', '加餐'];
    const mealType = validMeals.includes(p.mealType as MealType) ? (p.mealType as MealType) : guessMeal;
    const detectedItems = Array.isArray(p.detectedItems)
      ? p.detectedItems.map((x) => String(x || '').trim()).filter(Boolean).slice(0, 10)
      : [];
    const nutrients = Array.isArray(p.nutrients)
      ? p.nutrients.map((x) => String(x || '').trim()).filter(Boolean).slice(0, 8)
      : [];
    return {
      foodName: String(p.foodName || detectedItems[0] || '拍照餐食').slice(0, 24),
      mealType,
      detectedItems,
      nutrients,
      calories: Math.max(10, num('calories')),
      protein: num('protein'),
      carbs: num('carbs'),
      fat: num('fat'),
      fiber: num('fiber'),
      aiTip: String(p.aiTip || '营养搭配很不错，记得搭配适量蔬菜和饮水哦~').slice(0, 80),
    };
  } catch {
    return null;
  }
}

export async function estimateMealTextWithAi(
  foodDescription: string,
  aiConfig: AiConfig
): Promise<{
  foodName: string;
  mealType: MealType;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
  nutrients: string[];
  aiTip: string;
} | null> {
  const cleanText = foodDescription.trim();
  const apiKey = cleanAsciiToken(aiConfig.apiKey);
  const baseUrl = cleanBaseUrl(aiConfig.baseUrl);
  if (!cleanText || aiConfig.provider === 'demo' || !apiKey || !baseUrl) return null;

  const hour = new Date().getHours();
  const guessMeal: MealType =
    hour < 10 ? '早餐' : hour < 15 ? '午餐' : hour < 21 ? '晚餐' : '加餐';
  const model = cleanAsciiToken(aiConfig.model) || 'deepseek-flash';

  try {
    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        ...deepSeekFastExtras(baseUrl, model),
        temperature: 0.2,
        max_tokens: 320,
        messages: [
          {
            role: 'user',
            content: `你是专业营养师。估算这顿饭「${cleanText}」的营养数值，只返回 JSON：
{"foodName":"简洁餐名(14字内)","mealType":"早餐|午餐|晚餐|加餐(不确定填${guessMeal})","calories":热量整数,"protein":蛋白质整数克,"carbs":碳水整数克,"fat":脂肪整数克,"fiber":膳食纤维整数克,"nutrients":["营养亮点1","营养亮点2"],"aiTip":"30字内营养点评"}`,
          },
        ],
      }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    const p = extractJsonObject<Record<string, unknown>>(data?.choices?.[0]?.message?.content || '');
    if (!p) return null;
    const num = (k: string) => {
      const v = Number(p[k]);
      return Number.isFinite(v) && v >= 0 ? Math.round(v) : 0;
    };
    const validMeals: MealType[] = ['早餐', '午餐', '晚餐', '加餐'];
    return {
      foodName: String(p.foodName || cleanText).slice(0, 24),
      mealType: validMeals.includes(p.mealType as MealType) ? (p.mealType as MealType) : guessMeal,
      calories: Math.max(10, num('calories')),
      protein: num('protein'),
      carbs: num('carbs'),
      fat: num('fat'),
      fiber: num('fiber'),
      nutrients: Array.isArray(p.nutrients)
        ? p.nutrients.map((x) => String(x || '').trim()).filter(Boolean).slice(0, 6)
        : [],
      aiTip: String(p.aiTip || '营养均衡，记得搭配适量饮水哦~').slice(0, 80),
    };
  } catch {
    return null;
  }
}

export async function analyzeWeeklyReportWithAi(
  summaryContext: string,
  aiConfig: AiConfig
): Promise<{ findings: string[]; advice: string } | null> {
  const apiKey = cleanAsciiToken(aiConfig.apiKey);
  const baseUrl = cleanBaseUrl(aiConfig.baseUrl);
  if (aiConfig.provider === 'demo' || !apiKey || !baseUrl) return null;
  const reportModel = cleanAsciiToken(aiConfig.model) || 'deepseek-flash';
  try {
    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: reportModel,
        ...deepSeekFastExtras(baseUrl, reportModel),
        temperature: 0.6,
        max_tokens: 400,
        messages: [
          {
            role: 'system',
            content: '你是温柔体贴的个人健康与生活分析助手「贝和团」。根据用户本周数据输出严格 JSON：{"findings":["发现1","发现2","发现3"],"advice":"一句实用暖心建议"}，不要输出多余文字。',
          },
          { role: 'user', content: summaryContext },
        ],
      }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    const parsed = extractJsonObject<{ findings?: string[]; advice?: string }>(
      data?.choices?.[0]?.message?.content || ''
    );
    if (!parsed || !Array.isArray(parsed.findings) || parsed.findings.length === 0) return null;
    return {
      findings: parsed.findings.slice(0, 4).map((x) => String(x)),
      advice: String(parsed.advice || '下周继续保持规律作息与轻运动，加油哦~'),
    };
  } catch {
    return null;
  }
}

interface AiActionPayload {
  todos?: Array<{ title?: string; priority?: string; tag?: string; dueTime?: string }>;
  ledger?: Array<{ type?: string; amount?: number | string; category?: string; note?: string }>;
  nutrition?: Array<{
    mealType?: string;
    foodName?: string;
    detectedItems?: string[];
    nutrients?: string[];
    calories?: number | string;
    protein?: number | string;
    carbs?: number | string;
    fat?: number | string;
    fiber?: number | string;
    aiTip?: string;
  }>;
  memories?: Array<{ category?: string; content?: string }>;
}

function parseAiReplyActions(rawReply: string): { cleanReply: string; actions: AiActionPayload | null } {
  const match = rawReply.match(/\[\[ACTIONS\]\]([\s\S]*?)\[\[\/ACTIONS\]\]/);
  if (!match) {
    return { cleanReply: rawReply.trim(), actions: null };
  }
  const cleanReply = rawReply.replace(/\[\[ACTIONS\]\][\s\S]*?\[\[\/ACTIONS\]\]/g, '').trim();
  const actions = extractJsonObject<AiActionPayload>(match[1]);
  return { cleanReply, actions };
}

export async function sendChatSmart(params: {
  messages: Array<{ role: string; content: string; images?: string[] }>;
  aiConfig: AiConfig;
  memories: MemoryItem[];
  petName: string;
  userName: string;
  webSearchEnabled?: boolean;
  signal?: AbortSignal;
  onPartialText?: (visibleSoFar: string) => void;
}) {
  const lastUser = [...params.messages].reverse().find((m) => m.role === 'user');
  const lastText = lastUser?.content || '';
  const hasAnyImage = params.messages.some((m) => Array.isArray(m.images) && m.images.length > 0);
  const wantWebSearch = params.webSearchEnabled !== false && shouldRunWebSearch(lastText);

  if (!isNativeFileBundle() && !hasAnyImage && !wantWebSearch && !params.onPartialText) {
    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        signal: params.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: params.messages.map((m) => ({ role: m.role, content: m.content })),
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
    } catch {
      // Fall through cleanly when running without local Node backend
    }
  }

  // Direct OpenAI-compatible API call (DeepSeek-V4.1-Flash vision + live web search + real-time SSE streaming!)
  const apiKey = cleanAsciiToken(params.aiConfig.apiKey);
  const baseUrl = cleanBaseUrl(params.aiConfig.baseUrl);
  const model = resolveVisionModel(baseUrl, params.aiConfig.model);

  let liveSearch: { contextText: string; sources: WebSearchSource[] } | null = null;
  if (wantWebSearch && params.aiConfig.provider !== 'demo' && apiKey && baseUrl) {
    liveSearch = await fetchLiveWebSearch(lastText);
  }

  if (params.aiConfig.provider !== 'demo' && apiKey && baseUrl) {
    try {
      const memSummary = params.memories.slice(0, 12).map((m) => `- [${m.category}] ${m.content}`).join('\n');
      const recent = params.messages.slice(-10);
      const imageIndices = new Set<number>();
      for (let i = recent.length - 1; i >= 0 && imageIndices.size < 2; i--) {
        if (recent[i].images && recent[i].images!.length > 0) {
          imageIndices.add(i);
        }
      }

      const apiMessages = recent.map((m, idx) => {
        if (m.role === 'user' && m.images && m.images.length > 0 && imageIndices.has(idx)) {
          const parts: Array<Record<string, unknown>> = [
            {
              type: 'text',
              text: m.content.trim() || '请看看这张图片，告诉我看到了什么或给点实用建议~',
            },
            ...m.images.slice(0, 4).map((url) => ({
              type: 'image_url',
              image_url: { url },
            })),
          ];
          return { role: 'user', content: parts };
        }
        return {
          role: m.role,
          content:
            m.content ||
            (m.images && m.images.length > 0 ? `[用户发送了 ${m.images.length} 张图片]` : ''),
        };
      });

      const webBlock = liveSearch
        ? `\n\n【重要：你已具备实时联网搜索能力】以下是刚刚实时从互联网检索到的最新资料，请直接结合这些最新事实与数据准确回答用户，严禁回答「我无法联网」或「无法获取实时信息」：\n${liveSearch.contextText}`
        : '';

      const systemPrompt = `你是住在 iPhone 里的温柔聪明 AI 伴侣「${params.petName}」，主人是「${params.userName}」。当前本地时间：${formatLocalDateTime()}。
你具备：
1. 实时联网搜索能力（可查今天最新天气、实时新闻、汇率、价格、攻略与百科）。
2. 直接看懂用户发来的图片（美食、穿搭、小票、日程截图等）并给出实用贴心的回复。
3. 帮用户把事项直接添加到「我的待办事项」、记账到「记账本」、记录饮食到「营养记录」、保存重要偏好到「记忆中心」。

规则：
- 回复温柔简洁自然、重点清晰（普通对话 150 字内，联网检索或看图详解可适当展开分点说明）。
- **当用户明确让你加待办、提醒某事、或把截图里的事项加入待办时**（或让你记账、记饮食营养、记住某件事时），先正常用自然中文回复确认已加好，然后在回复最末尾另起一行附加一段隐藏动作标记（只包含本次需要执行的字段）：
[[ACTIONS]]{"todos":[{"title":"具体事项","priority":"高|中|低","tag":"日常|工作|练舞|省钱","dueTime":"HH:MM或空"}],"ledger":[{"type":"expense|income","amount":数字,"category":"餐饮美食|交通出行|日用购物|休闲娱乐|健康医疗|工资收入|其他","note":"简短备注"}],"nutrition":[{"mealType":"早餐|午餐|晚餐|加餐","foodName":"餐食总称","detectedItems":["食材1","食材2"],"nutrients":["优质蛋白","维生素C等"],"calories":整数,"protein":整数,"carbs":整数,"fat":整数,"fiber":整数,"aiTip":"营养简评"}],"memories":[{"category":"preference|habit|state|event","content":"记忆内容"}]}[[/ACTIONS]]
- 如果只是普通聊天不需要添加任何待办/账单/营养/记忆，就**不要**输出 [[ACTIONS]]。
已知记忆：
${memSummary || '暂无'}${webBlock}`;

      const wantStream = Boolean(params.onPartialText);
      const res = await fetch(`${baseUrl}/chat/completions`, {
        method: 'POST',
        signal: params.signal,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          ...deepSeekFastExtras(baseUrl, model),
          ...(wantStream ? { stream: true } : {}),
          messages: [{ role: 'system', content: systemPrompt }, ...apiMessages],
          temperature: 0.65,
          max_tokens: 900,
        }),
      });
      if (res.ok) {
        let rawReply = '';
        if (wantStream && res.body) {
          const reader = res.body.getReader();
          const decoder = new TextDecoder('utf-8');
          let sseBuffer = '';
          while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            sseBuffer += decoder.decode(value, { stream: true });
            const lines = sseBuffer.split(/\r?\n/);
            sseBuffer = lines.pop() || '';
            for (const line of lines) {
              const trimmed = line.trim();
              if (!trimmed.startsWith('data:')) continue;
              const payload = trimmed.slice(5).trim();
              if (!payload || payload === '[DONE]') continue;
              try {
                const parsed = JSON.parse(payload);
                const delta = parsed?.choices?.[0]?.delta?.content;
                if (typeof delta === 'string' && delta) {
                  rawReply += delta;
                  const actIdx = rawReply.indexOf('[[ACTIONS]]');
                  const partialBracket =
                    actIdx < 0 && rawReply.lastIndexOf('[[') > rawReply.length - 12
                      ? rawReply.lastIndexOf('[[')
                      : -1;
                  const safeEnd = actIdx >= 0 ? actIdx : partialBracket >= 0 ? partialBracket : rawReply.length;
                  const visible = rawReply.slice(0, safeEnd).trim();
                  if (visible) params.onPartialText?.(visible);
                }
              } catch {
                // ignore partial SSE JSON
              }
            }
          }
        } else {
          const data = await res.json();
          rawReply = String(data?.choices?.[0]?.message?.content || '');
        }
        const { cleanReply, actions } = parseAiReplyActions(rawReply);
        const local = localClientChat(lastText, params.memories, params.petName);

        const validPriorities: TodoPriority[] = ['高', '中', '低'];
        const validTags: TodoTag[] = ['日常', '工作', '练舞', '省钱'];
        const validCats: LedgerCategory[] = [
          '餐饮美食',
          '交通出行',
          '日用购物',
          '休闲娱乐',
          '健康医疗',
          '工资收入',
          '其他',
        ];
        const validMeals: MealType[] = ['早餐', '午餐', '晚餐', '加餐'];

        const aiTodos = Array.isArray(actions?.todos)
          ? actions!.todos
              .filter((t) => t && String(t.title || '').trim())
              .map((t) => ({
                title: String(t.title).trim().slice(0, 40),
                priority: validPriorities.includes(t.priority as TodoPriority)
                  ? (t.priority as TodoPriority)
                  : ('中' as TodoPriority),
                tag: validTags.includes(t.tag as TodoTag) ? (t.tag as TodoTag) : ('日常' as TodoTag),
                dueTime:
                  t.dueTime && /^\d{1,2}:\d{2}$/.test(String(t.dueTime).trim())
                    ? String(t.dueTime).trim().padStart(5, '0')
                    : undefined,
              }))
          : [];

        const aiLedger = Array.isArray(actions?.ledger)
          ? actions!.ledger
              .filter((l) => l && Number(l.amount) > 0)
              .map((l) => ({
                type: (l.type === 'income' ? 'income' : 'expense') as 'expense' | 'income',
                amount: Number(Number(l.amount).toFixed(2)),
                category: validCats.includes(l.category as LedgerCategory)
                  ? (l.category as LedgerCategory)
                  : ('其他' as LedgerCategory),
                note: String(l.note || l.category || 'AI记账').slice(0, 24),
              }))
          : [];

        const aiNutrition = Array.isArray(actions?.nutrition)
          ? actions!.nutrition
              .filter((n) => n && String(n.foodName || '').trim())
              .map((n) => ({
                mealType: validMeals.includes(n.mealType as MealType)
                  ? (n.mealType as MealType)
                  : ('加餐' as MealType),
                foodName: String(n.foodName).trim().slice(0, 24),
                detectedItems: Array.isArray(n.detectedItems)
                  ? n.detectedItems.map((x) => String(x || '').trim()).filter(Boolean).slice(0, 8)
                  : undefined,
                nutrients: Array.isArray(n.nutrients)
                  ? n.nutrients.map((x) => String(x || '').trim()).filter(Boolean).slice(0, 6)
                  : undefined,
                calories: Math.max(0, Math.round(Number(n.calories) || 0)),
                protein: Math.max(0, Math.round(Number(n.protein) || 0)),
                carbs: Math.max(0, Math.round(Number(n.carbs) || 0)),
                fat: Math.max(0, Math.round(Number(n.fat) || 0)),
                fiber: Math.max(0, Math.round(Number(n.fiber) || 0)),
                aiTip: n.aiTip ? String(n.aiTip).slice(0, 80) : undefined,
              }))
          : [];

        const aiMemories = Array.isArray(actions?.memories)
          ? actions!.memories
              .filter((m) => m && String(m.content || '').trim())
              .map((m) => ({
                category: (['preference', 'habit', 'state', 'event'].includes(String(m.category))
                  ? m.category
                  : 'state') as MemoryCategory,
                content: String(m.content).trim().slice(0, 80),
              }))
          : [];

        return {
          reply: cleanReply || local.reply,
          todoItems: aiTodos.length > 0 ? aiTodos : local.todoItems,
          ledgerEntries: aiLedger.length > 0 ? aiLedger : local.ledgerEntries,
          nutritionEntries: aiNutrition,
          extractedMemories: aiMemories.length > 0 ? aiMemories : local.extractedMemories,
          labUpdates: local.labUpdates,
          webSources: liveSearch?.sources || [],
        };
      }
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') {
        return {
          reply: '',
          todoItems: [],
          ledgerEntries: [],
          nutritionEntries: [],
          extractedMemories: [],
          labUpdates: {},
          webSources: liveSearch?.sources || [],
          aborted: true,
        };
      }
      // fallback cleanly to local client mode
    }
  }

  if (hasAnyImage && (!apiKey || params.aiConfig.provider === 'demo')) {
    return {
      ...localClientChat(lastText, params.memories, params.petName),
      reply: '已收到图片，请先开启 DeepSeek 接口后即可直接识图回复哦~',
      webSources: [] as WebSearchSource[],
    };
  }

  return {
    ...localClientChat(lastText, params.memories, params.petName),
    webSources: [] as WebSearchSource[],
  };
}

// ============================================================
// Voice & Video Call: 12 Neural Voices + 4 Personas + Streaming SSE
// ============================================================

export const TTS_ENDPOINT = 'https://beihetuan.47-86-231-134.sslip.io/api/tts';

export interface VoicePreset {
  id: string;
  name: string;
  tag: string;
  emoji: string;
  group: '女声' | '男声' | '方言与英语';
  lang: string;
  sampleText: string;
}

export const VOICE_PRESETS: VoicePreset[] = [
  { id: 'zh-CN-XiaoxiaoNeural', name: '晓晓', tag: '温柔治愈女声', emoji: '🌸', group: '女声', lang: 'zh-CN', sampleText: '你好呀，我是晓晓，很高兴陪你聊天，有什么事随时跟我说哦。' },
  { id: 'zh-CN-XiaoyiNeural', name: '晓伊', tag: '甜美元气少女', emoji: '✨', group: '女声', lang: 'zh-CN', sampleText: '哈喽！今天心情怎么样呀，开视频给我看看你在干嘛呗！' },
  { id: 'zh-TW-HsiaoChenNeural', name: '晓臻', tag: '台湾软糯女声', emoji: '🧋', group: '女声', lang: 'zh-TW', sampleText: '嗨你好喔，今天过得还好吗？累的话就跟我说说话放松一下啦。' },
  { id: 'zh-HK-HiuMaanNeural', name: '晓曼', tag: '港风粤语女声', emoji: '🇭🇰', group: '女声', lang: 'zh-HK', sampleText: '哈喽你好呀，今日过得开唔开心呀？有咩想倾随时搵我啦。' },
  { id: 'zh-CN-YunxiNeural', name: '云希', tag: '阳光温暖男声', emoji: '☀️', group: '男声', lang: 'zh-CN', sampleText: '你好，我是云希。别太辛苦啦，有我在，陪你聊聊今天的事吧。' },
  { id: 'zh-CN-YunyangNeural', name: '云扬', tag: '专业播音男声', emoji: '🎙️', group: '男声', lang: 'zh-CN', sampleText: '你好，我是你的专属效率助理云扬，随时为你查资料、管待办。' },
  { id: 'zh-CN-YunjianNeural', name: '云健', tag: '热血磁性大叔', emoji: '🔥', group: '男声', lang: 'zh-CN', sampleText: '嗨，我是云健！今天运动了吗？来，告诉我你的目标，咱们一起搞定。' },
  { id: 'zh-CN-YunxiaNeural', name: '云夏', tag: '可爱软萌童声', emoji: '🐻', group: '男声', lang: 'zh-CN', sampleText: '哇塞！你终于给我打电话啦，快带我看看好玩的东西吧！' },
  { id: 'zh-HK-WanLungNeural', name: '云龙', tag: '港风粤语男声', emoji: '🎬', group: '男声', lang: 'zh-HK', sampleText: '喂你好呀，我系云龙，有咩需要帮手尽管开声啦。' },
  { id: 'zh-CN-liaoning-XiaobeiNeural', name: '晓北', tag: '幽默东北大姐', emoji: '🥟', group: '方言与英语', lang: 'zh-CN', sampleText: '哎呀妈呀，你可算给我来电话了！今天瞅啥呢，快跟姐唠唠！' },
  { id: 'zh-CN-shaanxi-XiaoniNeural', name: '晓妮', tag: '爽朗陕西妹子', emoji: '🍜', group: '方言与英语', lang: 'zh-CN', sampleText: '额滴神呀，今儿天气咋样？吃过饭没，有啥事儿直接说就行！' },
  { id: 'en-US-AvaMultilingualNeural', name: 'Ava', tag: '原生美音私教', emoji: '🇬🇧', group: '方言与英语', lang: 'en-US', sampleText: 'Hey there! I am Ava. We can chat in English or Chinese anytime you like!' },
];

export type CallPersonaId = 'companion' | 'assistant' | 'health' | 'english';

export interface CallPersona {
  id: CallPersonaId;
  label: string;
  emoji: string;
  desc: string;
  speechLocale: string;
  promptStyle: string;
}

export const CALL_PERSONAS: CallPersona[] = [
  {
    id: 'companion',
    label: '温柔伴侣',
    emoji: '💕',
    desc: '暖心陪伴、情绪价值拉满、随手帮你管生活',
    speechLocale: 'zh-CN',
    promptStyle: '你是温柔体贴、嘴甜有趣的贴身伴侣，像真人打电话一样自然口语化地聊天，先共情再给贴心建议，回复简洁口语化（一般 2~4 句，50~90 字，非常适合朗读，绝不使用星号/Markdown列表）。',
  },
  {
    id: 'assistant',
    label: '超级管家',
    emoji: '⚡',
    desc: '高效干练、联网查资料、管待办与账单',
    speechLocale: 'zh-CN',
    promptStyle: '你是高效干练的私人超级管家，直接给结论与行动方案，口语自然流畅、重点突出（60~100 字，不使用 Markdown 符号）。',
  },
  {
    id: 'health',
    label: '营养健康师',
    emoji: '🥗',
    desc: '结合你的睡眠/步数/餐食画面给出专业指导',
    speechLocale: 'zh-CN',
    promptStyle: '你是专业又亲切的营养师与运动睡眠教练，善于结合用户的睡眠、步数和拍到的餐食画面，给出具体易执行的饮食和作息建议（60~100 字，自然口语）。',
  },
  {
    id: 'english',
    label: '英语私教',
    emoji: '🇬🇧',
    desc: '地道口语陪练、温柔纠音、支持中英切换',
    speechLocale: 'en-US',
    promptStyle: 'You are a friendly, natural English speaking coach. Reply mostly in natural conversational English (2-3 short sentences), gently polish any grammar if helpful, and add a brief Chinese hint only when needed. No markdown symbols.',
  },
];

export const SPEECH_RATE_OPTIONS = [
  { label: '慢速 0.85x', edgeRate: '-12%', iosRate: 0.45 },
  { label: '自然 1.0x', edgeRate: '+6%', iosRate: 0.52 },
  { label: '轻快 1.15x', edgeRate: '+18%', iosRate: 0.57 },
  { label: '极速 1.3x', edgeRate: '+30%', iosRate: 0.62 },
] as const;

export function sanitizeTtsClause(text: string): string {
  const clean = String(text || '')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/\[\[ACTIONS\]\][\s\S]*?(\[\[\/ACTIONS\]\]|$)/g, '')
    .replace(/[*#`~>_|\[\]]+/g, '')
    .replace(/[\u{10000}-\u{10FFFF}\u2600-\u27BF\uFE0E\uFE0F]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 320);
  if (!/[\u4e00-\u9fffA-Za-z0-9]/.test(clean)) {
    return '';
  }
  return clean;
}

export function buildTtsUrl(text: string, voiceId: string, edgeRate = '+6%'): string {
  const clean = sanitizeTtsClause(text);
  return `${TTS_ENDPOINT}?voice=${encodeURIComponent(voiceId)}&rate=${encodeURIComponent(edgeRate)}&text=${encodeURIComponent(clean)}`;
}

export async function streamVoiceCallAi(params: {
  messages: Array<{ role: 'user' | 'assistant'; content: string }>;
  aiConfig: AiConfig;
  memories: MemoryItem[];
  petName: string;
  userName: string;
  personaId: CallPersonaId;
  personalContext: string;
  cameraFrameDataUrl?: string | null;
  webSearchEnabled: boolean;
  signal?: AbortSignal;
  onPartialText?: (cleanSoFar: string) => void;
  onSpeakableClause?: (clause: string) => void;
}) {
  const lastUser = [...params.messages].reverse().find((m) => m.role === 'user');
  const lastText = lastUser?.content || '';
  const persona = CALL_PERSONAS.find((p) => p.id === params.personaId) || CALL_PERSONAS[0];

  const apiKey = cleanAsciiToken(params.aiConfig.apiKey);
  const baseUrl = cleanBaseUrl(params.aiConfig.baseUrl);
  const model = resolveVisionModel(baseUrl, params.aiConfig.model);

  const wantWebSearch = params.webSearchEnabled && shouldRunWebSearch(lastText);
  let liveSearch: { contextText: string; sources: WebSearchSource[] } | null = null;
  if (wantWebSearch && params.aiConfig.provider !== 'demo' && apiKey && baseUrl) {
    liveSearch = await fetchLiveWebSearch(lastText);
  }

  if (params.aiConfig.provider === 'demo' || !apiKey || !baseUrl) {
    const local = localClientChat(lastText, params.memories, params.petName);
    params.onPartialText?.(local.reply);
    params.onSpeakableClause?.(local.reply);
    return { ...local, webSources: [] as WebSearchSource[] };
  }

  const memSummary = params.memories.slice(0, 10).map((m) => `- ${m.content}`).join('\n');
  const webBlock = liveSearch
    ? `\n\n【刚刚实时联网搜索到的最新资料，请直接用口语准确告知用户，不要说无法联网】\n${liveSearch.contextText}`
    : '';

  const systemPrompt = `你正在和主人「${params.userName}」进行实时${
    params.cameraFrameDataUrl
      ? '视频电话！系统已经把主人 iPhone 摄像头的实时画面作为图片附在最后一条消息里——你现在确实亲眼看到了主人的实时画面！请直接、自然、具体地描述和回应你看到的画面内容，绝对不要说「我看不到实时画面」「我无法访问摄像头」或「我只能看静态图片」'
      : '语音电话'
  }，你的名字是「${params.petName}」。当前时间：${formatLocalDateTime()}。
角色风格：${persona.promptStyle}
核心约束：
1. 你输出的话会被立刻转成真人语音念出来，所以**绝对不要输出 Markdown 符号（如 **、#、- 列表）、URL 网址或长篇大论**，像真人在电话里自然交流一样说话。
2. 你能直接看到主人的真实个人状态（睡眠、步数、营养、预算、待办），被问到时直接用这些真实数据回答。
3. 当主人让你加待办、记账、或记录饮食营养（含看到餐食画面要求记录）时，先在口语里自然确认已记好，然后在最末尾另起一行附加隐藏动作标签（绝不念出）：
[[ACTIONS]]{"todos":[{"title":"事项","priority":"高|中|低","tag":"日常|工作|练舞|省钱","dueTime":"HH:MM或空"}],"ledger":[{"type":"expense|income","amount":数字,"category":"餐饮美食|交通出行|日用购物|休闲娱乐|健康医疗|工资收入|其他","note":"备注"}],"nutrition":[{"mealType":"早餐|午餐|晚餐|加餐","foodName":"餐食总称","detectedItems":["食材1","食材2"],"nutrients":["优质蛋白","维生素C等"],"calories":整数,"protein":整数,"carbs":整数,"fat":整数,"fiber":整数,"aiTip":"营养简评"}],"memories":[{"category":"preference|habit|state|event","content":"记忆内容"}]}[[/ACTIONS]]
无需执行动作时不要输出 [[ACTIONS]]。

【主人今日真实状态】
${params.personalContext}
【已知记忆】
${memSummary || '暂无'}${webBlock}`;

  const recent = params.messages.slice(-8);
  const apiMessages = recent.map((m, idx) => {
    const isLastUser = idx === recent.length - 1 && m.role === 'user';
    if (isLastUser && params.cameraFrameDataUrl) {
      return {
        role: 'user',
        content: [
          { type: 'text', text: m.content.trim() || '帮我看看我现在镜头里的画面，跟我聊聊吧' },
          { type: 'image_url', image_url: { url: params.cameraFrameDataUrl } },
        ],
      };
    }
    return { role: m.role, content: m.content };
  });

  try {
    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      signal: params.signal,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        ...deepSeekFastExtras(baseUrl, model),
        stream: true,
        temperature: 0.7,
        max_tokens: 480,
        messages: [{ role: 'system', content: systemPrompt }, ...apiMessages],
      }),
    });

    if (!res.ok || !res.body) {
      throw new Error(`HTTP ${res.status}`);
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let sseBuffer = '';
    let fullRaw = '';
    let spokenCursor = 0;
    let firstClauseEmitted = false;
    let enteredActions = false;

    const flushSpeakable = (forceAll: boolean) => {
      const actionStart = fullRaw.indexOf('[[ACTIONS]]');
      const partialBracket = !enteredActions && fullRaw.lastIndexOf('[[') > fullRaw.length - 12
        ? fullRaw.lastIndexOf('[[')
        : -1;
      const safeEnd =
        actionStart >= 0
          ? actionStart
          : partialBracket >= 0 && !forceAll
          ? partialBracket
          : fullRaw.length;
      if (actionStart >= 0) enteredActions = true;

      const visibleText = fullRaw.slice(0, safeEnd).trim();
      if (visibleText) {
        params.onPartialText?.(visibleText);
      }

      if (safeEnd <= spokenCursor) return;
      const pending = fullRaw.slice(spokenCursor, safeEnd);

      if (forceAll) {
        const tail = sanitizeTtsClause(pending);
        spokenCursor = safeEnd;
        if (tail) {
          params.onSpeakableClause?.(tail);
        }
        return;
      }

      // Natural sentence-level chunking: avoids choppy prosody and slashes TTS round-trips
      // (First sentence starts fast on sentence break >= 12 chars or comma >= 22 chars;
      //  subsequent sentences split cleanly on sentence break >= 26 chars or comma >= 48 chars.)
      const sentenceMin = firstClauseEmitted ? 26 : 12;
      const commaMin = firstClauseEmitted ? 48 : 22;

      let cutIdx = -1;
      if (pending.length >= sentenceMin) {
        const mEnd = /[。！？!?\n]/.exec(pending.slice(sentenceMin - 2));
        if (mEnd) {
          cutIdx = sentenceMin - 2 + mEnd.index + 1;
        }
      }
      if (cutIdx < 0 && pending.length >= commaMin) {
        const mComma = /[，,；;]/.exec(pending.slice(commaMin - 2));
        if (mComma) {
          cutIdx = commaMin - 2 + mComma.index + 1;
        }
      }

      if (cutIdx > 0) {
        const rawSlice = pending.slice(0, cutIdx);
        spokenCursor += cutIdx;
        const clause = sanitizeTtsClause(rawSlice);
        if (clause) {
          firstClauseEmitted = true;
          params.onSpeakableClause?.(clause);
        }
      }
    };

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      sseBuffer += decoder.decode(value, { stream: true });
      const lines = sseBuffer.split(/\r?\n/);
      sseBuffer = lines.pop() || '';
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith('data:')) continue;
        const payload = trimmed.slice(5).trim();
        if (!payload || payload === '[DONE]') continue;
        try {
          const parsed = JSON.parse(payload);
          const delta = parsed?.choices?.[0]?.delta?.content;
          if (typeof delta === 'string' && delta) {
            fullRaw += delta;
            flushSpeakable(false);
          }
        } catch {
          // ignore malformed SSE chunk
        }
      }
    }

    flushSpeakable(true);

    const { cleanReply, actions } = parseAiReplyActions(fullRaw);
    const local = localClientChat(lastText, params.memories, params.petName);
    const validPriorities: TodoPriority[] = ['高', '中', '低'];
    const validTags: TodoTag[] = ['日常', '工作', '练舞', '省钱'];
    const validCats: LedgerCategory[] = [
      '餐饮美食',
      '交通出行',
      '日用购物',
      '休闲娱乐',
      '健康医疗',
      '工资收入',
      '其他',
    ];
    const validMeals: MealType[] = ['早餐', '午餐', '晚餐', '加餐'];

    const aiTodos = Array.isArray(actions?.todos)
      ? actions!.todos
          .filter((t) => t && String(t.title || '').trim())
          .map((t) => ({
            title: String(t.title).trim().slice(0, 40),
            priority: validPriorities.includes(t.priority as TodoPriority)
              ? (t.priority as TodoPriority)
              : ('中' as TodoPriority),
            tag: validTags.includes(t.tag as TodoTag) ? (t.tag as TodoTag) : ('日常' as TodoTag),
            dueTime:
              t.dueTime && /^\d{1,2}:\d{2}$/.test(String(t.dueTime).trim())
                ? String(t.dueTime).trim().padStart(5, '0')
                : undefined,
          }))
      : [];

    const aiLedger = Array.isArray(actions?.ledger)
      ? actions!.ledger
          .filter((l) => l && Number(l.amount) > 0)
          .map((l) => ({
            type: (l.type === 'income' ? 'income' : 'expense') as 'expense' | 'income',
            amount: Number(Number(l.amount).toFixed(2)),
            category: validCats.includes(l.category as LedgerCategory)
              ? (l.category as LedgerCategory)
              : ('其他' as LedgerCategory),
            note: String(l.note || l.category || '语音记账').slice(0, 24),
          }))
      : [];

    const aiNutrition = Array.isArray(actions?.nutrition)
      ? actions!.nutrition
          .filter((n) => n && String(n.foodName || '').trim())
          .map((n) => ({
            mealType: validMeals.includes(n.mealType as MealType)
              ? (n.mealType as MealType)
              : ('加餐' as MealType),
            foodName: String(n.foodName).trim().slice(0, 24),
            detectedItems: Array.isArray(n.detectedItems)
              ? n.detectedItems.map((x) => String(x || '').trim()).filter(Boolean).slice(0, 8)
              : undefined,
            nutrients: Array.isArray(n.nutrients)
              ? n.nutrients.map((x) => String(x || '').trim()).filter(Boolean).slice(0, 6)
              : undefined,
            calories: Math.max(0, Math.round(Number(n.calories) || 0)),
            protein: Math.max(0, Math.round(Number(n.protein) || 0)),
            carbs: Math.max(0, Math.round(Number(n.carbs) || 0)),
            fat: Math.max(0, Math.round(Number(n.fat) || 0)),
            fiber: Math.max(0, Math.round(Number(n.fiber) || 0)),
            aiTip: n.aiTip ? String(n.aiTip).slice(0, 80) : undefined,
          }))
      : [];

    const aiMemories = Array.isArray(actions?.memories)
      ? actions!.memories
          .filter((m) => m && String(m.content || '').trim())
          .map((m) => ({
            category: (['preference', 'habit', 'state', 'event'].includes(String(m.category))
              ? m.category
              : 'state') as MemoryCategory,
            content: String(m.content).trim().slice(0, 80),
          }))
      : [];

    return {
      reply: cleanReply || local.reply,
      todoItems: aiTodos.length > 0 ? aiTodos : local.todoItems,
      ledgerEntries: aiLedger.length > 0 ? aiLedger : local.ledgerEntries,
      nutritionEntries: aiNutrition,
      extractedMemories: aiMemories.length > 0 ? aiMemories : local.extractedMemories,
      webSources: liveSearch?.sources || [],
    };
  } catch (err) {
    if ((err as { name?: string })?.name === 'AbortError') {
      return {
        reply: '',
        todoItems: [],
        ledgerEntries: [],
        nutritionEntries: [],
        extractedMemories: [],
        webSources: [] as WebSearchSource[],
      };
    }
    // Non-streaming fallback (PRESERVE live camera frame!)
    const fallbackMessages = params.messages.map((m, idx) =>
      idx === params.messages.length - 1 && m.role === 'user' && params.cameraFrameDataUrl
        ? { ...m, images: [params.cameraFrameDataUrl] }
        : m
    );
    const fallback = await sendChatSmart({
      messages: fallbackMessages,
      aiConfig: params.aiConfig,
      memories: params.memories,
      petName: params.petName,
      userName: params.userName,
      webSearchEnabled: params.webSearchEnabled,
    });
    params.onPartialText?.(fallback.reply);
    params.onSpeakableClause?.(fallback.reply);
    return fallback;
  }
}
