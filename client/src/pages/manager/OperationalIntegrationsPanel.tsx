import React, { useCallback, useEffect, useState } from 'react';
import {
  Bell,
  Building2,
  CloudSun,
  PlugZap,
  Printer,
  Save,
  ScanText,
  ShieldCheck,
} from 'lucide-react';
import type { OperationalIntegrationsPublicState } from '@roastline/shared';
import { useStore } from '../../context/StoreContext';
import { api } from '../../api/client';

type OpsMod = 'gsis' | 'ergani' | 'printer' | 'ocr' | 'weather' | 'notifications';

export function OperationalIntegrationsPanel() {
  const { lang, showToast } = useStore();
  const [state, setState] = useState<OperationalIntegrationsPublicState | null>(null);
  const [busy, setBusy] = useState<OpsMod | null>(null);

  // Local editable forms
  const [gsis, setGsis] = useState({ mode: 'demo', endpointUrl: '', taxisUsername: '', taxisPassword: '', callerAfm: '' });
  const [ergani, setErgani] = useState({ mode: 'demo', apiBaseUrl: '', employerAfm: '', branchNumber: '0', username: '', password: '', autoSubmitClockEvents: false });
  const [printer, setPrinter] = useState({ mode: 'demo', receiptPrinterHost: '', receiptPrinterPort: 9100, baristaPrinterHost: '', kitchenPrinterHost: '', autoPrintReceipt: false, openDrawerOnCash: true });
  const [ocr, setOcr] = useState({ mode: 'demo', provider: 'gemini_vision', model: 'gemini-2.5-flash', customEndpointUrl: '', apiKey: '' });
  const [weather, setWeather] = useState({ mode: 'production', cityName: 'Αθήνα', latitude: 37.9838, longitude: 23.7275 });
  const [notif, setNotif] = useState({ mode: 'demo', provider: 'webhook', apiUrl: '', senderId: 'ROASTLINE', ownerNotifyTarget: '', apiKey: '' });

  const hydrate = useCallback((s: OperationalIntegrationsPublicState) => {
    setState(s);
    setGsis({
      mode: s.gsis.mode,
      endpointUrl: s.gsis.endpointUrl,
      taxisUsername: s.gsis.taxisUsername,
      taxisPassword: '',
      callerAfm: s.gsis.callerAfm,
    });
    setErgani({
      mode: s.ergani.mode,
      apiBaseUrl: s.ergani.apiBaseUrl,
      employerAfm: s.ergani.employerAfm,
      branchNumber: s.ergani.branchNumber,
      username: s.ergani.username,
      password: '',
      autoSubmitClockEvents: s.ergani.autoSubmitClockEvents,
    });
    setPrinter({
      mode: s.printer.mode,
      receiptPrinterHost: s.printer.receiptPrinterHost,
      receiptPrinterPort: s.printer.receiptPrinterPort,
      baristaPrinterHost: s.printer.baristaPrinterHost,
      kitchenPrinterHost: s.printer.kitchenPrinterHost,
      autoPrintReceipt: s.printer.autoPrintReceipt,
      openDrawerOnCash: s.printer.openDrawerOnCash,
    });
    setOcr({
      mode: s.ocr.mode,
      provider: s.ocr.provider,
      model: s.ocr.model,
      customEndpointUrl: s.ocr.customEndpointUrl,
      apiKey: '',
    });
    setWeather({
      mode: s.weather.mode,
      cityName: s.weather.cityName,
      latitude: s.weather.latitude,
      longitude: s.weather.longitude,
    });
    setNotif({
      mode: s.notifications.mode,
      provider: s.notifications.provider,
      apiUrl: s.notifications.apiUrl,
      senderId: s.notifications.senderId,
      ownerNotifyTarget: s.notifications.ownerNotifyTarget,
      apiKey: '',
    });
  }, []);

  useEffect(() => {
    api.getOpsIntegrations().then(hydrate).catch(() => {});
  }, [hydrate]);

  const saveMod = async (mod: OpsMod, payload: Record<string, unknown>) => {
    setBusy(mod);
    try {
      const updated = await api.updateOpsIntegration(mod, payload);
      hydrate(updated);
      showToast({
        type: 'success',
        title: lang === 'el' ? `Αποθηκεύτηκε (AES-256-GCM): ${mod.toUpperCase()}` : `Saved encrypted config: ${mod.toUpperCase()}`,
      });
    } catch (err) {
      showToast({ type: 'error', title: err instanceof Error ? err.message : 'Save failed' });
    } finally {
      setBusy(null);
    }
  };

  const testMod = async (mod: OpsMod) => {
    setBusy(mod);
    try {
      const res = await api.testOpsIntegration(mod);
      hydrate(res.state);
      showToast({
        type: res.ok ? 'success' : 'error',
        title: `${mod.toUpperCase()}: ${res.ok ? 'OK' : 'Error'} (${res.latencyMs}ms)`,
        description: res.message,
      });
    } catch (err) {
      showToast({ type: 'error', title: err instanceof Error ? err.message : 'Test failed' });
    } finally {
      setBusy(null);
    }
  };

  if (!state) return null;

  const statusBox = (status: 'ok' | 'error' | null, msg: string | null) =>
    msg ? (
      <div
        className={`text-[11px] rounded-xl px-3 py-2 border font-medium ${
          status === 'ok'
            ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
            : 'bg-rose-50 border-rose-200 text-rose-800'
        }`}
      >
        {msg}
      </div>
    ) : null;

  return (
    <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
      {/* 1. AADE / GSIS RgWsPublic2 SOAP */}
      <div className="bg-white rounded-3xl border border-zinc-200/80 p-5 shadow-card space-y-3.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Building2 className="w-5 h-5 text-blue-600" />
            <div>
              <h3 className="text-sm font-extrabold text-zinc-900">ΑΑΔΕ / ΓΓΠΣ ΑΦΜ Lookup (RgWsPublic2 SOAP)</h3>
              <p className="text-[11px] text-zinc-500">Αυτόματη άντληση επωνυμίας, Δ.Ο.Υ. & ΚΑΔ για Τιμολόγια B2B</p>
            </div>
          </div>
          <select
            value={gsis.mode}
            onChange={(e) => setGsis((p) => ({ ...p, mode: e.target.value }))}
            className="px-2.5 py-1.5 rounded-xl border border-zinc-300 text-xs font-bold"
          >
            <option value="demo">Demo</option>
            <option value="production">Production (Live GSIS)</option>
          </select>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <input
            type="text"
            value={gsis.taxisUsername}
            onChange={(e) => setGsis((p) => ({ ...p, taxisUsername: e.target.value }))}
            placeholder="TAXISnet Special Purpose Username"
            className="px-3 py-2 rounded-xl border border-zinc-300 text-xs"
          />
          <input
            type="password"
            value={gsis.taxisPassword}
            onChange={(e) => setGsis((p) => ({ ...p, taxisPassword: e.target.value }))}
            placeholder={state.gsis.hasTaxisPassword ? `Saved (${state.gsis.taxisPasswordPreview})` : 'TAXISnet Password'}
            className="px-3 py-2 rounded-xl border border-zinc-300 text-xs"
          />
        </div>
        <input
          type="text"
          value={gsis.callerAfm}
          onChange={(e) => setGsis((p) => ({ ...p, callerAfm: e.target.value }))}
          placeholder="Caller Store ΑΦΜ (9 ψηφία)"
          className="w-full px-3 py-2 rounded-xl border border-zinc-300 text-xs font-mono-num"
        />
        {statusBox(state.gsis.lastTestStatus, state.gsis.lastTestMessage)}
        <div className="flex gap-2">
          <button
            type="button"
            disabled={busy === 'gsis'}
            onClick={() => saveMod('gsis', gsis)}
            className="flex-1 py-2 rounded-xl bg-[#141418] text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5 text-[#d49b57]" />
            <span>{lang === 'el' ? 'Αποθήκευση' : 'Save'}</span>
          </button>
          <button
            type="button"
            disabled={busy === 'gsis'}
            onClick={() => testMod('gsis')}
            className="px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <PlugZap className="w-3.5 h-3.5" />
            <span>Test SOAP</span>
          </button>
        </div>
      </div>

      {/* 2. ERGANI II (eservices.yeka.gr) */}
      <div className="bg-white rounded-3xl border border-zinc-200/80 p-5 shadow-card space-y-3.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-emerald-600" />
            <div>
              <h3 className="text-sm font-extrabold text-zinc-900">ΕΡΓΑΝΗ ΙΙ (Ψηφιακή Κάρτα & Ωράρια)</h3>
              <p className="text-[11px] text-zinc-500">REST API eservices.yeka.gr / trialeservices.yeka.gr</p>
            </div>
          </div>
          <select
            value={ergani.mode}
            onChange={(e) => setErgani((p) => ({ ...p, mode: e.target.value }))}
            className="px-2.5 py-1.5 rounded-xl border border-zinc-300 text-xs font-bold"
          >
            <option value="demo">Demo</option>
            <option value="sandbox">Sandbox (Trial)</option>
            <option value="production">Production (Live)</option>
          </select>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <input
            type="text"
            value={ergani.employerAfm}
            onChange={(e) => setErgani((p) => ({ ...p, employerAfm: e.target.value }))}
            placeholder="ΑΦΜ Εργοδότη"
            className="px-3 py-2 rounded-xl border border-zinc-300 text-xs font-mono-num"
          />
          <input
            type="text"
            value={ergani.branchNumber}
            onChange={(e) => setErgani((p) => ({ ...p, branchNumber: e.target.value }))}
            placeholder="Αρ. Παραρτήματος (π.χ. 0)"
            className="px-3 py-2 rounded-xl border border-zinc-300 text-xs font-mono-num"
          />
          <input
            type="text"
            value={ergani.username}
            onChange={(e) => setErgani((p) => ({ ...p, username: e.target.value }))}
            placeholder="ERGANI Username"
            className="px-3 py-2 rounded-xl border border-zinc-300 text-xs"
          />
          <input
            type="password"
            value={ergani.password}
            onChange={(e) => setErgani((p) => ({ ...p, password: e.target.value }))}
            placeholder={state.ergani.hasPassword ? `Saved (${state.ergani.passwordPreview})` : 'ERGANI Password'}
            className="px-3 py-2 rounded-xl border border-zinc-300 text-xs"
          />
        </div>
        {statusBox(state.ergani.lastTestStatus, state.ergani.lastTestMessage)}
        <div className="flex gap-2">
          <button
            type="button"
            disabled={busy === 'ergani'}
            onClick={() => saveMod('ergani', ergani)}
            className="flex-1 py-2 rounded-xl bg-[#141418] text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5 text-[#d49b57]" />
            <span>{lang === 'el' ? 'Αποθήκευση' : 'Save'}</span>
          </button>
          <button
            type="button"
            disabled={busy === 'ergani'}
            onClick={() => testMod('ergani')}
            className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <PlugZap className="w-3.5 h-3.5" />
            <span>Test JWT</span>
          </button>
        </div>
      </div>

      {/* 3. ESC/POS LAN Thermal Printers (:9100) & Cash Drawer */}
      <div className="bg-white rounded-3xl border border-zinc-200/80 p-5 shadow-card space-y-3.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Printer className="w-5 h-5 text-amber-600" />
            <div>
              <h3 className="text-sm font-extrabold text-zinc-900">Θερμικοί Εκτυπωτές ESC/POS (LAN :9100)</h3>
              <p className="text-[11px] text-zinc-500">Epson / Star / Bixolon 80mm + Άνοιγμα Συρταριού Ταμείου</p>
            </div>
          </div>
          <select
            value={printer.mode}
            onChange={(e) => setPrinter((p) => ({ ...p, mode: e.target.value }))}
            className="px-2.5 py-1.5 rounded-xl border border-zinc-300 text-xs font-bold"
          >
            <option value="demo">Demo (Preview)</option>
            <option value="production">Production (Live TCP :9100)</option>
          </select>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <input
            type="text"
            value={printer.receiptPrinterHost}
            onChange={(e) => setPrinter((p) => ({ ...p, receiptPrinterHost: e.target.value }))}
            placeholder="Receipt IP (192.168.1.200)"
            className="col-span-2 px-3 py-2 rounded-xl border border-zinc-300 text-xs font-mono-num"
          />
          <input
            type="number"
            value={printer.receiptPrinterPort}
            onChange={(e) => setPrinter((p) => ({ ...p, receiptPrinterPort: Number(e.target.value) }))}
            placeholder="9100"
            className="px-3 py-2 rounded-xl border border-zinc-300 text-xs font-mono-num"
          />
          <input
            type="text"
            value={printer.baristaPrinterHost}
            onChange={(e) => setPrinter((p) => ({ ...p, baristaPrinterHost: e.target.value }))}
            placeholder="Barista Chit IP (opt)"
            className="col-span-3 sm:col-span-1 px-3 py-2 rounded-xl border border-zinc-300 text-xs font-mono-num"
          />
          <input
            type="text"
            value={printer.kitchenPrinterHost}
            onChange={(e) => setPrinter((p) => ({ ...p, kitchenPrinterHost: e.target.value }))}
            placeholder="Kitchen Chit IP (opt)"
            className="col-span-3 sm:col-span-2 px-3 py-2 rounded-xl border border-zinc-300 text-xs font-mono-num"
          />
        </div>
        <label className="inline-flex items-center gap-2 text-xs font-semibold text-zinc-700 cursor-pointer">
          <input
            type="checkbox"
            checked={printer.openDrawerOnCash}
            onChange={(e) => setPrinter((p) => ({ ...p, openDrawerOnCash: e.target.checked }))}
          />
          <span>Αυτόματο άνοιγμα συρταριού (ESC/POS kick) στα μετρητά</span>
        </label>
        {statusBox(state.printer.lastTestStatus, state.printer.lastTestMessage)}
        <div className="flex gap-2">
          <button
            type="button"
            disabled={busy === 'printer'}
            onClick={() => saveMod('printer', printer)}
            className="flex-1 py-2 rounded-xl bg-[#141418] text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5 text-[#d49b57]" />
            <span>{lang === 'el' ? 'Αποθήκευση' : 'Save'}</span>
          </button>
          <button
            type="button"
            disabled={busy === 'printer'}
            onClick={() => testMod('printer')}
            className="px-4 py-2 rounded-xl bg-amber-600 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Test Print</span>
          </button>
        </div>
      </div>

      {/* 4. Invoice Photo OCR (Gemini Vision) */}
      <div className="bg-white rounded-3xl border border-zinc-200/80 p-5 shadow-card space-y-3.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <ScanText className="w-5 h-5 text-violet-600" />
            <div>
              <h3 className="text-sm font-extrabold text-zinc-900">Invoice Photo OCR (Gemini Vision API)</h3>
              <p className="text-[11px] text-zinc-500">Φωτογραφίστε τιμολόγιο προμηθευτή → αυτόματη ενημέρωση αποθήκης</p>
            </div>
          </div>
          <select
            value={ocr.mode}
            onChange={(e) => setOcr((p) => ({ ...p, mode: e.target.value }))}
            className="px-2.5 py-1.5 rounded-xl border border-zinc-300 text-xs font-bold"
          >
            <option value="demo">Demo (Text Only)</option>
            <option value="production">Production (Live Vision)</option>
          </select>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <select
            value={ocr.provider}
            onChange={(e) => setOcr((p) => ({ ...p, provider: e.target.value }))}
            className="px-3 py-2 rounded-xl border border-zinc-300 text-xs font-semibold"
          >
            <option value="gemini_vision">Google Gemini 2.5 Flash Vision</option>
            <option value="custom_ocr_webhook">Custom OCR Webhook</option>
          </select>
          <input
            type="password"
            value={ocr.apiKey}
            onChange={(e) => setOcr((p) => ({ ...p, apiKey: e.target.value }))}
            placeholder={state.ocr.hasApiKey ? `Saved (${state.ocr.apiKeyPreview})` : 'Gemini / OCR API Key'}
            className="px-3 py-2 rounded-xl border border-zinc-300 text-xs font-mono-num"
          />
        </div>
        {statusBox(state.ocr.lastTestStatus, state.ocr.lastTestMessage)}
        <div className="flex gap-2">
          <button
            type="button"
            disabled={busy === 'ocr'}
            onClick={() => saveMod('ocr', ocr)}
            className="flex-1 py-2 rounded-xl bg-[#141418] text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5 text-[#d49b57]" />
            <span>{lang === 'el' ? 'Αποθήκευση' : 'Save'}</span>
          </button>
          <button
            type="button"
            disabled={busy === 'ocr'}
            onClick={() => testMod('ocr')}
            className="px-4 py-2 rounded-xl bg-violet-600 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <PlugZap className="w-3.5 h-3.5" />
            <span>Test OCR</span>
          </button>
        </div>
      </div>

      {/* 5. Live Weather Coordinates (Open-Meteo) */}
      <div className="bg-white rounded-3xl border border-zinc-200/80 p-5 shadow-card space-y-3.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <CloudSun className="w-5 h-5 text-sky-500" />
            <div>
              <h3 className="text-sm font-extrabold text-zinc-900">Ζωντανός Καιρός (Open-Meteo API)</h3>
              <p className="text-[11px] text-zinc-500">Πραγματική πρόγνωση αύριο για την πρόβλεψη ζήτησης (χωρίς κλειδί)</p>
            </div>
          </div>
          <span className="text-[10px] font-black uppercase px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800">LIVE</span>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <input
            type="text"
            value={weather.cityName}
            onChange={(e) => setWeather((p) => ({ ...p, cityName: e.target.value }))}
            placeholder="Πόλη (π.χ. Αθήνα)"
            className="px-3 py-2 rounded-xl border border-zinc-300 text-xs"
          />
          <input
            type="number"
            step="0.0001"
            value={weather.latitude}
            onChange={(e) => setWeather((p) => ({ ...p, latitude: Number(e.target.value) }))}
            placeholder="Lat"
            className="px-3 py-2 rounded-xl border border-zinc-300 text-xs font-mono-num"
          />
          <input
            type="number"
            step="0.0001"
            value={weather.longitude}
            onChange={(e) => setWeather((p) => ({ ...p, longitude: Number(e.target.value) }))}
            placeholder="Lon"
            className="px-3 py-2 rounded-xl border border-zinc-300 text-xs font-mono-num"
          />
        </div>
        {statusBox(state.weather.lastTestStatus, state.weather.lastTestMessage)}
        <div className="flex gap-2">
          <button
            type="button"
            disabled={busy === 'weather'}
            onClick={() => saveMod('weather', weather)}
            className="flex-1 py-2 rounded-xl bg-[#141418] text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5 text-[#d49b57]" />
            <span>{lang === 'el' ? 'Αποθήκευση' : 'Save'}</span>
          </button>
          <button
            type="button"
            disabled={busy === 'weather'}
            onClick={() => testMod('weather')}
            className="px-4 py-2 rounded-xl bg-sky-600 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <CloudSun className="w-3.5 h-3.5" />
            <span>Fetch Live</span>
          </button>
        </div>
      </div>

      {/* 6. External Notifications (SMS / Viber / Email / Webhook) */}
      <div className="bg-white rounded-3xl border border-zinc-200/80 p-5 shadow-card space-y-3.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Bell className="w-5 h-5 text-rose-500" />
            <div>
              <h3 className="text-sm font-extrabold text-zinc-900">Ειδοποιήσεις (SMS / Viber / Email / Webhook)</h3>
              <p className="text-[11px] text-zinc-500">Αποστολή Owner Digest, Κρατήσεων & Παραγγελιών Προμηθευτών</p>
            </div>
          </div>
          <select
            value={notif.mode}
            onChange={(e) => setNotif((p) => ({ ...p, mode: e.target.value }))}
            className="px-2.5 py-1.5 rounded-xl border border-zinc-300 text-xs font-bold"
          >
            <option value="demo">Demo</option>
            <option value="production">Production (Live)</option>
          </select>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <select
            value={notif.provider}
            onChange={(e) => setNotif((p) => ({ ...p, provider: e.target.value }))}
            className="px-3 py-2 rounded-xl border border-zinc-300 text-xs font-semibold"
          >
            <option value="webhook">Webhook (n8n / Make / Slack / Telegram)</option>
            <option value="twilio_sms">Twilio SMS</option>
            <option value="viber_business">Viber Business Greece</option>
            <option value="sendgrid_email">SendGrid Email</option>
          </select>
          <input
            type="text"
            value={notif.ownerNotifyTarget}
            onChange={(e) => setNotif((p) => ({ ...p, ownerNotifyTarget: e.target.value }))}
            placeholder="Owner Phone / Email"
            className="px-3 py-2 rounded-xl border border-zinc-300 text-xs"
          />
          <input
            type="url"
            value={notif.apiUrl}
            onChange={(e) => setNotif((p) => ({ ...p, apiUrl: e.target.value }))}
            placeholder="Provider / Webhook URL"
            className="px-3 py-2 rounded-xl border border-zinc-300 text-xs font-mono-num"
          />
          <input
            type="password"
            value={notif.apiKey}
            onChange={(e) => setNotif((p) => ({ ...p, apiKey: e.target.value }))}
            placeholder={state.notifications.hasApiKey ? `Saved (${state.notifications.apiKeyPreview})` : 'API Key / Bearer Token'}
            className="px-3 py-2 rounded-xl border border-zinc-300 text-xs font-mono-num"
          />
        </div>
        {statusBox(state.notifications.lastTestStatus, state.notifications.lastTestMessage)}
        <div className="flex gap-2">
          <button
            type="button"
            disabled={busy === 'notifications'}
            onClick={() => saveMod('notifications', notif)}
            className="flex-1 py-2 rounded-xl bg-[#141418] text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5 text-[#d49b57]" />
            <span>{lang === 'el' ? 'Αποθήκευση' : 'Save'}</span>
          </button>
          <button
            type="button"
            disabled={busy === 'notifications'}
            onClick={() => testMod('notifications')}
            className="px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <PlugZap className="w-3.5 h-3.5" />
            <span>Send Test</span>
          </button>
        </div>
      </div>
    </div>
  );
}
