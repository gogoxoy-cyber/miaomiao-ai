import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Camera,
  Check,
  Droplets,
  Flame,
  ImagePlus,
  Pencil,
  Plus,
  Salad,
  Settings2,
  Sparkles,
  Trash2,
  Utensils,
  X,
} from 'lucide-react';
import {
  AiConfig,
  DailyWaterLog,
  MealType,
  NutritionEntry,
  NutritionGoals,
} from '../types';
import {
  compressImageFileToDataUrl,
  estimateMealTextWithAi,
  getLocalDateOffsetStr,
  parseMealPhotoWithAi,
  triggerHaptic,
} from '../utils/standaloneAi';

interface NutritionViewProps {
  entries: NutritionEntry[];
  waterLogs: DailyWaterLog[];
  goals: NutritionGoals;
  aiConfig: AiConfig;
  onAddEntry: (entry: Omit<NutritionEntry, 'id'>) => void;
  onUpdateEntry?: (id: string, patch: Partial<NutritionEntry>) => void;
  onDeleteEntry: (id: string) => void;
  onUpdateWater: (date: string, cups: number) => void;
  onUpdateGoals: (goals: NutritionGoals) => void;
  onClose: () => void;
}

const MEAL_TYPES: MealType[] = ['早餐', '午餐', '晚餐', '加餐'];

const QUICK_FOODS: Array<{
  name: string;
  mealType: MealType;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
  nutrients: string[];
}> = [
  { name: '水煮蛋 2个 + 牛奶', mealType: '早餐', calories: 290, protein: 21, carbs: 14, fat: 16, fiber: 0, nutrients: ['优质蛋白', '钙', '维生素B2'] },
  { name: '冰拿铁（无糖）', mealType: '加餐', calories: 130, protein: 7, carbs: 11, fat: 6, fiber: 0, nutrients: ['钙', '咖啡因提神'] },
  { name: '鸡胸肉轻食沙拉', mealType: '午餐', calories: 380, protein: 34, carbs: 26, fat: 14, fiber: 7, nutrients: ['高蛋白', '膳食纤维', '维生素A/C'] },
  { name: '番茄牛肉面', mealType: '午餐', calories: 560, protein: 26, carbs: 74, fat: 17, fiber: 4, nutrients: ['铁', '优质碳水', '番茄红素'] },
  { name: '酸奶燕麦蓝莓碗', mealType: '早餐', calories: 310, protein: 14, carbs: 46, fat: 8, fiber: 6, nutrients: ['益生菌', '花青素', '膳食纤维'] },
  { name: '清蒸鱼 + 青菜 + 米饭', mealType: '晚餐', calories: 470, protein: 32, carbs: 54, fat: 12, fiber: 5, nutrients: ['Omega-3', '优质蛋白', '钾/叶酸'] },
];

interface PhotoAnalysisDraft {
  photoUrl: string;
  foodName: string;
  mealType: MealType;
  detectedItems: string[];
  nutrients: string[];
  calories: string;
  protein: string;
  carbs: string;
  fat: string;
  fiber: string;
  aiTip: string;
}

function getDateOffset(daysAgo: number): string {
  return getLocalDateOffsetStr(daysAgo);
}

export const NutritionView: React.FC<NutritionViewProps> = ({
  entries,
  waterLogs,
  goals,
  aiConfig,
  onAddEntry,
  onUpdateEntry,
  onDeleteEntry,
  onUpdateWater,
  onUpdateGoals,
  onClose,
}) => {
  const [selectedDate, setSelectedDate] = useState(getDateOffset(0));
  const [analyzing, setAnalyzing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [photoDraft, setPhotoDraft] = useState<PhotoAnalysisDraft | null>(null);
  const [showManualModal, setShowManualModal] = useState(false);
  const [editingEntryId, setEditingEntryId] = useState<string | null>(null);
  const [showGoalModal, setShowGoalModal] = useState(false);
  const [lightboxPhoto, setLightboxPhoto] = useState<string | null>(null);

  // Manual form states
  const [mMealType, setMMealType] = useState<MealType>('午餐');
  const [mName, setMName] = useState('');
  const [mCal, setMCal] = useState('');
  const [mProtein, setMProtein] = useState('');
  const [mCarbs, setMCarbs] = useState('');
  const [mFat, setMFat] = useState('');
  const [mFiber, setMFiber] = useState('');
  const [mNote, setMNote] = useState('');
  const [estimatingText, setEstimatingText] = useState(false);
  const [mAiTip, setMAiTip] = useState('');
  const [mNutrients, setMNutrients] = useState<string[]>([]);

  // Goal edit states
  const [gCal, setGCal] = useState(String(goals.calories));
  const [gPro, setGPro] = useState(String(goals.protein));
  const [gCarbs, setGCarbs] = useState(String(goals.carbs));
  const [gFat, setGFat] = useState(String(goals.fat));
  const [gWater, setGWater] = useState(String(goals.waterCups));

  const cameraInputRef = useRef<HTMLInputElement>(null);
  const albumInputRef = useRef<HTMLInputElement>(null);

  const dayEntries = useMemo(
    () => entries.filter((e) => e.date === selectedDate),
    [entries, selectedDate]
  );

  const totals = useMemo(() => {
    return dayEntries.reduce(
      (acc, cur) => ({
        calories: acc.calories + cur.calories,
        protein: acc.protein + cur.protein,
        carbs: acc.carbs + cur.carbs,
        fat: acc.fat + cur.fat,
        fiber: acc.fiber + (cur.fiber || 0),
      }),
      { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 }
    );
  }, [dayEntries]);

  const waterCups = waterLogs.find((w) => w.date === selectedDate)?.cups ?? 0;
  const remainingKcal = goals.calories - totals.calories;

  const last7Calories = useMemo(() => {
    return Array.from({ length: 7 }, (_, idx) => {
      const date = getDateOffset(6 - idx);
      const kcal = entries
        .filter((e) => e.date === date)
        .reduce((sum, e) => sum + e.calories, 0);
      return { date, label: date.slice(5), kcal };
    });
  }, [entries]);
  const max7Kcal = Math.max(goals.calories, ...last7Calories.map((d) => d.kcal), 1);

  const openEditMeal = (item: NutritionEntry) => {
    setEditingEntryId(item.id);
    setMMealType(item.mealType);
    setMName(item.foodName);
    setMCal(String(item.calories));
    setMProtein(String(item.protein));
    setMCarbs(String(item.carbs));
    setMFat(String(item.fat));
    setMFiber(String(item.fiber || 0));
    setMNote(item.note || '');
    setMAiTip(item.aiTip || '');
    setMNutrients(item.nutrients || []);
    setShowManualModal(true);
  };

  const openNewManualMeal = () => {
    setEditingEntryId(null);
    setMName('');
    setMCal('');
    setMProtein('');
    setMCarbs('');
    setMFat('');
    setMFiber('');
    setMNote('');
    setMAiTip('');
    setMNutrients([]);
    setShowManualModal(true);
  };

  const calPct = Math.min(100, Math.round((totals.calories / Math.max(1, goals.calories)) * 100));
  const proPct = Math.min(100, Math.round((totals.protein / Math.max(1, goals.protein)) * 100));
  const carbPct = Math.min(100, Math.round((totals.carbs / Math.max(1, goals.carbs)) * 100));
  const fatPct = Math.min(100, Math.round((totals.fat / Math.max(1, goals.fat)) * 100));

  const handleAnalyzePhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setAnalyzing(true);
    try {
      // Compress for fast DeepSeek-V4.1-Flash vision (~0.6s!) and lightweight storage
      const dataUrl = await compressImageFileToDataUrl(file, 960, 0.8);
      const aiRes = await parseMealPhotoWithAi(dataUrl, aiConfig);
      if (aiRes) {
        setPhotoDraft({
          photoUrl: dataUrl,
          foodName: aiRes.foodName,
          mealType: aiRes.mealType,
          detectedItems: aiRes.detectedItems,
          nutrients: aiRes.nutrients,
          calories: String(aiRes.calories),
          protein: String(aiRes.protein),
          carbs: String(aiRes.carbs),
          fat: String(aiRes.fat),
          fiber: String(aiRes.fiber),
          aiTip: aiRes.aiTip,
        });
      } else {
        const hour = new Date().getHours();
        const mealGuess: MealType =
          hour < 10 ? '早餐' : hour < 15 ? '午餐' : hour < 21 ? '晚餐' : '加餐';
        setPhotoDraft({
          photoUrl: dataUrl,
          foodName: '拍照餐食',
          mealType: mealGuess,
          detectedItems: [],
          nutrients: [],
          calories: '400',
          protein: '20',
          carbs: '45',
          fat: '14',
          fiber: '4',
          aiTip: '未能自动连上视觉识别，你可以核对修改食物名和热量后保存~',
        });
        setErrorMsg('网络波动或暂未配置 AI 密钥，已保留餐食照片，可直接核对后保存。');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '读取食物照片失败');
    } finally {
      setAnalyzing(false);
      e.target.value = '';
    }
  };

  const confirmPhotoDraft = () => {
    if (!photoDraft) return;
    const now = new Date();
    onAddEntry({
      date: selectedDate,
      time: `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`,
      mealType: photoDraft.mealType,
      foodName: photoDraft.foodName.trim() || '拍照餐食',
      detectedItems: photoDraft.detectedItems,
      nutrients: photoDraft.nutrients,
      calories: Math.max(0, Math.round(Number(photoDraft.calories) || 0)),
      protein: Math.max(0, Math.round(Number(photoDraft.protein) || 0)),
      carbs: Math.max(0, Math.round(Number(photoDraft.carbs) || 0)),
      fat: Math.max(0, Math.round(Number(photoDraft.fat) || 0)),
      fiber: Math.max(0, Math.round(Number(photoDraft.fiber) || 0)),
      photoUrl: photoDraft.photoUrl,
      aiTip: photoDraft.aiTip,
    });
    setPhotoDraft(null);
  };

  const handleEstimateMealText = async () => {
    if (!mName.trim() || estimatingText) return;
    setEstimatingText(true);
    try {
      const est = await estimateMealTextWithAi(mName, aiConfig);
      if (est) {
        setMMealType(est.mealType);
        setMName(est.foodName);
        setMCal(String(est.calories));
        setMProtein(String(est.protein));
        setMCarbs(String(est.carbs));
        setMFat(String(est.fat));
        setMFiber(String(est.fiber));
        setMNutrients(est.nutrients);
        setMAiTip(est.aiTip);
        triggerHaptic('success');
      }
    } finally {
      setEstimatingText(false);
    }
  };

  const submitManual = (e: React.FormEvent) => {
    e.preventDefault();
    if (!mName.trim()) return;
    const payload = {
      mealType: mMealType,
      foodName: mName.trim(),
      nutrients: mNutrients.length > 0 ? mNutrients : undefined,
      calories: Math.max(0, Math.round(Number(mCal) || 0)),
      protein: Math.max(0, Math.round(Number(mProtein) || 0)),
      carbs: Math.max(0, Math.round(Number(mCarbs) || 0)),
      fat: Math.max(0, Math.round(Number(mFat) || 0)),
      fiber: Math.max(0, Math.round(Number(mFiber) || 0)),
      aiTip: mAiTip || undefined,
      note: mNote.trim() || undefined,
    };
    if (editingEntryId && onUpdateEntry) {
      onUpdateEntry(editingEntryId, payload);
    } else {
      const now = new Date();
      onAddEntry({
        date: selectedDate,
        time: `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`,
        ...payload,
      });
    }
    triggerHaptic('success');
    setEditingEntryId(null);
    setMName('');
    setMCal('');
    setMProtein('');
    setMCarbs('');
    setMFat('');
    setMFiber('');
    setMNote('');
    setMAiTip('');
    setMNutrients([]);
    setShowManualModal(false);
  };

  const saveGoals = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateGoals({
      calories: Math.max(800, Math.round(Number(gCal) || 1800)),
      protein: Math.max(20, Math.round(Number(gPro) || 75)),
      carbs: Math.max(50, Math.round(Number(gCarbs) || 210)),
      fat: Math.max(20, Math.round(Number(gFat) || 55)),
      waterCups: Math.max(1, Math.round(Number(gWater) || 8)),
    });
    setShowGoalModal(false);
  };

  const dayTabs = [
    { label: '今天', date: getDateOffset(0) },
    { label: '昨天', date: getDateOffset(1) },
    { label: '前天', date: getDateOffset(2) },
  ];

  return (
    <div className="fixed inset-0 z-40 bg-gradient-to-b from-[#FFFDF7] via-[#FFF6F2] to-[#FFF2F5] overflow-y-auto">
      <div className="max-w-md mx-auto px-4 pt-safe pb-20 space-y-4">
        {/* Header */}
        <div className="flex items-center justify-between pt-2">
          <button
            onClick={onClose}
            className="flex items-center gap-1 text-sm font-bold text-[#3A2E33] px-3 py-1.5 rounded-full bg-white border border-orange-100 shadow-xs"
          >
            <ArrowLeft className="w-4 h-4" />
            营养记录 · AI 看图识餐
          </button>
          <button
            onClick={() => setShowGoalModal(true)}
            className="flex items-center gap-1 px-3 py-1.5 rounded-full bg-white text-xs font-semibold text-[#D97B29] border border-orange-100 shadow-xs"
          >
            <Settings2 className="w-3.5 h-3.5" />
            目标设置
          </button>
        </div>

        {/* Date Switcher */}
        <div className="grid grid-cols-3 gap-2">
          {dayTabs.map((t) => (
            <button
              key={t.date}
              onClick={() => setSelectedDate(t.date)}
              className={`py-2 rounded-2xl text-xs font-bold transition ${
                selectedDate === t.date
                  ? 'bg-gradient-to-r from-[#FF9359] to-[#F45D7D] text-white shadow-sm'
                  : 'bg-white text-[#7A6B70] border border-orange-100/80'
              }`}
            >
              {t.label} · {t.date.slice(5)}
            </button>
          ))}
        </div>

        {/* Hidden Camera & Album File Inputs */}
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={handleAnalyzePhoto}
          className="hidden"
        />
        <input
          ref={albumInputRef}
          type="file"
          accept="image/*"
          onChange={handleAnalyzePhoto}
          className="hidden"
        />

        {/* Primary Photo-to-Nutrition CTA Bar */}
        <div className="grid grid-cols-2 gap-2.5">
          <button
            onClick={() => cameraInputRef.current?.click()}
            disabled={analyzing}
            className="py-3.5 px-3 rounded-2xl bg-gradient-to-r from-[#FF8B5E] to-[#F45D7D] text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-md disabled:opacity-60"
          >
            <Camera className="w-4 h-4" />
            <span>拍照分析食物营养</span>
          </button>
          <button
            onClick={() => albumInputRef.current?.click()}
            disabled={analyzing}
            className="py-3.5 px-3 rounded-2xl bg-white border-2 border-[#FF9B71]/40 text-[#D96B27] font-bold text-xs flex items-center justify-center gap-1.5 shadow-xs disabled:opacity-60"
          >
            <ImagePlus className="w-4 h-4" />
            <span>相册选餐图分析</span>
          </button>
        </div>

        {/* Analyzing Spinner */}
        {analyzing && (
          <div className="soft-card p-4 bg-gradient-to-r from-[#FFF7EC] to-[#FFF0F5] border border-orange-200 flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-white flex items-center justify-center shadow-xs shrink-0">
              <Sparkles className="w-5 h-5 text-[#F45D7D] animate-spin" />
            </div>
            <div>
              <p className="text-xs font-extrabold text-[#3A2E33]">DeepSeek 正在识别照片里的食物...</p>
              <p className="text-[11px] text-[#7A6B70] mt-0.5">
                正在分析食材清单、热量、蛋白/碳水/脂肪与维生素亮点
              </p>
            </div>
          </div>
        )}

        {errorMsg && (
          <div className="rounded-2xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-800">
            {errorMsg}
          </div>
        )}

        {/* AI Photo Analysis Result Card (Editable before saving!) */}
        {photoDraft && (
          <div className="soft-card p-4 border-2 border-[#FF9B71]/50 bg-white space-y-3 animate-pop-in">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold text-[#F45D7D] flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5" /> AI 食物与营养分析完成
              </span>
              <button
                onClick={() => setPhotoDraft(null)}
                className="text-xs text-[#8E7F85] flex items-center gap-0.5"
              >
                <X className="w-3.5 h-3.5" /> 取消
              </button>
            </div>

            <div className="flex gap-3">
              <img
                src={photoDraft.photoUrl}
                alt="餐食照片"
                onClick={() => setLightboxPhoto(photoDraft.photoUrl)}
                className="w-24 h-24 rounded-2xl object-cover border border-orange-100 shrink-0 cursor-pointer"
              />
              <div className="flex-1 min-w-0 space-y-1.5">
                <input
                  type="text"
                  value={photoDraft.foodName}
                  onChange={(e) => setPhotoDraft({ ...photoDraft, foodName: e.target.value })}
                  className="w-full text-sm font-extrabold text-[#3A2E33] bg-[#FFF8F4] rounded-xl px-2.5 py-1.5 border border-orange-100"
                />
                <div className="flex flex-wrap gap-1">
                  {MEAL_TYPES.map((mt) => (
                    <button
                      key={mt}
                      type="button"
                      onClick={() => setPhotoDraft({ ...photoDraft, mealType: mt })}
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        photoDraft.mealType === mt
                          ? 'bg-[#F45D7D] text-white'
                          : 'bg-[#FFF3F6] text-[#7A6B70]'
                      }`}
                    >
                      {mt}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Detected Food Ingredients */}
            {photoDraft.detectedItems.length > 0 && (
              <div className="rounded-2xl bg-[#FFF9F4] p-3 space-y-1.5">
                <p className="text-[11px] font-bold text-[#3A2E33]">🍽️ 图中识别出的食物：</p>
                <div className="flex flex-wrap gap-1.5">
                  {photoDraft.detectedItems.map((item, idx) => (
                    <span
                      key={idx}
                      className="px-2.5 py-1 rounded-full bg-white border border-orange-100 text-[11px] font-semibold text-[#5A4B50]"
                    >
                      {item}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Key Vitamins & Nutrients Highlights */}
            {photoDraft.nutrients.length > 0 && (
              <div className="rounded-2xl bg-[#F3FBF6] p-3 space-y-1.5">
                <p className="text-[11px] font-bold text-[#1E7A4D]">✨ 富含主要营养素：</p>
                <div className="flex flex-wrap gap-1.5">
                  {photoDraft.nutrients.map((nut, idx) => (
                    <span
                      key={idx}
                      className="px-2.5 py-0.5 rounded-full bg-white border border-emerald-200/70 text-[10px] font-bold text-[#28A066]"
                    >
                      {nut}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Editable Macros */}
            <div className="grid grid-cols-5 gap-1.5 text-center text-[10px]">
              <label className="rounded-xl bg-[#FFF3F6] p-1.5 block">
                <span className="text-[#8E7F85] block">热量kcal</span>
                <input
                  type="number"
                  value={photoDraft.calories}
                  onChange={(e) => setPhotoDraft({ ...photoDraft, calories: e.target.value })}
                  className="w-full text-center font-extrabold text-xs text-[#F45D7D] bg-transparent mt-0.5 focus:outline-none"
                />
              </label>
              <label className="rounded-xl bg-[#F4F0FF] p-1.5 block">
                <span className="text-[#8E7F85] block">蛋白(g)</span>
                <input
                  type="number"
                  value={photoDraft.protein}
                  onChange={(e) => setPhotoDraft({ ...photoDraft, protein: e.target.value })}
                  className="w-full text-center font-extrabold text-xs text-[#7A5AF8] bg-transparent mt-0.5 focus:outline-none"
                />
              </label>
              <label className="rounded-xl bg-[#FFF7E6] p-1.5 block">
                <span className="text-[#8E7F85] block">碳水(g)</span>
                <input
                  type="number"
                  value={photoDraft.carbs}
                  onChange={(e) => setPhotoDraft({ ...photoDraft, carbs: e.target.value })}
                  className="w-full text-center font-extrabold text-xs text-[#D98218] bg-transparent mt-0.5 focus:outline-none"
                />
              </label>
              <label className="rounded-xl bg-[#EEF9FF] p-1.5 block">
                <span className="text-[#8E7F85] block">脂肪(g)</span>
                <input
                  type="number"
                  value={photoDraft.fat}
                  onChange={(e) => setPhotoDraft({ ...photoDraft, fat: e.target.value })}
                  className="w-full text-center font-extrabold text-xs text-[#0E8AD0] bg-transparent mt-0.5 focus:outline-none"
                />
              </label>
              <label className="rounded-xl bg-[#EEFBF3] p-1.5 block">
                <span className="text-[#8E7F85] block">纤维(g)</span>
                <input
                  type="number"
                  value={photoDraft.fiber}
                  onChange={(e) => setPhotoDraft({ ...photoDraft, fiber: e.target.value })}
                  className="w-full text-center font-extrabold text-xs text-[#28A066] bg-transparent mt-0.5 focus:outline-none"
                />
              </label>
            </div>

            {photoDraft.aiTip && (
              <p className="text-[11px] text-[#5A4B50] bg-[#FAF8FF] rounded-xl px-3 py-2 leading-relaxed">
                💡 {photoDraft.aiTip}
              </p>
            )}

            <button
              onClick={confirmPhotoDraft}
              className="w-full py-3 rounded-2xl bg-gradient-to-r from-[#28A066] to-[#34D399] text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-sm"
            >
              <Check className="w-4 h-4" /> 确认保存到 {selectedDate} 营养记录
            </button>
          </div>
        )}

        {/* Daily Nutrition Summary Card */}
        <div className="soft-card p-4 bg-gradient-to-br from-white via-[#FFF9F4] to-[#FFF2F7] space-y-3.5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-bold text-[#8E7F85] flex items-center gap-1">
                <Flame className="w-3.5 h-3.5 text-[#F45D7D]" /> {selectedDate} 已摄入热量
              </p>
              <div className="flex items-baseline gap-1.5 mt-0.5 flex-wrap">
                <span className="text-3xl font-black text-[#2F272B]">{totals.calories}</span>
                <span className="text-xs font-bold text-[#8E7F85]">
                  / {goals.calories} kcal ({calPct}%)
                </span>
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                    remainingKcal >= 0
                      ? 'bg-[#E7F8F0] text-[#28A066]'
                      : 'bg-rose-50 text-rose-600'
                  }`}
                >
                  {remainingKcal >= 0 ? `还可摄入 ${remainingKcal}` : `超出 ${Math.abs(remainingKcal)}`}
                </span>
              </div>
            </div>
            <button
              onClick={openNewManualMeal}
              className="px-3 py-1.5 rounded-full bg-[#3A2E33] text-white text-[11px] font-bold flex items-center gap-1 shadow-xs shrink-0"
            >
              <Plus className="w-3.5 h-3.5" /> 手动记一餐
            </button>
          </div>

          {/* Calorie Bar */}
          <div className="h-2.5 rounded-full bg-pink-50 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#FF9359] to-[#F45D7D] transition-all duration-500"
              style={{ width: `${calPct}%` }}
            />
          </div>

          {/* 3 Macros + Fiber */}
          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-2xl bg-white/90 p-2.5 space-y-1">
              <div className="flex items-center justify-between text-[10px]">
                <span className="font-bold text-[#7A5AF8]">蛋白质</span>
                <span className="text-[#8E7F85]">{totals.protein}/{goals.protein}g</span>
              </div>
              <div className="h-1.5 rounded-full bg-purple-50 overflow-hidden">
                <div className="h-full bg-[#8B6CE8] rounded-full" style={{ width: `${proPct}%` }} />
              </div>
            </div>
            <div className="rounded-2xl bg-white/90 p-2.5 space-y-1">
              <div className="flex items-center justify-between text-[10px]">
                <span className="font-bold text-[#D98218]">碳水</span>
                <span className="text-[#8E7F85]">{totals.carbs}/{goals.carbs}g</span>
              </div>
              <div className="h-1.5 rounded-full bg-amber-50 overflow-hidden">
                <div className="h-full bg-[#F5A623] rounded-full" style={{ width: `${carbPct}%` }} />
              </div>
            </div>
            <div className="rounded-2xl bg-white/90 p-2.5 space-y-1">
              <div className="flex items-center justify-between text-[10px]">
                <span className="font-bold text-[#0E8AD0]">脂肪</span>
                <span className="text-[#8E7F85]">{totals.fat}/{goals.fat}g</span>
              </div>
              <div className="h-1.5 rounded-full bg-sky-50 overflow-hidden">
                <div className="h-full bg-[#45B8F3] rounded-full" style={{ width: `${fatPct}%` }} />
              </div>
            </div>
          </div>

          {/* Water Tracker */}
          <div className="rounded-2xl bg-[#EEF9FF] border border-sky-100 p-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-white text-[#0E8AD0] flex items-center justify-center shadow-xs">
                <Droplets className="w-4 h-4" />
              </div>
              <div>
                <p className="text-xs font-bold text-[#2D3A45]">
                  今日饮水 {waterCups} / {goals.waterCups} 杯
                </p>
                <p className="text-[10px] text-[#5B7A94]">约 {waterCups * 250} ml（每杯 250ml）</p>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => onUpdateWater(selectedDate, Math.max(0, waterCups - 1))}
                className="w-7 h-7 rounded-full bg-white text-[#0E8AD0] font-bold text-sm border border-sky-200"
              >
                -
              </button>
              <button
                onClick={() => {
                  triggerHaptic('light');
                  onUpdateWater(selectedDate, waterCups + 1);
                }}
                className="px-2.5 h-7 rounded-full bg-[#0E8AD0] text-white font-bold text-[11px] active:scale-95 transition"
              >
                +1杯 💧
              </button>
            </div>
          </div>

          {/* 7-Day Interactive Calorie Trend Bars */}
          <div className="rounded-2xl bg-white/85 border border-orange-100/70 p-3 space-y-2">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-bold text-[#3A2E33]">近 7 天热量趋势（点击切换日期）</span>
              <span className="text-[10px] text-[#8E7F85]">目标 {goals.calories} kcal</span>
            </div>
            <div className="grid grid-cols-7 gap-1.5 items-end h-16">
              {last7Calories.map((d) => {
                const hPct = d.kcal > 0 ? Math.max(14, Math.round((d.kcal / max7Kcal) * 100)) : 8;
                const isSelected = d.date === selectedDate;
                const over = d.kcal > goals.calories;
                return (
                  <button
                    key={d.date}
                    type="button"
                    onClick={() => {
                      triggerHaptic('light');
                      setSelectedDate(d.date);
                    }}
                    className="flex flex-col items-center justify-end gap-1 h-full"
                  >
                    <div className="w-full flex-1 flex items-end">
                      <div
                        className={`w-full rounded-t-md transition-all ${
                          d.kcal === 0
                            ? 'bg-orange-100/70'
                            : over
                            ? 'bg-gradient-to-t from-[#F45D7D] to-[#FF9EB2]'
                            : isSelected
                            ? 'bg-gradient-to-t from-[#FF8B5E] to-[#FFB38A]'
                            : 'bg-gradient-to-t from-[#34D399]/80 to-[#6EE7B7]'
                        } ${isSelected ? 'ring-2 ring-[#F45D7D]/50' : ''}`}
                        style={{ height: `${hPct}%` }}
                      />
                    </div>
                    <span
                      className={`text-[9px] ${
                        isSelected ? 'font-extrabold text-[#F45D7D]' : 'text-[#8E7F85]'
                      }`}
                    >
                      {d.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Today's Meals Timeline */}
        <div className="soft-card p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-[#3A2E33] flex items-center gap-1.5">
              <Salad className="w-4 h-4 text-[#28A066]" /> 当日饮食与营养明细（{dayEntries.length}）
            </h3>
            {totals.fiber > 0 && (
              <span className="text-[10px] font-semibold text-[#28A066] bg-[#E7F8F0] px-2 py-0.5 rounded-full">
                膳食纤维 {totals.fiber}g
              </span>
            )}
          </div>

          {dayEntries.length === 0 ? (
            <div className="py-7 text-center space-y-2">
              <div className="w-12 h-12 rounded-2xl bg-[#FFF4EE] text-[#F28C48] mx-auto flex items-center justify-center">
                <Utensils className="w-6 h-6" />
              </div>
              <p className="text-xs font-bold text-[#3A2E33]">今天还没有饮食记录</p>
              <p className="text-[11px] text-[#8E7F85] leading-relaxed max-w-[240px] mx-auto">
                点上方「拍照分析食物营养」，把每顿吃的拍给我，立刻分析里面有什么食材、含哪些营养素~
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {dayEntries.map((item) => (
                <div
                  key={item.id}
                  className="rounded-2xl bg-[#FFFBF9] border border-orange-100/80 p-3 space-y-2"
                >
                  <div className="flex items-start gap-2.5">
                    {item.photoUrl && (
                      <img
                        src={item.photoUrl}
                        alt={item.foodName}
                        onClick={() => setLightboxPhoto(item.photoUrl!)}
                        className="w-16 h-16 rounded-xl object-cover border border-white shadow-xs shrink-0 cursor-pointer"
                      />
                    )}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#FFEAF0] text-[#F45D7D] font-bold shrink-0">
                            {item.mealType}
                          </span>
                          <span className="text-xs font-extrabold text-[#3A2E33] truncate">
                            {item.foodName}
                          </span>
                        </div>
                        <div className="flex items-center gap-0.5 shrink-0">
                          {onUpdateEntry && (
                            <button
                              type="button"
                              onClick={() => openEditMeal(item)}
                              className="p-1 text-[#C2B3B8] hover:text-[#F45D7D]"
                              title="编辑餐食"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            onClick={() => onDeleteEntry(item.id)}
                            className="p-1 text-[#C2B3B8] hover:text-[#F45D7D]"
                            title="删除餐食"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      <p className="text-[10px] text-[#8E7F85] mt-0.5">
                        {item.time} · <strong className="text-[#F45D7D]">{item.calories} kcal</strong> · 蛋白 {item.protein}g · 碳水 {item.carbs}g · 脂肪 {item.fat}g
                        {item.fiber ? ` · 纤维 ${item.fiber}g` : ''}
                      </p>
                    </div>
                  </div>

                  {item.detectedItems && item.detectedItems.length > 0 && (
                    <div className="flex flex-wrap gap-1 pt-0.5">
                      {item.detectedItems.map((f, i) => (
                        <span
                          key={i}
                          className="text-[10px] px-2 py-0.5 rounded-full bg-white border border-orange-100 text-[#6B5B61]"
                        >
                          🍽️ {f}
                        </span>
                      ))}
                    </div>
                  )}

                  {item.nutrients && item.nutrients.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {item.nutrients.map((n, i) => (
                        <span
                          key={i}
                          className="text-[10px] px-2 py-0.5 rounded-full bg-[#EEFBF3] text-[#1E7A4D] font-semibold"
                        >
                          ✓ {n}
                        </span>
                      ))}
                    </div>
                  )}

                  {item.aiTip && (
                    <p className="text-[11px] text-[#5A4B50] bg-white rounded-xl px-2.5 py-1.5 border border-pink-50">
                      💡 {item.aiTip}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Manual Meal Modal */}
      {showManualModal && (
        <div className="fixed inset-0 z-50 bg-black/35 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-4">
          <form
            onSubmit={submitManual}
            className="w-full max-w-md bg-white rounded-3xl p-5 space-y-3 shadow-xl max-h-[85vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-base text-[#3A2E33]">
                {editingEntryId ? '编辑饮食记录' : '手动记录一餐'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setEditingEntryId(null);
                  setShowManualModal(false);
                }}
                className="text-xs text-[#8E7F85]"
              >
                取消
              </button>
            </div>

            {/* Quick Presets */}
            <div className="space-y-1.5">
              <p className="text-[11px] text-[#8E7F85]">常见餐食一键填入：</p>
              <div className="flex flex-wrap gap-1.5">
                {QUICK_FOODS.map((qf) => (
                  <button
                    key={qf.name}
                    type="button"
                    onClick={() => {
                      setMMealType(qf.mealType);
                      setMName(qf.name);
                      setMCal(String(qf.calories));
                      setMProtein(String(qf.protein));
                      setMCarbs(String(qf.carbs));
                      setMFat(String(qf.fat));
                      setMFiber(String(qf.fiber));
                    }}
                    className="px-2.5 py-1 rounded-full bg-[#FFF6F2] border border-orange-100 text-[10px] font-semibold text-[#6B5B61]"
                  >
                    {qf.name}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-4 gap-1.5">
              {MEAL_TYPES.map((mt) => (
                <button
                  key={mt}
                  type="button"
                  onClick={() => setMMealType(mt)}
                  className={`py-2 rounded-xl text-xs font-bold ${
                    mMealType === mt
                      ? 'bg-[#F45D7D] text-white'
                      : 'bg-[#FFF5F7] text-[#7A6B70]'
                  }`}
                >
                  {mt}
                </button>
              ))}
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                required
                value={mName}
                onChange={(e) => setMName(e.target.value)}
                placeholder="输入吃了什么（如：番茄牛肉面加煎蛋）"
                className="flex-1 rounded-xl bg-[#FFF8F6] border border-pink-100 p-2.5 text-sm"
              />
              <button
                type="button"
                onClick={handleEstimateMealText}
                disabled={!mName.trim() || estimatingText}
                className="px-3 rounded-xl bg-[#FFF0F5] border border-pink-200 text-[#F45D7D] text-xs font-bold shrink-0 flex items-center gap-1 disabled:opacity-45"
              >
                <Sparkles className={`w-3.5 h-3.5 ${estimatingText ? 'animate-spin' : ''}`} />
                {estimatingText ? '估算中' : 'AI估算'}
              </button>
            </div>
            {mAiTip && (
              <p className="text-[11px] text-[#5A4B50] bg-[#F3FBF6] border border-emerald-100 rounded-xl px-2.5 py-1.5">
                💡 {mAiTip}
              </p>
            )}

            <div className="grid grid-cols-2 gap-2 text-xs">
              <label className="space-y-1">
                <span className="text-[#8E7F85]">热量（kcal）</span>
                <input type="number" min={0} value={mCal} onChange={(e) => setMCal(e.target.value)} placeholder="如 420" className="w-full rounded-xl bg-[#FFF8F6] border border-pink-100 p-2" />
              </label>
              <label className="space-y-1">
                <span className="text-[#8E7F85]">蛋白质（g）</span>
                <input type="number" min={0} value={mProtein} onChange={(e) => setMProtein(e.target.value)} placeholder="如 25" className="w-full rounded-xl bg-[#FFF8F6] border border-pink-100 p-2" />
              </label>
              <label className="space-y-1">
                <span className="text-[#8E7F85]">碳水（g）</span>
                <input type="number" min={0} value={mCarbs} onChange={(e) => setMCarbs(e.target.value)} placeholder="如 50" className="w-full rounded-xl bg-[#FFF8F6] border border-pink-100 p-2" />
              </label>
              <label className="space-y-1">
                <span className="text-[#8E7F85]">脂肪（g）</span>
                <input type="number" min={0} value={mFat} onChange={(e) => setMFat(e.target.value)} placeholder="如 14" className="w-full rounded-xl bg-[#FFF8F6] border border-pink-100 p-2" />
              </label>
            </div>

            <button
              type="submit"
              className="w-full py-3 rounded-2xl bg-gradient-to-r from-[#FF8B5E] to-[#F45D7D] text-white font-bold text-sm"
            >
              保存到营养记录
            </button>
          </form>
        </div>
      )}

      {/* Goals Modal */}
      {showGoalModal && (
        <div className="fixed inset-0 z-50 bg-black/35 backdrop-blur-[2px] flex items-center justify-center p-4">
          <form onSubmit={saveGoals} className="w-full max-w-md bg-white rounded-3xl p-5 space-y-3 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-base">每日营养目标</h3>
              <button type="button" onClick={() => setShowGoalModal(false)} className="text-xs text-[#8E7F85]">
                取消
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <label className="space-y-1">
                <span className="text-[#8E7F85]">每日热量目标 (kcal)</span>
                <input type="number" value={gCal} onChange={(e) => setGCal(e.target.value)} className="w-full rounded-xl bg-[#FFF8F6] border border-pink-100 p-2" />
              </label>
              <label className="space-y-1">
                <span className="text-[#8E7F85]">每日饮水 (杯)</span>
                <input type="number" value={gWater} onChange={(e) => setGWater(e.target.value)} className="w-full rounded-xl bg-[#FFF8F6] border border-pink-100 p-2" />
              </label>
              <label className="space-y-1">
                <span className="text-[#8E7F85]">蛋白质 (g)</span>
                <input type="number" value={gPro} onChange={(e) => setGPro(e.target.value)} className="w-full rounded-xl bg-[#FFF8F6] border border-pink-100 p-2" />
              </label>
              <label className="space-y-1">
                <span className="text-[#8E7F85]">碳水 (g)</span>
                <input type="number" value={gCarbs} onChange={(e) => setGCarbs(e.target.value)} className="w-full rounded-xl bg-[#FFF8F6] border border-pink-100 p-2" />
              </label>
              <label className="space-y-1 col-span-2">
                <span className="text-[#8E7F85]">脂肪 (g)</span>
                <input type="number" value={gFat} onChange={(e) => setGFat(e.target.value)} className="w-full rounded-xl bg-[#FFF8F6] border border-pink-100 p-2" />
              </label>
            </div>
            <button type="submit" className="w-full py-3 rounded-2xl bg-[#F45D7D] text-white font-bold text-sm">
              保存目标
            </button>
          </form>
        </div>
      )}

      {/* Lightbox */}
      {lightboxPhoto && (
        <div
          onClick={() => setLightboxPhoto(null)}
          className="fixed inset-0 z-[70] bg-black/90 flex items-center justify-center p-4"
        >
          <img src={lightboxPhoto} alt="食物大图" className="max-w-full max-h-[85vh] rounded-2xl object-contain" />
        </div>
      )}
    </div>
  );
};
