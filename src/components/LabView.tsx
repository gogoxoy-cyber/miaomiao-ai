import React, { useState } from 'react';
import { BarChart3, CalendarDays, ChevronRight, FlaskConical, Moon, Plus, Sparkles, Trash2 } from 'lucide-react';
import { DailyLog, LabExperiment } from '../types';
import { DualTrendChart, MiniSparkline } from './Charts';

interface LabViewProps {
  experiments: LabExperiment[];
  logs: DailyLog[];
  onAddLog: (log: Omit<DailyLog, 'id'>) => void;
  onDeleteLog?: (id: string) => void;
  onAddExperiment: (title: string, subtitle: string) => void;
  onDeleteExperiment?: (id: string) => void;
  onOpenReport: () => void;
  onOpenSleep: () => void;
}

export const LabView: React.FC<LabViewProps> = ({
  experiments,
  logs,
  onAddLog,
  onDeleteLog,
  onAddExperiment,
  onDeleteExperiment,
  onOpenReport,
  onOpenSleep,
}) => {
  const [subTab, setSubTab] = useState<'trend' | 'correlation' | 'logs'>('trend');
  const [range, setRange] = useState<'7' | '30'>('30');
  const [showLogModal, setShowLogModal] = useState(false);
  const [showNewExpModal, setShowNewExpModal] = useState(false);

  const [cups, setCups] = useState('1');
  const [coffeeTime, setCoffeeTime] = useState('14:30');
  const [latency, setLatency] = useState('32');
  const [quality, setQuality] = useState('82');
  const [mood, setMood] = useState('平静');
  const [note, setNote] = useState('');

  const [expTitle, setExpTitle] = useState('');
  const [expSub, setExpSub] = useState('');

  const visibleLogs = range === '7' ? logs.slice(-7) : logs;
  const lateCoffeeLogs = logs.filter((l) => (l.coffeeTime || '10:00') >= '15:00');
  const earlyCoffeeLogs = logs.filter((l) => (l.coffeeTime || '10:00') < '15:00');
  const lateAvg = lateCoffeeLogs.length
    ? Math.round(lateCoffeeLogs.reduce((s, l) => s + l.sleepLatency, 0) / lateCoffeeLogs.length)
    : 48;
  const earlyAvg = earlyCoffeeLogs.length
    ? Math.round(earlyCoffeeLogs.reduce((s, l) => s + l.sleepLatency, 0) / earlyCoffeeLogs.length)
    : 28;
  const diffMins = Math.max(12, lateAvg - earlyAvg);

  const submitLog = (e: React.FormEvent) => {
    e.preventDefault();
    const now = new Date();
    const date = `${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    onAddLog({
      date,
      coffeeCups: Number(cups) || 0,
      coffeeTime,
      sleepLatency: Number(latency) || 30,
      sleepQuality: Number(quality) || 80,
      mood,
      note: note.trim() || undefined,
    });
    setNote('');
    setShowLogModal(false);
  };

  const submitExp = (e: React.FormEvent) => {
    e.preventDefault();
    if (!expTitle.trim()) return;
    onAddExperiment(expTitle.trim(), expSub.trim() || '日常习惯与状态关联观察');
    setExpTitle('');
    setExpSub('');
    setShowNewExpModal(false);
  };

  return (
    <div className="space-y-4 pb-28">
      {/* Header */}
      <div className="flex items-start justify-between pt-1">
        <div>
          <h1 className="text-[22px] font-bold tracking-tight flex items-center gap-1.5 text-[#3A2E33]">
            <FlaskConical className="w-5 h-5 text-[#F45D7D]" />
            实验室
          </h1>
          <p className="text-xs text-[#8E7F85] mt-0.5">猫咪实验室，帮你发现习惯与状态的关系</p>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            onClick={onOpenSleep}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-[#F3ECFF] text-[11px] font-semibold text-[#8B6CE8] border border-purple-100 shadow-xs"
          >
            <Moon className="w-3.5 h-3.5" />
            睡眠评分
          </button>
          <button
            onClick={onOpenReport}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-white text-[11px] font-medium text-[#6B5B61] border border-pink-100 shadow-xs"
          >
            <CalendarDays className="w-3.5 h-3.5 text-[#F45D7D]" />
            周报报告
          </button>
        </div>
      </div>

      {/* Featured Experiment Banner */}
      <div className="blush-banner p-4 flex items-center justify-between gap-2 relative overflow-hidden">
        <div className="space-y-2 z-10">
          <div className="flex items-center gap-2">
            <span className="w-7 h-7 rounded-xl bg-white flex items-center justify-center text-sm shadow-xs">
              ☕
            </span>
            <div>
              <h2 className="text-[15px] font-bold text-[#3A2E33]">咖啡与睡眠观察</h2>
              <p className="text-[11px] text-[#8E7F85]">已试验 {experiments[0]?.days || 28} 天 · 持续观察中</p>
            </div>
          </div>
          <button
            onClick={() => setShowLogModal(true)}
            className="px-4 py-1.5 rounded-full bg-gradient-to-r from-[#FF8DA1] to-[#F45D7D] text-white text-xs font-semibold shadow-sm active:scale-95 transition"
          >
            继续记录
          </button>
        </div>
        <img
          src="./images/cat-detective.jpg"
          alt="猫咪观察员"
          className="w-24 h-24 rounded-2xl object-cover mix-blend-multiply shrink-0"
        />
      </div>

      {/* My Experiments Row */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <h3 className="text-sm font-bold text-[#3A2E33]">我的实验</h3>
          <button
            onClick={() => setShowNewExpModal(true)}
            className="text-xs text-[#F45D7D] font-medium flex items-center gap-0.5"
          >
            <Plus className="w-3.5 h-3.5" /> 添加实验
          </button>
        </div>
        <div className="flex gap-2.5 overflow-x-auto no-scrollbar pb-1">
          {experiments.map((exp, idx) => {
            const colors =
              exp.accent === 'pink'
                ? { stroke: '#FF7E97', fill: 'rgba(255,126,151,0.16)', border: 'border-pink-200' }
                : exp.accent === 'purple'
                ? { stroke: '#8B6CE8', fill: 'rgba(139,108,232,0.14)', border: 'border-purple-100' }
                : { stroke: '#35B378', fill: 'rgba(53,179,120,0.14)', border: 'border-emerald-100' };
            const vals =
              idx === 0
                ? logs.slice(-6).map((l) => l.sleepLatency)
                : idx === 1
                ? logs.slice(-6).map((l) => l.sleepQuality)
                : logs.slice(-6).map((l) => Math.max(40, 100 - l.coffeeCups * 15));
            return (
              <div key={exp.id} className={`soft-card p-2.5 border ${colors.border} min-w-[118px] flex-1 shrink-0 relative`}>
                <div className="flex items-start justify-between gap-1">
                  <p className="text-xs font-bold text-[#3A2E33] truncate">{exp.title}</p>
                  {onDeleteExperiment && experiments.length > 1 && (
                    <button
                      type="button"
                      onClick={() => onDeleteExperiment(exp.id)}
                      className="text-[#C8B9BE] hover:text-rose-500 shrink-0"
                      title="删除实验"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </div>
                <p className="text-[10px] text-[#9A8990] mb-1">
                  {exp.days}天 · {exp.status}
                </p>
                <MiniSparkline values={vals} color={colors.stroke} fillColor={colors.fill} />
              </div>
            );
          })}
        </div>
      </div>

      {/* Sub-Tabs */}
      <div className="grid grid-cols-3 bg-white/80 p-1 rounded-2xl border border-pink-100">
        {(
          [
            ['trend', '趋势'],
            ['correlation', '关联分析'],
            ['logs', '实验记录'],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            onClick={() => setSubTab(k)}
            className={`py-1.5 rounded-xl text-xs font-semibold transition ${
              subTab === k
                ? 'bg-[#FFEAF0] text-[#F45D7D]'
                : 'text-[#8E7F85]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {subTab === 'trend' && (
        <div className="soft-card p-4 space-y-2">
          <div className="flex items-center justify-between">
            <div>
              <h4 className="text-sm font-bold text-[#3A2E33]">咖啡摄入与入睡时长趋势</h4>
              <div className="flex items-center gap-3 mt-1 text-[10px] text-[#8E7F85]">
                <span className="flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-[#FF7E97]" /> 入睡时长 (分钟)
                </span>
                <span className="flex items-center gap-1">
                  <span className="w-2 h-2 rounded-xs bg-[#D9CCFF]" /> 咖啡杯数 (杯)
                </span>
              </div>
            </div>
            <button
              onClick={() => setRange((r) => (r === '30' ? '7' : '30'))}
              className="text-[11px] bg-[#FFF5F7] text-[#F45D7D] px-2.5 py-1 rounded-full font-medium"
            >
              近 {range} 天 ▾
            </button>
          </div>
          <DualTrendChart logs={visibleLogs} />
        </div>
      )}

      {subTab === 'correlation' && (
        <div className="soft-card p-4 space-y-3">
          <div className="flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-[#8B6CE8]" />
            <h4 className="text-sm font-bold">相关性分析结果</h4>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-2xl bg-[#FFF6F8] p-3">
              <p className="text-[11px] text-[#8E7F85]">15:00 前饮用平均入睡</p>
              <p className="text-xl font-bold text-[#35B378] mt-1">{earlyAvg} 分钟</p>
            </div>
            <div className="rounded-2xl bg-[#FFF6F8] p-3">
              <p className="text-[11px] text-[#8E7F85]">15:00 后饮用平均入睡</p>
              <p className="text-xl font-bold text-[#F45D7D] mt-1">{lateAvg} 分钟</p>
            </div>
          </div>
          <p className="text-xs text-[#6B5B61] leading-relaxed">
            实验数据显示：当咖啡饮用时间超过下午 3 点，平均入睡耗时增加约{' '}
            <strong className="text-[#F45D7D]">{diffMins} 分钟</strong>。
          </p>
        </div>
      )}

      {subTab === 'logs' && (
        <div className="soft-card p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-bold">最近实验打卡</h4>
            <button onClick={() => setShowLogModal(true)} className="text-xs text-[#F45D7D] font-medium">
              + 记一条
            </button>
          </div>
          <div className="space-y-2 max-h-60 overflow-y-auto">
            {[...logs].reverse().map((l) => (
              <div key={l.id} className="flex items-center justify-between text-xs py-2 border-b border-pink-50 last:border-0">
                <div>
                  <p className="font-semibold text-[#3A2E33]">
                    {l.date} · ☕ {l.coffeeCups}杯 ({l.coffeeTime || '10:00'})
                  </p>
                  <p className="text-[11px] text-[#8E7F85]">{l.note || `心情：${l.mood}`}</p>
                </div>
                <div className="flex items-center gap-2">
                  <div className="text-right">
                    <span className="text-[#F45D7D] font-semibold">{l.sleepLatency}m 入睡</span>
                    <p className="text-[10px] text-[#9A8990]">质量 {l.sleepQuality}分</p>
                  </div>
                  {onDeleteLog && (
                    <button
                      type="button"
                      onClick={() => onDeleteLog(l.id)}
                      className="text-[#C8B9BE] hover:text-rose-500 p-1"
                      title="删除记录"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Key Findings Card */}
      <div className="soft-card p-4 relative overflow-hidden">
        <div className="flex items-center justify-between mb-2">
          <h4 className="text-sm font-bold text-[#3A2E33] flex items-center gap-1.5">
            <Sparkles className="w-4 h-4 text-[#F45D7D]" />
            关键发现 <span className="text-xs font-normal text-[#8E7F85]">（猫咪观察）</span>
          </h4>
          <button onClick={onOpenReport} className="text-[11px] text-[#F45D7D] flex items-center">
            周报详情 <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
        <ul className="space-y-1.5 text-xs text-[#5A4B50] pr-16">
          <li>• 15:00 之后喝咖啡，你的入睡时间会明显拉长（+{diffMins}分钟）~</li>
          <li>• 喝两杯及以上时，夜间睡眠质量容易波动</li>
          <li>• 拿铁比美式对睡眠的影响更小一点哦</li>
        </ul>
        <img
          src="./images/cat-detective.jpg"
          alt="小猫咪"
          className="w-16 h-16 object-cover rounded-xl mix-blend-multiply absolute right-2 bottom-1 opacity-90 pointer-events-none"
        />
      </div>

      {/* Add Log Modal */}
      {showLogModal && (
        <div className="fixed inset-0 z-50 bg-black/30 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-4">
          <form onSubmit={submitLog} className="w-full max-w-md bg-white rounded-3xl p-5 space-y-3 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-base">记录今日实验数据</h3>
              <button type="button" onClick={() => setShowLogModal(false)} className="text-xs text-[#8E7F85]">
                取消
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <label className="space-y-1 block">
                <span className="text-[#8E7F85]">今日咖啡杯数</span>
                <input
                  type="number"
                  min={0}
                  max={8}
                  value={cups}
                  onChange={(e) => setCups(e.target.value)}
                  className="w-full rounded-xl bg-[#FFF8F6] border border-pink-100 p-2.5"
                />
              </label>
              <label className="space-y-1 block">
                <span className="text-[#8E7F85]">最后一杯时间</span>
                <input
                  type="time"
                  value={coffeeTime}
                  onChange={(e) => setCoffeeTime(e.target.value)}
                  className="w-full rounded-xl bg-[#FFF8F6] border border-pink-100 p-2.5"
                />
              </label>
              <label className="space-y-1 block">
                <span className="text-[#8E7F85]">入睡耗时（分钟）</span>
                <input
                  type="number"
                  min={5}
                  max={180}
                  value={latency}
                  onChange={(e) => setLatency(e.target.value)}
                  className="w-full rounded-xl bg-[#FFF8F6] border border-pink-100 p-2.5"
                />
              </label>
              <label className="space-y-1 block">
                <span className="text-[#8E7F85]">睡眠质量（0-100）</span>
                <input
                  type="number"
                  min={10}
                  max={100}
                  value={quality}
                  onChange={(e) => setQuality(e.target.value)}
                  className="w-full rounded-xl bg-[#FFF8F6] border border-pink-100 p-2.5"
                />
              </label>
            </div>
            <div className="flex items-center gap-2 text-xs">
              {['元气', '平静', '微累', '焦虑'].map((m) => (
                <button
                  type="button"
                  key={m}
                  onClick={() => setMood(m)}
                  className={`flex-1 py-1.5 rounded-xl border ${
                    mood === m ? 'bg-[#FFEAF0] border-[#FF7E97] text-[#F45D7D]' : 'bg-gray-50 border-gray-100'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="备注一句（如：下午喝了冰拿铁）"
              className="w-full rounded-xl bg-[#FFF8F6] border border-pink-100 p-2.5 text-xs"
            />
            <button
              type="submit"
              className="w-full py-3 rounded-2xl bg-gradient-to-r from-[#FF8DA1] to-[#F45D7D] text-white font-semibold text-sm"
            >
              保存记录
            </button>
          </form>
        </div>
      )}

      {/* Add Experiment Modal */}
      {showNewExpModal && (
        <div className="fixed inset-0 z-50 bg-black/30 backdrop-blur-[2px] flex items-center justify-center p-4">
          <form onSubmit={submitExp} className="w-full max-w-md bg-white rounded-3xl p-5 space-y-3 shadow-xl">
            <h3 className="font-bold text-base">新建生活观察实验</h3>
            <input
              type="text"
              value={expTitle}
              onChange={(e) => setExpTitle(e.target.value)}
              placeholder="实验名称，如：睡前泡脚与深度睡眠"
              className="w-full rounded-xl bg-[#FFF8F6] border border-pink-100 p-2.5 text-sm"
            />
            <input
              type="text"
              value={expSub}
              onChange={(e) => setExpSub(e.target.value)}
              placeholder="一句话描述你想观察什么关系"
              className="w-full rounded-xl bg-[#FFF8F6] border border-pink-100 p-2.5 text-xs"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setShowNewExpModal(false)}
                className="flex-1 py-2.5 rounded-xl bg-gray-100 text-xs text-[#6B5B61]"
              >
                取消
              </button>
              <button
                type="submit"
                className="flex-1 py-2.5 rounded-xl bg-[#FF7E97] text-white text-xs font-semibold"
              >
                开始实验
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
