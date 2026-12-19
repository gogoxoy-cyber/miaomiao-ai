import React, { useMemo, useState } from 'react';
import { ArrowLeft, Check, Clock, Pencil, Plus, Sparkles, Trash2 } from 'lucide-react';
import { TodoItem, TodoPriority, TodoTag } from '../types';
import { triggerHaptic } from '../utils/standaloneAi';

interface TodoViewProps {
  todos: TodoItem[];
  onAddTodo: (item: Omit<TodoItem, 'id' | 'done' | 'createdAt'>) => void;
  onUpdateTodo?: (id: string, patch: Partial<Pick<TodoItem, 'title' | 'tag' | 'priority' | 'dueTime'>>) => void;
  onSetTodoStatus: (id: string, done: boolean) => void;
  onDeleteTodo: (id: string) => void;
  onClearCompleted: () => void;
  onClose: () => void;
}

const PRIORITY_WEIGHT: Record<TodoPriority, number> = {
  高: 0,
  中: 1,
  低: 2,
};

const QUICK_TODO_TEMPLATES: Array<{ title: string; tag: TodoTag; priority: TodoPriority; dueTime?: string }> = [
  { title: '喝足 8 杯温水', tag: '日常', priority: '中' },
  { title: '15:00 前喝完最后一杯咖啡', tag: '日常', priority: '高', dueTime: '15:00' },
  { title: '跟练 10 分钟古典舞拉伸', tag: '练舞', priority: '中', dueTime: '20:30' },
  { title: '23:00 前放下手机准备入睡', tag: '日常', priority: '高', dueTime: '23:00' },
];

const TAG_STYLE: Record<TodoTag, string> = {
  日常: 'bg-[#FFEAF0] text-[#F45D7D]',
  工作: 'bg-[#E8F2FF] text-[#4C8BF5]',
  练舞: 'bg-[#F1ECFF] text-[#8B6CE8]',
  省钱: 'bg-[#FFF5D9] text-[#D98218]',
};

const PRIORITY_STYLE: Record<TodoPriority, string> = {
  高: 'text-rose-500 bg-rose-50 border-rose-200',
  中: 'text-amber-600 bg-amber-50 border-amber-200',
  低: 'text-emerald-600 bg-emerald-50 border-emerald-200',
};

export const TodoView: React.FC<TodoViewProps> = ({
  todos,
  onAddTodo,
  onUpdateTodo,
  onSetTodoStatus,
  onDeleteTodo,
  onClearCompleted,
  onClose,
}) => {
  const [filter, setFilter] = useState<'all' | 'pending' | 'done'>('all');
  const [title, setTitle] = useState('');
  const [tag, setTag] = useState<TodoTag>('日常');
  const [priority, setPriority] = useState<TodoPriority>('中');
  const [dueTime, setDueTime] = useState('');
  const [editingTodo, setEditingTodo] = useState<TodoItem | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editTag, setEditTag] = useState<TodoTag>('日常');
  const [editPriority, setEditPriority] = useState<TodoPriority>('中');
  const [editDueTime, setEditDueTime] = useState('');

  const doneCount = todos.filter((t) => t.done).length;
  const pct = todos.length ? Math.round((doneCount / todos.length) * 100) : 0;

  const visible = useMemo(() => {
    const filtered = todos.filter((t) => {
      if (filter === 'pending') return !t.done;
      if (filter === 'done') return t.done;
      return true;
    });
    return [...filtered].sort((a, b) => {
      if (a.done !== b.done) return a.done ? 1 : -1;
      const pw = PRIORITY_WEIGHT[a.priority] - PRIORITY_WEIGHT[b.priority];
      if (pw !== 0) return pw;
      const ta = a.dueTime || '99:99';
      const tb = b.dueTime || '99:99';
      return ta.localeCompare(tb);
    });
  }, [todos, filter]);

  const handleToggleStatus = (id: string, done: boolean) => {
    triggerHaptic(done ? 'success' : 'light');
    onSetTodoStatus(id, done);
  };

  const openEditTodo = (item: TodoItem) => {
    setEditingTodo(item);
    setEditTitle(item.title);
    setEditTag(item.tag);
    setEditPriority(item.priority);
    setEditDueTime(item.dueTime || '');
  };

  const saveEditTodo = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTodo || !editTitle.trim() || !onUpdateTodo) return;
    onUpdateTodo(editingTodo.id, {
      title: editTitle.trim(),
      tag: editTag,
      priority: editPriority,
      dueTime: editDueTime || undefined,
    });
    triggerHaptic('light');
    setEditingTodo(null);
  };

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    onAddTodo({
      title: title.trim(),
      tag,
      priority,
      dueTime: dueTime || undefined,
    });
    setTitle('');
    setDueTime('');
  };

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
            待办清单
          </button>
          {doneCount > 0 && (
            <button
              onClick={onClearCompleted}
              className="text-xs px-3 py-1.5 rounded-full bg-white text-[#8E7F85] border border-pink-100"
            >
              清除已完成 ({doneCount})
            </button>
          )}
        </div>

        {/* Hero Progress Card */}
        <div className="blush-banner p-4 flex items-center justify-between gap-3">
          <div className="flex-1 space-y-2">
            <div>
              <h2 className="text-base font-bold text-[#3A2E33] flex items-center gap-1.5">
                今日小目标 <Sparkles className="w-4 h-4 text-[#F45D7D]" />
              </h2>
              <p className="text-xs text-[#8E7F85]">
                已完成 {doneCount} / {todos.length} 项（{pct}%）
              </p>
            </div>
            <div className="h-2 rounded-full bg-white/85 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#FF8DA1] to-[#F45D7D] transition-all"
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
          <img
            src="./images/cat-avatar.jpg"
            alt="加油猫咪"
            className="w-14 h-14 rounded-2xl object-cover border-2 border-white shadow-xs shrink-0"
          />
        </div>

        {/* Quick Add Form */}
        <form onSubmit={handleAdd} className="soft-card p-3.5 space-y-2.5">
          <div className="flex gap-2">
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="新增一项待办（也可在聊天里说“提醒我…”）"
              className="flex-1 rounded-xl bg-[#FFF8F6] border border-pink-100 px-3 py-2 text-xs focus:outline-none focus:border-[#FF7E97]"
            />
            <button
              type="submit"
              disabled={!title.trim()}
              className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#FF8DA1] to-[#F45D7D] text-white text-xs font-semibold flex items-center gap-1 disabled:opacity-45"
            >
              <Plus className="w-3.5 h-3.5" />
              添加
            </button>
          </div>
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex gap-1">
              {(['日常', '工作', '练舞', '省钱'] as TodoTag[]).map((t) => (
                <button
                  type="button"
                  key={t}
                  onClick={() => setTag(t)}
                  className={`px-2 py-0.5 rounded-full text-[10px] font-semibold transition ${
                    tag === t ? 'bg-[#3A2E33] text-white' : TAG_STYLE[t]
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1.5">
              {(['高', '中', '低'] as TodoPriority[]).map((p) => (
                <button
                  type="button"
                  key={p}
                  onClick={() => setPriority(p)}
                  className={`px-2 py-0.5 rounded-full text-[10px] border ${
                    priority === p ? PRIORITY_STYLE[p] : 'bg-white text-[#8E7F85] border-gray-100'
                  }`}
                >
                  {p}优
                </button>
              ))}
              <input
                type="time"
                value={dueTime}
                onChange={(e) => setDueTime(e.target.value)}
                className="rounded-lg bg-[#FFF8F6] border border-pink-100 px-1.5 py-0.5 text-[10px] text-[#6B5B61]"
              />
            </div>
          </div>
          {/* Quick daily habit templates */}
          <div className="flex gap-1.5 overflow-x-auto pb-0.5 pt-0.5">
            {QUICK_TODO_TEMPLATES.map((tpl) => (
              <button
                key={tpl.title}
                type="button"
                onClick={() => {
                  triggerHaptic('light');
                  onAddTodo(tpl);
                }}
                className="shrink-0 px-2.5 py-1 rounded-full bg-[#FFF6F8] border border-pink-100 text-[10px] text-[#6B5B61] hover:border-[#FF7E97] active:scale-95 transition"
              >
                + {tpl.title}
              </button>
            ))}
          </div>
        </form>

        {/* Filter Tabs */}
        <div className="flex gap-2">
          {(
            [
              ['all', `全部 (${todos.length})`],
              ['pending', `未完成 (${todos.length - doneCount})`],
              ['done', `已完成 (${doneCount})`],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              onClick={() => setFilter(k)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-medium transition ${
                filter === k
                  ? 'bg-[#FF7E97] text-white shadow-xs'
                  : 'bg-white text-[#6B5B61] border border-pink-100'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Todo List */}
        <div className="soft-card divide-y divide-pink-50">
          {visible.map((item) => (
            <div key={item.id} className="p-3.5 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => handleToggleStatus(item.id, !item.done)}
                className="flex items-start gap-2.5 flex-1 min-w-0 text-left active:opacity-80 transition"
              >
                <span
                  className={`w-5 h-5 mt-0.5 rounded-full border-2 flex items-center justify-center shrink-0 transition ${
                    item.done
                      ? 'bg-[#35B378] border-[#35B378] text-white'
                      : 'border-[#FF9AB0] bg-white'
                  }`}
                >
                  {item.done && <Check className="w-3 h-3 stroke-[3]" />}
                </span>
                <div className="min-w-0 space-y-1">
                  <p
                    className={`text-[13px] font-medium leading-snug ${
                      item.done ? 'line-through text-[#B0A1A7]' : 'text-[#3A2E33]'
                    }`}
                  >
                    {item.title}
                  </p>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${TAG_STYLE[item.tag]}`}>
                      {item.tag}
                    </span>
                    <span className={`text-[10px] px-1.5 py-0.5 rounded-full border ${PRIORITY_STYLE[item.priority]}`}>
                      {item.priority}
                    </span>
                    {item.dueTime && (
                      <span className="text-[10px] text-[#8E7F85] inline-flex items-center gap-0.5">
                        <Clock className="w-2.5 h-2.5" /> {item.dueTime}
                      </span>
                    )}
                  </div>
                </div>
              </button>

              <div className="flex items-center gap-1.5 shrink-0">
                <div className="flex rounded-full bg-[#FFF5F7] p-0.5 border border-pink-100 text-[10px] font-semibold">
                  <button
                    type="button"
                    onClick={() => handleToggleStatus(item.id, false)}
                    className={`px-2 py-1 rounded-full transition ${
                      !item.done ? 'bg-[#FF7E97] text-white shadow-xs' : 'text-[#8E7F85]'
                    }`}
                  >
                    未完成
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggleStatus(item.id, true)}
                    className={`px-2 py-1 rounded-full transition ${
                      item.done ? 'bg-[#35B378] text-white shadow-xs' : 'text-[#8E7F85]'
                    }`}
                  >
                    完成
                  </button>
                </div>

                {onUpdateTodo && (
                  <button
                    type="button"
                    onClick={() => openEditTodo(item)}
                    className="text-[#C8B9BE] hover:text-[#F45D7D] p-1"
                    title="编辑待办"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                )}

                <button
                  onClick={() => onDeleteTodo(item.id)}
                  className="text-[#C8B9BE] hover:text-rose-500 p-1"
                  title="删除待办"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
          {visible.length === 0 && (
            <p className="text-xs text-[#9A8990] text-center py-6">这里空空的，去完成小目标吧~</p>
          )}
        </div>
      </div>

      {/* Edit Todo Modal */}
      {editingTodo && (
        <div className="fixed inset-0 z-50 bg-black/35 backdrop-blur-[2px] flex items-center justify-center p-4">
          <form onSubmit={saveEditTodo} className="w-full max-w-md bg-white rounded-3xl p-5 space-y-3 shadow-xl">
            <h3 className="font-bold text-base text-[#3A2E33]">编辑待办事项</h3>
            <input
              type="text"
              value={editTitle}
              onChange={(e) => setEditTitle(e.target.value)}
              className="w-full rounded-xl bg-[#FFF8F6] border border-pink-100 p-2.5 text-sm focus:outline-none focus:border-[#FF7E97]"
            />
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex gap-1">
                {(['日常', '工作', '练舞', '省钱'] as TodoTag[]).map((t) => (
                  <button
                    type="button"
                    key={t}
                    onClick={() => setEditTag(t)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-semibold ${
                      editTag === t ? 'bg-[#3A2E33] text-white' : TAG_STYLE[t]
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-1.5">
                {(['高', '中', '低'] as TodoPriority[]).map((p) => (
                  <button
                    type="button"
                    key={p}
                    onClick={() => setEditPriority(p)}
                    className={`px-2 py-0.5 rounded-full text-[11px] border ${
                      editPriority === p ? PRIORITY_STYLE[p] : 'bg-white text-[#8E7F85] border-gray-100'
                    }`}
                  >
                    {p}优
                  </button>
                ))}
                <input
                  type="time"
                  value={editDueTime}
                  onChange={(e) => setEditDueTime(e.target.value)}
                  className="rounded-lg bg-[#FFF8F6] border border-pink-100 px-1.5 py-0.5 text-[11px] text-[#6B5B61]"
                />
              </div>
            </div>
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => setEditingTodo(null)}
                className="flex-1 py-2.5 rounded-xl bg-gray-100 text-xs text-[#6B5B61]"
              >
                取消
              </button>
              <button
                type="submit"
                disabled={!editTitle.trim()}
                className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-[#FF8DA1] to-[#F45D7D] text-white text-xs font-semibold disabled:opacity-50"
              >
                保存修改
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
