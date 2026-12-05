import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bike,
  CheckCircle2,
  Copy,
  KeyRound,
  Play,
  PlugZap,
  RefreshCw,
  Save,
  ShieldAlert,
  Tag,
  TrendingUp,
  UploadCloud,
} from 'lucide-react';
import {
  formatEur,
  type DeliveryChannelConfig,
  type DeliveryConnectionType,
  type DeliveryPlatform,
  type IntegrationMode,
} from '@roastline/shared';
import { useStore } from '../../context/StoreContext';
import { api } from '../../api/client';

type DraftMap = Record<
  string,
  {
    enabled: boolean;
    mode: IntegrationMode;
    connectionType: DeliveryConnectionType;
    apiBaseUrl: string;
    commissionPct: number;
    autoAccept: boolean;
    autoPush86: boolean;
    storeExternalId: string;
    apiKey: string;
    webhookSecret: string;
  }
>;

export function DeliveryHubView() {
  const { lang, menuItems, showToast } = useStore();
  const [channels, setChannels] = useState<DeliveryChannelConfig[]>([]);
  const [drafts, setDrafts] = useState<DraftMap>({});
  const [auto86, setAuto86] = useState<{
    outOfStockIngredients: { id: string; nameEl: string; nameEn: string }[];
    autoDisabledMenuItems: { id: string; externalPlu: string; nameEl: string; nameEn: string; missingEl: string[] }[];
  }>({ outOfStockIngredients: [], autoDisabledMenuItems: [] });
  const [busyPlatform, setBusyPlatform] = useState<DeliveryPlatform | null>(null);
  const [pluDrafts, setPluDrafts] = useState<Record<string, string>>({});
  const [showPluPanel, setShowPluPanel] = useState(false);

  const load = useCallback(() => {
    api
      .getDeliveryHub()
      .then((res) => {
        setChannels(res.channels);
        setAuto86(res.auto86);
        const next: DraftMap = {};
        for (const ch of res.channels) {
          next[ch.platform] = {
            enabled: ch.enabled,
            mode: ch.mode,
            connectionType: ch.connectionType,
            apiBaseUrl: ch.apiBaseUrl,
            commissionPct: ch.commissionPct,
            autoAccept: ch.autoAccept,
            autoPush86: ch.autoPush86,
            storeExternalId: ch.storeExternalId,
            apiKey: '',
            webhookSecret: '',
          };
        }
        setDrafts(next);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const setField = (platform: DeliveryPlatform, patch: Partial<DraftMap[string]>) => {
    setDrafts((prev) => ({ ...prev, [platform]: { ...prev[platform], ...patch } }));
  };

  const handleSave = async (platform: DeliveryPlatform) => {
    const d = drafts[platform];
    if (!d) return;
    setBusyPlatform(platform);
    try {
      await api.updateDeliveryChannel(platform, {
        enabled: d.enabled,
        mode: d.mode,
        connectionType: d.connectionType,
        apiBaseUrl: d.apiBaseUrl,
        commissionPct: d.commissionPct,
        autoAccept: d.autoAccept,
        autoPush86: d.autoPush86,
        storeExternalId: d.storeExternalId,
        ...(d.apiKey.trim() ? { apiKey: d.apiKey.trim() } : {}),
        ...(d.webhookSecret.trim() ? { webhookSecret: d.webhookSecret.trim() } : {}),
      });
      load();
      showToast({
        type: 'success',
        title:
          lang === 'el'
            ? `Αποθηκεύτηκαν οι κρυπτογραφημένες ρυθμίσεις ${platform.toUpperCase()}!`
            : `${platform.toUpperCase()} encrypted config saved!`,
      });
    } catch (err) {
      showToast({ type: 'error', title: err instanceof Error ? err.message : 'Save failed' });
    } finally {
      setBusyPlatform(null);
    }
  };

  const handleTest = async (platform: DeliveryPlatform) => {
    setBusyPlatform(platform);
    try {
      const res = await api.testDeliveryChannel(platform);
      load();
      showToast({
        type: res.ok ? 'success' : 'error',
        title: res.ok ? `${platform.toUpperCase()} Connected (${res.latencyMs}ms)` : `${platform.toUpperCase()} Test Failed`,
        description: res.message,
      });
    } catch (err) {
      showToast({ type: 'error', title: err instanceof Error ? err.message : 'Test error' });
    } finally {
      setBusyPlatform(null);
    }
  };

  const handlePush86 = async (platform: DeliveryPlatform) => {
    setBusyPlatform(platform);
    try {
      const res = await api.pushDeliveryAuto86(platform);
      showToast({
        type: res.ok ? 'success' : 'error',
        title: res.message,
      });
    } catch (err) {
      showToast({ type: 'error', title: err instanceof Error ? err.message : 'Push 86 error' });
    } finally {
      setBusyPlatform(null);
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
            ? `Παραγγελία ${platform.toUpperCase()} #${ord.orderNumber} → KDS!`
            : `${platform.toUpperCase()} order #${ord.orderNumber} → KDS!`,
        description: `${formatEur(ord.grandTotal, lang)}`,
      });
    } catch (err) {
      showToast({ type: 'error', title: err instanceof Error ? err.message : 'Webhook error' });
    } finally {
      setBusyPlatform(null);
    }
  };

  const handleSavePlu = async (menuItemId: string) => {
    const val = pluDrafts[menuItemId] ?? '';
    await api.updateMenuItemPlu(menuItemId, val);
    showToast({ type: 'success', title: lang === 'el' ? 'Το External PLU αποθηκεύτηκε' : 'External PLU saved' });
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

  const modeBadge = (m: IntegrationMode) =>
    m === 'production'
      ? 'bg-emerald-400 text-zinc-950'
      : m === 'sandbox'
      ? 'bg-amber-300 text-zinc-950'
      : 'bg-white/20 text-white';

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

      {/* Channels Config Cards (AES-256-GCM Encrypted Secrets + HMAC + Outbound Sync) */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        {channels.map((ch) => {
          const d = drafts[ch.platform];
          if (!d) return null;
          const busy = busyPlatform === ch.platform;
          return (
            <div key={ch.platform} className="bg-white rounded-3xl border border-zinc-200/80 overflow-hidden shadow-card flex flex-col">
              <div className={`px-5 py-4 bg-gradient-to-r ${platformColors[ch.platform]} text-white flex items-center justify-between gap-2`}>
                <div className="flex items-center gap-2.5 min-w-0">
                  <Bike className="w-5 h-5 shrink-0" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="font-extrabold text-sm truncate">{ch.name}</h3>
                      <span className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-full ${modeBadge(d.mode)}`}>
                        {d.mode}
                      </span>
                    </div>
                    <div className="text-[11px] text-white/85 font-mono-num">
                      {ch.ordersToday} {lang === 'el' ? 'παραγγελίες' : 'orders'} • {d.commissionPct}%{' '}
                      {lang === 'el' ? 'προμήθεια' : 'comm.'}
                    </div>
                  </div>
                </div>
                <label className="inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    checked={d.enabled}
                    onChange={(e) => setField(ch.platform, { enabled: e.target.checked })}
                    className="w-4 h-4 accent-white"
                  />
                  <span>{d.enabled ? 'ON' : 'OFF'}</span>
                </label>
              </div>

              <div className="p-5 space-y-4 flex-1 flex flex-col justify-between">
                <div className="space-y-3.5">
                  {/* Revenue strip */}
                  <div className="grid grid-cols-3 gap-2 text-center bg-zinc-50 rounded-2xl p-2.5 border border-zinc-100">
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

                  {/* Mode & Provider Adapter */}
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="text-[11px] font-bold text-zinc-600 block mb-1">
                        {lang === 'el' ? 'Περιβάλλον (Mode)' : 'Environment Mode'}
                      </label>
                      <select
                        value={d.mode}
                        onChange={(e) => setField(ch.platform, { mode: e.target.value as IntegrationMode })}
                        className="w-full px-3 py-1.5 rounded-xl border border-zinc-300 text-xs font-bold bg-white"
                      >
                        <option value="demo">Demo (Local Simulator)</option>
                        <option value="sandbox">Sandbox (Live Staging API)</option>
                        <option value="production">Production (Live Store)</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-[11px] font-bold text-zinc-600 block mb-1">
                        {lang === 'el' ? 'Τύπος Σύνδεσης' : 'Integration Adapter'}
                      </label>
                      <select
                        value={d.connectionType}
                        onChange={(e) => setField(ch.platform, { connectionType: e.target.value as DeliveryConnectionType })}
                        className="w-full px-3 py-1.5 rounded-xl border border-zinc-300 text-xs font-semibold bg-white"
                      >
                        <option value="direct_partner_api">Direct Partner API</option>
                        <option value="deliverect">Deliverect Bridge</option>
                        <option value="otter">Otter Bridge</option>
                        <option value="custom_webhook">Custom Webhook</option>
                      </select>
                    </div>
                  </div>

                  {/* Store ID, Commission, API Base URL */}
                  <div className="grid grid-cols-3 gap-2.5">
                    <div>
                      <label className="text-[11px] font-bold text-zinc-600 block mb-1">
                        {lang === 'el' ? 'Προμήθεια %' : 'Comm. %'}
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={45}
                        step={0.5}
                        value={d.commissionPct}
                        onChange={(e) => setField(ch.platform, { commissionPct: Number(e.target.value) })}
                        className="w-full px-2.5 py-1.5 rounded-xl border border-zinc-300 text-xs font-mono-num"
                      />
                    </div>
                    <div className="col-span-2">
                      <label className="text-[11px] font-bold text-zinc-600 block mb-1">
                        Venue / Location / Store External ID
                      </label>
                      <input
                        type="text"
                        value={d.storeExternalId}
                        onChange={(e) => setField(ch.platform, { storeExternalId: e.target.value })}
                        className="w-full px-2.5 py-1.5 rounded-xl border border-zinc-300 text-xs font-mono-num"
                      />
                    </div>
                  </div>

                  {ch.platform !== 'direct_web' && (
                    <>
                      <div>
                        <label className="text-[11px] font-bold text-zinc-600 block mb-1">API Base URL</label>
                        <input
                          type="url"
                          value={d.apiBaseUrl}
                          onChange={(e) => setField(ch.platform, { apiBaseUrl: e.target.value })}
                          placeholder="https://pos-integration-service.wolt.com"
                          className="w-full px-2.5 py-1.5 rounded-xl border border-zinc-300 text-xs font-mono-num"
                        />
                      </div>

                      {/* Encrypted Secrets (AES-256-GCM) */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 bg-zinc-50 border border-zinc-200/80 rounded-2xl p-3">
                        <div>
                          <label className="text-[10px] font-bold text-zinc-600 flex items-center gap-1 mb-1">
                            <KeyRound className="w-3 h-3 text-amber-600" />
                            <span>API Key {ch.hasApiKey ? `(${ch.apiKeyPreview})` : ''}</span>
                          </label>
                          <input
                            type="password"
                            value={d.apiKey}
                            onChange={(e) => setField(ch.platform, { apiKey: e.target.value })}
                            placeholder={ch.hasApiKey ? '•••••••• (saved encrypted)' : 'Enter Partner API Key'}
                            className="w-full px-2.5 py-1.5 rounded-lg border border-zinc-300 bg-white text-xs font-mono-num"
                          />
                        </div>
                        <div>
                          <label className="text-[10px] font-bold text-zinc-600 flex items-center gap-1 mb-1">
                            <KeyRound className="w-3 h-3 text-amber-600" />
                            <span>HMAC Webhook Secret {ch.hasWebhookSecret ? `(${ch.webhookSecretPreview})` : ''}</span>
                          </label>
                          <input
                            type="password"
                            value={d.webhookSecret}
                            onChange={(e) => setField(ch.platform, { webhookSecret: e.target.value })}
                            placeholder={ch.hasWebhookSecret ? '•••••••• (HMAC active)' : 'Enter HMAC-SHA256 Secret'}
                            className="w-full px-2.5 py-1.5 rounded-lg border border-zinc-300 bg-white text-xs font-mono-num"
                          />
                        </div>
                      </div>
                    </>
                  )}

                  {/* Automation Toggles */}
                  <div className="flex flex-wrap gap-4 text-xs font-semibold text-zinc-700">
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={d.autoAccept}
                        onChange={(e) => setField(ch.platform, { autoAccept: e.target.checked })}
                      />
                      <span>{lang === 'el' ? 'Auto-Accept Παραγγελιών' : 'Auto-Accept Orders'}</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={d.autoPush86}
                        onChange={(e) => setField(ch.platform, { autoPush86: e.target.checked })}
                      />
                      <span>{lang === 'el' ? 'Auto-86 Push στην πλατφόρμα' : 'Auto-Push 86 Stockouts'}</span>
                    </label>
                  </div>

                  {/* Webhook URL + Last Test Result */}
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

                  {ch.lastTestMessage && (
                    <div
                      className={`text-[11px] rounded-xl px-3 py-2 border font-medium ${
                        ch.lastTestStatus === 'ok'
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                          : 'bg-rose-50 border-rose-200 text-rose-800'
                      }`}
                    >
                      {ch.lastTestMessage}
                    </div>
                  )}
                </div>

                {/* Action Buttons */}
                <div className="flex flex-wrap gap-2 pt-2 border-t border-zinc-100">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleSave(ch.platform)}
                    className="flex-1 py-2 px-3 rounded-xl bg-[#141418] hover:bg-zinc-800 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5 text-[#d49b57]" />
                    <span>{lang === 'el' ? 'Αποθήκευση' : 'Save'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleTest(ch.platform)}
                    className="py-2 px-3 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <PlugZap className="w-3.5 h-3.5" />
                    <span>{lang === 'el' ? 'Δοκιμή API' : 'Test API'}</span>
                  </button>
                  {ch.platform !== 'direct_web' && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handlePush86(ch.platform)}
                      className="py-2 px-3 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <UploadCloud className="w-3.5 h-3.5" />
                      <span>Push 86</span>
                    </button>
                  )}
                  {d.mode === 'demo' && (
                    <button
                      type="button"
                      disabled={!d.enabled || busy}
                      onClick={() => handleSimulate(ch.platform)}
                      className="py-2 px-3 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-zinc-900 text-xs font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>{lang === 'el' ? 'Τεστ Παραγγελία' : 'Test Order'}</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Menu Item External PLU / SKU Mapping Panel */}
      <div className="bg-white rounded-3xl border border-zinc-200/80 p-5 shadow-card space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Tag className="w-5 h-5 text-amber-600" />
            <div>
              <h3 className="text-sm font-extrabold text-zinc-900">
                {lang === 'el' ? 'Αντιστοίχιση Κωδικών Μενού (External PLU / SKU)' : 'Menu Item External PLU / SKU Mapping'}
              </h3>
              <p className="text-xs text-zinc-500">
                {lang === 'el'
                  ? 'Αντιστοιχίστε το POS ID / PLU του efood, Wolt ή Deliverect με κάθε προϊόν του καταλόγου.'
                  : 'Map efood / Wolt / Deliverect PLUs so incoming live webhooks deduct the exact recipe.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowPluPanel((v) => !v)}
            className="px-3.5 py-2 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-xs font-bold cursor-pointer"
          >
            {showPluPanel ? (lang === 'el' ? 'Απόκρυψη' : 'Hide') : (lang === 'el' ? 'Διαχείριση PLU' : 'Manage PLUs')}
          </button>
        </div>

        {showPluPanel && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5 pt-2">
            {menuItems.map((m) => (
              <div key={m.id} className="bg-zinc-50 rounded-xl border border-zinc-200/80 p-2.5 flex items-center gap-2">
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold text-zinc-900 truncate">{lang === 'el' ? m.nameEl : m.nameEn}</div>
                  <div className="text-[10px] font-mono-num text-zinc-400">{m.id}</div>
                </div>
                <input
                  type="text"
                  defaultValue={m.externalPlu || ''}
                  onChange={(e) => setPluDrafts((p) => ({ ...p, [m.id]: e.target.value }))}
                  placeholder="PLU-001"
                  className="w-24 px-2 py-1 rounded-lg border border-zinc-300 bg-white text-xs font-mono-num"
                />
                <button
                  type="button"
                  onClick={() => handleSavePlu(m.id)}
                  className="p-1.5 rounded-lg bg-zinc-900 text-white cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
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
                  ? 'Εξαντλημένα προϊόντα βάσει συνταγών — πατήστε "Push 86" για άμεση παύση στις ζωντανές πλατφόρμες.'
                  : 'Out-of-stock menu items computed from live recipe stock — click Push 86 to pause on live platforms.'}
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
                  <div className="text-xs font-extrabold text-rose-900">
                    {lang === 'el' ? it.nameEl : it.nameEn} <span className="font-mono-num text-[10px]">({it.externalPlu})</span>
                  </div>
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
