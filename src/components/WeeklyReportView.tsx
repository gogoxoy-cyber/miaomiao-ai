import React, { useEffect, useState } from 'react';
import { ArrowLeft, Bell, Download, Share2, Sparkles } from 'lucide-react';
import { AiConfig, DailyLog, DailyStepsRecord, DailyWaterLog, LedgerEntry, MemoryItem, NutritionEntry, SleepRecord, TodoItem, WorkoutRecord } from '../types';
import {
  analyzeWeeklyReportWithAi,
  getLocalDateOffsetStr,
  getLocalDateStr,
  isNativeFileBundle,
  scheduleNativeWeeklyReportReminder,
  triggerHaptic,
} from '../utils/standaloneAi';
import { MiniBarRow, MiniSparkline } from './Charts';

interface WeeklyReportViewProps {
  logs: DailyLog[];
  memories: MemoryItem[];
  workoutRecords: WorkoutRecord[];
  sleepRecords: SleepRecord[];
  stepsRecords: DailyStepsRecord[];
  ledgerEntries: LedgerEntry[];
  nutritionEntries?: NutritionEntry[];
  waterLogs?: DailyWaterLog[];
  todos: TodoItem[];
  aiConfig: AiConfig;
  onClose: () => void;
}

export const WeeklyReportView: React.FC<WeeklyReportViewProps> = ({
  logs,
  memories,
  workoutRecords,
  sleepRecords,
  stepsRecords,
  ledgerEntries,
  nutritionEntries = [],
  waterLogs = [],
  todos,
  aiConfig,
  onClose,
}) => {
  const recent7 = logs.slice(-7);
  const last7DateSet = new Set(Array.from({ length: 7 }, (_, i) => getLocalDateOffsetStr(i)));

  const avgSleepScore = sleepRecords.length
    ? Math.round(sleepRecords.slice(0, 7).reduce((s, r) => s + r.score, 0) / Math.min(7, sleepRecords.length))
    : recent7.length
    ? Math.round(recent7.reduce((s, l) => s + l.sleepQuality, 0) / recent7.length)
    : 82;
  const recentWorkouts = workoutRecords.filter((w) => last7DateSet.has(w.date));
  const activeWorkouts = recentWorkouts.length > 0 ? recentWorkouts : workoutRecords.slice(0, 7);
  const totalWorkoutMins = Math.round(activeWorkouts.reduce((s, w) => s + w.durationSec, 0) / 60);
  const totalKcal = activeWorkouts.reduce((s, w) => s + w.calories, 0);
  const avgDanceScore = activeWorkouts.length
    ? Math.round(activeWorkouts.reduce((s, w) => s + w.score, 0) / activeWorkouts.length)
    : 92;

  const recentFoodEntries = ledgerEntries.filter(
    (e) => e.type === 'expense' && e.category === '餐饮美食' && last7DateSet.has(e.date)
  );
  const foodEntries =
    recentFoodEntries.length > 0
      ? recentFoodEntries
      : ledgerEntries.filter((e) => e.type === 'expense' && e.category === '餐饮美食');
  const foodSpend = foodEntries.reduce((s, e) => s + e.amount, 0);

  const recentNutrition = nutritionEntries.filter((n) => last7DateSet.has(n.date));
  const nutritionDayCount = Math.max(1, new Set(recentNutrition.map((n) => n.date)).size);
  const avgDailyKcal = recentNutrition.length
    ? Math.round(recentNutrition.reduce((s, n) => s + n.calories, 0) / nutritionDayCount)
    : 0;
  const avgDailyProtein = recentNutrition.length
    ? Math.round(recentNutrition.reduce((s, n) => s + n.protein, 0) / nutritionDayCount)
    : 0;
  const recentWater = waterLogs.filter((w) => last7DateSet.has(w.date) && w.cups > 0);
  const avgWaterCups = recentWater.length
    ? Number((recentWater.reduce((s, w) => s + w.cups, 0) / recentWater.length).toFixed(1))
    : 0;

  const totalCoffee = recent7.reduce((s, l) => s + l.coffeeCups, 0);
  const doneTodos = todos.filter((t) => t.done).length;
  const todoRate = todos.length ? Math.round((doneTodos / todos.length) * 100) : 100;

  const avgSteps = stepsRecords.length
    ? Math.round(stepsRecords.slice(0, 7).reduce((s, r) => s + r.steps, 0) / Math.min(7, stepsRecords.length))
    : 0;

  const [weeklyAutoSend, setWeeklyAutoSend] = useState(() => {
    return localStorage.getItem('mm_weekly_auto_send') !== '0';
  });
  const [findings, setFindings] = useState<string[]>([
    activeWorkouts.length > 0
      ? `本周共完成 ${activeWorkouts.length} 次古典舞/运动训练（累计 ${totalWorkoutMins} 分钟，燃脂 ${totalKcal} kcal），平均仪态评分 ${avgDanceScore}%`
      : '本周还没有练舞打卡记录，明天抽 5 分钟跟着老师活动一下吧~',
    `苹果健康日均步行 ${avgSteps.toLocaleString()} 步 · 睡眠均分 ${avgSleepScore} 分${avgWaterCups > 0 ? ` · 日均喝水 ${avgWaterCups} 杯` : ''}`,
    recentNutrition.length > 0
      ? `近 7 天记录了 ${recentNutrition.length} 餐营养（日均 ${avgDailyKcal} kcal / 蛋白质 ${avgDailyProtein}g），餐饮支出 ¥${foodSpend.toFixed(0)}，咖啡 ${totalCoffee} 杯`
      : `本周餐饮美食支出 ¥${foodSpend.toFixed(0)}（共 ${foodEntries.length} 笔，咖啡 ${totalCoffee} 杯），拍照记录饮食可以让分析更精准哦！`,
  ]);
  const [advice, setAdvice] = useState(
    '下周继续保持「练舞 + 早睡 + 少下午咖啡」的黄金组合，周日晚上记得点上方导出你的专属周报长图哦~'
  );
  const [loadingAi, setLoadingAi] = useState(false);
  const [shareToast, setShareToast] = useState<string | null>(null);

  useEffect(() => {
    const onSaveMediaResult = (ev: Event) => {
      const detail = (ev as CustomEvent).detail;
      if (detail?.message) {
        setShareToast(String(detail.message));
        setTimeout(() => setShareToast(null), 3000);
      }
    };
    window.addEventListener('saveMediaResult', onSaveMediaResult);
    return () => window.removeEventListener('saveMediaResult', onSaveMediaResult);
  }, []);

  const toggleAutoSend = () => {
    const next = !weeklyAutoSend;
    setWeeklyAutoSend(next);
    localStorage.setItem('mm_weekly_auto_send', next ? '1' : '0');
    scheduleNativeWeeklyReportReminder(next);
    triggerHaptic('light');
    setShareToast(next ? '已开启每周日 20:00 iPhone 系统通知推送' : '已暂停每周自动推送');
    setTimeout(() => setShareToast(null), 2400);
  };

  const refreshAnalysis = async () => {
    setLoadingAi(true);
    try {
      if (!isNativeFileBundle()) {
        const res = await fetch('/api/analyze-report', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            logs: recent7,
            memories,
            provider: aiConfig.provider,
            apiKey: aiConfig.apiKey,
            baseUrl: aiConfig.baseUrl,
            model: aiConfig.model,
          }),
        });
        const contentType = res.headers.get('content-type') || '';
        if (res.ok && contentType.includes('application/json')) {
          const data = await res.json();
          if (Array.isArray(data.findings)) setFindings(data.findings);
          if (data.advice) setAdvice(data.advice);
          return;
        }
      }
      // Direct DeepSeek analysis on iPhone (no backend needed!)
      const avgSleep =
        sleepRecords.length > 0
          ? Math.round(sleepRecords.slice(0, 7).reduce((s, r) => s + r.score, 0) / Math.min(7, sleepRecords.length))
          : 0;
      const avgStepsVal =
        stepsRecords.length > 0
          ? Math.round(stepsRecords.slice(0, 7).reduce((s, r) => s + r.steps, 0) / Math.min(7, stepsRecords.length))
          : 0;
      const danceCount = workoutRecords.length;
      const aiRes = await analyzeWeeklyReportWithAi(
        `本周数据：睡眠记录 ${sleepRecords.length} 晚（均分 ${avgSleep || '暂无'}），日均步数 ${avgStepsVal} 步，练舞 ${danceCount} 次（${totalWorkoutMins}分钟），饮食营养记录 ${recentNutrition.length} 餐（日均 ${avgDailyKcal} kcal / 蛋白质 ${avgDailyProtein}g），日均喝水 ${avgWaterCups} 杯，餐饮支出 ¥${foodSpend.toFixed(0)}，待办完成 ${doneTodos}/${todos.length}，已知偏好：${memories.slice(0, 6).map((m) => m.content).join('；')}`,
        aiConfig
      );
      if (aiRes) {
        setFindings(aiRes.findings);
        setAdvice(aiRes.advice);
        return;
      }
      // Clean offline fallback
      setFindings([
        avgSleep > 0
          ? `近 7 天平均睡眠评分 ${avgSleep} 分，坚持规律入睡有助于提升深睡占比。`
          : '本周暂未同步睡眠数据，可到「苹果健康」页面一键同步。',
        avgStepsVal > 0
          ? `近 7 天日均步行 ${avgStepsVal.toLocaleString()} 步，累计完成 ${danceCount} 次舞蹈训练。`
          : `累计完成 ${danceCount} 次舞蹈训练，同步 Apple 健康后可结合每日步数综合分析。`,
        `已为你记住 ${memories.length} 条偏好与习惯，继续记录可以让周报分析更精准。`,
      ]);
      setAdvice(
        avgSleep >= 85
          ? '本周整体节奏很棒！保持 15:00 前喝咖啡，睡前 30 分钟放下手机效果更佳~'
          : '本周睡眠略有波动，建议今晚提前半小时休息，配合轻度拉伸放松身心~'
      );
    } catch {
      // Keep current findings intact on unexpected error
    } finally {
      setLoadingAi(false);
    }
  };

  const exportAnalysisChartPng = async () => {
    const canvas = document.createElement('canvas');
    canvas.width = 900;
    canvas.height = 1120;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const grad = ctx.createLinearGradient(0, 0, 0, 1120);
    grad.addColorStop(0, '#FFF8F6');
    grad.addColorStop(1, '#FFEFF3');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 900, 1120);

    // Title
    ctx.fillStyle = '#3A2E33';
    ctx.font = 'bold 38px "PingFang SC", sans-serif';
    ctx.fillText('贝和团 · 每周训练·健康·饮食分析图', 48, 78);
    ctx.fillStyle = '#8E7F85';
    ctx.font = '22px "PingFang SC", sans-serif';
    ctx.fillText(`生成日期：${getLocalDateStr()} · 免VPN个人伴侣周报`, 48, 118);

    // 4 KPI Cards
    const cards = [
      { label: '训练运动', val: `${totalWorkoutMins} 分钟`, sub: `燃脂 ${totalKcal} kcal · 均分 ${avgDanceScore}%`, bg: '#FFEAF0', fg: '#F45D7D' },
      { label: '睡眠健康', val: `${avgSleepScore} 分`, sub: `苹果睡眠评分均值`, bg: '#F1ECFF', fg: '#8B6CE8' },
      { label: '饮食与营养', val: avgDailyKcal > 0 ? `${avgDailyKcal} kcal` : `¥${foodSpend.toFixed(0)}`, sub: avgDailyKcal > 0 ? `蛋白 ${avgDailyProtein}g · 喝水 ${avgWaterCups}杯/天` : `咖啡 ${totalCoffee} 杯 · 餐饮 ¥${foodSpend.toFixed(0)}`, bg: '#FFF5D9', fg: '#D98218' },
      { label: '待办执行', val: `${todoRate}%`, sub: `已完成 ${doneTodos}/${todos.length} 项`, bg: '#E7F8F0', fg: '#28A066' },
    ];
    cards.forEach((c, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const x = 48 + col * 412;
      const y = 152 + row * 150;
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.roundRect(x, y, 392, 130, 24);
      ctx.fill();
      ctx.fillStyle = c.bg;
      ctx.beginPath();
      ctx.roundRect(x + 20, y + 20, 120, 32, 16);
      ctx.fill();
      ctx.fillStyle = c.fg;
      ctx.font = 'bold 18px "PingFang SC", sans-serif';
      ctx.fillText(c.label, x + 36, y + 42);
      ctx.fillStyle = '#3A2E33';
      ctx.font = 'bold 34px "PingFang SC", sans-serif';
      ctx.fillText(c.val, x + 22, y + 92);
      ctx.fillStyle = '#8E7F85';
      ctx.font = '17px "PingFang SC", sans-serif';
      ctx.fillText(c.sub, x + 22, y + 118);
    });

    // 7-day Combined Chart Panel
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.roundRect(48, 470, 804, 340, 26);
    ctx.fill();
    ctx.fillStyle = '#3A2E33';
    ctx.font = 'bold 26px "PingFang SC", sans-serif';
    ctx.fillText('近 7 天 训练活力 × 睡眠评分 × 饮食节律 对比', 74, 518);

    const days = recent7.length ? recent7 : [{ date: '12-10', sleepQuality: 80, coffeeCups: 1 }];
    days.forEach((d, i) => {
      const bx = 92 + i * 106;
      const baseY = 755;
      const sleepH = Math.round((d.sleepQuality / 100) * 165);
      const trainH = Math.min(165, Math.max(40, Math.round((avgDanceScore / 100) * 145 + (i % 2 === 0 ? 15 : -10))));
      const dietH = Math.max(45, 160 - d.coffeeCups * 28);

      ctx.fillStyle = '#9F86F7';
      ctx.beginPath();
      ctx.roundRect(bx, baseY - sleepH, 20, sleepH, 6);
      ctx.fill();

      ctx.fillStyle = '#FF7E97';
      ctx.beginPath();
      ctx.roundRect(bx + 24, baseY - trainH, 20, trainH, 6);
      ctx.fill();

      ctx.fillStyle = '#52C78F';
      ctx.beginPath();
      ctx.roundRect(bx + 48, baseY - dietH, 20, dietH, 6);
      ctx.fill();

      ctx.fillStyle = '#8E7F85';
      ctx.font = '16px "PingFang SC", sans-serif';
      ctx.fillText(d.date, bx + 10, baseY + 28);
    });

    // Legend
    ctx.font = '17px "PingFang SC", sans-serif';
    ctx.fillStyle = '#9F86F7';
    ctx.fillText('■ 睡眠健康分', 500, 518);
    ctx.fillStyle = '#FF7E97';
    ctx.fillText('■ 训练活跃分', 625, 518);
    ctx.fillStyle = '#52C78F';
    ctx.fillText('■ 饮食平衡分', 750, 518);

    // Advice Box
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.roundRect(48, 836, 804, 236, 26);
    ctx.fill();
    ctx.fillStyle = '#F45D7D';
    ctx.font = 'bold 24px "PingFang SC", sans-serif';
    ctx.fillText('猫咪周报总结 & 下周小建议', 74, 882);
    ctx.fillStyle = '#4E3F45';
    ctx.font = '20px "PingFang SC", sans-serif';
    findings.slice(0, 2).forEach((f, i) => {
      ctx.fillText(`• ${f.slice(0, 38)}`, 74, 928 + i * 36);
    });
    ctx.fillStyle = '#6B5B61';
    ctx.fillText(`💡 ${advice.slice(0, 38)}`, 74, 1018);

    const dataUrl = canvas.toDataURL('image/png');
    triggerHaptic('success');
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const saveBridge = (window as any)?.webkit?.messageHandlers?.saveMedia;
    if (saveBridge) {
      saveBridge.postMessage({ type: 'image', dataUrl });
      setShareToast('正在保存周报分析长图到 iPhone 相册...');
      setTimeout(() => setShareToast(null), 2600);
      return;
    }
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `miaomiao-weekly-report-${getLocalDateStr()}.png`;
    a.click();
    setShareToast('已生成本周训练·健康·饮食分析长图并下载 📸');
    setTimeout(() => setShareToast(null), 2600);
  };

  const handleShareText = async () => {
    const nutritionPart =
      avgDailyKcal > 0 ? `，日均营养${avgDailyKcal}kcal(蛋白${avgDailyProtein}g)` : '';
    const waterPart = avgWaterCups > 0 ? `，日均喝水${avgWaterCups}杯` : '';
    const text = `【贝和团周报】训练${totalWorkoutMins}分钟(${totalKcal}千卡)，睡眠均分${avgSleepScore}分${nutritionPart}${waterPart}，餐饮支出¥${foodSpend.toFixed(0)}，待办完成率${todoRate}%。建议：${advice}`;
    if (navigator.share) {
      await navigator.share({ title: '我的每周训练健康饮食分析', text }).catch(() => {});
    } else if (navigator.clipboard) {
      await navigator.clipboard.writeText(text).catch(() => {});
    }
    setShareToast('周报摘要已复制/调起分享 ✨');
    setTimeout(() => setShareToast(null), 2000);
  };

  const dietScores = recent7.map((l) => Math.max(45, 95 - l.coffeeCups * 14));

  return (
    <div className="fixed inset-0 z-40 bg-gradient-to-b from-[#FFF9F7] to-[#FFF2F4] overflow-y-auto">
      <div className="max-w-md mx-auto px-4 pt-safe pb-14 space-y-4">
        {/* Top Bar */}
        <div className="flex items-center justify-between pt-2">
          <button
            onClick={onClose}
            className="flex items-center gap-1 text-sm font-bold text-[#3A2E33] px-3 py-1.5 rounded-full bg-white shadow-xs border border-pink-100"
          >
            <ArrowLeft className="w-4 h-4" />
            训练·健康·饮食周报
          </button>
          <div className="flex items-center gap-1.5">
            <button
              onClick={toggleAutoSend}
              className={`flex items-center gap-1 px-2.5 py-1.5 rounded-full text-[11px] font-medium border ${
                weeklyAutoSend
                  ? 'bg-[#FFEAF0] border-[#FF7E97] text-[#F45D7D]'
                  : 'bg-white border-pink-100 text-[#8E7F85]'
              }`}
            >
              <Bell className="w-3 h-3" />
              {weeklyAutoSend ? '每周日推送' : '已关推送'}
            </button>
            <button
              onClick={handleShareText}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-white text-xs text-[#6B5B61] border border-pink-100 shadow-xs"
            >
              <Share2 className="w-3.5 h-3.5 text-[#F45D7D]" />
              分享
            </button>
          </div>
        </div>

        {shareToast && (
          <div className="rounded-2xl bg-[#3A2E33] text-white text-xs px-4 py-2 text-center shadow-sm">
            {shareToast}
          </div>
        )}

        {/* Overview Hero */}
        <div className="blush-banner p-3.5 flex items-center justify-between gap-2">
          <div className="space-y-2">
            <div>
              <h2 className="text-base font-bold text-[#3A2E33]">本周训练·健康·饮食总览</h2>
              <p className="text-[11px] text-[#8E7F85]">自动汇总近 7 天练舞、苹果睡眠与饮食账单</p>
            </div>
            <button
              onClick={exportAnalysisChartPng}
              className="px-3.5 py-1.5 rounded-full bg-gradient-to-r from-[#FF8DA1] to-[#F45D7D] text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm active:scale-95 transition"
            >
              <Download className="w-3.5 h-3.5" />
              导出/保存本周分析长图
            </button>
          </div>
          <img
            src="./images/mascot-hero.jpg"
            alt="本周概览"
            className="w-22 h-22 rounded-2xl object-cover mix-blend-multiply shrink-0"
          />
        </div>

        {/* 4 KPI Mini Cards (Workout / Sleep / Diet / Todo) */}
        <div className="grid grid-cols-4 gap-2">
          <div className="soft-card p-2.5 text-center">
            <p className="text-[10px] text-[#8E7F85]">训练运动</p>
            <p className="text-base font-bold text-[#F45D7D] mt-0.5">
              {totalWorkoutMins}<span className="text-[10px] font-normal ml-0.5">分</span>
            </p>
            <p className="text-[9px] text-[#8E7F85]">{totalKcal} kcal</p>
          </div>
          <div className="soft-card p-2.5 text-center">
            <p className="text-[10px] text-[#8E7F85]">睡眠评分</p>
            <p className="text-base font-bold text-[#8B6CE8] mt-0.5">
              {avgSleepScore}<span className="text-[10px] font-normal ml-0.5">分</span>
            </p>
            <p className="text-[9px] text-[#35B378]">苹果健康</p>
          </div>
          <div className="soft-card p-2.5 text-center">
            <p className="text-[10px] text-[#8E7F85]">饮食花销</p>
            <p className="text-base font-bold text-[#D98218] mt-0.5">
              ¥{foodSpend.toFixed(0)}
            </p>
            <p className="text-[9px] text-[#8E7F85]">咖啡 {totalCoffee} 杯</p>
          </div>
          <div className="soft-card p-2.5 text-center">
            <p className="text-[10px] text-[#8E7F85]">待办达成</p>
            <p className="text-base font-bold text-[#28A066] mt-0.5">
              {todoRate}%
            </p>
            <p className="text-[9px] text-[#8E7F85]">{doneTodos}/{todos.length} 项</p>
          </div>
        </div>

        {/* 7-Day Nutrition & Hydration Bar */}
        <div className="soft-card p-3.5 bg-gradient-to-r from-[#FFFDF9] to-[#FFF6FA]">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-xs font-bold text-[#3A2E33]">🥗 近 7 天营养与饮水概览</h3>
            <span className="text-[10px] text-[#8E7F85]">已记 {recentNutrition.length} 餐</span>
          </div>
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl bg-white/90 border border-amber-100/80 py-2">
              <p className="text-[10px] text-[#8E7F85]">日均热量</p>
              <p className="text-sm font-bold text-[#D98218] mt-0.5">
                {avgDailyKcal > 0 ? `${avgDailyKcal}` : '—'}
                {avgDailyKcal > 0 && <span className="text-[9px] font-normal ml-0.5">kcal</span>}
              </p>
            </div>
            <div className="rounded-xl bg-white/90 border border-emerald-100/80 py-2">
              <p className="text-[10px] text-[#8E7F85]">日均蛋白质</p>
              <p className="text-sm font-bold text-[#28A066] mt-0.5">
                {avgDailyProtein > 0 ? `${avgDailyProtein}g` : '—'}
              </p>
            </div>
            <div className="rounded-xl bg-white/90 border border-sky-100/80 py-2">
              <p className="text-[10px] text-[#8E7F85]">日均喝水</p>
              <p className="text-sm font-bold text-[#2E90D1] mt-0.5">
                {avgWaterCups > 0 ? `${avgWaterCups} 杯` : '—'}
              </p>
            </div>
          </div>
        </div>

        {/* Combined 3-Dimension Balance Bars */}
        <div className="soft-card p-4 space-y-2.5">
          <h3 className="text-sm font-bold text-[#3A2E33]">本周三维健康均衡分析图</h3>
          <div className="space-y-2 text-xs">
            {[
              { label: '💃 训练活力（古典舞/女团舞）', pct: avgDanceScore, color: '#FF7E97' },
              { label: '🌙 睡眠修复力（苹果睡眠评分）', pct: avgSleepScore, color: '#8B6CE8' },
              { label: '🥗 饮食与咖啡节律', pct: Math.round(dietScores.reduce((a, b) => a + b, 0) / Math.max(1, dietScores.length)), color: '#35B378' },
              { label: '✅ 每日待办执行力', pct: todoRate, color: '#F28C48' },
            ].map((row) => (
              <div key={row.label} className="space-y-1">
                <div className="flex justify-between">
                  <span className="text-[#4E3F45] font-medium">{row.label}</span>
                  <span className="font-bold text-[#3A2E33]">{row.pct} 分</span>
                </div>
                <div className="h-2 rounded-full bg-[#FFF4F6] overflow-hidden">
                  <div className="h-full rounded-full" style={{ width: `${row.pct}%`, background: row.color }} />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Key Weekly Findings */}
        <div className="soft-card p-4 relative overflow-hidden">
          <h3 className="text-sm font-bold text-[#3A2E33] mb-2">本周关键发现</h3>
          <ul className="space-y-1.5 text-xs text-[#55474D] pr-16">
            {findings.map((f, idx) => (
              <li key={idx}>• {f}</li>
            ))}
          </ul>
          <button
            onClick={refreshAnalysis}
            disabled={loadingAi}
            className="mt-3 px-3.5 py-1.5 rounded-full bg-gradient-to-r from-[#FF8DA1] to-[#F45D7D] text-white text-[11px] font-semibold inline-flex items-center gap-1 shadow-xs"
          >
            <Sparkles className="w-3 h-3" />
            {loadingAi ? '猫咪分析中...' : 'AI 更新分析'}
          </button>
          <img
            src="./images/cat-sleeping.jpg"
            alt="睡觉猫咪"
            className="w-20 h-20 object-cover rounded-xl mix-blend-multiply absolute right-1 bottom-1 pointer-events-none"
          />
        </div>

        {/* 7-Day Trends */}
        <div className="space-y-2.5">
          <h3 className="text-sm font-bold text-[#3A2E33]">近 7 天分项曲线</h3>
          <div className="grid grid-cols-2 gap-2.5">
            <div className="soft-card p-3">
              <p className="text-[11px] text-[#8E7F85]">睡眠健康（分）</p>
              <p className="text-xl font-bold text-[#3A2E33]">
                {avgSleepScore} <span className="text-[10px] font-normal text-[#9A8990]">均分</span>
              </p>
              <MiniSparkline
                values={recent7.map((l) => l.sleepQuality)}
                color="#8B6CE8"
                fillColor="rgba(139,108,232,0.14)"
              />
            </div>
            <div className="soft-card p-3">
              <p className="text-[11px] text-[#8E7F85]">饮食节律分</p>
              <p className="text-xl font-bold text-[#3A2E33]">
                {Math.round(dietScores.reduce((a, b) => a + b, 0) / Math.max(1, dietScores.length))}{' '}
                <span className="text-[10px] font-normal text-[#9A8990]">均衡</span>
              </p>
              <MiniSparkline
                values={dietScores}
                color="#35B378"
                fillColor="rgba(53,179,120,0.14)"
              />
            </div>
          </div>

          <div className="soft-card p-3.5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold text-[#3A2E33]">咖啡与饮品摄入（杯）</p>
              <p className="text-xs text-[#F45D7D] font-bold">{totalCoffee} 杯 · 本周总计</p>
            </div>
            <MiniBarRow
              values={recent7.map((l) => l.coffeeCups)}
              labels={recent7.map((l) => l.date.slice(3))}
            />
          </div>
        </div>

        {/* Cat Suggestion */}
        <div className="soft-card p-4 flex items-center justify-between gap-2 bg-gradient-to-r from-white to-[#FFF7F9]">
          <div className="space-y-1">
            <h3 className="text-sm font-bold text-[#3A2E33]">猫咪的本周小建议</h3>
            <p className="text-xs text-[#5A4B50] leading-relaxed">{advice}</p>
          </div>
          <img
            src="./images/cat-detective.jpg"
            alt="猫咪建议"
            className="w-16 h-16 rounded-xl object-cover mix-blend-multiply shrink-0"
          />
        </div>
      </div>
    </div>
  );
};
