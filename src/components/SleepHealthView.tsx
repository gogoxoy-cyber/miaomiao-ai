import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Camera,
  CheckCircle2,
  Moon,
  Plus,
  RefreshCw,
  Smartphone,
  Sparkles,
  Sun,
} from 'lucide-react';
import { SleepRecord } from '../types';
import { computeSleepScoreClient } from '../utils/standaloneAi';
import { MiniSparkline } from './Charts';

interface SleepHealthViewProps {
  records: SleepRecord[];
  onAddSleep: (rec: Omit<SleepRecord, 'id'>) => void;
  onMergeSynced: (synced: SleepRecord[]) => void;
  onClose: () => void;
}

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

export const SleepHealthView: React.FC<SleepHealthViewProps> = ({
  records,
  onAddSleep,
  onMergeSynced,
  onClose,
}) => {
  const [lanIp, setLanIp] = useState('127.0.0.1');
  const [showShortcutGuide, setShowShortcutGuide] = useState(false);
  const [showManualModal, setShowManualModal] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [bedTime, setBedTime] = useState('23:30');
  const [wakeTime, setWakeTime] = useState('07:20');
  const [asleepHours, setAsleepHours] = useState('7.4');
  const [inBedHours, setInBedHours] = useState('7.9');
  const [deepMins, setDeepMins] = useState('95');
  const [remMins, setRemMins] = useState('88');
  const [awakeCount, setAwakeCount] = useState('1');

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    fetch('/api/health')
      .then((r) => r.json())
      .then((d) => {
        if (d.lanIp) setLanIp(d.lanIp);
      })
      .catch(() => {});

    const onAppleHealth = (ev: Event) => {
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
        source: 'apple-shortcut',
        summary,
      });
      setSyncing(false);
    };

    window.addEventListener('appleHealthSleep', onAppleHealth);
    return () => window.removeEventListener('appleHealthSleep', onAppleHealth);
  }, []);

  const latest = records[0];
  const latestMeta = scoreLabel(latest?.score || 85);
  const avgScore = records.length
    ? Math.round(records.reduce((s, r) => s + r.score, 0) / records.length)
    : 85;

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
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '睡眠截图识别失败');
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

  const pullShortcutSynced = async () => {
    setSyncing(true);
    setErrorMsg(null);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const hkBridge = (window as any)?.webkit?.messageHandlers?.appleHealth;
    if (hkBridge) {
      hkBridge.postMessage('fetch');
      setTimeout(() => setSyncing(false), 4000);
      return;
    }
    try {
      const res = await fetch('/api/health/sleep');
      const data = await res.json();
      if (Array.isArray(data.records) && data.records.length > 0) {
        onMergeSynced(data.records);
      } else {
        setErrorMsg('手机快捷指令还没有推过数据哦，先按「同步指南」配置一次，或直接上传苹果健康睡眠截图~');
      }
    } catch {
      setErrorMsg('拉取同步数据失败');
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
      const data = await res.json();
      if (data.record) {
        onAddSleep({ ...data.record, source: 'manual' });
        setShowManualModal(false);
        return;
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
            苹果健康 · 睡眠评分
          </button>
          <button
            onClick={() => setShowShortcutGuide((v) => !v)}
            className="flex items-center gap-1 px-3 py-1.5 rounded-full bg-white text-xs font-medium text-[#8B6CE8] border border-purple-100 shadow-xs"
          >
            <Smartphone className="w-3.5 h-3.5" />
            iPhone 自动同步
          </button>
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

        {/* Sync Actions: Apple Health Screenshot + Shortcut Pull + Manual */}
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={handleUploadSleepScreenshot}
          className="hidden"
        />
        <div className="grid grid-cols-3 gap-2">
          <button
            onClick={() => fileInputRef.current?.click()}
            className="py-2.5 px-2 rounded-2xl bg-gradient-to-r from-[#9B7EF5] to-[#F45D7D] text-white text-[11px] font-semibold flex flex-col items-center gap-1 shadow-xs active:scale-95 transition"
          >
            <Camera className="w-4 h-4" />
            <span>传苹果睡眠截图</span>
          </button>
          <button
            onClick={pullShortcutSynced}
            className="py-2.5 px-2 rounded-2xl bg-white border border-purple-100 text-[#8B6CE8] text-[11px] font-semibold flex flex-col items-center gap-1 shadow-xs active:scale-95 transition"
          >
            <RefreshCw className={`w-4 h-4 ${syncing ? 'animate-spin' : ''}`} />
            <span>拉取快捷指令同步</span>
          </button>
          <button
            onClick={() => setShowManualModal(true)}
            className="py-2.5 px-2 rounded-2xl bg-white border border-pink-100 text-[#F45D7D] text-[11px] font-semibold flex flex-col items-center gap-1 shadow-xs active:scale-95 transition"
          >
            <Plus className="w-4 h-4" />
            <span>手动录入睡眠</span>
          </button>
        </div>

        {parsing && (
          <div className="soft-card p-3 flex items-center gap-2 text-xs text-[#8B6CE8] font-medium">
            <Sparkles className="w-4 h-4 animate-spin" />
            正在本地识别你的苹果「健康 → 睡眠」截图并计算睡眠评分...
          </div>
        )}

        {errorMsg && (
          <div className="rounded-2xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-800">
            {errorMsg}
          </div>
        )}

        {/* Apple Health Shortcut Guide */}
        {showShortcutGuide && (
          <div className="soft-card p-4 space-y-2.5 border border-purple-200">
            <h3 className="text-sm font-bold text-[#3A2E33] flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-[#8B6CE8]" />
              用苹果「快捷指令」每天自动读取健康睡眠并评分
            </h3>
            <p className="text-[11px] text-[#6B5B61] leading-relaxed">
              网页无法直接跳过系统权限读取苹果 HealthKit，但用 iPhone 自带的 <strong>快捷指令自动化</strong>（比如每天早上 8:00 自动触发）10 秒就能自动传过来：
            </p>
            <ol className="text-[11px] text-[#55474D] space-y-1 list-decimal pl-4">
              <li>打开 iPhone「快捷指令」→「自动化」→ 每天起床时间触发。</li>
              <li>添加操作：「查找健康样本」→ 类型选「睡眠」（最近 1 天）。</li>
              <li>添加操作：「获取 URL 内容」，方法选 <strong>POST</strong>，地址填：</li>
            </ol>
            <div className="font-mono text-[10px] bg-[#FAF6FF] border border-purple-100 rounded-xl p-2 text-[#7A5AF8] break-all">
              http://{lanIp}:3001/api/health/sleep-sync
            </div>
            <p className="text-[10px] text-[#8E7F85]">
              请求体选 JSON：<code>{`{"asleepMinutes": 430, "inBedMinutes": 465, "deepMinutes": 95, "remMinutes": 90, "awakeCount": 1}`}</code>
            </p>
          </div>
        )}

        {/* 7-Day Score Trend */}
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
                      {r.source === 'apple-shortcut'
                        ? '苹果健康同步'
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
    </div>
  );
};
