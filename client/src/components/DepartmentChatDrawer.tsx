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
      { id: 'ALL', label: lang === 'el' ? 'Όλα τα Τμήματα' : 'All Store', color: '#44403c' },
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
  const channelColor = (id: string) => channels.find((c) => c.id === id)?.color ?? '#57534e';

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
    <div className="fixed inset-0 z-50 flex justify-end bg-stone-950/50 backdrop-blur-xs">
      <div className="fixed inset-0" onClick={onClose} />
      <aside className="relative z-10 w-full max-w-md bg-white h-full shadow-2xl border-l border-stone-200 flex flex-col animate-slide-in-right">
        {/* Header */}
        <div className="px-5 py-4 bg-[#161210] text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-500 text-stone-950 flex items-center justify-center">
              <MessageSquare className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-black">{lang === 'el' ? 'Επικοινωνία Τμημάτων' : 'Department Team Chat'}</h3>
              <p className="text-[11px] text-stone-400">
                {lang === 'el' ? 'Άμεσα μηνύματα Σάλα ↔ Μπαρ ↔ Κουζίνα ↔ Διεύθυνση' : 'Live messaging across Floor, Bar, Kitchen & Manager'}
              </p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 rounded-xl bg-stone-800 hover:bg-stone-700 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Channel Filter Tabs */}
        <div className="px-4 py-2.5 bg-stone-50 border-b border-stone-200 flex items-center gap-1.5 overflow-x-auto">
          {channels.map((ch) => (
            <button
              key={ch.id}
              type="button"
              onClick={() => {
                setChannelFilter(ch.id);
                setTargetChannel(ch.id);
              }}
              className={`px-3 py-1 rounded-full text-[11px] font-bold whitespace-nowrap transition cursor-pointer ${
                channelFilter === ch.id
                  ? 'text-white shadow-xs'
                  : 'bg-white border border-stone-200 text-stone-600 hover:bg-stone-100'
              }`}
              style={channelFilter === ch.id ? { backgroundColor: ch.color } : undefined}
            >
              {ch.label}
            </button>
          ))}
        </div>

        {/* Messages Stream */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#f6f4f0]">
          {visibleMessages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center text-stone-400 px-6">
              <MessageSquare className="w-10 h-10 mb-2 opacity-25" />
              <p className="text-xs font-medium">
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
                  <div className="flex items-center gap-1.5 text-[10px] text-stone-500 mb-1 px-1">
                    <span className="font-bold text-stone-700">{m.senderName}</span>
                    <span>→</span>
                    <span
                      className="font-bold px-1.5 py-0.5 rounded text-white"
                      style={{ backgroundColor: channelColor(m.targetChannel) }}
                    >
                      {channelLabel(m.targetChannel)}
                    </span>
                    <span className="font-mono-num">
                      {new Date(m.createdAt).toLocaleTimeString('el-GR', { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                  <div
                    className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs font-medium shadow-2xs ${
                      m.priority === 'urgent'
                        ? 'bg-red-600 text-white border-2 border-red-400 font-bold'
                        : isMine
                        ? 'bg-stone-900 text-white'
                        : 'bg-white text-stone-900 border border-stone-200'
                    }`}
                  >
                    {m.priority === 'urgent' && (
                      <div className="flex items-center gap-1 text-[10px] font-black uppercase text-amber-200 mb-0.5">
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
        <div className="p-3.5 bg-white border-t border-stone-200 space-y-2.5">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {(lang === 'el' ? QUICK_PHRASES_EL : QUICK_PHRASES_EN).map((phrase) => (
              <button
                key={phrase}
                type="button"
                onClick={() => handleSend(phrase)}
                className="px-2.5 py-1 rounded-lg bg-stone-100 hover:bg-amber-100 text-stone-700 hover:text-amber-950 text-[11px] font-semibold whitespace-nowrap cursor-pointer transition"
              >
                {phrase}
              </button>
            ))}
          </div>

          <div className="flex items-center justify-between gap-2 text-[11px]">
            <div className="flex items-center gap-1.5">
              <span className="text-stone-400 font-bold">{lang === 'el' ? 'Προς:' : 'To:'}</span>
              <select
                value={targetChannel}
                onChange={(e) => setTargetChannel(e.target.value)}
                className="px-2 py-1 rounded-lg border border-stone-200 bg-stone-50 font-bold text-stone-800"
              >
                {channels.map((ch) => (
                  <option key={ch.id} value={ch.id}>{ch.label}</option>
                ))}
              </select>
            </div>
            <label className="inline-flex items-center gap-1.5 font-bold text-red-600 cursor-pointer">
              <input
                type="checkbox"
                checked={urgent}
                onChange={(e) => setUrgent(e.target.checked)}
                className="accent-red-600"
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
              className="flex-1 px-3.5 py-2.5 rounded-xl border border-stone-300 bg-stone-50 focus:bg-white focus:border-amber-500 focus:outline-none text-xs"
            />
            <button
              type="submit"
              disabled={!text.trim() || sending}
              className="p-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 disabled:bg-stone-200 text-stone-950 transition cursor-pointer"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      </aside>
    </div>
  );
}
