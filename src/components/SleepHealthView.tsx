import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  Camera,
  CheckCircle2,
  Flame,
  Footprints,
  HeartPulse,
  Moon,
  Plus,
  RefreshCw,
  Smartphone,
  Sparkles,
  Sun,
} from 'lucide-react';
import { DailyLog, DailyStepsRecord, SleepRecord, WorkoutRecord } from '../types';
import { computeSleepScoreClient } from '../utils/standaloneAi';
import { MiniSparkline } from './Charts';

interface SleepHealthViewProps {
  records: SleepRecord[];
  stepsRecords: DailyStepsRecord[];
  workoutRecords: WorkoutRecord[];
  logs: DailyLog[];
  onAddSleep: (rec: Omit<SleepRecord, 'id'>) => void;
  onMergeSynced: (synced: SleepRecord[]) => void;
  onMergeSteps: (synced: DailyStepsRecord[]) => void;
  onClose: () => void;
}

const DAILY_STEP_GOAL = 8000;

function fmtMinutes(mins: number) {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${h}小时${m}分`;
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('读取图片失败'));
    reader.readAsDataURL(file);
  });
}

function scoreLabel(score: number) {
  if (score >= 88) return { text: '优质睡眠', color: 'text-[#28A066]', bg: 'bg-[#E7F8F0]' };
  if (score >= 75) return { text: '状态良好', color: 'text-[#D98218]', bg: 'bg-[#FFF5D9]' };
  return { text: '需要补觉', color: 'text-[#F45D7D]', bg: 'bg-[#FFEAF0]' };
}

function stepLabel(steps: number) {
  if (steps >= DAILY_STEP_GOAL) return { text: '步数达标', color: 'text-[#28A066]', bg: 'bg-[#E7F8F0]' };
  if (steps >= 5000) return { text: '适度活动', color: 'text-[#D98218]', bg: 'bg-[#FFF5D9]' };
  return { text: '建议多走动', color: 'text-[#F45D7D]', bg: 'bg-[#FFEAF0]' };
}

export const SleepHealthView: React.FC<SleepHealthViewProps> = ({
  records,
  stepsRecords,
  workoutRecords,
  logs,
  onAddSleep,
  onMergeSynced,
  onMergeSteps,
  onClose,
}) => {
  const [lanIp, setLanIp] = useState('127.0.0.1');
  const [showShortcutGuide, setShowShortcutGuide] = useState(false);
  const [showManualModal, setShowManualModal] = useState(false);
  const [showStepsModal, setShowStepsModal] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [syncBanner, setSyncBanner] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [bedTime, setBedTime] = useState('23:30');
  const [wakeTime, setWakeTime] = useState('07:20');
  const [asleepHours, setAsleepHours] = useState('7.4');
  const [inBedHours, setInBedHours] = useState('7.9');
  const [deepMins, setDeepMins] = useState('95');
  const [remMins, setRemMins] = useState('88');
  const [awakeCount, setAwakeCount] = useState('1');

  const [manualSteps, setManualSteps] = useState(String(stepsRecords[0]?.steps || 6840));

  const fileInputRef = useRef<HTMLInputElement>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const hasNativeBridge = Boolean((window as any)?.webkit?.messageHandlers?.appleHealth);

  useEffect(() => {
    fetch('/api/health')
      .then((r) => r.json())
      .then((d) => {
        if (d.lanIp) setLanIp(d.lanIp);
      })
      .catch(() => {});

    const onAppleHealthData = (ev: Event) => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const detail = (ev as CustomEvent).detail as any;
      setSyncing(false);
      if (!detail) return;

      if (detail.error) {
        setErrorMsg(String(detail.error));
        return;
      }

      if (Array.isArray(detail.dailySteps) && detail.dailySteps.length > 0) {
        const mappedSteps: DailyStepsRecord[] = detail.dailySteps.map((s: Record<string, unknown>) => ({
          date: String(s.date || new Date().toISOString().slice(0, 10)),
          steps: Number(s.steps) || 0,
          distanceKm: Number(s.distanceKm) || 0,
          activeKcal: Number(s.activeKcal) || 0,
          source: 'apple-health',
        }));
        onMergeSteps(mappedSteps);
      }

      if (Array.isArray(detail.sleepRecords) && detail.sleepRecords.length > 0) {
        const mappedSleep: SleepRecord[] = detail.sleepRecords.map((item: Record<string, unknown>, idx: number) => {
          const inBedMinutes = Number(item.inBedMinutes) || 450;
          const asleepMinutes = Number(item.asleepMinutes) || 410;
          const deepMinutes = Number(item.deepMinutes) || 85;
          const remMinutes = Number(item.remMinutes) || 80;
          const awake = Number(item.awakeCount) || 0;
          const { score, summary } = computeSleepScoreClient({
            inBedMinutes,
            asleepMinutes,
            deepMinutes,
            remMinutes,
            awakeCount: awake,
          });
          return {
            id: `hk-${String(item.date || idx)}`,
            date: String(item.date || new Date().toISOString().slice(0, 10)),
            bedTime: String(item.bedTime || '23:30'),
            wakeTime: String(item.wakeTime || '07:20'),
            inBedMinutes,
            asleepMinutes,
            deepMinutes,
            remMinutes,
            awakeCount: awake,
            score,
            source: 'apple-health',
            summary,
          };
        });
        onMergeSynced(mappedSleep);
      }

      const todaySteps = Number(detail.todaySteps) || 0;
      const sleepCnt = Array.isArray(detail.sleepRecords) ? detail.sleepRecords.length : 0;
      if (detail.hint) {
        setSyncBanner(String(detail.hint));
      } else {
        setSyncBanner(`已直连读取苹果健康：今日 ${todaySteps.toLocaleString()} 步 · 最近 ${sleepCnt} 晚睡眠记录 ✓`);
      }
      setErrorMsg(null);
    };

    const onAppleHealthLegacy = (ev: Event) => {
      const detail = (ev as CustomEvent).detail;
      if (!detail) return;
      const { score, summary } = computeSleepScoreClient(detail);
      onAddSleep({
        date: detail.date || new Date().toISOString().slice(0, 10),
        bedTime: detail.bedTime || '23:30',
        wakeTime: detail.wakeTime || '07:20',
        inBedMinutes: detail.inBedMinutes || 460,
        asleepMinutes: detail.asleepMinutes || 420,
        deepMinutes: detail.deepMinutes || 85,
        remMinutes: detail.remMinutes || 85,
        awakeCount: detail.awakeCount ?? 1,
        score,
        source: 'apple-health',
        summary,
      });
      setSyncing(false);
    };

    window.addEventListener('appleHealthData', onAppleHealthData);
    window.addEventListener('appleHealthSleep', onAppleHealthLegacy);

    // Auto-sync immediately when opened inside the iOS app
    if (hasNativeBridge) {
      setSyncing(true);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (window as any).webkit.messageHandlers.appleHealth.postMessage('fetch');
      const timer = setTimeout(() => setSyncing(false), 6000);
      return () => {
        clearTimeout(timer);
        window.removeEventListener('appleHealthData', onAppleHealthData);
        window.removeEventListener('appleHealthSleep', onAppleHealthLegacy);
      };
    }

    return () => {
      window.removeEventListener('appleHealthData', onAppleHealthData);
      window.removeEventListener('appleHealthSleep', onAppleHealthLegacy);
    };
  }, []);

  const latest = records[0];
  const latestMeta = scoreLabel(latest?.score || 85);
  const avgScore = records.length
    ? Math.round(records.reduce((s, r) => s + r.score, 0) / records.length)
    : 85;

  const sortedSteps = [...stepsRecords].sort((a, b) => (a.date < b.date ? 1 : -1));
  const todayStepRec = sortedSteps[0];
  const todaySteps = todayStepRec?.steps ?? 0;
  const todayStepPct = Math.min(100, Math.round((todaySteps / DAILY_STEP_GOAL) * 100));
  const todayStepMeta = stepLabel(todaySteps);
  const avg7Steps = sortedSteps.length
    ? Math.round(sortedSteps.slice(0, 7).reduce((s, r) => s + r.steps, 0) / Math.min(7, sortedSteps.length))
    : 0;
  const maxStepInWeek = Math.max(DAILY_STEP_GOAL, ...sortedSteps.slice(0, 7).map((r) => r.steps));
  const hitDays = sortedSteps.slice(0, 7).filter((r) => r.steps >= DAILY_STEP_GOAL).length;

  // Holistic Health Analysis (Sleep + Steps + Dance + Coffee rhythm)
  const sleepEfficiency = latest
    ? Math.min(100, Math.round((latest.asleepMinutes / Math.max(1, latest.inBedMinutes)) * 100))
    : 92;
  const totalDanceMins = Math.round(workoutRecords.reduce((s, w) => s + w.durationSec, 0) / 60);
  const totalDanceKcal = workoutRecords.reduce((s, w) => s + w.calories, 0);
  const recentCoffeeAvg = logs.length
    ? (logs.slice(-7).reduce((s, l) => s + l.coffeeCups, 0) / Math.min(7, logs.length)).toFixed(1)
    : '1.0';
  const stepComponentScore = Math.min(100, Math.round((todaySteps / DAILY_STEP_GOAL) * 90 + (hitDays >= 3 ? 10 : 0)));
  const danceBonusScore = Math.min(100, 75 + Math.min(25, totalDanceMins));
  const holisticHealthScore = Math.round(
    (latest?.score || avgScore) * 0.48 + stepComponentScore * 0.34 + danceBonusScore * 0.18
  );

  const healthAdviceLines: string[] = [
    latest
      ? `睡眠分析：${latest.date} 实际睡眠 ${fmtMinutes(latest.asleepMinutes)}（效率 ${sleepEfficiency}%），深睡 ${latest.deepMinutes} 分钟，${
          latest.score >= 85 ? '深度恢复状态优秀' : '建议今晚提前 30 分钟放下手机入睡'
        }。`
      : '暂未读到昨晚睡眠数据，可点击上方同步苹果健康或手动补充。',
    todaySteps >= DAILY_STEP_GOAL
      ? `步数分析：今天已走 ${todaySteps.toLocaleString()} 步，达成 ${DAILY_STEP_GOAL.toLocaleString()} 步每日目标，近 7 天日均 ${avg7Steps.toLocaleString()} 步！`
      : `步数分析：今天已走 ${todaySteps.toLocaleString()} 步（距 8,000 步还差 ${(DAILY_STEP_GOAL - todaySteps).toLocaleString()} 步），饭后散步或练一支女团舞轻松补齐！`,
    `综合代谢：累计练舞 ${totalDanceMins} 分钟（燃脂 ${totalDanceKcal} kcal），近7日日均咖啡 ${recentCoffeeAvg} 杯，保持 15:00 前饮用更利于今晚深睡。`,
  ];

  const handleUploadSleepScreenshot = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setParsing(true);
    try {
      const dataUrl = await fileToDataUrl(file);
      const res = await fetch('/api/parse-sleep-screenshot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageBase64: dataUrl }),
      });
      if (!res.ok) {
        const text = await res.text();
        throw new Error(
          res.status === 404
            ? '手机独立版请优先点左上方的「直连苹果健康同步」，无需传截图哦~'
            : text || '睡眠截图识别失败'
        );
      }
      const data = await res.json();
      const d = data.draft;
      onAddSleep({
        date: d.date,
        bedTime: d.bedTime,
        wakeTime: d.wakeTime,
        inBedMinutes: d.inBedMinutes,
        asleepMinutes: d.asleepMinutes,
        deepMinutes: d.deepMinutes,
        remMinutes: d.remMinutes,
        awakeCount: d.awakeCount,
        score: d.score,
        source: 'apple-screenshot',
        summary: d.summary,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '识别失败');
    } finally {
      setParsing(false);
      e.target.value = '';
    }
  };

  const syncAppleHealthNow = async () => {
    setSyncing(true);
    setErrorMsg(null);
    setSyncBanner(null);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const hkBridge = (window as any)?.webkit?.messageHandlers?.appleHealth;
    if (hkBridge) {
      hkBridge.postMessage('fetch');
      setTimeout(() => setSyncing(false), 6000);
      return;
    }
    try {
      const res = await fetch('/api/health/sleep');
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.records) && data.records.length > 0) {
          onMergeSynced(data.records);
          setSyncBanner(`已同步 ${data.records.length} 条苹果健康记录`);
          return;
        }
      }
      setErrorMsg('当前在网页预览模式，苹果系统弹窗仅在 iPhone 版 App 内生效；你也可以用下方「手动录入」体验~');
    } catch {
      setErrorMsg('当前在网页模式，请使用手动录入或在 iPhone 安装包内直接授权苹果健康~');
    } finally {
      setSyncing(false);
    }
  };

  const submitManual = async (e: React.FormEvent) => {
    e.preventDefault();
    const asleepMinutes = Math.round((Number(asleepHours) || 7) * 60);
    const inBedMinutes = Math.max(asleepMinutes, Math.round((Number(inBedHours) || 7.5) * 60));
    const deepMinutes = Number(deepMins) || 85;
    const remMinutes = Number(remMins) || 85;
    const awake = Number(awakeCount) || 0;

    try {
      const res = await fetch('/api/health/sleep-sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          date: new Date().toISOString().slice(0, 10),
          bedTime,
          wakeTime,
          inBedMinutes,
          asleepMinutes,
          deepMinutes,
          remMinutes,
          awakeCount: awake,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.record) {
          onAddSleep({ ...data.record, source: 'manual' });
          setShowManualModal(false);
          return;
        }
      }
    } catch {
      // Standalone iOS bundle fallback
    }
    const { score, summary } = computeSleepScoreClient({
      inBedMinutes,
      asleepMinutes,
      deepMinutes,
      remMinutes,
      awakeCount: awake,
    });
    onAddSleep({
      date: new Date().toISOString().slice(0, 10),
      bedTime,
      wakeTime,
      inBedMinutes,
      asleepMinutes,
      deepMinutes,
      remMinutes,
      awakeCount: awake,
      score,
      source: 'manual',
      summary,
    });
    setShowManualModal(false);
  };

  const submitManualSteps = (e: React.FormEvent) => {
    e.preventDefault();
    const steps = Math.max(0, Math.round(Number(manualSteps) || 0));
    const today = new Date().toISOString().slice(0, 10);
    onMergeSteps([
      {
        date: today,
        steps,
        distanceKm: Number((steps * 0.0007).toFixed(2)),
        activeKcal: Math.round(steps * 0.032),
        source: 'manual',
      },
    ]);
    setShowStepsModal(false);
    setSyncBanner(`已记录今日步数 ${steps.toLocaleString()} 步 👟`);
  };

  return (
    <div className="fixed inset-0 z-40 bg-gradient-to-b from-[#FAF8FF] via-[#FFF6FA] to-[#FFF2F4] overflow-y-auto">
      <div className="max-w-md mx-auto px-4 pt-safe pb-14 space-y-4">
        {/* Header */}
        <div className="flex items-center justify-between pt-2">
          <button
            onClick={onClose}
            className="flex items-center gap-1 text-sm font-bold text-[#3A2E33] px-3 py-1.5 rounded-full bg-white border border-purple-100 shadow-xs"
          >
            <ArrowLeft className="w-4 h-4" />
            苹果健康 · 睡眠与步数
          </button>
          <button
            onClick={() => setShowShortcutGuide((v) => !v)}
            className="flex items-center gap-1 px-3 py-1.5 rounded-full bg-white text-xs font-medium text-[#8B6CE8] border border-purple-100 shadow-xs"
          >
            <Smartphone className="w-3.5 h-3.5" />
            快捷方式备用
          </button>
        </div>

        {/* Primary Apple Health Direct Sync CTA */}
        <button
          onClick={syncAppleHealthNow}
          disabled={syncing}
          className="w-full py-3.5 px-4 rounded-2xl bg-gradient-to-r from-[#8B6CE8] via-[#B46CE8] to-[#F45D7D] text-white font-bold text-sm flex items-center justify-center gap-2 shadow-md active:scale-[0.99] transition"
        >
          <RefreshCw className={`w-4 h-4 ${syncing ? 'animate-spin' : ''}`} />
          {syncing
            ? '正在读取苹果「健康」睡眠与步数...'
            : hasNativeBridge
            ? '直连苹果健康（一键同步睡眠 + 每日步数）'
            : '同步苹果健康（睡眠 + 步数）'}
        </button>

        {syncBanner && (
          <div className="rounded-2xl bg-[#EEFDF5] border border-[#28A066]/25 p-3 text-xs text-[#1E7A4D] leading-relaxed">
            {syncBanner}
          </div>
        )}

        {errorMsg && (
          <div className="rounded-2xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-800 leading-relaxed">
            {errorMsg}
          </div>
        )}

        {/* Today's Steps + Activity Card */}
        <div className="soft-card p-4 bg-gradient-to-br from-white via-[#F6FDF9] to-[#FFF7F9] space-y-3">
          <div className="flex items-center justify-between">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-[#8E7F85] flex items-center gap-1">
                  <Footprints className="w-3.5 h-3.5 text-[#28A066]" /> 今日已走步数
                </span>
                <span className={`text-[10px] px-2 py-0.5 rounded-full font-semibold ${todayStepMeta.bg} ${todayStepMeta.color}`}>
                  {todayStepMeta.text}
                </span>
              </div>
              <div className="flex items-baseline gap-1.5">
                <span className="text-3xl font-black text-[#2D2622]">
                  {todaySteps.toLocaleString()}
                </span>
                <span className="text-xs font-bold text-[#8E7F85]">
                  / {DAILY_STEP_GOAL.toLocaleString()} 步 ({todayStepPct}%)
                </span>
              </div>
            </div>
            <button
              onClick={() => setShowStepsModal(true)}
              className="px-2.5 py-1.5 rounded-xl bg-white border border-emerald-100 text-[11px] font-semibold text-[#28A066] shadow-xs"
            >
              + 记步数
            </button>
          </div>

          <div className="h-2.5 rounded-full bg-emerald-50 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#34D399] to-[#28A066] transition-all duration-500"
              style={{ width: `${todayStepPct}%` }}
            />
          </div>

          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl bg-white/85 p-2">
              <p className="text-[10px] text-[#8E7F85]">步行距离</p>
              <p className="text-xs font-bold text-[#3A2E33] mt-0.5">
                {(todayStepRec?.distanceKm ?? 0).toFixed(2)} km
              </p>
            </div>
            <div className="rounded-xl bg-white/85 p-2">
              <p className="text-[10px] text-[#8E7F85]">活动消耗</p>
              <p className="text-xs font-bold text-[#F45D7D] mt-0.5 inline-flex items-center gap-0.5">
                <Flame className="w-3 h-3" /> {Math.round(todayStepRec?.activeKcal ?? 0)} kcal
              </p>
            </div>
            <div className="rounded-xl bg-white/85 p-2">
              <p className="text-[10px] text-[#8E7F85]">7日日均</p>
              <p className="text-xs font-bold text-[#28A066] mt-0.5">{avg7Steps.toLocaleString()} 步</p>
            </div>
          </div>
        </div>

        {/* Holistic Health Analysis Card */}
        <div className="soft-card p-4 bg-gradient-to-br from-[#FFF9FB] to-[#F7F5FF] space-y-3 border border-pink-100/70">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#FF7597] to-[#8B6CE8] text-white flex items-center justify-center">
                <HeartPulse className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-extrabold text-[#3A2E33]">个人健康综合分析</h3>
                <p className="text-[10px] text-[#8E7F85]">融合睡眠 · 步数 · 练舞消耗 · 咖啡节律</p>
              </div>
            </div>
            <div className="text-right">
              <span className="text-2xl font-black text-[#8B6CE8]">{holisticHealthScore}</span>
              <span className="text-[11px] font-bold text-[#8E7F85]"> / 100</span>
            </div>
          </div>

          <div className="space-y-1.5">
            {healthAdviceLines.map((line, i) => (
              <div key={i} className="rounded-xl bg-white/80 px-3 py-2 text-[11px] text-[#4C3F44] leading-relaxed flex items-start gap-2">
                <Activity className="w-3.5 h-3.5 text-[#F45D7D] shrink-0 mt-0.5" />
                <span>{line}</span>
              </div>
            ))}
          </div>
        </div>

        {/* 7-Day Daily Steps Chart & Table */}
        <div className="soft-card p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-[#3A2E33]">每天走了多少步（近 7 天）</h3>
            <span className="text-[11px] font-semibold text-[#28A066]">达标 {hitDays}/7 天</span>
          </div>

          <div className="grid grid-cols-7 gap-1.5 items-end h-28 pt-3">
            {[...sortedSteps]
              .slice(0, 7)
              .reverse()
              .map((d) => {
                const hPct = Math.max(8, Math.round((d.steps / maxStepInWeek) * 100));
                const reached = d.steps >= DAILY_STEP_GOAL;
                return (
                  <div key={d.date} className="flex flex-col items-center gap-1 h-full justify-end">
                    <span className="text-[9px] font-bold text-[#5A4B50]">
                      {d.steps >= 1000 ? `${(d.steps / 1000).toFixed(1)}k` : d.steps}
                    </span>
                    <div className="w-full flex-1 flex items-end">
                      <div
                        className={`w-full rounded-t-lg transition-all ${
                          reached
                            ? 'bg-gradient-to-t from-[#28A066] to-[#6EE7B7]'
                            : 'bg-gradient-to-t from-[#F45D7D]/70 to-[#FDA4AF]'
                        }`}
                        style={{ height: `${hPct}%` }}
                      />
                    </div>
                    <span className="text-[9px] text-[#8E7F85]">{d.date.slice(5)}</span>
                  </div>
                );
              })}
          </div>

          <div className="divide-y divide-pink-50 pt-1">
            {sortedSteps.slice(0, 7).map((d) => (
              <div key={d.date} className="py-2 flex items-center justify-between text-xs">
                <div>
                  <span className="font-bold text-[#3A2E33]">{d.date}</span>
                  <span className="text-[10px] text-[#8E7F85] ml-2">
                    {d.distanceKm.toFixed(2)} km · {Math.round(d.activeKcal)} kcal
                  </span>
                </div>
                <div className="font-extrabold text-[#2D2622]">
                  {d.steps.toLocaleString()} <span className="text-[10px] font-normal text-[#8E7F85]">步</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Today's Sleep Score Card */}
        {latest && (
          <div className="soft-card p-4 bg-gradient-to-br from-white via-[#FAF6FF] to-[#FFF2F7] space-y-3.5">
            <div className="flex items-center justify-between">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-[#8E7F85]">{latest.date} 睡眠评分</span>
                  <span className={`text-[10px] px-2 py-0.5 rounded-full font-semibold ${latestMeta.bg} ${latestMeta.color}`}>
                    {latestMeta.text}
                  </span>
                </div>
                <div className="flex items-baseline gap-1">
                  <span className="text-4xl font-black text-[#3A2E33]">{latest.score}</span>
                  <span className="text-sm font-bold text-[#8E7F85]">/ 100 分</span>
                </div>
                <p className="text-xs text-[#5A4B50] leading-snug max-w-[220px]">{latest.summary}</p>
              </div>
              <img
                src="./images/cat-sleeping.jpg"
                alt="睡眠猫咪"
                className="w-24 h-24 rounded-2xl object-cover mix-blend-multiply shrink-0"
              />
            </div>

            <div className="grid grid-cols-4 gap-2 pt-2 border-t border-purple-100/60 text-center">
              <div className="rounded-xl bg-white/80 p-2">
                <p className="text-[10px] text-[#8E7F85]">实际睡眠</p>
                <p className="text-xs font-bold text-[#3A2E33] mt-0.5">{fmtMinutes(latest.asleepMinutes)}</p>
              </div>
              <div className="rounded-xl bg-white/80 p-2">
                <p className="text-[10px] text-[#8E7F85]">卧床时长</p>
                <p className="text-xs font-bold text-[#3A2E33] mt-0.5">{fmtMinutes(latest.inBedMinutes)}</p>
              </div>
              <div className="rounded-xl bg-white/80 p-2">
                <p className="text-[10px] text-[#8E7F85]">深睡 / REM</p>
                <p className="text-xs font-bold text-[#8B6CE8] mt-0.5">
                  {latest.deepMinutes}m / {latest.remMinutes}m
                </p>
              </div>
              <div className="rounded-xl bg-white/80 p-2">
                <p className="text-[10px] text-[#8E7F85]">夜醒次数</p>
                <p className="text-xs font-bold text-[#F45D7D] mt-0.5">{latest.awakeCount} 次</p>
              </div>
            </div>
          </div>
        )}

        {/* Secondary Sync Actions: Screenshot + Manual */}
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={handleUploadSleepScreenshot}
          className="hidden"
        />
        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={() => fileInputRef.current?.click()}
            className="py-2.5 px-3 rounded-2xl bg-white border border-purple-100 text-[#8B6CE8] text-xs font-semibold flex items-center justify-center gap-1.5 shadow-xs active:scale-95 transition"
          >
            <Camera className="w-4 h-4" />
            <span>传睡眠截图识别</span>
          </button>
          <button
            onClick={() => setShowManualModal(true)}
            className="py-2.5 px-3 rounded-2xl bg-white border border-pink-100 text-[#F45D7D] text-xs font-semibold flex items-center justify-center gap-1.5 shadow-xs active:scale-95 transition"
          >
            <Plus className="w-4 h-4" />
            <span>手动补充睡眠</span>
          </button>
        </div>

        {parsing && (
          <div className="soft-card p-3 flex items-center gap-2 text-xs text-[#8B6CE8] font-medium">
            <Sparkles className="w-4 h-4 animate-spin" />
            正在本地识别你的苹果「健康 → 睡眠」截图并计算睡眠评分...
          </div>
        )}

        {/* Optional Shortcut Guide */}
        {showShortcutGuide && (
          <div className="soft-card p-4 space-y-2.5 border border-purple-200">
            <h3 className="text-sm font-bold text-[#3A2E33] flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-[#8B6CE8]" />
              快捷指令自动化（电脑网页版同步方式）
            </h3>
            <p className="text-[11px] text-[#6B5B61] leading-relaxed">
              手机 App 内可直接点顶部「直连苹果健康」读取睡眠与步数；如需从手机推送到 Mac 本地网页版，可建一个 3 步快捷指令：
            </p>
            <ol className="text-[11px] text-[#55474D] space-y-1 list-decimal pl-4">
              <li>打开 iPhone「快捷指令」→「自动化」→ 每天起床时间触发。</li>
              <li>添加操作：「查找健康样本」→ 类型选「睡眠」。</li>
              <li>添加操作：「获取 URL 内容」（POST）：<span className="font-mono text-[#7A5AF8]">http://{lanIp}:3001/api/health/sleep-sync</span></li>
            </ol>
          </div>
        )}

        {/* 7-Day Sleep Score Trend */}
        <div className="soft-card p-4 space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-[#3A2E33]">近期睡眠评分趋势</h3>
            <span className="text-xs font-bold text-[#8B6CE8]">均分 {avgScore} 分</span>
          </div>
          <MiniSparkline
            values={[...records].reverse().map((r) => r.score)}
            color="#8B6CE8"
            fillColor="rgba(139,108,232,0.16)"
          />
        </div>

        {/* Sleep History */}
        <div className="soft-card p-4 space-y-2.5">
          <h3 className="text-sm font-bold text-[#3A2E33]">每日睡眠评分记录</h3>
          <div className="divide-y divide-pink-50">
            {records.map((r) => {
              const badge = scoreLabel(r.score);
              return (
                <div key={r.id} className="py-2.5 flex items-center justify-between gap-2">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2 text-xs font-bold text-[#3A2E33]">
                      <span>{r.date}</span>
                      <span className="text-[10px] font-normal text-[#8E7F85] inline-flex items-center gap-1">
                        <Moon className="w-3 h-3 text-[#8B6CE8]" /> {r.bedTime}
                        <Sun className="w-3 h-3 text-[#F28C48] ml-1" /> {r.wakeTime}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#7A6B70]">
                      睡 {fmtMinutes(r.asleepMinutes)} · 深睡 {r.deepMinutes}分 ·{' '}
                      {r.source === 'apple-health'
                        ? '苹果健康直连'
                        : r.source === 'apple-shortcut'
                        ? '快捷指令同步'
                        : r.source === 'apple-screenshot'
                        ? '健康截图识别'
                        : '手动记录'}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="text-base font-black text-[#3A2E33]">{r.score}分</span>
                    <div>
                      <span className={`text-[10px] px-2 py-0.5 rounded-full ${badge.bg} ${badge.color}`}>
                        {badge.text}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Manual Sleep Modal */}
      {showManualModal && (
        <div className="fixed inset-0 z-50 bg-black/35 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-4">
          <form onSubmit={submitManual} className="w-full max-w-md bg-white rounded-3xl p-5 space-y-3 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-base">录入苹果健康睡眠数据</h3>
              <button type="button" onClick={() => setShowManualModal(false)} className="text-xs text-[#8E7F85]">
                取消
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <label className="space-y-1">
                <span className="text-[#8E7F85]">入睡时间</span>
                <input type="time" value={bedTime} onChange={(e) => setBedTime(e.target.value)} className="w-full rounded-xl bg-[#FAF8FF] border border-purple-100 p-2" />
              </label>
              <label className="space-y-1">
                <span className="text-[#8E7F85]">醒来时间</span>
                <input type="time" value={wakeTime} onChange={(e) => setWakeTime(e.target.value)} className="w-full rounded-xl bg-[#FAF8FF] border border-purple-100 p-2" />
              </label>
              <label className="space-y-1">
                <span className="text-[#8E7F85]">实际睡眠（小时）</span>
                <input type="number" step="0.1" value={asleepHours} onChange={(e) => setAsleepHours(e.target.value)} className="w-full rounded-xl bg-[#FAF8FF] border border-purple-100 p-2" />
              </label>
              <label className="space-y-1">
                <span className="text-[#8E7F85]">卧床时长（小时）</span>
                <input type="number" step="0.1" value={inBedHours} onChange={(e) => setInBedHours(e.target.value)} className="w-full rounded-xl bg-[#FAF8FF] border border-purple-100 p-2" />
              </label>
              <label className="space-y-1">
                <span className="text-[#8E7F85]">深度睡眠（分钟）</span>
                <input type="number" value={deepMins} onChange={(e) => setDeepMins(e.target.value)} className="w-full rounded-xl bg-[#FAF8FF] border border-purple-100 p-2" />
              </label>
              <label className="space-y-1">
                <span className="text-[#8E7F85]">夜醒次数</span>
                <input type="number" value={awakeCount} onChange={(e) => setAwakeCount(e.target.value)} className="w-full rounded-xl bg-[#FAF8FF] border border-purple-100 p-2" />
              </label>
            </div>
            <button type="submit" className="w-full py-3 rounded-2xl bg-gradient-to-r from-[#9B7EF5] to-[#F45D7D] text-white font-semibold text-sm">
              计算今日睡眠评分
            </button>
          </form>
        </div>
      )}

      {/* Manual Steps Modal */}
      {showStepsModal && (
        <div className="fixed inset-0 z-50 bg-black/35 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-4">
          <form onSubmit={submitManualSteps} className="w-full max-w-md bg-white rounded-3xl p-5 space-y-3 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-base">更新今日步数</h3>
              <button type="button" onClick={() => setShowStepsModal(false)} className="text-xs text-[#8E7F85]">
                取消
              </button>
            </div>
            <label className="block space-y-1 text-xs">
              <span className="text-[#8E7F85]">今日步数（步）</span>
              <input
                type="number"
                min={0}
                value={manualSteps}
                onChange={(e) => setManualSteps(e.target.value)}
                className="w-full rounded-xl bg-[#F6FDF9] border border-emerald-100 p-2.5 text-sm font-bold"
              />
            </label>
            <button type="submit" className="w-full py-3 rounded-2xl bg-[#28A066] text-white font-semibold text-sm">
              保存今日步数
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
