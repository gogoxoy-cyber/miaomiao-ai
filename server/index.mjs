import express from 'express';
import cors from 'cors';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';

const execFileAsync = promisify(execFile);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const distDir = path.join(rootDir, 'dist');
const ocrBinPath = path.join(__dirname, 'ocr-bin');
const sleepStorePath = path.join(__dirname, 'sleep-sync.json');

function loadSyncedSleep() {
  try {
    if (fs.existsSync(sleepStorePath)) {
      return JSON.parse(fs.readFileSync(sleepStorePath, 'utf8'));
    }
  } catch {
    // ignore
  }
  return [];
}

function saveSyncedSleep(records) {
  try {
    fs.writeFileSync(sleepStorePath, JSON.stringify(records, null, 2));
  } catch {
    // ignore
  }
}

function computeSleepScore({ inBedMinutes = 460, asleepMinutes = 420, deepMinutes = 85, remMinutes = 85, awakeCount = 1 }) {
  const asleepH = asleepMinutes / 60;
  // Duration score (max 50): peak around 7.5 - 8.5 hours
  let durationScore = 50;
  if (asleepH < 7.5) {
    durationScore = Math.max(12, Math.round(50 - (7.5 - asleepH) * 11));
  } else if (asleepH > 9) {
    durationScore = Math.max(35, Math.round(50 - (asleepH - 9) * 6));
  }

  // Efficiency score (max 20): asleep / inBed >= 90%
  const efficiency = inBedMinutes > 0 ? asleepMinutes / inBedMinutes : 0.88;
  const effScore = Math.min(20, Math.max(6, Math.round((efficiency / 0.9) * 20)));

  // Deep + REM stage score (max 20): >= 35% of asleep
  const stageRatio = asleepMinutes > 0 ? (deepMinutes + remMinutes) / asleepMinutes : 0.35;
  const stageScore = Math.min(20, Math.max(6, Math.round((stageRatio / 0.38) * 20)));

  // Continuity score (max 10): fewer awakenings is better
  const contScore = Math.max(2, 10 - awakeCount * 2);

  const score = Math.min(100, Math.max(35, durationScore + effScore + stageScore + contScore));
  let summary = '';
  if (score >= 88) summary = `睡眠效率 ${Math.round(efficiency * 100)}%，深睡充沛，今天元气满满！`;
  else if (score >= 75) summary = `整体睡眠还不错（效率 ${Math.round(efficiency * 100)}%），早睡半小时会更好~`;
  else summary = `昨晚睡得有点浅或时长偏短，今晚早点放下手机好好休息哦~`;

  return { score, summary, efficiencyPct: Math.round(efficiency * 100) };
}

function parseHoursMinsFromText(text) {
  const hm = text.match(/(\d+)\s*小时\s*(\d+)\s*分/);
  if (hm) return Number(hm[1]) * 60 + Number(hm[2]);
  const hOnly = text.match(/(\d+(?:\.\d+)?)\s*小时/);
  if (hOnly) return Math.round(Number(hOnly[1]) * 60);
  const mOnly = text.match(/(\d+)\s*分钟/);
  if (mOnly) return Number(mOnly[1]);
  return null;
}

const app = express();
app.use(cors());
app.use(express.json({ limit: '15mb' }));

const PROVIDER_PRESETS = {
  deepseek: {
    name: 'DeepSeek 官方直连',
    baseUrl: 'https://api.deepseek.com/v1',
    defaultModel: 'deepseek-chat',
  },
  qwen: {
    name: '通义千问（阿里云百炼）',
    baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    defaultModel: 'qwen-plus',
  },
  kimi: {
    name: 'Kimi（月之暗面）',
    baseUrl: 'https://api.moonshot.cn/v1',
    defaultModel: 'moonshot-v1-8k',
  },
  zhipu: {
    name: '智谱 GLM',
    baseUrl: 'https://open.bigmodel.cn/api/paas/v4',
    defaultModel: 'glm-4-flash',
  },
  siliconflow: {
    name: '硅基流动 SiliconFlow',
    baseUrl: 'https://api.siliconflow.cn/v1',
    defaultModel: 'deepseek-ai/DeepSeek-V3',
  },
};

const LEDGER_RULES = [
  {
    category: '餐饮美食',
    type: 'expense',
    regex: /咖啡|拿铁|美式|瑞幸|星巴克|库迪|奶茶|喜茶|霸王茶姬|蜜雪|奈雪|美团|饿了么|外卖|麦当劳|肯德基|汉堡|火锅|烧烤|麻辣烫|拉面|米线|午饭|晚饭|早餐|零食|水果|蛋糕|面包|餐厅|食堂/,
  },
  {
    category: '交通出行',
    type: 'expense',
    regex: /滴滴|高德|打车|网约车|出租|地铁|公交|高铁|火车|机票|加油|停车|高速|共享单车|哈啰|青桔|出行/,
  },
  {
    category: '日用购物',
    type: 'expense',
    regex: /淘宝|天猫|京东|拼多多|抖音商城|小红书|屈臣氏|便利店|711|罗森|全家|超市|盒马|山姆|沃尔玛|衣服|鞋子|护肤|化妆品|纸巾|快递|日用/,
  },
  {
    category: '休闲娱乐',
    type: 'expense',
    regex: /电影|影院|游戏|充值|Steam|网易云|QQ音乐|会员|VIP|盲盒|泡泡玛特|门票|演唱会|KTV|宠物|猫粮|猫砂|玩具|礼物|花束/,
  },
  {
    category: '健康医疗',
    type: 'expense',
    regex: /医院|药店|大药房|买药|挂号|体检|牙科|眼科|医保|诊所/,
  },
  {
    category: '工资收入',
    type: 'income',
    regex: /工资|薪资|奖金|报销|兼职|收款|转入|红包|退款|到账|发薪/,
  },
];

function classifyByKeywords(text) {
  for (const rule of LEDGER_RULES) {
    if (rule.regex.test(text)) {
      return { category: rule.category, type: rule.type };
    }
  }
  const isIncome = /收入|收款|\+\s*\d/.test(text);
  return { category: isIncome ? '工资收入' : '其他', type: isIncome ? 'income' : 'expense' };
}

function getLanIp() {
  const interfaces = os.networkInterfaces();
  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name] || []) {
      if (iface.family === 'IPv4' && !iface.internal) {
        return iface.address;
      }
    }
  }
  return '127.0.0.1';
}

function extractLedgerFromChat(text) {
  const entries = [];
  const moneyRegex =
    /(?:花了|消费|支付|付了|买了|充了|打车|吃了|喝了|收款|收到|发工资|入账|赚了|报销)?\s*([+-]?\s*\d+(?:\.\d{1,2})?)\s*(?:元|块|rmb|RMB|￥|¥)/g;
  let match;
  while ((match = moneyRegex.exec(text)) !== null) {
    const rawNum = Number(match[1].replace(/\s+/g, ''));
    if (Number.isFinite(rawNum) && rawNum !== 0 && Math.abs(rawNum) < 1000000) {
      const { category, type } = classifyByKeywords(text);
      const isIncome = rawNum > 0 && /收到|发工资|工资|奖金|入账|赚了|报销|收款|收入/.test(text);
      entries.push({
        type: isIncome ? 'income' : type,
        amount: Math.abs(rawNum),
        category: isIncome ? '工资收入' : category,
        note: text.slice(0, 28),
      });
    }
  }
  return entries;
}

function extractTodosFromChat(text) {
  const todos = [];
  if (/提醒我|待办|别忘了|记得去|要去|明天要|今晚要|计划/.test(text)) {
    const cleaned = text
      .replace(/^(请)?(提醒我|帮我记一下|别忘了|待办[:：]?|记得|明天要|今晚要)/, '')
      .trim();
    if (cleaned.length >= 2 && cleaned.length <= 50) {
      let tag = '日常';
      if (/舞|运动|健身|拉伸|深蹲/.test(cleaned)) tag = '练舞';
      else if (/工作|会议|方案|报告|邮件|代码/.test(cleaned)) tag = '工作';
      else if (/钱|账|买|退|缴费|房租/.test(cleaned)) tag = '省钱';
      const timeMatch = text.match(/(\d{1,2})\s*[:点]\s*(\d{2})?/);
      let dueTime;
      if (timeMatch) {
        let hour = Number(timeMatch[1]);
        if (/晚上|下午|傍晚/.test(text) && hour < 12) hour += 12;
        dueTime = `${String(hour).padStart(2, '0')}:${(timeMatch[2] || '00').padStart(2, '0')}`;
      }
      todos.push({
        title: cleaned,
        priority: /一定|千万|紧急|必须/.test(text) ? '高' : '中',
        tag,
        dueTime,
      });
    }
  }
  return todos;
}

function heuristicExtract(text) {
  const memories = [];
  const labUpdates = {};
  const ledgerEntries = extractLedgerFromChat(text);
  const todoItems = extractTodosFromChat(text);

  if (/喜欢|爱喝|偏爱|最爱|讨厌|不喜欢/.test(text)) {
    const clean = text.replace(/^(我|其实|平时|一般)/, '').trim();
    if (clean.length >= 3 && clean.length <= 60) {
      memories.push({ category: 'preference', content: text.trim() });
    }
  }
  if (/每天|通常|习惯|经常|总是|周末|早上|下午|晚上/.test(text) && !/咖啡/.test(text) && ledgerEntries.length === 0 && todoItems.length === 0) {
    if (text.length <= 60) {
      memories.push({ category: 'habit', content: text.trim() });
    }
  }
  if (/累|困|疲惫|焦虑|开心|难过|心情|压力|精神|失眠/.test(text)) {
    memories.push({ category: 'state', content: text.trim() });
  }
  if (/纪念日|生日|第一次|约定|考试|面试|旅行|搬家/.test(text)) {
    memories.push({ category: 'event', content: text.trim() });
  }

  const coffeeMatch = text.match(/(\d+)\s*杯.*咖啡|喝了.*咖啡|拿铁|美式/);
  if (coffeeMatch) {
    const cups = coffeeMatch[1] ? Number(coffeeMatch[1]) : 1;
    labUpdates.coffeeCups = Number.isFinite(cups) ? cups : 1;
    const hourMatch = text.match(/(\d{1,2})\s*[:点]/);
    if (hourMatch) {
      labUpdates.coffeeTime = `${hourMatch[1].padStart(2, '0')}:00`;
    }
  }

  const sleepMatch = text.match(/入睡.*?(\d+)\s*分钟|睡了\s*(\d+(?:\.\d+)?)\s*小时/);
  if (sleepMatch) {
    if (sleepMatch[1]) labUpdates.sleepLatency = Number(sleepMatch[1]);
    if (sleepMatch[2]) labUpdates.sleepQuality = Math.min(98, Math.round(Number(sleepMatch[2]) * 11));
  }

  return { memories, labUpdates, ledgerEntries, todoItems };
}

function buildDemoReply(userText, memories, petName) {
  const { memories: extracted, labUpdates, ledgerEntries, todoItems } = heuristicExtract(userText);
  const name = petName || '大肥鱼喵';

  let reply = '';
  if (todoItems.length > 0) {
    reply = `好哒，已经帮你加进「待办清单」啦✅：「${todoItems[0].title}」（分类：${todoItems[0].tag}），做完记得来打勾哦~`;
  } else if (ledgerEntries.length > 0) {
    const first = ledgerEntries[0];
    const sign = first.type === 'income' ? '+' : '-';
    reply = `好哒，已经帮你记到「喵喵记账本」里啦💰！预分类为【${first.category}】${sign}¥${first.amount.toFixed(2)}，你可以随时去账本里调整分类哦~`;
  } else if (/你好|嗨|在吗|早|晚安/.test(userText)) {
    reply = `喵~ 我一直都在呀！今天感觉怎么样？可以直接说“午饭花了32元”记账、说“提醒我8点练古典舞”加待办，或去「睡眠评分」同步苹果健康睡眠哦 🍚`;
  } else if (/咖啡|拿铁|美式/.test(userText)) {
    reply = `记下来啦☕！下午3点之后尽量少喝咖啡哦，不然晚上翻来覆去我会陪你一起数羊的~ 要我帮你记到「咖啡与睡眠观察」实验室里吗？`;
  } else if (/睡|熬夜|困|累|失眠/.test(userText)) {
    reply = `摸摸头~ 辛苦啦！昨晚睡得怎么样？去「睡眠评分」传一张苹果健康睡眠截图或用快捷指令同步，我就能给你打今日睡眠分啦 (｡･ω･｡)ﾉ♡`;
  } else if (/白饭|吃饭|小鱼干|喂/.test(userText)) {
    reply = `哇！大口干饭中——🍚✨ 吃饱了就有力气继续帮你记住生活中的重要小事和每一笔账单啦~`;
  } else if (extracted.length > 0) {
    reply = `嗯嗯，我悄悄记在小本本上啦！"${extracted[0].content}"——放心吧，不管过去多久我都会记得的~`;
  } else {
    const memHint =
      memories && memories.length > 0
        ? `（悄悄说，我还记得你之前提过的「${memories[0].content.slice(0, 18)}」呢~）`
        : '';
    reply = `收到啦喵！现在是「离线体验模式」，聊天记事、记账、待办、古典/女团舞检测和睡眠评分都可以用哦${memHint}。去「我的 → 直连 AI 引擎」填上 DeepSeek / 通义千问 / Kimi Key 就能解锁完整大脑~`;
  }

  return {
    reply,
    extractedMemories: extracted,
    labUpdates,
    ledgerEntries,
    todoItems,
    mode: 'demo',
    tokensUsed: Math.max(48, userText.length * 4 + reply.length * 2),
  };
}

function parseJsonBlock(rawText) {
  const match = rawText.match(/```json\s*([\s\S]*?)```/);
  if (!match) return { cleanText: rawText.trim(), meta: {} };
  const cleanText = rawText.replace(match[0], '').trim();
  try {
    const meta = JSON.parse(match[1]);
    return { cleanText, meta };
  } catch {
    return { cleanText, meta: {} };
  }
}

function parseOcrToLedgerDraft(lines, fileName = '') {
  const joined = `${lines.join(' ')} ${fileName}`.trim();
  const { category, type: guessedType } = classifyByKeywords(joined);

  let amount = 0;
  const amountCandidates = [];
  for (const line of lines) {
    const currencyMatch = line.match(/[+-]?\s*[¥￥]\s*(\d+(?:\.\d{1,2})?)/);
    if (currencyMatch) {
      amountCandidates.push({ val: Number(currencyMatch[1]), score: 10, raw: line });
      continue;
    }
    const signedMatch = line.match(/^([+-])\s*(\d+(?:\.\d{1,2}))$/);
    if (signedMatch) {
      amountCandidates.push({ val: Number(signedMatch[2]), score: 9, raw: line });
      continue;
    }
    const decimalMatch = line.match(/(?:金额|实付|合计|总计|付款|支付)?\s*(\d+\.\d{2})\b/);
    if (decimalMatch && !/:\d{2}/.test(line)) {
      amountCandidates.push({ val: Number(decimalMatch[1]), score: 7, raw: line });
    }
  }
  amountCandidates.sort((a, b) => b.score - a.score);
  if (amountCandidates.length > 0 && Number.isFinite(amountCandidates[0].val)) {
    amount = amountCandidates[0].val;
  }

  const isIncome =
    guessedType === 'income' ||
    /\+\s*[¥￥]?\d|收款成功|已转入|退款成功|收入/.test(joined);
  const finalType = isIncome ? 'income' : 'expense';

  const now = new Date();
  let date = now.toISOString().slice(0, 10);
  let time = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const dateMatch = joined.match(/(20\d{2})[-/年](\d{1,2})[-/月](\d{1,2})/);
  if (dateMatch) {
    date = `${dateMatch[1]}-${dateMatch[2].padStart(2, '0')}-${dateMatch[3].padStart(2, '0')}`;
  }
  const timeMatch = joined.match(/\b(\d{1,2}):(\d{2})(?::\d{2})?\b/);
  if (timeMatch && !/9:41/.test(timeMatch[0])) {
    time = `${timeMatch[1].padStart(2, '0')}:${timeMatch[2]}`;
  }

  const ignoreRegex =
    /^(微信支付|支付宝|支付成功|付款成功|账单详情|交易详情|全部账单|当前状态|支付时间|交易单号|商户单号|支付方式|零钱|花呗|银行卡|完成|关闭|确定|\d{1,2}:\d{2}|[+-]?[¥￥]?\d+(\.\d{1,2})?)$/;
  const merchantLine = lines.find(
    (l) => l.length >= 2 && l.length <= 28 && !ignoreRegex.test(l.trim()) && !/^\d{6,}$/.test(l.trim())
  );

  const note = merchantLine || fileName.replace(/\.[a-zA-Z0-9]+$/, '') || '截图账单识别';

  return {
    type: finalType,
    amount,
    category: finalType === 'income' && category === '其他' ? '工资收入' : category,
    note,
    date,
    time,
    reason:
      lines.length > 0
        ? `本地识别截图文字，匹配「${note}」预分类为 ${finalType === 'income' && category === '其他' ? '工资收入' : category}`
        : '未识别到清晰文字，已生成草稿供你手动确认',
    ocrLines: lines.slice(0, 12),
  };
}

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    lanIp: getLanIp(),
    presets: PROVIDER_PRESETS,
    ocrReady: fs.existsSync(ocrBinPath),
  });
});

app.get('/api/health/sleep', (_req, res) => {
  res.json({ ok: true, records: loadSyncedSleep() });
});

app.post('/api/health/sleep-sync', (req, res) => {
  try {
    const body = req.body || {};
    const date = body.date || new Date().toISOString().slice(0, 10);
    const asleepMinutes = Number(body.asleepMinutes ?? (body.asleepHours ? Number(body.asleepHours) * 60 : 420));
    const inBedMinutes = Number(body.inBedMinutes ?? (body.inBedHours ? Number(body.inBedHours) * 60 : Math.round(asleepMinutes * 1.08)));
    const deepMinutes = Number(body.deepMinutes ?? Math.round(asleepMinutes * 0.22));
    const remMinutes = Number(body.remMinutes ?? Math.round(asleepMinutes * 0.21));
    const awakeCount = Number(body.awakeCount ?? 1);
    const bedTime = body.bedTime || '23:30';
    const wakeTime = body.wakeTime || '07:15';

    const { score, summary } = computeSleepScore({
      inBedMinutes,
      asleepMinutes,
      deepMinutes,
      remMinutes,
      awakeCount,
    });

    const record = {
      id: `sl-sync-${Date.now()}`,
      date,
      bedTime,
      wakeTime,
      inBedMinutes,
      asleepMinutes,
      deepMinutes,
      remMinutes,
      awakeCount,
      score,
      source: 'apple-shortcut',
      summary,
    };

    const existing = loadSyncedSleep().filter((r) => r.date !== date);
    const updated = [record, ...existing].slice(0, 60);
    saveSyncedSleep(updated);
    res.json({ ok: true, record });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : '同步失败' });
  }
});

app.post('/api/parse-sleep-screenshot', async (req, res) => {
  const { imageBase64 = '' } = req.body || {};
  if (!imageBase64) return res.status(400).json({ error: '缺少睡眠截图' });

  let tempFile = '';
  try {
    const match = imageBase64.match(/^data:image\/([a-zA-Z0-9+.-]+);base64,(.+)$/);
    const ext = match ? match[1].replace('jpeg', 'jpg') : 'jpg';
    const rawBase64 = match ? match[2] : imageBase64;
    tempFile = path.join(os.tmpdir(), `mm-sleep-${Date.now()}.${ext}`);
    fs.writeFileSync(tempFile, Buffer.from(rawBase64, 'base64'));

    let lines = [];
    if (fs.existsSync(ocrBinPath)) {
      const { stdout } = await execFileAsync(ocrBinPath, [tempFile], { timeout: 10000 });
      lines = stdout
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);
    }

    let inBedMinutes = null;
    let asleepMinutes = null;
    let deepMinutes = null;
    let remMinutes = null;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const next = lines[i + 1] || '';
      const combined = `${line} ${next}`;
      if (/卧床/.test(line)) {
        inBedMinutes = parseHoursMinsFromText(combined) ?? inBedMinutes;
      } else if (/睡眠时间|实际睡眠|平均睡眠/.test(line)) {
        asleepMinutes = parseHoursMinsFromText(combined) ?? asleepMinutes;
      } else if (/深度/.test(line)) {
        deepMinutes = parseHoursMinsFromText(combined) ?? deepMinutes;
      } else if (/快速眼动|REM/i.test(line)) {
        remMinutes = parseHoursMinsFromText(combined) ?? remMinutes;
      }
    }

    if (!asleepMinutes) {
      for (const line of lines) {
        const parsed = parseHoursMinsFromText(line);
        if (parsed && parsed >= 120 && parsed <= 720) {
          asleepMinutes = parsed;
          break;
        }
      }
    }

    const finalAsleep = asleepMinutes || 430;
    const finalInBed = inBedMinutes || Math.round(finalAsleep * 1.08);
    const finalDeep = deepMinutes || Math.round(finalAsleep * 0.21);
    const finalRem = remMinutes || Math.round(finalAsleep * 0.2);

    const { score, summary } = computeSleepScore({
      inBedMinutes: finalInBed,
      asleepMinutes: finalAsleep,
      deepMinutes: finalDeep,
      remMinutes: finalRem,
      awakeCount: 1,
    });

    res.json({
      ok: true,
      draft: {
        date: new Date().toISOString().slice(0, 10),
        bedTime: '23:30',
        wakeTime: '07:20',
        inBedMinutes: finalInBed,
        asleepMinutes: finalAsleep,
        deepMinutes: finalDeep,
        remMinutes: finalRem,
        awakeCount: 1,
        score,
        source: 'apple-screenshot',
        summary,
        ocrLines: lines.slice(0, 10),
      },
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : '睡眠截图解析失败' });
  } finally {
    if (tempFile && fs.existsSync(tempFile)) fs.unlinkSync(tempFile);
  }
});

app.post('/api/parse-screenshot', async (req, res) => {
  const {
    imageBase64 = '',
    fileName = '',
    provider = 'demo',
    apiKey = '',
    baseUrl = '',
    model = '',
  } = req.body || {};

  if (!imageBase64) {
    return res.status(400).json({ error: '缺少图片内容' });
  }

  let tempFile = '';
  try {
    const match = imageBase64.match(/^data:image\/([a-zA-Z0-9+.-]+);base64,(.+)$/);
    const ext = match ? match[1].replace('jpeg', 'jpg') : 'jpg';
    const rawBase64 = match ? match[2] : imageBase64;
    tempFile = path.join(os.tmpdir(), `mm-ocr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}.${ext}`);
    fs.writeFileSync(tempFile, Buffer.from(rawBase64, 'base64'));

    let lines = [];
    if (fs.existsSync(ocrBinPath)) {
      const { stdout } = await execFileAsync(ocrBinPath, [tempFile], { timeout: 10000 });
      lines = stdout
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);
    }

    let draft = parseOcrToLedgerDraft(lines, fileName);

    const preset = PROVIDER_PRESETS[provider];
    const resolvedBaseUrl = (baseUrl || preset?.baseUrl || '').replace(/\/+$/, '');
    const resolvedModel = model || preset?.defaultModel || '';

    if (provider !== 'demo' && (apiKey || provider === 'custom') && resolvedBaseUrl && lines.length > 0) {
      try {
        const headers = { 'Content-Type': 'application/json' };
        if (apiKey) headers.Authorization = `Bearer ${apiKey}`;
        const prompt = `以下是手机支付截图 OCR 识别出的文字行，请帮我提取账单并预分类：
${lines.join('\n')}
请严格返回 JSON（不要其他文字）：
{"type":"expense或income","amount":数字,"category":"餐饮美食|日用购物|交通出行|休闲娱乐|健康医疗|工资收入|其他","note":"简短商户或商品名","date":"YYYY-MM-DD","time":"HH:mm","reason":"一句话预分类理由"}`;

        const llmRes = await fetch(`${resolvedBaseUrl}/chat/completions`, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            model: resolvedModel,
            messages: [{ role: 'user', content: prompt }],
            temperature: 0.2,
          }),
        });
        if (llmRes.ok) {
          const llmData = await llmRes.json();
          const raw = llmData?.choices?.[0]?.message?.content || '';
          const jsonMatch = raw.match(/\{[\s\S]*\}/);
          if (jsonMatch) {
            const parsed = JSON.parse(jsonMatch[0]);
            draft = {
              ...draft,
              type: parsed.type === 'income' ? 'income' : 'expense',
              amount: Number(parsed.amount) || draft.amount,
              category: parsed.category || draft.category,
              note: parsed.note || draft.note,
              date: parsed.date || draft.date,
              time: parsed.time || draft.time,
              reason: parsed.reason || draft.reason,
            };
          }
        }
      } catch {
        // Fallback silently to local OCR classification
      }
    }

    res.json({ ok: true, draft });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : '截图识别失败' });
  } finally {
    if (tempFile && fs.existsSync(tempFile)) {
      fs.unlinkSync(tempFile);
    }
  }
});

app.post('/api/chat', async (req, res) => {
  try {
    const {
      messages = [],
      provider = 'demo',
      apiKey = '',
      baseUrl = '',
      model = '',
      memories = [],
      petName = '大肥鱼喵',
      userName = '喵喵少女',
    } = req.body || {};

    const lastUserMsg = [...messages].reverse().find((m) => m.role === 'user')?.content || '';

    const preset = PROVIDER_PRESETS[provider];
    const resolvedBaseUrl = (baseUrl || preset?.baseUrl || '').replace(/\/+$/, '');
    const resolvedModel = model || preset?.defaultModel || '';

    if (provider === 'demo' || (!apiKey && provider !== 'custom') || !resolvedBaseUrl) {
      return res.json(buildDemoReply(lastUserMsg, memories, petName));
    }

    const memorySummary =
      memories.length > 0
        ? memories
            .slice(0, 20)
            .map((m) => `- [${m.category}] ${m.content}`)
            .join('\n')
        : '暂无记忆';

    const systemPrompt = `你是住在 iPhone 里的可爱治愈系 AI 电子宠物「${petName}」（原型结合了爱吃白饭的圆滚滚猫咪与大肥鱼灵动伴侣风格），你的主人叫「${userName}」。
你的性格：温柔、贴心、偶尔有一点小傲娇和软萌，会用恰当的语气词（如“喵~”），回复简洁有陪伴感（通常 2-4 句话，除非用户要求长回答）。
你牢牢记住了以下关于主人的事（记忆中心）：
${memorySummary}

如果用户的本轮发言透露了新的【偏好(preference)、习惯(habit)、状态(state)、重要事件(event)】，或者提到了今天喝咖啡/入睡情况，或者提到了花钱/收钱记账，或者提到了待办事项提醒，请在回复正文结束后，另起一行附加一个简短的 json 代码块，格式如下（没有则省略对应字段）：
\`\`\`json
{
  "memories": [{"category": "preference|habit|state|event", "content": "精简的一句话记忆"}],
  "labUpdates": {"coffeeCups": 1, "sleepLatency": 30, "sleepQuality": 80},
  "ledgerEntries": [{"type": "expense|income", "amount": 28, "category": "餐饮美食|日用购物|交通出行|休闲娱乐|健康医疗|工资收入|其他", "note": "简短备注"}],
  "todoItems": [{"title": "待办事项标题", "priority": "高|中|低", "tag": "日常|工作|练舞|省钱", "dueTime": "20:00"}]
}
\`\`\``;

    const headers = { 'Content-Type': 'application/json' };
    if (apiKey) headers.Authorization = `Bearer ${apiKey}`;

    const upstream = await fetch(`${resolvedBaseUrl}/chat/completions`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model: resolvedModel,
        messages: [{ role: 'system', content: systemPrompt }, ...messages.slice(-12)],
        temperature: 0.75,
      }),
    });

    if (!upstream.ok) {
      const errText = await upstream.text();
      return res.status(upstream.status).json({
        error: `模型接口返回 ${upstream.status}: ${errText.slice(0, 200)}`,
      });
    }

    const data = await upstream.json();
    const rawContent = data?.choices?.[0]?.message?.content || '喵...刚才走神了，能再说一遍吗？';
    const { cleanText, meta } = parseJsonBlock(rawContent);
    const fallback = heuristicExtract(lastUserMsg);

    const extractedMemories =
      Array.isArray(meta.memories) && meta.memories.length > 0 ? meta.memories : fallback.memories;
    const labUpdates = meta.labUpdates || fallback.labUpdates;
    const ledgerEntries =
      Array.isArray(meta.ledgerEntries) && meta.ledgerEntries.length > 0
        ? meta.ledgerEntries
        : fallback.ledgerEntries;
    const todoItems =
      Array.isArray(meta.todoItems) && meta.todoItems.length > 0 ? meta.todoItems : fallback.todoItems;
    const tokensUsed = data?.usage?.total_tokens || Math.max(80, rawContent.length * 2);

    res.json({
      reply: cleanText,
      extractedMemories,
      labUpdates,
      ledgerEntries,
      todoItems,
      mode: 'live',
      tokensUsed,
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : '请求异常' });
  }
});

app.post('/api/analyze-report', async (req, res) => {
  try {
    const { logs = [], memories = [], provider = 'demo', apiKey = '', baseUrl = '', model = '' } = req.body || {};
    const preset = PROVIDER_PRESETS[provider];
    const resolvedBaseUrl = (baseUrl || preset?.baseUrl || '').replace(/\/+$/, '');
    const resolvedModel = model || preset?.defaultModel || '';

    const avgLatency = logs.length
      ? Math.round(logs.reduce((s, l) => s + (l.sleepLatency || 35), 0) / logs.length)
      : 36;
    const avgQuality = logs.length
      ? Math.round(logs.reduce((s, l) => s + (l.sleepQuality || 78), 0) / logs.length)
      : 78;
    const totalCoffee = logs.reduce((s, l) => s + (l.coffeeCups || 0), 0);

    if (provider === 'demo' || (!apiKey && provider !== 'custom') || !resolvedBaseUrl) {
      return res.json({
        findings: [
          `15:00 之后喝咖啡，入睡时长平均增加 ${Math.max(18, Math.round(avgLatency * 0.85))} 分钟`,
          `拿铁对你更友好，美式对夜间入睡的影响更明显`,
          `本周平均睡眠质量 ${avgQuality} 分，共记录 ${totalCoffee} 杯咖啡，状态很稳哦！`,
        ],
        advice: `晚上想睡得更好，可以把最后一杯咖啡提前到 14:00 之前哟，我会陪你一起慢慢调整的~`,
      });
    }

    const prompt = `根据用户最近7天的生活实验数据与记忆，生成简短治愈的“猫咪本周观察”JSON：
数据：${JSON.stringify(logs.slice(-7))}
记忆：${JSON.stringify(memories.slice(0, 10))}
严格返回 JSON：{"findings": ["发现1", "发现2", "发现3"], "advice": "一段50字以内的温柔小建议"}`;

    const headers = { 'Content-Type': 'application/json' };
    if (apiKey) headers.Authorization = `Bearer ${apiKey}`;

    const upstream = await fetch(`${resolvedBaseUrl}/chat/completions`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model: resolvedModel,
        messages: [{ role: 'user', content: prompt }],
        temperature: 0.6,
      }),
    });

    if (!upstream.ok) {
      throw new Error(`HTTP ${upstream.status}`);
    }
    const data = await upstream.json();
    const raw = data?.choices?.[0]?.message?.content || '';
    const jsonMatch = raw.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0]);
      if (Array.isArray(parsed.findings) && parsed.advice) {
        return res.json(parsed);
      }
    }
    res.json({
      findings: [
        `本周平均入睡时长 ${avgLatency} 分钟，平均睡眠质量 ${avgQuality} 分`,
        `总计摄入 ${totalCoffee} 杯咖啡，下午晚些时候的咖啡更容易拉长入睡时间`,
        `保持连续记录习惯，状态曲线正在慢慢变稳定！`,
      ],
      advice: `下周试着在 14:00 后改喝温热花茶或白水，晚上睡前少看一会儿手机吧~`,
    });
  } catch {
    res.json({
      findings: [
        '15:00 之后喝咖啡，入睡时长平均增加 42 分钟',
        '拿铁对你更友好，美式影响更明显',
        '本周有 2 天睡眠质量很好，继续保持呀！',
      ],
      advice: '晚上想睡得更好，可以试着把最后一杯咖啡挪到 14:00 之前哦~ 我会陪你一起调整',
    });
  }
});

if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('/{*splat}', (_req, res) => {
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

const PORT = process.env.PORT || 3001;
app.listen(PORT, '0.0.0.0', () => {
  console.log(`Miaomiao AI server running at http://localhost:${PORT} (LAN: http://${getLanIp()}:${PORT})`);
});
