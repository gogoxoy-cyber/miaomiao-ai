import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Bookmark,
  CheckCircle2,
  Clock,
  MessageCircle,
  Plus,
  Sparkles,
  Timer,
} from 'lucide-react';
import {
  CARE_DOMAIN_META,
  CARE_TUTORIALS,
  CareDomain,
  CareStep,
  CareTutorial,
} from '../data/careTutorials';
import { triggerHaptic } from '../utils/standaloneAi';

interface CareGuideViewProps {
  onAddTodoFromCare: (title: string) => void;
  onAskAiFromCare?: (prompt: string) => void;
  onClose: () => void;
}

const StepDiagramSvg: React.FC<{ type: CareStep['diagramType'] }> = ({ type }) => {
  const icons: Record<CareStep['diagramType'], { emoji: string; label: string; bg: string }> = {
    cleanse: { emoji: '🫧', label: '温和起泡清洁', bg: 'bg-[#FFEAF0]' },
    pat: { emoji: '✨', label: '轻拍按压吸收', bg: 'bg-[#F3ECFF]' },
    massage: { emoji: '💆‍♀️', label: '向上提拉手法', bg: 'bg-[#FFF5D9]' },
    mask: { emoji: '🧖‍♀️', label: '包裹锁水湿敷', bg: 'bg-[#E7F8F0]' },
    comb: { emoji: '🪮', label: '顺毛鳞片梳理', bg: 'bg-[#F1ECFF]' },
    blowdry: { emoji: '💨', label: '顺向吹风定型', bg: 'bg-[#E8F2FF]' },
    scrub: { emoji: '🧂', label: '局部软化去角质', bg: 'bg-[#FFF0E6]' },
    lotion: { emoji: '🧴', label: '趁微湿涂抹锁水', bg: 'bg-[#FFEAF0]' },
  };
  const m = icons[type];
  return (
    <div className={`w-16 h-16 rounded-2xl ${m.bg} border border-white shadow-xs flex flex-col items-center justify-center shrink-0`}>
      <span className="text-2xl leading-none">{m.emoji}</span>
      <span className="text-[9px] font-semibold text-[#5A4B50] mt-1 px-1 text-center leading-tight">
        {m.label}
      </span>
    </div>
  );
};

export const CareGuideView: React.FC<CareGuideViewProps> = ({
  onAddTodoFromCare,
  onAskAiFromCare,
  onClose,
}) => {
  const [domain, setDomain] = useState<CareDomain>('face');
  const [subCategory, setSubCategory] = useState<string>('全部');
  const [showFavOnly, setShowFavOnly] = useState<boolean>(false);
  const [selectedTutorial, setSelectedTutorial] = useState<CareTutorial | null>(null);
  const [favorites, setFavorites] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('mm_care_favs_v1');
      return saved ? JSON.parse(saved) : ['face-hydrate'];
    } catch {
      return ['face-hydrate'];
    }
  });
  const [checkedSteps, setCheckedSteps] = useState<Record<number, boolean>>({});
  const [timerSec, setTimerSec] = useState<number>(0);
  const [timerDoneBanner, setTimerDoneBanner] = useState<boolean>(false);

  useEffect(() => {
    localStorage.setItem('mm_care_favs_v1', JSON.stringify(favorites));
  }, [favorites]);

  useEffect(() => {
    if (timerSec <= 0) return;
    const t = setInterval(() => {
      setTimerSec((s) => {
        if (s <= 1) {
          triggerHaptic('success');
          setTimerDoneBanner(true);
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [timerSec]);

  const domainTutorials = showFavOnly
    ? CARE_TUTORIALS.filter((t) => favorites.includes(t.id))
    : CARE_TUTORIALS.filter((t) => t.domain === domain);
  const subCategories = ['全部', ...Array.from(new Set(domainTutorials.map((t) => t.subCategory)))];
  const visibleTutorials =
    subCategory === '全部'
      ? domainTutorials
      : domainTutorials.filter((t) => t.subCategory === subCategory);

  const toggleFav = (id: string) => {
    setFavorites((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  if (selectedTutorial) {
    const isFav = favorites.includes(selectedTutorial.id);
    const doneCount = Object.values(checkedSteps).filter(Boolean).length;

    return (
      <div className="fixed inset-0 z-50 bg-gradient-to-b from-[#FFF9F7] to-[#FFF2F4] overflow-y-auto">
        <div className="max-w-md mx-auto px-4 pt-safe pb-14 space-y-4">
          {/* Top Bar */}
          <div className="flex items-center justify-between pt-2">
            <button
              onClick={() => {
                setSelectedTutorial(null);
                setCheckedSteps({});
                setTimerSec(0);
              }}
              className="flex items-center gap-1 text-sm font-bold text-[#3A2E33] px-3 py-1.5 rounded-full bg-white border border-pink-100 shadow-xs"
            >
              <ArrowLeft className="w-4 h-4" />
              返回教程列表
            </button>
            <button
              onClick={() => toggleFav(selectedTutorial.id)}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold border flex items-center gap-1 ${
                isFav
                  ? 'bg-[#FFEAF0] border-[#FF7E97] text-[#F45D7D]'
                  : 'bg-white border-pink-100 text-[#6B5B61]'
              }`}
            >
              <Bookmark className={`w-3.5 h-3.5 ${isFav ? 'fill-current' : ''}`} />
              {isFav ? '已收藏' : '收藏'}
            </button>
          </div>

          {/* Tutorial Hero Card */}
          <div className="blush-banner p-4 flex items-center gap-3">
            <img
              src={selectedTutorial.coverImg}
              alt={selectedTutorial.title}
              className="w-24 h-24 rounded-2xl object-cover shrink-0 border-2 border-white shadow-xs"
            />
            <div className="space-y-1.5">
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-white text-[#F45D7D] font-bold">
                {CARE_DOMAIN_META[selectedTutorial.domain].label} · {selectedTutorial.subCategory}
              </span>
              <h2 className="text-[15px] font-bold text-[#3A2E33] leading-snug">
                {selectedTutorial.title}
              </h2>
              <p className="text-[11px] text-[#7A6B70]">
                适合：{selectedTutorial.skinOrType} · {selectedTutorial.timeCost}
              </p>
            </div>
          </div>

          <div className="soft-card p-3.5 text-xs text-[#55474D] leading-relaxed">
            {selectedTutorial.summary}
          </div>

          {/* Quick Timer, AI Customizer & Add Todo */}
          {timerDoneBanner && (
            <div className="rounded-2xl bg-[#E7F8F0] border border-emerald-200 px-3.5 py-2 text-xs font-bold text-[#1E7A4D] flex items-center justify-between">
              <span>🎉 护理倒计时完成啦！可以进入下一步咯~</span>
              <button type="button" onClick={() => setTimerDoneBanner(false)} className="underline text-[11px]">
                知道了
              </button>
            </div>
          )}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              onClick={() => {
                setTimerDoneBanner(false);
                triggerHaptic('light');
                setTimerSec(timerSec > 0 ? 0 : 180);
              }}
              className={`py-2.5 px-3 rounded-2xl text-xs font-semibold flex items-center justify-center gap-1.5 border ${
                timerSec > 0
                  ? 'bg-[#24293E] text-white border-[#24293E]'
                  : 'bg-white text-[#8B6CE8] border-purple-100'
              }`}
            >
              <Timer className="w-4 h-4" />
              {timerSec > 0
                ? `倒计时 ${Math.floor(timerSec / 60)}:${String(timerSec % 60).padStart(2, '0')} (点停止)`
                : '开启 3 分钟护理计时'}
            </button>
            <button
              onClick={() => onAddTodoFromCare(`完成「${selectedTutorial.title}」`)}
              className="py-2.5 px-3 rounded-2xl bg-gradient-to-r from-[#FF8DA1] to-[#F45D7D] text-white text-xs font-semibold flex items-center justify-center gap-1"
            >
              <Plus className="w-4 h-4" />
              加入今日待办
            </button>
          </div>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              {[
                [60, '1分'],
                [180, '3分'],
                [300, '5分'],
                [600, '10分'],
              ].map(([sec, lbl]) => (
                <button
                  key={String(sec)}
                  type="button"
                  onClick={() => {
                    setTimerDoneBanner(false);
                    triggerHaptic('light');
                    setTimerSec(Number(sec));
                  }}
                  className="px-2.5 py-1 rounded-full bg-white border border-purple-100 text-[10px] font-semibold text-[#7A5AF8]"
                >
                  ⏱️ {lbl}
                </button>
              ))}
            </div>
            {onAskAiFromCare && (
              <button
                type="button"
                onClick={() =>
                  onAskAiFromCare(
                    `我想做「${selectedTutorial.title}」（${selectedTutorial.skinOrType}），请结合我的记忆给我定制更贴合的简化步骤和避坑建议`
                  )
                }
                className="px-2.5 py-1 rounded-full bg-[#FFEAF0] text-[#F45D7D] text-[10px] font-bold inline-flex items-center gap-1 shrink-0"
              >
                <MessageCircle className="w-3 h-3" /> 问 AI 定制
              </button>
            )}
          </div>

          {/* Illustrated Step Cards */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#3A2E33]">图文分解步骤</h3>
              <span className="text-[11px] text-[#8E7F85]">
                打卡进度 {doneCount}/{selectedTutorial.steps.length}
              </span>
            </div>

            {selectedTutorial.steps.map((step, idx) => {
              const checked = Boolean(checkedSteps[idx]);
              return (
                <div
                  key={idx}
                  onClick={() => setCheckedSteps((prev) => ({ ...prev, [idx]: !prev[idx] }))}
                  className={`soft-card p-3.5 flex items-start gap-3 cursor-pointer transition ${
                    checked ? 'opacity-75 ring-1 ring-[#35B378]' : ''
                  }`}
                >
                  <StepDiagramSvg type={step.diagramType} />
                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="text-[13px] font-bold text-[#3A2E33]">
                        Step {idx + 1}. {step.title}
                      </h4>
                      <span className="text-[10px] text-[#8E7F85] shrink-0 inline-flex items-center gap-0.5">
                        <Clock className="w-2.5 h-2.5" /> {step.duration}
                      </span>
                    </div>
                    <p className="text-xs text-[#55474D] leading-relaxed">{step.desc}</p>
                    <p className="text-[11px] text-[#F45D7D] bg-[#FFF5F7] rounded-lg px-2 py-1">
                      💡 {step.tip}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Avoid & Bonus Tips */}
          <div className="soft-card p-4 space-y-2.5 text-xs">
            <div className="flex items-start gap-2 text-rose-600">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <p>
                <strong>避坑提醒：</strong>
                {selectedTutorial.avoidTip}
              </p>
            </div>
            <div className="flex items-start gap-2 text-[#28A066]">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <p>
                <strong>加分技巧：</strong>
                {selectedTutorial.bonusTip}
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const domainMeta = CARE_DOMAIN_META[domain];

  return (
    <div className="fixed inset-0 z-40 bg-gradient-to-b from-[#FFF9F7] to-[#FFF2F4] overflow-y-auto">
      <div className="max-w-md mx-auto px-4 pt-safe pb-14 space-y-4">
        {/* Header */}
        <div className="flex items-center justify-between pt-2">
          <button
            onClick={onClose}
            className="flex items-center gap-1 text-sm font-bold text-[#3A2E33] px-3 py-1.5 rounded-full bg-white border border-pink-100 shadow-xs"
          >
            <ArrowLeft className="w-4 h-4" />
            变美护理图文馆
          </button>
          <button
            type="button"
            onClick={() => {
              setShowFavOnly((v) => !v);
              setSubCategory('全部');
            }}
            className={`text-[11px] px-3 py-1.5 rounded-full font-semibold border transition ${
              showFavOnly
                ? 'bg-[#F45D7D] text-white border-[#F45D7D]'
                : 'bg-[#FFEAF0] text-[#F45D7D] border-pink-200/70'
            }`}
          >
            {showFavOnly ? `♥ 我的收藏 (${favorites.length})` : `已收藏 ${favorites.length} 篇`}
          </button>
        </div>

        {/* 3 Major Domain Tabs: 面部 / 头发 / 身体 */}
        <div className="grid grid-cols-3 gap-2">
          {(['face', 'hair', 'body'] as CareDomain[]).map((d) => {
            const meta = CARE_DOMAIN_META[d];
            const active = domain === d;
            return (
              <button
                key={d}
                onClick={() => {
                  setShowFavOnly(false);
                  setDomain(d);
                  setSubCategory('全部');
                }}
                className={`py-2.5 px-2 rounded-2xl text-xs font-bold border transition flex items-center justify-center gap-1 ${
                  active && !showFavOnly
                    ? 'bg-gradient-to-r from-[#FF8DA1] to-[#F45D7D] text-white border-transparent shadow-sm'
                    : 'bg-white text-[#55474D] border-pink-100'
                }`}
              >
                <span>{meta.emoji}</span>
                <span>{meta.label}</span>
              </button>
            );
          })}
        </div>

        {/* Domain Hero Banner */}
        <div className="blush-banner p-3.5 flex items-center justify-between gap-3">
          <div className="space-y-1.5">
            <h2 className="text-base font-bold text-[#3A2E33] flex items-center gap-1.5">
              {domainMeta.emoji} {domainMeta.label}教程
            </h2>
            <p className="text-xs text-[#7A6B70] leading-relaxed">
              图文分步拆解 + 避坑指南，照着做就能慢慢变精致呀 <Sparkles className="w-3 h-3 inline text-[#F45D7D]" />
            </p>
          </div>
          <img
            src={domainMeta.cover}
            alt={domainMeta.label}
            className="w-20 h-20 rounded-2xl object-cover shrink-0 border-2 border-white shadow-xs"
          />
        </div>

        {/* Sub-category Pills */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5">
          {subCategories.map((sub) => (
            <button
              key={sub}
              onClick={() => setSubCategory(sub)}
              className={`shrink-0 px-3.5 py-1.5 rounded-full text-xs font-medium border transition ${
                subCategory === sub
                  ? 'bg-[#3A2E33] text-white border-[#3A2E33]'
                  : 'bg-white text-[#6B5B61] border-pink-100'
              }`}
            >
              {sub}
            </button>
          ))}
        </div>

        {/* Illustrated Tutorial Cards */}
        <div className="space-y-3">
          {visibleTutorials.map((tut) => {
            const isFav = favorites.includes(tut.id);
            return (
              <div
                key={tut.id}
                onClick={() => setSelectedTutorial(tut)}
                className="soft-card p-3.5 flex items-center gap-3 cursor-pointer active:scale-[0.99] transition"
              >
                <img
                  src={tut.coverImg}
                  alt={tut.title}
                  className="w-20 h-20 rounded-2xl object-cover shrink-0 bg-[#FFF8F6]"
                />
                <div className="flex-1 min-w-0 space-y-1">
                  <div className="flex items-center justify-between gap-1">
                    <span className={`text-[10px] px-2 py-0.5 rounded-full font-semibold ${domainMeta.pillBg} ${domainMeta.accent}`}>
                      {tut.subCategory}
                    </span>
                    <span className="text-[10px] text-[#9A8990]">
                      {tut.steps.length} 图解步骤 · {tut.timeCost}
                    </span>
                  </div>
                  <h3 className="text-[14px] font-bold text-[#3A2E33] truncate">{tut.title}</h3>
                  <p className="text-[11px] text-[#7A6B70] line-clamp-2 leading-snug">{tut.summary}</p>
                  <div className="flex items-center justify-between pt-0.5">
                    <span className="text-[10px] text-[#9A8990]">适用：{tut.skinOrType}</span>
                    {isFav && <span className="text-[10px] text-[#F45D7D]">♥ 已收藏</span>}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
