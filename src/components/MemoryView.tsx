import React, { useState } from 'react';
import { BookOpen, Calendar, Heart, Leaf, Plus, Settings2, Sparkles, Trash2 } from 'lucide-react';
import { MemoryCategory, MemoryItem } from '../types';

interface MemoryViewProps {
  memories: MemoryItem[];
  onAddMemory: (category: MemoryCategory, content: string) => void;
  onDeleteMemory: (id: string) => void;
}

const CATEGORY_META: Record<
  MemoryCategory,
  { label: string; title: string; bg: string; iconColor: string; icon: React.ReactNode }
> = {
  preference: {
    label: '偏好',
    title: '我的偏好',
    bg: 'bg-[#FFEAF0]',
    iconColor: 'text-[#F45D7D]',
    icon: <Heart className="w-4 h-4 fill-current" />,
  },
  habit: {
    label: '习惯',
    title: '我的习惯',
    bg: 'bg-[#E7F8F0]',
    iconColor: 'text-[#35B378]',
    icon: <Leaf className="w-4 h-4" />,
  },
  state: {
    label: '状态',
    title: '我的状态',
    bg: 'bg-[#F1ECFF]',
    iconColor: 'text-[#8B6CE8]',
    icon: <Sparkles className="w-4 h-4" />,
  },
  event: {
    label: '事件',
    title: '重要事件',
    bg: 'bg-[#FFF0E6]',
    iconColor: 'text-[#F28C48]',
    icon: <Calendar className="w-4 h-4" />,
  },
};

export const MemoryView: React.FC<MemoryViewProps> = ({
  memories,
  onAddMemory,
  onDeleteMemory,
}) => {
  const [filter, setFilter] = useState<'all' | MemoryCategory>('all');
  const [manageMode, setManageMode] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showRulesModal, setShowRulesModal] = useState(false);
  const [newCategory, setNewCategory] = useState<MemoryCategory>('event');
  const [newContent, setNewContent] = useState('');

  const visibleCategories: MemoryCategory[] =
    filter === 'all' ? ['preference', 'habit', 'state', 'event'] : [filter];

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newContent.trim()) return;
    onAddMemory(newCategory, newContent.trim());
    setNewContent('');
    setShowAddModal(false);
  };

  return (
    <div className="space-y-4 pb-28">
      {/* Header */}
      <div className="flex items-start justify-between pt-1">
        <div>
          <h1 className="text-[22px] font-bold tracking-tight flex items-center gap-1.5 text-[#3A2E33]">
            记忆中心 <span className="text-pink-400 text-lg">💕</span>
          </h1>
          <p className="text-xs text-[#8E7F85] mt-0.5">猫咪记住了这些关于你的事</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowRulesModal(true)}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-white/90 text-[11px] font-medium text-[#6B5B61] shadow-xs border border-pink-100"
          >
            <BookOpen className="w-3.5 h-3.5 text-pink-400" />
            记忆规则
          </button>
          <button
            onClick={() => setManageMode((v) => !v)}
            className={`flex items-center gap-1 px-2.5 py-1.5 rounded-full text-[11px] font-medium shadow-xs border transition ${
              manageMode
                ? 'bg-[#FF7E97] text-white border-[#FF7E97]'
                : 'bg-white/90 text-[#6B5B61] border-pink-100'
            }`}
          >
            <Settings2 className="w-3.5 h-3.5" />
            {manageMode ? '完成' : '管理'}
          </button>
        </div>
      </div>

      {/* Hero Mascot Banner */}
      <div className="blush-banner p-3.5 flex items-center justify-between gap-2 relative overflow-hidden">
        <div className="flex-1 z-10">
          <div className="bg-white/95 rounded-2xl rounded-bl-sm px-3.5 py-2.5 shadow-xs border border-pink-100/70 inline-block max-w-[195px]">
            <p className="text-xs leading-relaxed text-[#4E3F45] font-medium">
              我会好好记住的，
              <br />
              因为你对我很重要呀~ ♡
            </p>
          </div>
          <div className="mt-2 flex items-center gap-2">
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/80 text-[#F45D7D] font-medium">
              共 {memories.length} 条长期记忆
            </span>
          </div>
        </div>
        <img
          src="./images/mascot-hero.jpg"
          alt="喵喵与猫猫"
          className="w-28 h-28 object-cover rounded-2xl mix-blend-multiply shrink-0 -mr-1 -my-1"
        />
      </div>

      {/* Category Filter Pills */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5">
        {(
          [
            ['all', '全部'],
            ['preference', '偏好'],
            ['habit', '习惯'],
            ['state', '状态'],
            ['event', '事件'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            onClick={() => setFilter(key)}
            className={`px-4 py-1.5 rounded-full text-xs font-medium shrink-0 transition ${
              filter === key
                ? 'bg-gradient-to-r from-[#FF8DA1] to-[#FF6F8D] text-white shadow-sm'
                : 'bg-white text-[#7A6B70] border border-pink-100'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Memory Sections */}
      <div className="space-y-3.5">
        {visibleCategories.map((cat) => {
          const meta = CATEGORY_META[cat];
          const items = memories.filter((m) => m.category === cat);
          return (
            <div key={cat} className="soft-card p-4">
              <div className="flex items-center justify-between mb-2.5">
                <div className="flex items-center gap-2">
                  <span className={`w-7 h-7 rounded-xl ${meta.bg} ${meta.iconColor} flex items-center justify-center`}>
                    {meta.icon}
                  </span>
                  <h2 className="text-[15px] font-bold text-[#3A2E33]">{meta.title}</h2>
                </div>
                <button
                  onClick={() => {
                    setNewCategory(cat);
                    setShowAddModal(true);
                  }}
                  className="text-xs text-[#9C8B91] hover:text-[#F45D7D] px-2 py-0.5 rounded-full hover:bg-pink-50"
                >
                  + 添加
                </button>
              </div>

              {items.length === 0 ? (
                <p className="text-xs text-[#A99A9F] py-2">还没有这类记忆哦，和猫咪聊天时就会自动记下来~</p>
              ) : (
                <ul className="space-y-2">
                  {items.map((item) => (
                    <li
                      key={item.id}
                      className="flex items-start justify-between gap-2 text-[13px] text-[#55474D] leading-snug"
                    >
                      <div className="flex items-start gap-2">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#FF98AD] mt-1.5 shrink-0" />
                        <span>{item.content}</span>
                      </div>
                      {manageMode && (
                        <button
                          onClick={() => onDeleteMemory(item.id)}
                          className="text-pink-400 hover:text-rose-500 shrink-0 p-0.5"
                          title="删除记忆"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          );
        })}
      </div>

      {/* Add Important Event CTA */}
      <button
        onClick={() => {
          setNewCategory('event');
          setShowAddModal(true);
        }}
        className="w-full py-3 rounded-2xl bg-white border border-pink-200/80 text-[#F45D7D] text-sm font-semibold flex items-center justify-center gap-1.5 shadow-xs active:scale-[0.99] transition"
      >
        <Plus className="w-4 h-4" />
        添加重要事件 / 记忆
      </button>

      {/* Add Memory Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-black/30 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-4">
          <form onSubmit={handleSave} className="w-full max-w-md bg-white rounded-3xl p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-base">让猫咪记住一件事</h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="text-xs text-[#8E7F85] px-2 py-1"
              >
                关闭
              </button>
            </div>
            <div className="grid grid-cols-4 gap-2">
              {(['preference', 'habit', 'state', 'event'] as MemoryCategory[]).map((cat) => (
                <button
                  type="button"
                  key={cat}
                  onClick={() => setNewCategory(cat)}
                  className={`py-2 rounded-xl text-xs font-medium border transition ${
                    newCategory === cat
                      ? 'bg-[#FFEAF0] border-[#FF7E97] text-[#F45D7D]'
                      : 'bg-gray-50 border-gray-100 text-[#6B5B61]'
                  }`}
                >
                  {CATEGORY_META[cat].label}
                </button>
              ))}
            </div>
            <textarea
              value={newContent}
              onChange={(e) => setNewContent(e.target.value)}
              rows={3}
              placeholder="例如：我不吃香菜，喜欢喝热燕麦拿铁~"
              className="w-full rounded-2xl bg-[#FFF8F6] border border-pink-100 p-3 text-sm focus:outline-none focus:border-[#FF7E97]"
            />
            <button
              type="submit"
              className="w-full py-3 rounded-2xl bg-gradient-to-r from-[#FF8DA1] to-[#F45D7D] text-white font-semibold text-sm"
            >
              保存到记忆中心
            </button>
          </form>
        </div>
      )}

      {/* Rules Modal */}
      {showRulesModal && (
        <div className="fixed inset-0 z-50 bg-black/30 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-3xl p-5 space-y-3 shadow-xl">
            <h3 className="font-bold text-base">记忆规则说明</h3>
            <p className="text-xs text-[#6B5B61] leading-relaxed">
              1. 每次和猫咪对话时，AI 会自动识别你的饮食偏好、作息习惯、当下情绪和纪念日，并分类存入「记忆中心」。
            </p>
            <p className="text-xs text-[#6B5B61] leading-relaxed">
              2. 记忆全部保存在你的本地浏览器/手机存储中，直连国内大模型 API 时仅发送必要的上下文，安全透明。
            </p>
            <p className="text-xs text-[#6B5B61] leading-relaxed">
              3. 你可以随时点击右上角「管理」删除不需要的记忆。
            </p>
            <button
              onClick={() => setShowRulesModal(false)}
              className="w-full py-2.5 rounded-2xl bg-[#FFEAF0] text-[#F45D7D] font-semibold text-xs"
            >
              我知道啦
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
