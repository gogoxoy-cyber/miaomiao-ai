import React, { useRef, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  Camera,
  Check,
  CheckCheck,
  ChevronDown,
  Edit3,
  Eye,
  EyeOff,
  LayoutGrid,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { AiConfig, LedgerCategory, LedgerEntry } from '../types';
import {
  compressImageFileToDataUrl,
  getLocalDateOffsetStr,
  getLocalDateStr,
  getLocalMonthStr,
  getLocalTimeStr,
  isNativeFileBundle,
  parseReceiptWithAi,
  triggerHaptic,
} from '../utils/standaloneAi';

interface LedgerViewProps {
  entries: LedgerEntry[];
  monthlyBudget: number;
  aiConfig: AiConfig;
  onAddEntry: (entry: Omit<LedgerEntry, 'id'>) => void;
  onUpdateEntry?: (id: string, patch: Omit<LedgerEntry, 'id'>) => void;
  onDeleteEntry: (id: string) => void;
  onClearAllEntries?: () => void;
  onUpdateBudget: (budget: number) => void;
  onClose: () => void;
}

interface PendingDraft {
  id: string;
  previewUrl: string;
  type: 'expense' | 'income';
  amount: string;
  category: LedgerCategory;
  note: string;
  date: string;
  time: string;
  reason: string;
  ocrLines: string[];
}

const CATEGORIES: Array<{
  key: LedgerCategory;
  emoji: string;
  boxBg: string;
}> = [
  { key: '餐饮美食', emoji: '🍔', boxBg: 'bg-[#FFF3D6]' },
  { key: '日用购物', emoji: '🛍️', boxBg: 'bg-[#FFEAF1]' },
  { key: '交通出行', emoji: '🚌', boxBg: 'bg-[#E6F2FF]' },
  { key: '休闲娱乐', emoji: '🍿', boxBg: 'bg-[#F3ECFF]' },
  { key: '工资收入', emoji: '💵', boxBg: 'bg-[#E9F9DF]' },
  { key: '健康医疗', emoji: '🩺', boxBg: 'bg-[#E7F8F0]' },
  { key: '其他', emoji: '✨', boxBg: 'bg-[#F5F2F0]' },
];

function getCatMeta(cat: LedgerCategory) {
  return CATEGORIES.find((c) => c.key === cat) || CATEGORIES[CATEGORIES.length - 1];
}

function formatDateLabel(dateStr: string) {
  const today = getLocalDateStr();
  const yestDate = getLocalDateOffsetStr(1);
  if (dateStr === today) return '今天';
  if (dateStr === yestDate) return '昨天';
  return dateStr.slice(5);
}

export const LedgerView: React.FC<LedgerViewProps> = ({
  entries,
  monthlyBudget,
  aiConfig,
  onAddEntry,
  onUpdateEntry,
  onDeleteEntry,
  onClearAllEntries,
  onUpdateBudget,
  onClose,
}) => {
  const [selectedMonth, setSelectedMonth] = useState(getLocalMonthStr());
  const [hideAmount, setHideAmount] = useState(false);
  const [activeCatFilter, setActiveCatFilter] = useState<'all' | LedgerCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showAllRows, setShowAllRows] = useState(false);
  const [editingEntry, setEditingEntry] = useState<LedgerEntry | null>(null);

  const [drafts, setDrafts] = useState<PendingDraft[]>([]);
  const [parsingCount, setParsingCount] = useState(0);
  const [parseError, setParseError] = useState<string | null>(null);
  const [expandedOcrId, setExpandedOcrId] = useState<string | null>(null);

  const [showManualModal, setShowManualModal] = useState(false);
  const [showBudgetModal, setShowBudgetModal] = useState(false);
  const [confirmClearAll, setConfirmClearAll] = useState(false);

  const [mType, setMType] = useState<'expense' | 'income'>('expense');
  const [mAmount, setMAmount] = useState('');
  const [mCat, setMCat] = useState<LedgerCategory>('餐饮美食');
  const [mNote, setMNote] = useState('');
  const [mDate, setMDate] = useState(getLocalDateStr());
  const [budgetDraft, setBudgetDraft] = useState(String(monthlyBudget));

  const fileInputRef = useRef<HTMLInputElement>(null);

  const monthEntries = entries.filter((e) => e.date.startsWith(selectedMonth));
  const totalExpense = monthEntries
    .filter((e) => e.type === 'expense')
    .reduce((s, e) => s + e.amount, 0);
  const totalIncome = monthEntries
    .filter((e) => e.type === 'income')
    .reduce((s, e) => s + e.amount, 0);
  const remainBudget = Math.max(0, (Number(monthlyBudget) || 6000) - totalExpense);
  const safeBudget = Number(monthlyBudget) || 6000;

  const [expInt, expDec] = totalExpense.toFixed(2).split('.');

  const mask = (val: string) => (hideAmount ? '****' : val);

  const topQuickCats: LedgerCategory[] = ['餐饮美食', '日用购物', '交通出行', '休闲娱乐', '工资收入'];
  const getCatSum = (cat: LedgerCategory) => {
    const items = monthEntries.filter((e) => e.category === cat);
    const sum = items.reduce((s, e) => s + e.amount, 0);
    if (sum === 0) return '0.00';
    return cat === '工资收入' ? `+${sum.toLocaleString('zh-CN', { minimumFractionDigits: 2 })}` : `-${sum.toFixed(2)}`;
  };

  const handleUploadFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setParseError(null);
    setParsingCount(files.length);

    for (const file of files) {
      try {
        const dataUrl = await compressImageFileToDataUrl(file, 1280, 0.84);
        if (isNativeFileBundle()) {
          const aiDraft = await parseReceiptWithAi(dataUrl, aiConfig);
          setDrafts((prev) => [
            ...prev,
            {
              id: `draft-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              previewUrl: dataUrl,
              type: aiDraft?.type || 'expense',
              amount: aiDraft?.amount || '',
              category: aiDraft?.category || '其他',
              note: aiDraft?.note || file.name.replace(/\.[^.]+$/, '').slice(0, 20) || '截图账单',
              date: aiDraft?.date || getLocalDateStr(),
              time: aiDraft?.time || getLocalTimeStr(),
              reason:
                aiDraft?.reason ||
                '已加载截图预览，请核对或补充金额与分类后确认入账',
              ocrLines: [],
            },
          ]);
          continue;
        }
        const res = await fetch('/api/parse-screenshot', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            imageBase64: dataUrl,
            fileName: file.name,
            provider: aiConfig.provider,
            apiKey: aiConfig.apiKey,
            baseUrl: aiConfig.baseUrl,
            model: aiConfig.model,
          }),
        });
        const contentType = res.headers.get('content-type') || '';
        if (res.status === 404 || !contentType.includes('application/json')) {
          const aiDraft = await parseReceiptWithAi(dataUrl, aiConfig);
          setDrafts((prev) => [
            ...prev,
            {
              id: `draft-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              previewUrl: dataUrl,
              type: aiDraft?.type || 'expense',
              amount: aiDraft?.amount || '',
              category: aiDraft?.category || '其他',
              note: aiDraft?.note || file.name.replace(/\.[^.]+$/, '').slice(0, 20) || '截图账单',
              date: aiDraft?.date || getLocalDateStr(),
              time: aiDraft?.time || getLocalTimeStr(),
              reason: aiDraft?.reason || '已加载截图预览，请核对金额与分类后确认入账',
              ocrLines: [],
            },
          ]);
          continue;
        }
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || '识别失败');
        const d = data.draft;
        setDrafts((prev) => [
          ...prev,
          {
            id: `draft-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            previewUrl: dataUrl,
            type: d.type === 'income' ? 'income' : 'expense',
            amount: d.amount ? String(d.amount) : '',
            category: d.category || '其他',
            note: d.note || '截图账单',
            date: d.date || getLocalDateStr(),
            time: d.time || '12:00',
            reason: d.reason || '已自动预分类，可手动调整',
            ocrLines: Array.isArray(d.ocrLines) ? d.ocrLines : [],
          },
        ]);
      } catch (err) {
        setParseError(err instanceof Error ? err.message : '截图识别失败');
      } finally {
        setParsingCount((c) => Math.max(0, c - 1));
      }
    }
    e.target.value = '';
  };

  const updateDraft = (id: string, patch: Partial<PendingDraft>) => {
    setDrafts((prev) => prev.map((d) => (d.id === id ? { ...d, ...patch } : d)));
  };

  const confirmDraft = (draft: PendingDraft) => {
    const val = Number(draft.amount);
    if (!Number.isFinite(val) || val <= 0) return;
    onAddEntry({
      type: draft.type,
      amount: Number(val.toFixed(2)),
      category: draft.category,
      note: draft.note.trim() || draft.category,
      date: draft.date,
      time: draft.time,
    });
    setDrafts((prev) => prev.filter((d) => d.id !== draft.id));
  };

  const confirmAllDrafts = () => {
    drafts.forEach((d) => {
      if (Number(d.amount) > 0) {
        onAddEntry({
          type: d.type,
          amount: Number(Number(d.amount).toFixed(2)),
          category: d.category,
          note: d.note.trim() || d.category,
          date: d.date,
          time: d.time,
        });
      }
    });
    setDrafts((prev) => prev.filter((d) => !(Number(d.amount) > 0)));
  };

  const openAddManual = (defaultType: 'expense' | 'income' = 'expense') => {
    setEditingEntry(null);
    setMType(defaultType);
    setMAmount('');
    setMCat(defaultType === 'income' ? '工资收入' : '餐饮美食');
    setMNote('');
    setMDate(getLocalDateStr());
    setShowManualModal(true);
  };

  const openEditEntry = (item: LedgerEntry) => {
    setEditingEntry(item);
    setMType(item.type);
    setMAmount(String(item.amount));
    setMCat(item.category);
    setMNote(item.note);
    setMDate(item.date);
    setShowManualModal(true);
  };

  const submitManual = (e: React.FormEvent) => {
    e.preventDefault();
    const val = Number(mAmount);
    if (!Number.isFinite(val) || val <= 0) return;
    const now = new Date();
    const payload = {
      type: mType,
      amount: Number(val.toFixed(2)),
      category: mType === 'income' && mCat === '餐饮美食' ? '工资收入' : mCat,
      note: mNote.trim() || mCat,
      date: mDate,
      time: editingEntry ? editingEntry.time : getLocalTimeStr(now),
    };
    if (editingEntry && onUpdateEntry) {
      onUpdateEntry(editingEntry.id, payload);
    } else {
      onAddEntry(payload);
    }
    triggerHaptic('success');
    setEditingEntry(null);
    setMAmount('');
    setMNote('');
    setShowManualModal(false);
  };

  const expenseBreakdown = CATEGORIES.filter((c) => c.key !== '工资收入')
    .map((c) => {
      const sum = monthEntries
        .filter((e) => e.type === 'expense' && e.category === c.key)
        .reduce((s, e) => s + e.amount, 0);
      return { ...c, sum, pct: totalExpense > 0 ? Math.round((sum / totalExpense) * 100) : 0 };
    })
    .filter((x) => x.sum > 0)
    .sort((a, b) => b.sum - a.sum);

  const q = searchQuery.trim().toLowerCase();
  const filteredEntries = [...monthEntries]
    .filter((e) => (activeCatFilter === 'all' ? true : e.category === activeCatFilter))
    .filter((e) => (!q ? true : e.note.toLowerCase().includes(q) || e.category.toLowerCase().includes(q)))
    .sort((a, b) => `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`));

  const displayedEntries = showAllRows ? filteredEntries : filteredEntries.slice(0, 5);
  const [yearNum, monthNum] = selectedMonth.split('-');

  return (
    <div className="fixed inset-0 z-40 bg-[#FAF9F5] overflow-y-auto">
      <div className="max-w-md mx-auto px-4 pt-safe pb-28 space-y-3.5">
        {/* Top Header */}
        <div className="flex items-start justify-between pt-2">
          <div className="flex items-start gap-2.5">
            <button
              onClick={onClose}
              className="mt-1 p-1.5 rounded-full bg-white border-[1.5px] border-[#3A2E33]/75 text-[#3A2E33] shadow-[0_2px_0_rgba(58,46,51,0.12)] active:translate-y-0.5 transition"
              title="返回贝和团"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div>
              <h1
                className="text-[24px] font-black tracking-tight text-[#2D2622] leading-none"
                style={{ WebkitTextStroke: '0.4px #2D2622' }}
              >
                记账本
              </h1>
              <p className="text-[11px] text-[#7D756F] mt-1">记录每一笔，生活更有序</p>
            </div>
          </div>

          <label className="relative flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white border-[1.5px] border-[#3A2E33]/75 text-xs font-bold text-[#2D2622] shadow-[0_2px_0_rgba(58,46,51,0.1)] cursor-pointer">
            <Calendar className="w-3.5 h-3.5" />
            <span>
              {yearNum}年{Number(monthNum)}月
            </span>
            <ChevronDown className="w-3.5 h-3.5" />
            <input
              type="month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="absolute inset-0 opacity-0 cursor-pointer"
            />
          </label>
        </div>

        {/* Buttercream Hero Summary Card */}
        <div className="rounded-[24px] bg-gradient-to-br from-[#FFF9E4] via-[#FFF6D4] to-[#FFEFBF] border-[1.5px] border-[#3A2E33]/80 p-4 space-y-3.5 shadow-[0_4px_0_rgba(58,46,51,0.09)] relative overflow-hidden">
          <div className="flex items-center justify-between gap-2">
            <div className="space-y-1.5 z-10">
              <button
                onClick={() => setHideAmount((h) => !h)}
                className="flex items-center gap-1.5 text-xs font-semibold text-[#5E5449]"
              >
                <span>本月总消费</span>
                {hideAmount ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              </button>
              <div className="flex items-baseline text-[#25201D] font-black tracking-tight">
                <span className="text-lg mr-0.5">¥</span>
                <span className="text-[34px] leading-none">
                  {mask(Number(expInt).toLocaleString('zh-CN'))}
                </span>
                {!hideAmount && <span className="text-lg font-extrabold">.{expDec}</span>}
              </div>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white/80 border border-[#3A2E33]/15 text-[11px] font-semibold text-[#6E6458]">
                {monthEntries.length > 0 ? `本月已记 ${monthEntries.length} 笔` : '本月暂无消费记录'}
              </span>
            </div>

            <div className="relative shrink-0 flex items-center">
              <img
                src="./images/ledger-buddy.jpg"
                alt="省钱小萌宠"
                className="w-28 h-28 object-cover rounded-2xl mix-blend-multiply -my-2"
              />
              <div className="absolute -right-1 top-3 bg-white border-[1.5px] border-[#3A2E33]/80 rounded-2xl rounded-bl-xs px-2 py-1 text-[10px] font-extrabold text-[#2D2622] leading-tight shadow-xs">
                加油
                <br />
                省钱!
              </div>
            </div>
          </div>

          {/* 3-Column Bottom Strip inside Hero */}
          <div className="rounded-2xl bg-white/95 border-[1.5px] border-[#3A2E33]/75 px-3 py-2.5 grid grid-cols-3 divide-x divide-[#EDE7DA]">
            <div className="flex items-center gap-2 pr-2">
              <span className="w-7 h-7 rounded-lg bg-[#E6F1FF] border border-[#3A2E33]/40 flex items-center justify-center text-sm shrink-0">
                👛
              </span>
              <div className="min-w-0">
                <p className="text-[10px] text-[#837B74]">本月收入</p>
                <p className="text-xs font-extrabold text-[#25201D] truncate">
                  ¥{mask(totalIncome.toLocaleString('zh-CN', { minimumFractionDigits: 2 }))}
                </p>
              </div>
            </div>

            <button
              onClick={() => {
                setBudgetDraft(String(monthlyBudget));
                setShowBudgetModal(true);
              }}
              className="flex items-center gap-2 px-2 text-left"
              title="点击修改本月预算"
            >
              <span className="w-7 h-7 rounded-lg bg-[#FFF3C4] border border-[#3A2E33]/40 flex items-center justify-center text-sm shrink-0">
                🥧
              </span>
              <div className="min-w-0">
                <p className="text-[10px] text-[#837B74]">本月预算</p>
                <p className="text-xs font-extrabold text-[#25201D] truncate">
                  ¥{mask(safeBudget.toLocaleString('zh-CN', { minimumFractionDigits: 2 }))}
                </p>
              </div>
            </button>

            <div className="flex items-center gap-2 pl-2">
              <span className="w-7 h-7 rounded-lg bg-[#E8F8DC] border border-[#3A2E33]/40 flex items-center justify-center text-sm shrink-0">
                💳
              </span>
              <div className="min-w-0">
                <p className="text-[10px] text-[#837B74]">剩余预算</p>
                <p className="text-xs font-extrabold text-[#25201D] truncate">
                  ¥{mask(remainBudget.toLocaleString('zh-CN', { minimumFractionDigits: 2 }))}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Prominent Primary Action Row (Always Visible Near Top!) */}
        <div className="grid grid-cols-2 gap-2.5">
          <button
            onClick={() => openAddManual('expense')}
            className="py-3.5 px-4 rounded-2xl bg-[#24293E] text-white text-sm font-extrabold flex items-center justify-center gap-2 shadow-[0_4px_0_rgba(36,41,62,0.22)]"
          >
            <Plus className="w-4 h-4 text-[#FDE08D]" />
            新记一笔
          </button>
          <button
            onClick={() => fileInputRef.current?.click()}
            className="py-3.5 px-4 rounded-2xl bg-white border-[1.5px] border-[#3A2E33]/75 text-[#2D2622] text-sm font-extrabold flex items-center justify-center gap-2 shadow-[0_3px_0_rgba(58,46,51,0.08)]"
          >
            <Camera className="w-4 h-4 text-[#E08A1E]" />
            传图记账
          </button>
        </div>

        {/* 6-Column Quick Category Card */}
        <div className="rounded-[22px] bg-white border-[1.5px] border-[#3A2E33]/75 px-2.5 py-3 shadow-[0_3px_0_rgba(58,46,51,0.06)]">
          <div className="grid grid-cols-6 gap-1">
            {topQuickCats.map((cat) => {
              const meta = getCatMeta(cat);
              const active = activeCatFilter === cat;
              return (
                <button
                  key={cat}
                  onClick={() => setActiveCatFilter(active ? 'all' : cat)}
                  className={`flex flex-col items-center gap-1 py-1 rounded-xl transition ${
                    active ? 'bg-[#FFF5D9] ring-1 ring-[#3A2E33]/40' : ''
                  }`}
                >
                  <span
                    className={`w-9 h-9 rounded-xl ${meta.boxBg} border-[1.5px] border-[#3A2E33]/65 flex items-center justify-center text-base`}
                  >
                    {meta.emoji}
                  </span>
                  <span className="text-[10px] font-semibold text-[#3A2E33] truncate w-full text-center">
                    {cat}
                  </span>
                  <span
                    className={`text-[9px] font-bold truncate w-full text-center ${
                      cat === '工资收入' ? 'text-[#35A369]' : 'text-[#8C837C]'
                    }`}
                  >
                    {hideAmount ? '***' : getCatSum(cat)}
                  </span>
                </button>
              );
            })}
            <button
              onClick={() => setActiveCatFilter('all')}
              className={`flex flex-col items-center gap-1 py-1 rounded-xl transition ${
                activeCatFilter === 'all' ? 'bg-[#F6F4EF]' : ''
              }`}
            >
              <span className="w-9 h-9 rounded-xl bg-[#F4F2EC] border-[1.5px] border-[#3A2E33]/65 flex items-center justify-center text-[#3A2E33]">
                <LayoutGrid className="w-4 h-4" />
              </span>
              <span className="text-[10px] font-semibold text-[#3A2E33]">全部分类</span>
            </button>
          </div>
        </div>

        {/* Hidden File Input for Screenshot Upload */}
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          multiple
          onChange={handleUploadFiles}
          className="hidden"
        />

        {parsingCount > 0 && (
          <div className="rounded-2xl bg-[#FFF6D6] border-[1.5px] border-[#3A2E33]/75 p-3 flex items-center gap-2 text-xs font-bold text-[#3A2E33]">
            <Sparkles className="w-4 h-4 animate-spin text-[#D98218]" />
            正在本地识图并为你自动预分类（剩余 {parsingCount} 张）...
          </div>
        )}

        {parseError && (
          <div className="rounded-2xl bg-rose-50 border border-rose-300 p-3 text-xs text-rose-600">
            {parseError}
          </div>
        )}

        {/* Pending Screenshot Auto Pre-Classification Queue */}
        {drafts.length > 0 && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-extrabold text-[#2D2622] flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-[#E08A1E]" />
                截图预分类待确认（{drafts.length}）
              </h2>
              {drafts.length > 1 && (
                <button
                  onClick={confirmAllDrafts}
                  className="text-xs px-3 py-1 rounded-full bg-[#24293E] text-white font-semibold flex items-center gap-1"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  全部入账
                </button>
              )}
            </div>

            {drafts.map((draft) => (
              <div
                key={draft.id}
                className="rounded-[22px] bg-white border-[1.5px] border-[#3A2E33]/80 p-3.5 space-y-3 shadow-[0_3px_0_rgba(58,46,51,0.08)]"
              >
                <div className="flex items-start gap-3">
                  <img
                    src={draft.previewUrl}
                    alt="账单截图"
                    className="w-16 h-20 object-cover rounded-xl border border-[#3A2E33]/30 shrink-0 bg-[#FAF9F5]"
                  />
                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-[#FFF3C4] border border-[#3A2E33]/30 text-[#3A2E33] font-bold">
                        预分类：{draft.category}
                      </span>
                      <button
                        onClick={() => setDrafts((prev) => prev.filter((d) => d.id !== draft.id))}
                        className="text-[#8C837C] hover:text-rose-500"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                    <p className="text-[11px] text-[#6E655E] leading-snug">{draft.reason}</p>
                    {draft.ocrLines.length > 0 && (
                      <button
                        onClick={() =>
                          setExpandedOcrId((cur) => (cur === draft.id ? null : draft.id))
                        }
                        className="text-[10px] text-[#4C8BF5] underline"
                      >
                        {expandedOcrId === draft.id ? '收起识别文字' : '查看识别到的截图文字'}
                      </button>
                    )}
                  </div>
                </div>

                {expandedOcrId === draft.id && (
                  <div className="rounded-xl bg-[#FAF9F5] border border-[#E6E0D4] p-2 text-[10px] text-[#6E655E] space-y-0.5 max-h-24 overflow-y-auto">
                    {draft.ocrLines.map((line, i) => (
                      <div key={i}>{line}</div>
                    ))}
                  </div>
                )}

                <div className="grid grid-cols-3 gap-2 text-xs">
                  <div className="flex rounded-xl bg-[#FAF9F5] p-0.5 border border-[#3A2E33]/20">
                    {(['expense', 'income'] as const).map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => updateDraft(draft.id, { type: t })}
                        className={`flex-1 py-1.5 rounded-lg text-[11px] font-bold ${
                          draft.type === t ? 'bg-[#24293E] text-white' : 'text-[#837B74]'
                        }`}
                      >
                        {t === 'expense' ? '支出' : '收入'}
                      </button>
                    ))}
                  </div>
                  <input
                    type="number"
                    step="0.01"
                    value={draft.amount}
                    onChange={(e) => updateDraft(draft.id, { amount: e.target.value })}
                    placeholder="金额"
                    className="rounded-xl bg-[#FAF9F5] border border-[#3A2E33]/20 px-2.5 py-1.5 font-extrabold text-[#2D2622]"
                  />
                  <input
                    type="text"
                    value={draft.note}
                    onChange={(e) => updateDraft(draft.id, { note: e.target.value })}
                    placeholder="备注"
                    className="rounded-xl bg-[#FAF9F5] border border-[#3A2E33]/20 px-2.5 py-1.5 text-[#2D2622]"
                  />
                </div>

                <div className="space-y-1.5">
                  <p className="text-[11px] text-[#7D756F] flex items-center gap-1">
                    <Edit3 className="w-3 h-3" /> 手动调整分类：
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {CATEGORIES.map((c) => (
                      <button
                        key={c.key}
                        type="button"
                        onClick={() =>
                          updateDraft(draft.id, {
                            category: c.key,
                            type: c.key === '工资收入' ? 'income' : draft.type,
                          })
                        }
                        className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition ${
                          draft.category === c.key
                            ? 'bg-[#24293E] text-white border-[#24293E]'
                            : 'bg-[#FAF9F5] text-[#4E4640] border-[#3A2E33]/20'
                        }`}
                      >
                        {c.emoji} {c.key}
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => confirmDraft(draft)}
                  disabled={!Number(draft.amount)}
                  className="w-full py-2.5 rounded-2xl bg-[#24293E] text-white text-xs font-bold flex items-center justify-center gap-1 disabled:opacity-45"
                >
                  <Check className="w-4 h-4 text-[#FDE08D]" />
                  确认入账（{draft.category} ¥{Number(draft.amount || 0).toFixed(2)}）
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Monthly Expense Category Breakdown */}
        {expenseBreakdown.length > 0 && (
          <div className="rounded-[22px] bg-white border-[1.5px] border-[#3A2E33]/75 p-4 space-y-2.5 shadow-[0_3px_0_rgba(58,46,51,0.06)]">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-extrabold text-[#2D2622]">📊 本月支出结构占比</h2>
              <span className="text-[10px] text-[#8C837C]">点分类可筛选明细</span>
            </div>
            <div className="space-y-2">
              {expenseBreakdown.slice(0, 4).map((b) => (
                <button
                  key={b.key}
                  type="button"
                  onClick={() => setActiveCatFilter(activeCatFilter === b.key ? 'all' : b.key)}
                  className="w-full text-left space-y-1"
                >
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-bold text-[#3A2E33]">
                      {b.emoji} {b.key}
                    </span>
                    <span className="font-bold text-[#6E655E]">
                      {hideAmount ? '****' : `¥${b.sum.toFixed(2)}`} ({b.pct}%)
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-[#F5F2EB] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#FF9B71] to-[#F45D7D]"
                      style={{ width: `${Math.max(4, b.pct)}%` }}
                    />
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Recent Records Card */}
        <div className="rounded-[22px] bg-white border-[1.5px] border-[#3A2E33]/75 p-4 space-y-2.5 shadow-[0_3px_0_rgba(58,46,51,0.06)]">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#A0968E] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="搜索账单备注或分类（如：咖啡、打车）..."
              className="w-full rounded-xl bg-[#FAF9F5] border border-[#3A2E33]/15 pl-8 pr-7 py-1.5 text-xs text-[#2D2622] placeholder:text-[#A0968E] focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-[#A0968E]"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[15px] font-extrabold text-[#2D2622]">
              {activeCatFilter === 'all' ? '账单明细' : `${activeCatFilter}明细`}
              <span className="text-xs font-semibold text-[#8C837C] ml-1.5">({filteredEntries.length}笔)</span>
            </h2>
            <div className="flex items-center gap-2.5">
              {entries.length > 0 && onClearAllEntries && (
                <button
                  onClick={() => setConfirmClearAll(true)}
                  className="text-[11px] text-rose-500 font-semibold"
                >
                  清空账单
                </button>
              )}
              {filteredEntries.length > 5 && (
                <button
                  onClick={() => setShowAllRows((v) => !v)}
                  className="text-xs text-[#7D756F] font-medium"
                >
                  {showAllRows ? '收起' : '全部账单 >'}
                </button>
              )}
            </div>
          </div>

          <div className="divide-y divide-[#F3EFE6]">
            {displayedEntries.map((item) => {
              const meta = getCatMeta(item.category);
              return (
                <div key={item.id} className="py-2.5 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onUpdateEntry && openEditEntry(item)}
                    className="flex items-center gap-3 min-w-0 flex-1 text-left"
                  >
                    <span
                      className={`w-10 h-10 rounded-xl ${meta.boxBg} border-[1.5px] border-[#3A2E33]/65 flex items-center justify-center text-lg shrink-0`}
                    >
                      {meta.emoji}
                    </span>
                    <div className="min-w-0">
                      <p className="text-[13px] font-bold text-[#2D2622] truncate">{item.category}</p>
                      <p className="text-[11px] text-[#8C837C] truncate">
                        {formatDateLabel(item.date)} {item.time} · {item.note}
                      </p>
                    </div>
                  </button>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span
                      className={`text-[15px] font-extrabold ${
                        item.type === 'income' ? 'text-[#DE5A4A]' : 'text-[#2D2622]'
                      }`}
                    >
                      {hideAmount
                        ? '****'
                        : `${item.type === 'income' ? '+' : '-'}${item.amount.toLocaleString('zh-CN', {
                            minimumFractionDigits: 2,
                          })}`}
                    </span>
                    <button
                      onClick={() => onDeleteEntry(item.id)}
                      className="text-[#C8C0B8] hover:text-rose-500 p-1"
                      title="删除记录"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
            {displayedEntries.length === 0 && (
              <div className="py-6 text-center space-y-2.5">
                <p className="text-xs text-[#8C837C]">
                  {activeCatFilter === 'all'
                    ? '账本干干净净，点击下面按钮开始记你的第一笔吧~'
                    : `「${activeCatFilter}」下暂时还没有记录哦~`}
                </p>
                <button
                  onClick={() => setShowManualModal(true)}
                  className="inline-flex items-center gap-1 px-4 py-2 rounded-full bg-[#24293E] text-white text-xs font-bold"
                >
                  <Plus className="w-3.5 h-3.5 text-[#FDE08D]" />
                  立即新记一笔
                </button>
              </div>
            )}
          </div>

          {filteredEntries.length > 5 && (
            <div className="flex justify-center pt-1">
              <button
                onClick={() => setShowAllRows((v) => !v)}
                className="px-4 py-1 rounded-full bg-[#F7F6F2] border border-[#3A2E33]/15 text-[11px] font-medium text-[#6E655E]"
              >
                {showAllRows ? '收起记录 ⌃' : '查看更多记录 ⌄'}
              </button>
            </div>
          )}
        </div>

        {/* Bottom Sky-Blue Action Banner */}
        <div className="rounded-[22px] bg-gradient-to-r from-[#EBF4FF] via-[#F2F7FF] to-[#E5F0FF] border-[1.5px] border-[#3A2E33]/75 p-3.5 flex items-center justify-between gap-2 shadow-[0_3px_0_rgba(58,46,51,0.08)]">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-[#FFF6D6] border border-[#3A2E33]/50 flex items-center justify-center text-lg shrink-0">
              ✏️
            </span>
            <div className="min-w-0">
              <p className="text-xs font-extrabold text-[#2D2622] truncate">记一笔，让生活更有序！</p>
              <p className="text-[10px] text-[#7D756F] truncate">传截图自动预分类，或点右侧记账</p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              onClick={() => fileInputRef.current?.click()}
              className="px-2.5 py-2 rounded-full bg-white border-[1.5px] border-[#3A2E33]/80 text-[#2D2622] text-[11px] font-bold flex items-center gap-1 active:scale-95 transition"
            >
              <Camera className="w-3.5 h-3.5 text-[#E08A1E]" />
              传截图
            </button>
            <button
              onClick={() => setShowManualModal(true)}
              className="px-3.5 py-2 rounded-full bg-[#24293E] text-white text-[11px] font-bold flex items-center gap-1 active:scale-95 transition"
            >
              <Plus className="w-3.5 h-3.5" />
              记一笔
            </button>
          </div>
        </div>
      </div>

      {/* Manual Entry Modal */}
      {showManualModal && (
        <div className="fixed inset-0 z-50 bg-black/35 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-4">
          <form
            onSubmit={submitManual}
            className="w-full max-w-md bg-white rounded-3xl border-[1.5px] border-[#3A2E33]/80 p-5 space-y-3.5 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-extrabold text-base text-[#2D2622]">
                {editingEntry ? '修改账单记录' : '记一笔'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setShowManualModal(false);
                  setEditingEntry(null);
                }}
                className="text-xs text-[#7D756F]"
              >
                取消
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2 bg-[#FAF9F5] p-1 rounded-2xl border border-[#3A2E33]/15">
              {(['expense', 'income'] as const).map((t) => (
                <button
                  type="button"
                  key={t}
                  onClick={() => {
                    setMType(t);
                    if (t === 'income') setMCat('工资收入');
                  }}
                  className={`py-2 rounded-xl text-xs font-bold ${
                    mType === t ? 'bg-[#24293E] text-white' : 'text-[#7D756F]'
                  }`}
                >
                  {t === 'expense' ? '支出' : '收入'}
                </button>
              ))}
            </div>
            <input
              type="number"
              inputMode="decimal"
              step="0.01"
              autoFocus
              value={mAmount}
              onChange={(e) => setMAmount(e.target.value)}
              placeholder="输入金额（元）"
              className="w-full rounded-2xl bg-[#FAF9F5] border border-[#3A2E33]/25 p-3 text-lg font-extrabold text-[#2D2622]"
              required
            />
            <div className="flex flex-wrap gap-1.5">
              {[10, 20, 35, 50, 100, 200].map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => setMAmount(String(q))}
                  className="px-2.5 py-1 rounded-full bg-[#FFF7DC] border border-[#3A2E33]/15 text-[11px] font-bold text-[#6E5620]"
                >
                  ¥{q}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {CATEGORIES.map((c) => (
                <button
                  key={c.key}
                  type="button"
                  onClick={() => setMCat(c.key)}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold border ${
                    mCat === c.key
                      ? 'bg-[#24293E] text-white border-[#24293E]'
                      : 'bg-white text-[#4E4640] border-[#3A2E33]/20'
                  }`}
                >
                  {c.emoji} {c.key}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="date"
                value={mDate}
                onChange={(e) => setMDate(e.target.value)}
                className="rounded-xl bg-[#FAF9F5] border border-[#3A2E33]/20 p-2.5 text-xs"
              />
              <input
                type="text"
                value={mNote}
                onChange={(e) => setMNote(e.target.value)}
                placeholder="备注（如：沙拉轻食）"
                className="rounded-xl bg-[#FAF9F5] border border-[#3A2E33]/20 p-2.5 text-xs"
              />
            </div>
            <button
              type="submit"
              className="w-full py-3 rounded-2xl bg-[#24293E] text-white font-bold text-sm"
            >
              确认记账
            </button>
          </form>
        </div>
      )}

      {/* Confirm Clear All Modal */}
      {confirmClearAll && (
        <div className="fixed inset-0 z-50 bg-black/35 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="w-full max-w-xs bg-white rounded-3xl border-[1.5px] border-[#3A2E33]/80 p-5 space-y-3 shadow-xl animate-pop-in">
            <h3 className="font-extrabold text-base text-[#2D2622]">确认清空全部账单？</h3>
            <p className="text-xs text-[#7D756F]">清空后所有账单记录将归零，方便你从头记账，操作不可撤销。</p>
            <div className="flex gap-2">
              <button
                onClick={() => setConfirmClearAll(false)}
                className="flex-1 py-2.5 rounded-xl bg-gray-100 text-xs font-semibold text-[#5E5449]"
              >
                取消
              </button>
              <button
                onClick={() => {
                  onClearAllEntries?.();
                  setConfirmClearAll(false);
                }}
                className="flex-1 py-2.5 rounded-xl bg-rose-500 text-white text-xs font-bold"
              >
                确认清空
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Floating Quick Add Button */}
      <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-40 pointer-events-none w-full max-w-md px-4 flex justify-end">
        <button
          onClick={() => openAddManual('expense')}
          className="pointer-events-auto px-4 py-3 rounded-full bg-gradient-to-r from-[#FF8DA1] to-[#F45D7D] text-white text-xs font-extrabold flex items-center gap-1.5 shadow-[0_8px_24px_rgba(244,93,125,0.45)]"
        >
          <Plus className="w-4 h-4" />
          新记一笔
        </button>
      </div>

      {/* Budget Modal */}
      {showBudgetModal && (
        <div className="fixed inset-0 z-50 bg-black/35 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-white rounded-3xl border-[1.5px] border-[#3A2E33]/80 p-5 space-y-3 shadow-xl">
            <h3 className="font-extrabold text-base text-[#2D2622]">设置本月预算（元）</h3>
            <input
              type="number"
              value={budgetDraft}
              onChange={(e) => setBudgetDraft(e.target.value)}
              className="w-full rounded-2xl bg-[#FAF9F5] border border-[#3A2E33]/25 p-3 text-base font-extrabold"
            />
            <div className="flex gap-2">
              <button
                onClick={() => setShowBudgetModal(false)}
                className="flex-1 py-2.5 rounded-xl bg-gray-100 text-xs font-semibold"
              >
                取消
              </button>
              <button
                onClick={() => {
                  const n = Number(budgetDraft);
                  if (n > 0) onUpdateBudget(n);
                  setShowBudgetModal(false);
                }}
                className="flex-1 py-2.5 rounded-xl bg-[#24293E] text-white text-xs font-bold"
              >
                保存预算
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
