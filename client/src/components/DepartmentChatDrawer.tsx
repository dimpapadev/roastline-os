import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, MessageSquare, Send, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { api } from '../api/client';
import { loc } from '../i18n/translations';

interface Props {
  open: boolean;
  onClose: () => void;
}

const QUICK_PHRASES_EL = [
  'Έτοιμο στο πάσο!',
  'Τελειώνει ο πάγος!',
  'Χρειάζομαι βοήθεια!',
  'Καθυστέρηση 5 λεπτά',
  'VIP τραπέζι!',
];

const QUICK_PHRASES_EN = [
  'Ready at the pass!',
  'Running low on ice!',
  'Need assistance!',
  '5 min delay',
  'VIP table!',
];

export function DepartmentChatDrawer({ open, onClose }: Props) {
  const { lang, currentStaff, departments, messages, clearUnreadMessages, showToast } = useStore();
  const [channelFilter, setChannelFilter] = useState<string>('ALL');
  const [targetChannel, setTargetChannel] = useState<string>('ALL');
  const [text, setText] = useState('');
  const [urgent, setUrgent] = useState(false);
  const [sending, setSending] = useState(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (open) {
      clearUnreadMessages();
      setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 60);
    }
  }, [open, messages.length, clearUnreadMessages]);

  const channels = useMemo(() => {
    return [
      { id: 'ALL', label: lang === 'el' ? 'Όλα τα Τμήματα' : 'All Store', color: '#27272a' },
      { id: 'SERVER', label: lang === 'el' ? 'Σάλα / Σερβιτόροι' : 'Servers / Floor', color: '#2563eb' },
      ...departments.map((d) => ({
        id: d.id,
        label: loc(lang, d.nameEl, d.nameEn),
        color: d.color,
      })),
      { id: 'MANAGER', label: lang === 'el' ? 'Διεύθυνση' : 'Manager', color: '#0f766e' },
    ];
  }, [departments, lang]);

  const channelLabel = (id: string) => channels.find((c) => c.id === id)?.label ?? id;
  const channelColor = (id: string) => channels.find((c) => c.id === id)?.color ?? '#52525b';

  const visibleMessages = useMemo(() => {
    if (channelFilter === 'ALL') return messages;
    return messages.filter((m) => m.targetChannel === channelFilter || m.targetChannel === 'ALL');
  }, [messages, channelFilter]);

  const handleSend = async (bodyOverride?: string) => {
    const body = (bodyOverride ?? text).trim();
    if (!body || !currentStaff || sending) return;
    setSending(true);
    try {
      await api.sendMessage({
        senderId: currentStaff.id,
        senderName: currentStaff.name,
        senderRole: currentStaff.role,
        senderDeptId: currentStaff.departmentId,
        targetChannel,
        body,
        priority: urgent ? 'urgent' : 'normal',
      });
      if (!bodyOverride) setText('');
      setUrgent(false);
    } catch (err) {
      showToast({ type: 'error', title: err instanceof Error ? err.message : 'Send failed' });
    } finally {
      setSending(false);
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/55 backdrop-blur-xs animate-backdrop-in">
      <div className="fixed inset-0" onClick={onClose} />
      <aside className="relative z-10 w-full sm:max-w-md bg-white h-dvh shadow-2xl border-l border-zinc-200/80 flex flex-col animate-slide-in-right">
        {/* Header */}
        <div className="px-4 sm:px-5 py-4 bg-[#0f0f13] text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#e2ae6f] to-[#a86224] text-zinc-950 flex items-center justify-center shrink-0">
              <MessageSquare className="w-4.5 h-4.5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold truncate">{lang === 'el' ? 'Επικοινωνία Τμημάτων' : 'Department Team Chat'}</h3>
              <p className="text-[11px] text-zinc-400 truncate">
                {lang === 'el' ? 'Άμεσα μηνύματα Σάλα ↔ Μπαρ ↔ Κουζίνα' : 'Live across Floor, Bar, Kitchen & Manager'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="btn-tactile p-2 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] text-zinc-300 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Channel Filter Tabs */}
        <div className="px-4 py-2.5 bg-white border-b border-zinc-200/80 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {channels.map((ch) => (
            <button
              key={ch.id}
              type="button"
              onClick={() => {
                setChannelFilter(ch.id);
                setTargetChannel(ch.id);
              }}
              className={`btn-tactile px-3 py-1.5 rounded-full text-[11px] font-semibold whitespace-nowrap cursor-pointer ${
                channelFilter === ch.id
                  ? 'text-white shadow-xs'
                  : 'bg-zinc-100/80 text-zinc-600 hover:bg-zinc-200/70'
              }`}
              style={channelFilter === ch.id ? { backgroundColor: ch.color } : undefined}
            >
              {ch.label}
            </button>
          ))}
        </div>

        {/* Messages Stream */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#f7f6f3]">
          {visibleMessages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center text-zinc-400 px-6">
              <MessageSquare className="w-9 h-9 mb-2.5 opacity-25" />
              <p className="text-xs font-medium leading-relaxed">
                {lang === 'el'
                  ? 'Δεν υπάρχουν μηνύματα ακόμα. Στείλτε ένα γρήγορο μήνυμα στα τμήματα!'
                  : 'No messages yet. Send a quick note to any department!'}
              </p>
            </div>
          ) : (
            visibleMessages.map((m) => {
              const isMine = m.senderId === currentStaff?.id;
              return (
                <div key={m.id} className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}>
                  <div className="flex items-center gap-1.5 text-[10px] text-zinc-500 mb-1 px-1 flex-wrap">
                    <span className="font-semibold text-zinc-700">{m.senderName}</span>
                    <span>→</span>
                    <span
                      className="font-semibold px-1.5 py-0.5 rounded-md text-white"
                      style={{ backgroundColor: channelColor(m.targetChannel) }}
                    >
                      {channelLabel(m.targetChannel)}
                    </span>
                    <span className="font-mono-num">
                      {new Date(m.createdAt).toLocaleTimeString('el-GR', { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                  <div
                    className={`max-w-[86%] rounded-2xl px-3.5 py-2.5 text-xs shadow-2xs ${
                      m.priority === 'urgent'
                        ? 'bg-[#c93748] text-white border border-rose-400 font-semibold'
                        : isMine
                        ? 'bg-[#141418] text-white'
                        : 'bg-white text-zinc-900 border border-zinc-200/80'
                    }`}
                  >
                    {m.priority === 'urgent' && (
                      <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-amber-200 mb-0.5">
                        <AlertTriangle className="w-3 h-3" />
                        <span>{lang === 'el' ? 'ΕΠΕΙΓΟΝ' : 'URGENT'}</span>
                      </div>
                    )}
                    <p className="leading-relaxed whitespace-pre-wrap">{m.body}</p>
                  </div>
                </div>
              );
            })
          )}
          <div ref={bottomRef} />
        </div>

        {/* Quick Phrases + Composer */}
        <div className="p-3.5 pb-safe-sm bg-white border-t border-zinc-200/80 space-y-2.5">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {(lang === 'el' ? QUICK_PHRASES_EL : QUICK_PHRASES_EN).map((phrase) => (
              <button
                key={phrase}
                type="button"
                onClick={() => handleSend(phrase)}
                className="btn-tactile px-2.5 py-1.5 rounded-lg bg-zinc-100 hover:bg-[#f9efe5] text-zinc-700 hover:text-[#8f4f1c] text-[11px] font-medium whitespace-nowrap cursor-pointer"
              >
                {phrase}
              </button>
            ))}
          </div>

          <div className="flex items-center justify-between gap-2 text-[11px]">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="text-zinc-400 font-medium">{lang === 'el' ? 'Προς:' : 'To:'}</span>
              <select
                value={targetChannel}
                onChange={(e) => setTargetChannel(e.target.value)}
                className="px-2.5 py-1 rounded-lg border border-zinc-200 bg-zinc-50 font-semibold text-zinc-800 max-w-[180px]"
              >
                {channels.map((ch) => (
                  <option key={ch.id} value={ch.id}>{ch.label}</option>
                ))}
              </select>
            </div>
            <label className="inline-flex items-center gap-1.5 font-semibold text-rose-600 cursor-pointer shrink-0">
              <input
                type="checkbox"
                checked={urgent}
                onChange={(e) => setUrgent(e.target.checked)}
                className="accent-rose-600 w-4 h-4"
              />
              <span>{lang === 'el' ? 'Επείγον' : 'Urgent'}</span>
            </label>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSend();
            }}
            className="flex items-center gap-2"
          >
            <input
              type="text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={lang === 'el' ? 'Γράψτε μήνυμα προς το τμήμα...' : 'Type a message to department...'}
              className="flex-1 px-3.5 py-2.5 rounded-xl border border-zinc-200 bg-zinc-50 focus:bg-white focus:border-[#b86f2d] focus:outline-none text-xs"
            />
            <button
              type="submit"
              disabled={!text.trim() || sending}
              className="btn-tactile p-2.5 rounded-xl bg-[#141418] hover:bg-[#b86f2d] disabled:bg-zinc-200 text-white cursor-pointer shrink-0"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      </aside>
    </div>
  );
}
