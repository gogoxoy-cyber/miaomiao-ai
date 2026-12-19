import React, { useEffect, useState } from 'react';
import {
  Activity,
  Award,
  Bell,
  Calendar,
  CheckSquare,
  ChevronRight,
  Download,
  HelpCircle,
  MessageCircle,
  Moon,
  Palette,
  Pencil,
  Salad,
  Sparkles,
  Upload,
  Wallet,
} from 'lucide-react';
import { PROVIDER_OPTIONS } from '../data/initialState';
import { AiConfig, AiProvider, DailyLog, LabExperiment, MemoryItem, ThemeKey, UserProfile } from '../types';
import {
  getLocalDateStr,
  isNativeFileBundle,
  scheduleNativeDailyReminder,
  testAiConnection,
  triggerHaptic,
} from '../utils/standaloneAi';

interface ProfileViewProps {
  profile: UserProfile;
  aiConfig: AiConfig;
  memories: MemoryItem[];
  logs: DailyLog[];
  experiments: LabExperiment[];
  showAiModal: boolean;
  setShowAiModal: (open: boolean) => void;
  onUpdateProfile: (patch: Partial<UserProfile>) => void;
  onUpdateAiConfig: (cfg: AiConfig) => void;
  onOpenReport: () => void;
  onOpenLedger: () => void;
  onOpenDance: () => void;
  onOpenTodos: () => void;
  onOpenSleep: () => void;
  onOpenCare: () => void;
  onOpenNutrition: () => void;
  onOpenQuickChat: () => void;
  onJumpLab: () => void;
  onExportFullBackup?: () => Record<string, unknown>;
  onRestoreFullBackup?: (data: Record<string, unknown>) => boolean;
  clickFxEnabled: boolean;
  onToggleClickFx: () => void;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  profile,
  aiConfig,
  memories,
  logs,
  experiments,
  showAiModal,
  setShowAiModal,
  onUpdateProfile,
  onUpdateAiConfig,
  onOpenReport,
  onOpenLedger,
  onOpenDance,
  onOpenTodos,
  onOpenSleep,
  onOpenCare,
  onOpenNutrition,
  onOpenQuickChat,
  onJumpLab,
  onExportFullBackup,
  onRestoreFullBackup,
  clickFxEnabled,
  onToggleClickFx,
}) => {
  const [lanIp, setLanIp] = useState('127.0.0.1');
  const [showPwaModal, setShowPwaModal] = useState(false);
  const [showThemeModal, setShowThemeModal] = useState(false);
  const [showEditName, setShowEditName] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [importJsonText, setImportJsonText] = useState('');
  const [importError, setImportError] = useState<string | null>(null);
  const [infoModal, setInfoModal] = useState<string | null>(null);

  const [draftConfig, setDraftConfig] = useState<AiConfig>(aiConfig);
  const [draftName, setDraftName] = useState(profile.name);
  const [draftPet, setDraftPet] = useState(profile.petName);
  const [testingAi, setTestingAi] = useState(false);
  const [testAiResult, setTestAiResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [bedtimeReminder, setBedtimeReminder] = useState(() => localStorage.getItem('mm_rem_bedtime') === '1');
  const [afternoonReminder, setAfternoonReminder] = useState(() => localStorage.getItem('mm_rem_afternoon') === '1');

  const toggleBedtimeReminder = () => {
    const next = !bedtimeReminder;
    setBedtimeReminder(next);
    localStorage.setItem('mm_rem_bedtime', next ? '1' : '0');
    triggerHaptic('light');
    scheduleNativeDailyReminder(
      'daily-bedtime-2230',
      '贝和团 · 该准备早睡啦 🌙',
      '22:30 啦！放下手机做 3 分钟肩颈放松，今晚睡个深度好觉~',
      22,
      30,
      next
    );
    setInfoModal(next ? '已开启每晚 22:30 早睡系统提醒 🌙（首次开启请在系统弹窗点允许通知）' : '已关闭每晚早睡提醒');
  };

  const toggleAfternoonReminder = () => {
    const next = !afternoonReminder;
    setAfternoonReminder(next);
    localStorage.setItem('mm_rem_afternoon', next ? '1' : '0');
    triggerHaptic('light');
    scheduleNativeDailyReminder(
      'daily-hydration-1430',
      '贝和团 · 下午喝水 & 咖啡控量提醒 💧',
      '快到 15:00 啦，今天最后一杯咖啡记得收尾，顺便喝一杯温水哦~',
      14,
      30,
      next
    );
    setInfoModal(next ? '已开启每日 14:30 喝水与咖啡控量系统提醒 💧' : '已关闭每日下午喝水提醒');
  };

  useEffect(() => {
    setDraftConfig(aiConfig);
  }, [aiConfig]);

  useEffect(() => {
    if (isNativeFileBundle()) return;
    fetch('/api/health')
      .then((r) => r.json())
      .then((d) => {
        if (d.lanIp) setLanIp(d.lanIp);
      })
      .catch(() => {});
  }, []);

  const handleExport = () => {
    const payload = onExportFullBackup
      ? onExportFullBackup()
      : { profile, memories, logs, experiments, exportedAt: new Date().toISOString() };
    const jsonText = JSON.stringify(payload, null, 2);
    if (isNativeFileBundle()) {
      navigator.clipboard?.writeText(jsonText).catch(() => {});
      triggerHaptic('success');
      setInfoModal(
        '已将你的全量个人数据备份（记忆、账单、营养、待办、睡眠、练舞与设置）复制到剪贴板，可粘贴到系统备忘录长期保存，换机时点「恢复数据备份」即可一键还原~'
      );
      return;
    }
    const blob = new Blob([jsonText], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `miaomiao-backup-${getLocalDateStr()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onRestoreFullBackup) return;
    setImportError(null);
    try {
      const parsed = JSON.parse(importJsonText.trim());
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        setImportError('备份格式不正确，请粘贴完整的 JSON 备份内容');
        return;
      }
      const ok = onRestoreFullBackup(parsed as Record<string, unknown>);
      if (!ok) {
        setImportError('未在备份中找到可恢复的数据字段，请检查是否粘贴完整');
        return;
      }
      triggerHaptic('success');
      setShowImportModal(false);
      setImportJsonText('');
      setInfoModal('个人数据已成功恢复完成 ✨');
    } catch {
      setImportError('JSON 解析失败，请确认完整复制了导出时的全部备份文本');
    }
  };

  const handleTestAi = async () => {
    setTestingAi(true);
    setTestAiResult(null);
    const res = await testAiConnection(draftConfig);
    setTestAiResult({ ok: res.ok, message: res.message });
    triggerHaptic(res.ok ? 'success' : 'warning');
    setTestingAi(false);
  };

  const selectProvider = (provider: AiProvider) => {
    const preset = PROVIDER_OPTIONS.find((p) => p.id === provider);
    setDraftConfig((prev) => ({
      ...prev,
      provider,
      baseUrl: preset?.baseUrl || prev.baseUrl,
      model: preset?.defaultModel || prev.model,
    }));
  };

  const saveAiConfig = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateAiConfig(draftConfig);
    setShowAiModal(false);
  };

  const tools = [
    { icon: <Wallet className="w-5 h-5 text-[#D98218]" />, label: '记账本', onClick: onOpenLedger },
    { icon: <Salad className="w-5 h-5 text-[#28A066]" />, label: '营养记录', onClick: onOpenNutrition },
    { icon: <Activity className="w-5 h-5 text-[#F45D7D]" />, label: '古典&女团舞', onClick: onOpenDance },
    { icon: <CheckSquare className="w-5 h-5 text-[#35B378]" />, label: '待办清单', onClick: onOpenTodos },
    { icon: <Moon className="w-5 h-5 text-[#8B6CE8]" />, label: '睡眠评分', onClick: onOpenSleep },
    { icon: <Sparkles className="w-5 h-5 text-[#F45D7D]" />, label: '护理图文馆', onClick: onOpenCare },
    { icon: <Calendar className="w-5 h-5 text-[#F45D7D]" />, label: '周报报告', onClick: onOpenReport },
    { icon: <MessageCircle className="w-5 h-5 text-[#FF7E97]" />, label: 'AI 聊天', onClick: onOpenQuickChat },
  ];

  const badges = [
    {
      title: '相伴成长',
      sub: `第 ${profile.joinedDays} 天`,
      emoji: '🌸',
      bg: 'bg-[#FFF5E8]',
    },
    {
      title: '记忆守护',
      sub: `已记 ${memories.length} 条`,
      emoji: '💕',
      bg: 'bg-[#FFF0F4]',
    },
    {
      title: '记录达人',
      sub: `共 ${logs.length} 条`,
      emoji: '📝',
      bg: 'bg-[#F1ECFF]',
    },
    {
      title: '习惯实验',
      sub: `${experiments.length} 项进行中`,
      emoji: '🧪',
      bg: 'bg-[#E9F8F1]',
    },
  ];

  return (
    <div className="space-y-4 pb-28">
      {/* Header */}
      <div className="flex items-center justify-between pt-1">
        <h1 className="text-[22px] font-bold text-[#3A2E33]">我的</h1>
        <button
          onClick={() => setShowAiModal(true)}
          className="text-xs px-3 py-1.5 rounded-full bg-white border border-pink-100 text-[#6B5B61] shadow-xs"
        >
          ⚙️ AI 设置
        </button>
      </div>

      {/* User Card */}
      <div className="soft-card p-4 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <img
              src="./images/mascot-hero.jpg"
              alt="头像"
              className="w-14 h-14 rounded-full object-cover border-2 border-[#FFD7E0]"
            />
            <div>
              <div className="flex items-center gap-1.5">
                <span className="text-base font-bold text-[#3A2E33]">{profile.name}</span>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#FFEAF0] text-[#F45D7D] font-medium">
                  免VPN版
                </span>
              </div>
              <p className="text-[11px] text-[#8E7F85] mt-0.5">
                猫咪编号：{profile.memberId} · 与{profile.petName}相遇第 {profile.joinedDays} 天
              </p>
            </div>
          </div>
          <button
            onClick={() => setShowEditName(true)}
            className="p-2 rounded-full bg-[#FFF7F5] text-[#8E7F85] hover:text-[#F45D7D]"
          >
            <Pencil className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-4 text-center pt-1 border-t border-pink-50">
          <div>
            <p className="text-lg font-bold text-[#3A2E33]">{profile.joinedDays}</p>
            <p className="text-[10px] text-[#8E7F85]">来到天数</p>
          </div>
          <div>
            <p className="text-lg font-bold text-[#3A2E33]">{logs.length}</p>
            <p className="text-[10px] text-[#8E7F85]">记录条数</p>
          </div>
          <div>
            <p className="text-lg font-bold text-[#3A2E33]">{memories.length}</p>
            <p className="text-[10px] text-[#8E7F85]">陪伴记忆</p>
          </div>
          <div>
            <p className="text-lg font-bold text-[#3A2E33]">{experiments.length}</p>
            <p className="text-[10px] text-[#8E7F85]">进行实验</p>
          </div>
        </div>
      </div>

      {/* My Tools 4x2 Grid */}
      <div className="soft-card p-4 space-y-3">
        <h2 className="text-sm font-bold text-[#3A2E33]">我的工具</h2>
        <div className="grid grid-cols-4 gap-y-4 gap-x-2">
          {tools.map((t) => (
            <button
              key={t.label}
              onClick={t.onClick}
              className="flex flex-col items-center gap-1.5 active:scale-95 transition"
            >
              <span className="w-10 h-10 rounded-2xl bg-[#FFF6F8] flex items-center justify-center border border-pink-100/70">
                {t.icon}
              </span>
              <span className="text-[11px] text-[#55474D]">{t.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* My Achievements */}
      <div className="soft-card p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-[#3A2E33] flex items-center gap-1.5">
            <Award className="w-4 h-4 text-[#F28C48]" /> 我的成就
          </h2>
          <span className="text-[11px] text-[#9A8990]">全部成就 &gt;</span>
        </div>
        <div className="grid grid-cols-4 gap-2">
          {badges.map((b) => (
            <div key={b.title} className={`rounded-2xl ${b.bg} p-2 text-center space-y-1`}>
              <div className="text-xl">{b.emoji}</div>
              <p className="text-[11px] font-bold text-[#3A2E33] truncate">{b.title}</p>
              <p className="text-[9px] text-[#8E7F85] leading-tight">{b.sub}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Bottom List */}
      <div className="soft-card divide-y divide-pink-50">
        <button
          onClick={() => setShowThemeModal(true)}
          className="w-full px-4 py-3.5 flex items-center justify-between text-xs text-[#4E3F45]"
        >
          <span className="flex items-center gap-2.5">
            <Palette className="w-4 h-4 text-[#8B6CE8]" />
            外观主题皮肤色
          </span>
          <span className="flex items-center gap-1 text-[11px] text-[#8E7F85]">
            {profile.theme === 'sakura'
              ? '樱花奶油粉'
              : profile.theme === 'cream'
              ? '焦糖布丁杏'
              : profile.theme === 'mint'
              ? '薄荷奶绿'
              : '芋泥薰衣草'}
            <ChevronRight className="w-4 h-4 text-[#C2B3B8]" />
          </span>
        </button>
        <button
          onClick={onToggleClickFx}
          className="w-full px-4 py-3.5 flex items-center justify-between text-xs text-[#4E3F45]"
        >
          <span className="flex items-center gap-2.5">
            <Sparkles className="w-4 h-4 text-[#F45D7D]" />
            点击动画与星光特效
          </span>
          <span
            className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
              clickFxEnabled ? 'bg-[#FFEAF0] text-[#F45D7D]' : 'bg-gray-100 text-[#8E7F85]'
            }`}
          >
            {clickFxEnabled ? '已开启 ✨' : '已关闭'}
          </span>
        </button>
        <button
          onClick={toggleBedtimeReminder}
          className="w-full px-4 py-3.5 flex items-center justify-between text-xs text-[#4E3F45]"
        >
          <span className="flex items-center gap-2.5">
            <Bell className="w-4 h-4 text-[#8B6CE8]" />
            每晚 22:30 睡前早睡提醒
          </span>
          <span
            className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
              bedtimeReminder ? 'bg-[#F1ECFF] text-[#7A5AF8]' : 'bg-gray-100 text-[#8E7F85]'
            }`}
          >
            {bedtimeReminder ? '已开启 🌙' : '未开启'}
          </span>
        </button>
        <button
          onClick={toggleAfternoonReminder}
          className="w-full px-4 py-3.5 flex items-center justify-between text-xs text-[#4E3F45]"
        >
          <span className="flex items-center gap-2.5">
            <Bell className="w-4 h-4 text-[#2E90D1]" />
            每日 14:30 喝水 / 控咖啡提醒
          </span>
          <span
            className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
              afternoonReminder ? 'bg-[#EAF6FF] text-[#2E90D1]' : 'bg-gray-100 text-[#8E7F85]'
            }`}
          >
            {afternoonReminder ? '已开启 💧' : '未开启'}
          </span>
        </button>
        {[
          {
            icon: <Download className="w-4 h-4 text-[#28A066]" />,
            label: '导出全量个人数据备份',
            onClick: handleExport,
          },
          ...(onRestoreFullBackup
            ? [
                {
                  icon: <Upload className="w-4 h-4 text-[#4C8BF5]" />,
                  label: '从备份恢复数据（导入 JSON）',
                  onClick: () => {
                    setImportError(null);
                    setShowImportModal(true);
                  },
                },
              ]
            : []),
          {
            icon: <HelpCircle className="w-4 h-4 text-[#8E7F85]" />,
            label: isNativeFileBundle() ? 'iPhone 原生版使用小贴士' : '免 VPN 使用指南（iPhone）',
            onClick: () => setShowPwaModal(true),
          },
          {
            icon: <Sparkles className="w-4 h-4 text-[#F45D7D]" />,
            label: '关于贝和团 AI 助手',
            onClick: () =>
              setInfoModal(
                '贝和团集成治愈系 AI 聊天（流式联网 + 看图）、真人语音/视频电话、记账本、拍餐食营养分析、苹果健康睡眠与步数同步，以及真人有声舞蹈跟练，iPhone 上免 VPN 流畅直连。'
              ),
          },
        ].map((item) => (
          <button
            key={item.label}
            onClick={item.onClick}
            className="w-full px-4 py-3.5 flex items-center justify-between text-xs text-[#4E3F45]"
          >
            <span className="flex items-center gap-2.5">
              {item.icon}
              {item.label}
            </span>
            <ChevronRight className="w-4 h-4 text-[#C2B3B8]" />
          </button>
        ))}
      </div>

      {/* AI Direct Engine Modal */}
      {showAiModal && (
        <div className="fixed inset-0 z-50 bg-black/35 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-4">
          <form onSubmit={saveAiConfig} className="w-full max-w-md bg-white rounded-3xl p-5 space-y-3.5 shadow-xl max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-base">直连 AI 引擎（免 VPN）</h3>
              <button type="button" onClick={() => setShowAiModal(false)} className="text-xs text-[#8E7F85]">
                关闭
              </button>
            </div>
            <p className="text-[11px] text-[#8E7F85] leading-relaxed">
              选择国内大模型平台填入 API Key，苹果手机无需开 VPN 即可直连对话并自动提取记忆。
            </p>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[#55474D]">选择接口服务商</label>
              <select
                value={draftConfig.provider}
                onChange={(e) => selectProvider(e.target.value as AiProvider)}
                className="w-full rounded-xl bg-[#FFF8F6] border border-pink-100 p-2.5 text-xs"
              >
                {PROVIDER_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            {draftConfig.provider !== 'demo' && (
              <>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-[#55474D]">API Key</label>
                  <input
                    type="password"
                    value={draftConfig.apiKey}
                    onChange={(e) => setDraftConfig({ ...draftConfig, apiKey: e.target.value })}
                    placeholder={draftConfig.provider === 'custom' ? '本地 Ollama 可留空' : 'sk-...'}
                    className="w-full rounded-xl bg-[#FFF8F6] border border-pink-100 p-2.5 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-[#55474D]">接口地址 (Base URL)</label>
                  <input
                    type="text"
                    value={draftConfig.baseUrl}
                    onChange={(e) => setDraftConfig({ ...draftConfig, baseUrl: e.target.value })}
                    className="w-full rounded-xl bg-[#FFF8F6] border border-pink-100 p-2.5 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-[#55474D]">模型名称 (Model)</label>
                  <input
                    type="text"
                    value={draftConfig.model}
                    onChange={(e) => setDraftConfig({ ...draftConfig, model: e.target.value })}
                    className="w-full rounded-xl bg-[#FFF8F6] border border-pink-100 p-2.5 text-xs"
                  />
                </div>
              </>
            )}

            {testAiResult && (
              <div
                className={`rounded-xl px-3 py-2 text-xs font-medium ${
                  testAiResult.ok
                    ? 'bg-[#E7F8F0] text-[#1E7A4D] border border-emerald-200'
                    : 'bg-rose-50 text-rose-700 border border-rose-200'
                }`}
              >
                {testAiResult.message}
              </div>
            )}

            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleTestAi}
                disabled={testingAi}
                className="px-4 py-3 rounded-2xl bg-[#FFF3F6] border border-pink-200 text-[#F45D7D] font-semibold text-xs shrink-0 disabled:opacity-50"
              >
                {testingAi ? '测速中...' : '测速连接'}
              </button>
              <button
                type="submit"
                className="flex-1 py-3 rounded-2xl bg-gradient-to-r from-[#FF8DA1] to-[#F45D7D] text-white font-semibold text-sm"
              >
                保存并启用
              </button>
            </div>
          </form>
        </div>
      )}

      {/* iPhone Guide Modal */}
      {showPwaModal && (
        <div className="fixed inset-0 z-50 bg-black/35 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-3xl p-5 space-y-3 shadow-xl">
            <h3 className="font-bold text-base">
              {isNativeFileBundle()
                ? '贝和团 iPhone 原生版使用小贴士'
                : '把软件装到 iPhone 主屏幕（像 App 一样用）'}
            </h3>
            {isNativeFileBundle() ? (
              <div className="rounded-2xl bg-[#FFF6F8] p-3.5 text-xs space-y-2 text-[#55474D] leading-relaxed">
                <p>✅ <b>全程免 VPN 稳定直连</b>：无论 Wi-Fi 还是 4G/5G 蜂窝网络，AI 对话、联网搜索、真人语音/视频电话与 28 支高清有声舞蹈均可秒开。</p>
                <p>🎧 <b>AirPods 免提通话 & 自动打断</b>：语音/视频通话已原生适配蓝牙耳机麦克风，AI 说话时你随时开口即可自然打断接话。</p>
                <p>🌙 <b>苹果健康自动同步</b>：每次打开 App 会自动静默拉取最新睡眠分期与步数，也可在「苹果健康」页面随时手动刷新。</p>
                <p>📸 <b>周报长图与舞曲存相册</b>：支持一键把每周健康分析长图和真人教学视频直接保存到 iPhone 系统相册。</p>
              </div>
            ) : (
              <div className="rounded-2xl bg-[#FFF6F8] p-3 text-xs space-y-1.5 text-[#55474D]">
                <p>
                  1. 确保 iPhone 与当前电脑连着同一个 Wi-Fi，用 Safari 打开：
                </p>
                <p className="font-mono text-[11px] bg-white px-2.5 py-1.5 rounded-lg border border-pink-100 text-[#F45D7D] break-all">
                  http://{lanIp}:3001
                </p>
                <p>2. 点击 Safari 底部中间的「分享」按钮（正方形向上箭头）。</p>
                <p>3. 向下滑动点击「添加到主屏幕」，即可生成独立桌面图标，全屏打开且全程无需 VPN！</p>
              </div>
            )}
            <button
              onClick={() => setShowPwaModal(false)}
              className="w-full py-2.5 rounded-2xl bg-[#FF7E97] text-white text-xs font-semibold"
            >
              太棒了，我知道啦
            </button>
          </div>
        </div>
      )}

      {/* Restore Backup Modal */}
      {showImportModal && (
        <div className="fixed inset-0 z-50 bg-black/35 backdrop-blur-[2px] flex items-center justify-center p-4">
          <form onSubmit={handleImportSubmit} className="w-full max-w-md bg-white rounded-3xl p-5 space-y-3 shadow-xl">
            <h3 className="font-bold text-base text-[#3A2E33]">恢复个人数据备份</h3>
            <p className="text-[11px] text-[#8E7F85] leading-relaxed">
              粘贴此前通过「导出全量个人数据备份」保存的 JSON 文本，将自动还原你的记忆、账单、营养、待办与健康数据。
            </p>
            <textarea
              rows={6}
              value={importJsonText}
              onChange={(e) => setImportJsonText(e.target.value)}
              placeholder='粘贴以 {"profile": ...} 开头的备份 JSON'
              className="w-full rounded-xl bg-[#FFF8F6] border border-pink-100 p-2.5 text-[11px] font-mono focus:outline-none focus:border-[#FF7E97]"
            />
            {importError && (
              <p className="text-[11px] text-rose-600 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">
                {importError}
              </p>
            )}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setShowImportModal(false)}
                className="flex-1 py-2.5 rounded-xl bg-gray-100 text-xs text-[#6B5B61]"
              >
                取消
              </button>
              <button
                type="submit"
                disabled={!importJsonText.trim()}
                className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-[#FF8DA1] to-[#F45D7D] text-white text-xs font-semibold disabled:opacity-50"
              >
                立即恢复
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Edit Name Modal */}
      {showEditName && (
        <div className="fixed inset-0 z-50 bg-black/35 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-3xl p-5 space-y-3 shadow-xl">
            <h3 className="font-bold text-base">修改昵称与猫咪名字</h3>
            <input
              type="text"
              value={draftName}
              onChange={(e) => setDraftName(e.target.value)}
              placeholder="你的昵称"
              className="w-full rounded-xl bg-[#FFF8F6] border border-pink-100 p-2.5 text-sm"
            />
            <input
              type="text"
              value={draftPet}
              onChange={(e) => setDraftPet(e.target.value)}
              placeholder="猫咪名字"
              className="w-full rounded-xl bg-[#FFF8F6] border border-pink-100 p-2.5 text-sm"
            />
            <div className="flex gap-2">
              <button
                onClick={() => setShowEditName(false)}
                className="flex-1 py-2.5 rounded-xl bg-gray-100 text-xs"
              >
                取消
              </button>
              <button
                onClick={() => {
                  onUpdateProfile({ name: draftName || '贝和团主人', petName: draftPet || '贝和团' });
                  setShowEditName(false);
                }}
                className="flex-1 py-2.5 rounded-xl bg-[#FF7E97] text-white text-xs font-semibold"
              >
                保存
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Theme Modal */}
      {showThemeModal && (
        <div className="fixed inset-0 z-50 bg-black/35 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-3xl p-5 space-y-3 shadow-xl">
            <h3 className="font-bold text-base">选择猫咪主题色</h3>
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              {(
                [
                  ['sakura', '🌸 樱花奶油粉', 'bg-[#FFEAF0] text-[#F45D7D]'],
                  ['cream', '🍮 焦糖布丁杏', 'bg-[#FFF3E4] text-[#D97B29]'],
                  ['mint', '🍃 薄荷奶绿', 'bg-[#E7F8F0] text-[#28A066]'],
                  ['lavender', '🪻 芋泥薰衣草', 'bg-[#F1ECFF] text-[#8B6CE8]'],
                ] as [ThemeKey, string, string][]
              ).map(([k, label, cls]) => (
                <button
                  key={k}
                  onClick={() => {
                    onUpdateProfile({ theme: k });
                    setShowThemeModal(false);
                  }}
                  className={`p-3 rounded-2xl font-semibold border ${
                    profile.theme === k ? 'border-[#FF7E97] ring-2 ring-pink-200' : 'border-transparent'
                  } ${cls}`}
                >
                  {label}
                </button>
              ))}
            </div>
            <button
              onClick={() => setShowThemeModal(false)}
              className="w-full py-2 text-xs text-[#8E7F85]"
            >
              关闭
            </button>
          </div>
        </div>
      )}

      {infoModal && (
        <div className="fixed inset-0 z-50 bg-black/35 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-3xl p-5 space-y-3 shadow-xl">
            <h3 className="font-bold text-base">贴心提示</h3>
            <p className="text-xs text-[#55474D] leading-relaxed">{infoModal}</p>
            <button
              onClick={() => setInfoModal(null)}
              className="w-full py-2.5 rounded-2xl bg-[#FFEAF0] text-[#F45D7D] text-xs font-semibold"
            >
              好哒
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
