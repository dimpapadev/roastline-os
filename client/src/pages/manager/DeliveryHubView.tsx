import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Bike, CheckCircle2, Copy, Play, RefreshCw, ShieldAlert, TrendingUp } from 'lucide-react';
import { formatEur, type DeliveryChannelConfig, type DeliveryPlatform } from '@roastline/shared';
import { useStore } from '../../context/StoreContext';
import { api } from '../../api/client';

export function DeliveryHubView() {
  const { lang, showToast } = useStore();
  const [channels, setChannels] = useState<DeliveryChannelConfig[]>([]);
  const [auto86, setAuto86] = useState<{
    outOfStockIngredients: { id: string; nameEl: string; nameEn: string }[];
    autoDisabledMenuItems: { id: string; nameEl: string; nameEn: string; missingEl: string[] }[];
  }>({ outOfStockIngredients: [], autoDisabledMenuItems: [] });
  const [busyPlatform, setBusyPlatform] = useState<DeliveryPlatform | null>(null);

  const load = useCallback(() => {
    api
      .getDeliveryHub()
      .then((res) => {
        setChannels(res.channels);
        setAuto86(res.auto86);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleUpdate = async (platform: DeliveryPlatform, patch: Partial<DeliveryChannelConfig>) => {
    try {
      await api.updateDeliveryChannel(platform, patch);
      load();
      showToast({ type: 'success', title: lang === 'el' ? 'Το κανάλι ενημερώθηκε' : 'Channel updated' });
    } catch (err) {
      showToast({ type: 'error', title: err instanceof Error ? err.message : 'Update error' });
    }
  };

  const handleSimulate = async (platform: DeliveryPlatform) => {
    setBusyPlatform(platform);
    try {
      const ord = await api.simulateDeliveryOrder(platform);
      load();
      showToast({
        type: 'success',
        title:
          lang === 'el'
            ? `Νέα παραγγελία ${platform.toUpperCase()} #${ord.orderNumber} στάλθηκε στο KDS!`
            : `New ${platform.toUpperCase()} order #${ord.orderNumber} sent to KDS!`,
        description: `${formatEur(ord.grandTotal, lang)} • ${ord.items.length} items`,
      });
    } catch (err) {
      showToast({ type: 'error', title: err instanceof Error ? err.message : 'Simulation failed' });
    } finally {
      setBusyPlatform(null);
    }
  };

  const totalGross = channels.reduce((a, c) => a + c.grossToday, 0);
  const totalComm = channels.reduce((a, c) => a + c.commissionToday, 0);
  const totalNet = channels.reduce((a, c) => a + c.netToday, 0);

  const platformColors: Record<DeliveryPlatform, string> = {
    efood: 'from-red-600 to-rose-700',
    wolt: 'from-sky-500 to-blue-600',
    box: 'from-violet-600 to-purple-700',
    direct_web: 'from-emerald-600 to-teal-700',
  };

  return (
    <div className="space-y-6">
      {/* Summary KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl border border-zinc-200/80 p-4 shadow-card">
          <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
            {lang === 'el' ? 'Μικτός Τζίρος Delivery Σήμερα' : 'Delivery Gross Today'}
          </div>
          <div className="text-2xl font-black font-mono-num text-zinc-950 mt-1">{formatEur(totalGross, lang)}</div>
        </div>
        <div className="bg-white rounded-2xl border border-rose-200 p-4 shadow-card">
          <div className="text-[11px] font-bold uppercase tracking-wider text-rose-500">
            {lang === 'el' ? 'Προμήθειες Πλατφορμών' : 'Platform Commissions'}
          </div>
          <div className="text-2xl font-black font-mono-num text-rose-600 mt-1">-{formatEur(totalComm, lang)}</div>
        </div>
        <div className="bg-white rounded-2xl border border-emerald-200 p-4 shadow-card">
          <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-600 flex items-center gap-1">
            <TrendingUp className="w-3.5 h-3.5" />
            <span>{lang === 'el' ? 'Καθαρό Έσοδο Μετά Προμήθειας' : 'Net After Commission'}</span>
          </div>
          <div className="text-2xl font-black font-mono-num text-emerald-700 mt-1">{formatEur(totalNet, lang)}</div>
        </div>
      </div>

      {/* Channels Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {channels.map((ch) => (
          <div key={ch.platform} className="bg-white rounded-3xl border border-zinc-200/80 overflow-hidden shadow-card">
            <div className={`px-5 py-4 bg-gradient-to-r ${platformColors[ch.platform]} text-white flex items-center justify-between`}>
              <div className="flex items-center gap-2.5">
                <Bike className="w-5 h-5" />
                <div>
                  <h3 className="font-extrabold text-sm">{ch.name}</h3>
                  <div className="text-[11px] text-white/80 font-mono-num">
                    {ch.ordersToday} {lang === 'el' ? 'παραγγελίες' : 'orders'} • {ch.commissionPct}%{' '}
                    {lang === 'el' ? 'προμήθεια' : 'comm.'}
                  </div>
                </div>
              </div>
              <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
                <input
                  type="checkbox"
                  checked={ch.enabled}
                  onChange={(e) => handleUpdate(ch.platform, { enabled: e.target.checked })}
                  className="w-4 h-4 accent-white"
                />
                <span>{ch.enabled ? 'ON' : 'OFF'}</span>
              </label>
            </div>

            <div className="p-5 space-y-4">
              <div className="grid grid-cols-3 gap-2 text-center bg-zinc-50 rounded-2xl p-3 border border-zinc-100">
                <div>
                  <div className="text-[10px] font-bold text-zinc-400 uppercase">{lang === 'el' ? 'Μικτά' : 'Gross'}</div>
                  <div className="text-sm font-extrabold font-mono-num">{formatEur(ch.grossToday, lang)}</div>
                </div>
                <div>
                  <div className="text-[10px] font-bold text-rose-400 uppercase">{lang === 'el' ? 'Προμήθεια' : 'Fee'}</div>
                  <div className="text-sm font-extrabold font-mono-num text-rose-600">-{formatEur(ch.commissionToday, lang)}</div>
                </div>
                <div>
                  <div className="text-[10px] font-bold text-emerald-500 uppercase">{lang === 'el' ? 'Καθαρά' : 'Net'}</div>
                  <div className="text-sm font-extrabold font-mono-num text-emerald-700">{formatEur(ch.netToday, lang)}</div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-bold text-zinc-600 block mb-1">
                    {lang === 'el' ? 'Προμήθεια (%)' : 'Commission (%)'}
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={45}
                    step={0.5}
                    defaultValue={ch.commissionPct}
                    onBlur={(e) => handleUpdate(ch.platform, { commissionPct: Number(e.target.value) })}
                    className="w-full px-3 py-1.5 rounded-xl border border-zinc-300 text-xs font-mono-num"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-zinc-600 block mb-1">Store External ID</label>
                  <input
                    type="text"
                    defaultValue={ch.storeExternalId}
                    onBlur={(e) => handleUpdate(ch.platform, { storeExternalId: e.target.value })}
                    className="w-full px-3 py-1.5 rounded-xl border border-zinc-300 text-xs font-mono-num"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 bg-zinc-900 text-zinc-200 rounded-xl px-3 py-2 text-[11px] font-mono-num">
                <span className="truncate">POST {window.location.origin}{ch.webhookUrl}</span>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(`${window.location.origin}${ch.webhookUrl}`);
                    showToast({ type: 'info', title: 'Webhook URL copied' });
                  }}
                  className="p-1 hover:text-amber-400 cursor-pointer shrink-0"
                >
                  <Copy className="w-3.5 h-3.5" />
                </button>
              </div>

              <button
                type="button"
                disabled={!ch.enabled || busyPlatform === ch.platform}
                onClick={() => handleSimulate(ch.platform)}
                className="w-full py-2.5 rounded-xl bg-[#141418] hover:bg-zinc-800 disabled:bg-zinc-300 text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
              >
                {busyPlatform === ch.platform ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Play className="w-3.5 h-3.5 text-[#d49b57]" />
                )}
                <span>
                  {lang === 'el'
                    ? `Δοκιμή Εισερχόμενης Παραγγελίας ${ch.platform.toUpperCase()} → KDS`
                    : `Simulate Incoming ${ch.platform.toUpperCase()} Order → KDS`}
                </span>
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Auto-86 Sync Panel */}
      <div className="bg-white rounded-3xl border border-zinc-200/80 p-5 shadow-card space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-5 h-5 text-amber-600" />
            <div>
              <h3 className="text-sm font-extrabold text-zinc-900">
                {lang === 'el' ? 'Αυτόματος Συγχρονισμός Ελλείψεων (Auto-86)' : 'Real-Time Auto-86 Out-of-Stock Sync'}
              </h3>
              <p className="text-xs text-zinc-500">
                {lang === 'el'
                  ? 'Προϊόντα που απενεργοποιούνται αυτόματα σε efood/Wolt/BOX όταν εξαντληθεί υλικό συνταγής.'
                  : 'Items auto-paused across delivery platforms whenever recipe stock hits 0.'}
              </p>
            </div>
          </div>
          <button type="button" onClick={load} className="p-2 rounded-xl bg-zinc-100 hover:bg-zinc-200 cursor-pointer">
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>

        {auto86.autoDisabledMenuItems.length === 0 ? (
          <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-3.5 text-xs font-bold text-emerald-800 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4" />
            <span>
              {lang === 'el'
                ? 'Όλα τα προϊόντα είναι διαθέσιμα σε όλα τα delivery κανάλια!'
                : 'All menu items are currently in stock across delivery platforms!'}
            </span>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {auto86.autoDisabledMenuItems.map((it) => (
              <div key={it.id} className="bg-rose-50 border border-rose-200 rounded-xl p-3 flex items-center gap-2.5">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-extrabold text-rose-900">{lang === 'el' ? it.nameEl : it.nameEn}</div>
                  <div className="text-[11px] text-rose-700 truncate">
                    {lang === 'el' ? 'Λείπει:' : 'Missing:'} {it.missingEl.join(', ')}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
