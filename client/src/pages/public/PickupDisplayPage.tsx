import React, { useEffect, useState } from 'react';
import { CheckCircle2, Clock, Coffee, Flame, Sparkles } from 'lucide-react';
import type { PickupBoardState } from '@roastline/shared';
import { api } from '../../api/client';

export function PickupDisplayPage() {
  const [board, setBoard] = useState<PickupBoardState | null>(null);
  const [now, setNow] = useState(new Date());

  useEffect(() => {
    const fetchBoard = () => {
      api.getPickupBoard().then(setBoard).catch(() => {});
    };
    fetchBoard();
    const poll = window.setInterval(fetchBoard, 4000);
    const clk = window.setInterval(() => setNow(new Date()), 1000);
    return () => {
      window.clearInterval(poll);
      window.clearInterval(clk);
    };
  }, []);

  const channelBadge = (ch: string) => {
    if (ch === 'efood') return 'bg-red-500/20 text-red-300 border-red-500/40';
    if (ch === 'wolt') return 'bg-sky-500/20 text-sky-300 border-sky-500/40';
    if (ch === 'box') return 'bg-violet-500/20 text-violet-300 border-violet-500/40';
    return 'bg-amber-500/20 text-amber-300 border-amber-500/40';
  };

  return (
    <div className="min-h-dvh bg-[#09090c] text-white flex flex-col">
      {/* Top Hospitality TV Banner */}
      <header className="px-6 py-5 border-b border-white/10 flex items-center justify-between bg-[#101015]">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#d99b52] to-[#9b5820] flex items-center justify-center text-zinc-950 shadow-xl">
            <Coffee className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-2xl font-black tracking-tight">{board?.storeName || 'Roastline OS'}</h1>
            <p className="text-xs uppercase tracking-[0.2em] text-[#d99b52] font-semibold">
              ΟΘΟΝΗ ΠΑΡΑΛΑΒΗΣ ΠΑΡΑΓΓΕΛΙΩΝ • LIVE ORDER PICKUP BOARD
            </p>
          </div>
        </div>
        <div className="text-right">
          <div className="text-3xl font-black font-mono-num tracking-tight">
            {now.toLocaleTimeString('el-GR', { hour: '2-digit', minute: '2-digit' })}
          </div>
          <div className="text-xs text-zinc-400">
            {now.toLocaleDateString('el-GR', { weekday: 'long', day: 'numeric', month: 'long' })}
          </div>
        </div>
      </header>

      {/* Main Split Columns */}
      <main className="flex-1 grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-white/10">
        {/* LEFT: Preparing */}
        <section className="p-6 md:p-8 flex flex-col">
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400">
                <Flame className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-xl font-black tracking-tight text-amber-300">ΕΤΟΙΜΑΖΟΝΤΑΙ</h2>
                <p className="text-xs text-zinc-400 uppercase tracking-widest">PREPARING</p>
              </div>
            </div>
            <span className="text-2xl font-black font-mono-num text-amber-400">
              {board?.preparing.length ?? 0}
            </span>
          </div>

          {!board || board.preparing.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-zinc-600 gap-2 py-16">
              <Clock className="w-10 h-10 opacity-40" />
              <div className="text-sm font-semibold">Όλες οι παραγγελίες εξυπηρετήθηκαν • All caught up</div>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
              {board.preparing.map((o) => (
                <div
                  key={o.orderId}
                  className="bg-white/[0.04] border border-white/10 rounded-3xl p-5 flex flex-col justify-between gap-3"
                >
                  <div className="flex items-center justify-between">
                    <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full border ${channelBadge(o.channel)}`}>
                      {o.channel === 'takeaway' ? 'COUNTER' : o.channel.toUpperCase()}
                    </span>
                    <span className="text-xs font-mono-num text-zinc-400">{o.elapsedMinutes}m</span>
                  </div>
                  <div className="text-4xl font-black font-mono-num tracking-tight text-white">
                    #{o.orderNumber}
                  </div>
                  <div className="text-xs text-zinc-400 truncate">{o.tableLabel}</div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* RIGHT: Ready for Pickup */}
        <section className="p-6 md:p-8 flex flex-col bg-emerald-950/15">
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center text-emerald-400">
                <CheckCircle2 className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-xl font-black tracking-tight text-emerald-400">ΕΤΟΙΜΕΣ ΓΙΑ ΠΑΡΑΛΑΒΗ</h2>
                <p className="text-xs text-emerald-200/60 uppercase tracking-widest">READY FOR PICKUP</p>
              </div>
            </div>
            <span className="text-2xl font-black font-mono-num text-emerald-400">
              {board?.ready.length ?? 0}
            </span>
          </div>

          {!board || board.ready.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-zinc-600 gap-2 py-16">
              <Sparkles className="w-10 h-10 opacity-40" />
              <div className="text-sm font-semibold">Αναμονή έτοιμων παραγγελιών • Waiting for ready orders</div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {board.ready.map((o) => (
                <div
                  key={o.orderId}
                  className="bg-emerald-500/15 border-2 border-emerald-400 rounded-3xl p-6 flex flex-col justify-between gap-2 shadow-lg shadow-emerald-950/40"
                >
                  <div className="flex items-center justify-between">
                    <span className={`text-[11px] font-extrabold uppercase px-2.5 py-0.5 rounded-full border ${channelBadge(o.channel)}`}>
                      {o.channel === 'takeaway' ? 'ΠΑΡΑΛΑΒΗ' : o.channel.toUpperCase()}
                    </span>
                    <span className="text-xs font-bold text-emerald-300">{o.itemsCount} είδη</span>
                  </div>
                  <div className="text-6xl font-black font-mono-num tracking-tight text-white">
                    #{o.orderNumber}
                  </div>
                  <div className="text-sm font-bold text-emerald-200 truncate">{o.tableLabel}</div>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
