import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  CreditCard,
  FileCode2,
  KeyRound,
  Loader2,
  QrCode,
  RefreshCw,
  Save,
  ShieldCheck,
  Smartphone,
  XCircle,
} from 'lucide-react';
import type {
  EftPosProviderType,
  IntegrationMode,
  IrisProviderType,
  MyDataProviderType,
  WalletProviderType,
} from '@roastline/shared';
import { useStore } from '../../context/StoreContext';
import { api } from '../../api/client';
import { OperationalIntegrationsPanel } from './OperationalIntegrationsPanel';

const MODE_OPTIONS: { id: IntegrationMode; labelEl: string; labelEn: string; cls: string }[] = [
  { id: 'demo', labelEl: 'Demo (Προσομοίωση)', labelEn: 'Demo (Simulated)', cls: 'bg-stone-200 text-stone-800' },
  { id: 'sandbox', labelEl: 'Sandbox (Δοκιμαστικό API)', labelEn: 'Sandbox (Test API)', cls: 'bg-amber-100 text-amber-900' },
  { id: 'production', labelEl: 'Production (Ζωντανό)', labelEn: 'Production (Live)', cls: 'bg-emerald-100 text-emerald-900' },
];

const EFTPOS_PROVIDERS: { id: EftPosProviderType; label: string }[] = [
  { id: 'viva_cloud_terminal', label: 'Viva.com Cloud Terminal / Tap on Phone (Ελλάδα)' },
  { id: 'cardlink_worldline', label: 'Cardlink / Worldline Greece EFT-POS' },
  { id: 'nexi_greece', label: 'Nexi Greece (Alpha Bank POS)' },
  { id: 'epay_euronet', label: 'epay / Euronet (Τράπεζα Πειραιώς POS)' },
  { id: 'eurobank_worldline', label: 'Eurobank / Worldline Merchant POS' },
  { id: 'nbg_pay', label: 'NBG Pay (Εθνική Τράπεζα POS)' },
];

const IRIS_PROVIDERS: { id: IrisProviderType; label: string }[] = [
  { id: 'viva_iris', label: 'Viva.com IRIS (Unified POS & Dynamic QR)' },
  { id: 'dias_direct', label: 'DIAS Interbanking Systems (Direct IRIS Merchant API)' },
  { id: 'eurobank_iris', label: 'Eurobank Merchant IRIS API' },
  { id: 'alpha_iris', label: 'Alpha Bank / Nexi IRIS API' },
  { id: 'piraeus_iris', label: 'Τράπεζα Πειραιώς / epay IRIS API' },
  { id: 'nbg_iris', label: 'Εθνική Τράπεζα (NBG) IRIS API' },
  { id: 'static_qr_manual', label: 'Στατικό Επαγγελματικό IRIS QR (Χειροκίνητη Επιβεβαίωση)' },
];

const WALLET_PROVIDERS: { id: WalletProviderType; label: string }[] = [
  { id: 'viva_nfc', label: 'Viva.com EFT-POS NFC / Smart Checkout' },
  { id: 'pos_nfc_passthrough', label: 'Ανέπαφα μέσω Τερματικού Τράπεζας (Cardlink / Nexi / epay / NBG)' },
  { id: 'stripe_terminal', label: 'Stripe Terminal (Apple Pay & Google Pay)' },
  { id: 'apple_pay_direct', label: 'Apple Pay Merchant Direct' },
  { id: 'google_pay_direct', label: 'Google Pay Business Console Direct' },
];

const MYDATA_PROVIDERS: { id: MyDataProviderType; label: string }[] = [
  { id: 'aade_mydata_direct', label: 'Απευθείας ΑΑΔΕ myDATA REST API (XML v1.0.8)' },
  { id: 'ypahes_epsilon', label: 'Epsilon Net / Epsilon Smart (Πάροχος ΥΠΑΗΕΣ)' },
  { id: 'ypahes_softone', label: 'SoftOne EINVOICING / IMPACT (Πάροχος ΥΠΑΗΕΣ)' },
  { id: 'ypahes_prosvasis', label: 'Prosvasis GO / Entersoft (Πάροχος ΥΠΑΗΕΣ)' },
  { id: 'ypahes_simply', label: 'Simply / Oxygen Pelatologio (Πάροχος ΥΠΑΗΕΣ)' },
  { id: 'ypahes_generic', label: 'Άλλος Πιστοποιημένος Πάροχος ΥΠΑΗΕΣ (Custom REST API)' },
  { id: 'fhm_local_bridge', label: 'Τοπική Ταμειακή / ΦΗΜ (Α.1098 Local Bridge)' },
];

type ModuleTab = 'viva' | 'iris' | 'wallets' | 'mydata';

export function IntegrationsSetupView() {
  const { lang, integrations, setIntegrations, showToast } = useStore();
  const [activeTab, setActiveTab] = useState<ModuleTab>('viva');
  const [section, setSection] = useState<'payments' | 'ops'>('payments');
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);

  // Local editable state for each module
  const [vivaForm, setVivaForm] = useState({
    enabled: true,
    mode: 'demo' as IntegrationMode,
    provider: 'viva_cloud_terminal' as EftPosProviderType,
    merchantId: '',
    clientId: '',
    clientSecret: '',
    terminalId: '',
    cashRegisterId: '',
    sourceCode: 'Default',
    apiBaseUrl: '',
    aadeInterconnectionEnabled: true,
  });

  const [irisForm, setIrisForm] = useState({
    enabled: true,
    mode: 'demo' as IntegrationMode,
    provider: 'viva_iris' as IrisProviderType,
    merchantId: '',
    merchantAfm: '',
    iban: '',
    apiBaseUrl: '',
    apiKey: '',
  });

  const [walletForm, setWalletForm] = useState({
    enabled: true,
    mode: 'demo' as IntegrationMode,
    provider: 'viva_nfc' as WalletProviderType,
    applePayEnabled: true,
    googlePayEnabled: true,
    appleMerchantId: '',
    googleMerchantId: '',
    gatewayApiUrl: '',
    gatewayApiKey: '',
  });

  const [mydataForm, setMydataForm] = useState({
    enabled: true,
    mode: 'demo' as IntegrationMode,
    provider: 'aade_mydata_direct' as MyDataProviderType,
    aadeUserId: '',
    subscriptionKey: '',
    ypahesApiUrl: '',
    ypahesApiKey: '',
    branchCode: '0',
    receiptSeries: 'Α',
    invoiceSeries: 'Τ',
    autoTransmitOnPay: true,
  });

  useEffect(() => {
    if (!integrations) return;
    setVivaForm((prev) => ({
      ...prev,
      enabled: integrations.viva.enabled,
      mode: integrations.viva.mode,
      provider: integrations.viva.provider,
      merchantId: integrations.viva.merchantId,
      clientId: integrations.viva.clientId,
      terminalId: integrations.viva.terminalId,
      cashRegisterId: integrations.viva.cashRegisterId,
      sourceCode: integrations.viva.sourceCode,
      apiBaseUrl: integrations.viva.apiBaseUrl,
      aadeInterconnectionEnabled: integrations.viva.aadeInterconnectionEnabled,
      clientSecret: '',
    }));
    setIrisForm((prev) => ({
      ...prev,
      enabled: integrations.iris.enabled,
      mode: integrations.iris.mode,
      provider: integrations.iris.provider,
      merchantId: integrations.iris.merchantId,
      merchantAfm: integrations.iris.merchantAfm,
      iban: integrations.iris.iban,
      apiBaseUrl: integrations.iris.apiBaseUrl,
      apiKey: '',
    }));
    setWalletForm((prev) => ({
      ...prev,
      enabled: integrations.wallets.enabled,
      mode: integrations.wallets.mode,
      provider: integrations.wallets.provider,
      applePayEnabled: integrations.wallets.applePayEnabled,
      googlePayEnabled: integrations.wallets.googlePayEnabled,
      appleMerchantId: integrations.wallets.appleMerchantId,
      googleMerchantId: integrations.wallets.googleMerchantId,
      gatewayApiUrl: integrations.wallets.gatewayApiUrl,
      gatewayApiKey: '',
    }));
    setMydataForm((prev) => ({
      ...prev,
      enabled: integrations.mydata.enabled,
      mode: integrations.mydata.mode,
      provider: integrations.mydata.provider,
      aadeUserId: integrations.mydata.aadeUserId,
      ypahesApiUrl: integrations.mydata.ypahesApiUrl,
      branchCode: String(integrations.mydata.branchCode),
      receiptSeries: integrations.mydata.receiptSeries,
      invoiceSeries: integrations.mydata.invoiceSeries,
      autoTransmitOnPay: integrations.mydata.autoTransmitOnPay,
      subscriptionKey: '',
      ypahesApiKey: '',
    }));
  }, [integrations]);

  if (!integrations) {
    return <div className="p-8 text-xs text-stone-500">Loading payment & fiscal integrations...</div>;
  }

  const origin = window.location.origin;

  const copyText = (val: string) => {
    navigator.clipboard.writeText(val).catch(() => {});
    showToast({ type: 'info', title: lang === 'el' ? 'Αντιγράφηκε στο πρόχειρο!' : 'Copied to clipboard!' });
  };

  const handleSave = async (moduleId: ModuleTab) => {
    setSaving(true);
    try {
      const payload =
        moduleId === 'viva'
          ? vivaForm
          : moduleId === 'iris'
          ? irisForm
          : moduleId === 'wallets'
          ? walletForm
          : { ...mydataForm, branchCode: parseInt(mydataForm.branchCode, 10) || 0 };

      await api.updateIntegration(moduleId, payload);
      const refreshed = await api.getIntegrations();
      setIntegrations(refreshed);
      showToast({
        type: 'success',
        title: lang === 'el' ? 'Οι ρυθμίσεις διασύνδεσης αποθηκεύτηκαν κρυπτογραφημένα!' : 'Integration settings saved securely!',
      });
    } catch (err) {
      showToast({ type: 'error', title: err instanceof Error ? err.message : 'Save failed' });
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async (moduleId: ModuleTab) => {
    setTesting(true);
    try {
      await handleSave(moduleId);
      const { result, integrations: updated } = await api.testIntegration(moduleId);
      setIntegrations(updated);
      showToast({
        type: result.ok ? 'success' : 'error',
        title: result.ok
          ? lang === 'el' ? 'Επιτυχής Έλεγχος Σύνδεσης!' : 'Connection Verified!'
          : lang === 'el' ? 'Αποτυχία Ελέγχου Σύνδεσης' : 'Connection Failed',
        description: result.message,
      });
    } catch (err) {
      showToast({ type: 'error', title: err instanceof Error ? err.message : 'Test failed' });
    } finally {
      setTesting(false);
    }
  };

  const modeBadge = (mode: IntegrationMode) => {
    const m = MODE_OPTIONS.find((x) => x.id === mode);
    return (
      <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${m?.cls ?? ''}`}>
        {mode}
      </span>
    );
  };

  const moduleCards: {
    id: ModuleTab;
    title: string;
    subtitle: string;
    icon: React.ComponentType<{ className?: string }>;
    mode: IntegrationMode;
    enabled: boolean;
    mandatory?: boolean;
    testStatus: 'ok' | 'error' | null;
  }[] = [
    {
      id: 'viva',
      title: lang === 'el' ? 'EFT-POS & Κάρτες' : 'EFT-POS & Cards',
      subtitle: 'Viva • Cardlink • Nexi • epay • NBG',
      icon: CreditCard,
      mode: integrations.viva.mode,
      enabled: integrations.viva.enabled,
      testStatus: integrations.viva.lastTestStatus,
    },
    {
      id: 'iris',
      title: 'IRIS Payments GR',
      subtitle: 'Viva IRIS • DIAS • Eurobank • Alpha • Piraeus • NBG',
      icon: QrCode,
      mode: integrations.iris.mode,
      enabled: integrations.iris.enabled,
      testStatus: integrations.iris.lastTestStatus,
    },
    {
      id: 'wallets',
      title: 'Apple Pay & Google Pay',
      subtitle: 'NFC • Viva • Stripe • Direct Wallets',
      icon: Smartphone,
      mode: integrations.wallets.mode,
      enabled: integrations.wallets.enabled,
      testStatus: integrations.wallets.lastTestStatus,
    },
    {
      id: 'mydata',
      title: 'ΑΑΔΕ myDATA & ΥΠΑΗΕΣ',
      subtitle: 'ΑΑΔΕ XML • Epsilon • SoftOne • Prosvasis • ΦΗΜ',
      icon: FileCode2,
      mode: integrations.mydata.mode,
      enabled: integrations.mydata.enabled,
      mandatory: true,
      testStatus: integrations.mydata.lastTestStatus,
    },
  ];

  const currentStatus =
    activeTab === 'viva'
      ? integrations.viva
      : activeTab === 'iris'
      ? integrations.iris
      : activeTab === 'wallets'
      ? integrations.wallets
      : integrations.mydata;

  return (
    <div className="space-y-6">
      {/* Security & Architecture Notice */}
      <div className="bg-[#161210] text-stone-100 rounded-2xl p-4 md:p-5 flex flex-wrap items-center justify-between gap-4 shadow-card">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-500/30 text-emerald-400 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm font-black text-white">
              {lang === 'el'
                ? 'Κέντρο Παραμετροποίησης Πληρωμών & Φορολογικής Διασύνδεσης (Ελλάδα)'
                : 'Greek Payments & Fiscal Integration Setup Center'}
            </h2>
            <p className="text-xs text-stone-400 mt-0.5 leading-relaxed">
              {lang === 'el'
                ? 'Επιλέξτε πάροχο για κάθε μέθοδο (Viva.com, DIAS, Τράπεζες, Apple/Google Pay, ΑΑΔΕ myDATA / ΥΠΑΗΕΣ) και μεταβείτε από Demo σε Sandbox ή Production. Όλα τα μυστικά κλειδιά κρυπτογραφούνται με AES-256-GCM στον server.'
                : 'Choose your provider for each module (Viva.com, DIAS, Greek Banks, Apple/Google Pay, AADE myDATA / YPAHES) and switch between Demo, Sandbox, and Production. All secrets are AES-256-GCM encrypted on the server.'}
            </p>
          </div>
        </div>
      </div>

      {/* Top Section Switcher: Payments/myDATA vs Operational/Compliance APIs */}
      <div className="flex flex-wrap gap-2 bg-white p-2 rounded-2xl border border-zinc-200/80 shadow-card">
        <button
          type="button"
          onClick={() => setSection('payments')}
          className={`px-4 py-2 rounded-xl text-xs font-extrabold cursor-pointer ${
            section === 'payments' ? 'bg-[#141418] text-white' : 'text-zinc-600 hover:bg-zinc-100'
          }`}
        >
          {lang === 'el' ? 'Πληρωμές (Viva / IRIS / Wallets) & ΑΑΔΕ myDATA' : 'Payments (Viva / IRIS / Wallets) & myDATA'}
        </button>
        <button
          type="button"
          onClick={() => setSection('ops')}
          className={`px-4 py-2 rounded-xl text-xs font-extrabold cursor-pointer ${
            section === 'ops' ? 'bg-[#141418] text-white' : 'text-zinc-600 hover:bg-zinc-100'
          }`}
        >
          {lang === 'el'
            ? 'ΓΓΠΣ ΑΦΜ • ΕΡΓΑΝΗ ΙΙ • Εκτυπωτές LAN • Vision OCR • Καιρός • Ειδοποιήσεις'
            : 'GSIS AFM • ERGANI II • LAN Printers • Vision OCR • Weather • Alerts'}
        </button>
      </div>

      {section === 'ops' ? (
        <OperationalIntegrationsPanel />
      ) : (
      <>
      {/* 4 Module Selector Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
        {moduleCards.map((m) => {
          const Icon = m.icon;
          const active = activeTab === m.id;
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => setActiveTab(m.id)}
              className={`text-left p-4 rounded-2xl border-2 transition-all cursor-pointer flex flex-col justify-between gap-3 ${
                active
                  ? 'bg-white border-amber-500 shadow-card ring-2 ring-amber-500/20'
                  : 'bg-white/80 border-stone-200 hover:border-stone-300'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="w-9 h-9 rounded-xl bg-stone-900 text-amber-400 flex items-center justify-center shrink-0">
                  <Icon className="w-4 h-4" />
                </div>
                <div className="flex items-center gap-1.5 flex-wrap justify-end">
                  {m.mandatory && (
                    <span className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase bg-rose-100 text-rose-700">
                      {lang === 'el' ? 'Υποχρεωτικό' : 'Mandatory'}
                    </span>
                  )}
                  {modeBadge(m.mode)}
                </div>
              </div>
              <div>
                <div className="font-extrabold text-sm text-stone-950">{m.title}</div>
                <div className="text-[11px] text-stone-500 mt-0.5 line-clamp-1">{m.subtitle}</div>
              </div>
              <div className="flex items-center justify-between text-[10px] font-bold pt-2 border-t border-stone-100">
                <span className={m.enabled ? 'text-emerald-700' : 'text-stone-400'}>
                  {m.enabled ? (lang === 'el' ? '● Ενεργό' : '● Enabled') : lang === 'el' ? '○ Ανενεργό' : '○ Disabled'}
                </span>
                {m.testStatus === 'ok' && <span className="text-emerald-600">✓ OK</span>}
                {m.testStatus === 'error' && <span className="text-rose-600">✕ Error</span>}
              </div>
            </button>
          );
        })}
      </div>

      {/* Active Module Configuration Form */}
      <div className="bg-white rounded-3xl border border-stone-200/90 shadow-card overflow-hidden">
        {/* Form Body */}
        <div className="p-6 space-y-5 text-xs">
          {/* Last Test Status Banner */}
          {currentStatus.lastTestMessage && (
            <div
              className={`p-3.5 rounded-2xl border flex items-start gap-2.5 ${
                currentStatus.lastTestStatus === 'ok'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-rose-50 border-rose-200 text-rose-900'
              }`}
            >
              {currentStatus.lastTestStatus === 'ok' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              ) : (
                <XCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              )}
              <div>
                <div className="font-bold">{currentStatus.lastTestMessage}</div>
                {currentStatus.lastTestedAt && (
                  <div className="text-[10px] opacity-70 mt-0.5 font-mono-num">
                    {new Date(currentStatus.lastTestedAt).toLocaleString('el-GR')}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* MODULE 1: EFT-POS / VIVA / GREEK BANKS */}
          {activeTab === 'viva' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="md:col-span-2 flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-stone-100">
                <label className="inline-flex items-center gap-2 font-extrabold text-sm text-stone-900 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={vivaForm.enabled}
                    onChange={(e) => setVivaForm({ ...vivaForm, enabled: e.target.checked })}
                    className="accent-amber-500 w-4 h-4"
                  />
                  <span>{lang === 'el' ? 'Ενεργοποίηση Πληρωμών Κάρτας / EFT-POS' : 'Enable Card / EFT-POS Terminal'}</span>
                </label>

                <div className="flex items-center gap-1.5">
                  {MODE_OPTIONS.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setVivaForm({ ...vivaForm, mode: m.id })}
                      className={`px-3 py-1.5 rounded-xl font-extrabold border transition cursor-pointer ${
                        vivaForm.mode === m.id
                          ? 'border-stone-900 bg-stone-900 text-white'
                          : 'border-stone-200 bg-stone-50 text-stone-600 hover:bg-stone-100'
                      }`}
                    >
                      {lang === 'el' ? m.labelEl : m.labelEn}
                    </button>
                  ))}
                </div>
              </div>

              <div className="md:col-span-2">
                <label className="block font-bold text-stone-600 mb-1">{lang === 'el' ? 'Πάροχος EFT-POS (Ελλάδα)' : 'Greek EFT-POS Provider'}</label>
                <select
                  value={vivaForm.provider}
                  onChange={(e) => setVivaForm({ ...vivaForm, provider: e.target.value as EftPosProviderType })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 font-semibold"
                >
                  {EFTPOS_PROVIDERS.map((p) => (
                    <option key={p.id} value={p.id}>{p.label}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-stone-600 mb-1">Merchant ID</label>
                <input value={vivaForm.merchantId} onChange={(e) => setVivaForm({ ...vivaForm, merchantId: e.target.value })} placeholder="e.g. f2c8a9..." className="w-full px-3 py-2 rounded-xl border border-stone-300 font-mono-num" />
              </div>
              <div>
                <label className="block font-bold text-stone-600 mb-1">Terminal ID (TID)</label>
                <input value={vivaForm.terminalId} onChange={(e) => setVivaForm({ ...vivaForm, terminalId: e.target.value })} placeholder="e.g. 16001234" className="w-full px-3 py-2 rounded-xl border border-stone-300 font-mono-num" />
              </div>
              <div>
                <label className="block font-bold text-stone-600 mb-1">OAuth2 Client ID / Username</label>
                <input value={vivaForm.clientId} onChange={(e) => setVivaForm({ ...vivaForm, clientId: e.target.value })} placeholder="Viva / Bank API Client ID" className="w-full px-3 py-2 rounded-xl border border-stone-300 font-mono-num" />
              </div>
              <div>
                <label className="block font-bold text-stone-600 mb-1 flex items-center justify-between">
                  <span>OAuth2 Client Secret / API Key</span>
                  {integrations.viva.hasClientSecret && (
                    <span className="text-[10px] text-emerald-700 font-mono-num flex items-center gap-1">
                      <KeyRound className="w-3 h-3" /> {integrations.viva.clientSecretPreview}
                    </span>
                  )}
                </label>
                <input
                  type="password"
                  value={vivaForm.clientSecret}
                  onChange={(e) => setVivaForm({ ...vivaForm, clientSecret: e.target.value })}
                  placeholder={integrations.viva.hasClientSecret ? 'Κενό για διατήρηση υφιστάμενου' : 'Επικολλήστε το μυστικό κλειδί...'}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 font-mono-num"
                />
              </div>
              <div>
                <label className="block font-bold text-stone-600 mb-1">Cash Register ID (ECR / Α.1098)</label>
                <input value={vivaForm.cashRegisterId} onChange={(e) => setVivaForm({ ...vivaForm, cashRegisterId: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-stone-300 font-mono-num" />
              </div>
              <div>
                <label className="block font-bold text-stone-600 mb-1">
                  {vivaForm.provider === 'viva_cloud_terminal' ? 'Viva Source Code' : 'Local / Cloud ECR Bridge API URL'}
                </label>
                {vivaForm.provider === 'viva_cloud_terminal' ? (
                  <input value={vivaForm.sourceCode} onChange={(e) => setVivaForm({ ...vivaForm, sourceCode: e.target.value })} placeholder="Default / 1234" className="w-full px-3 py-2 rounded-xl border border-stone-300 font-mono-num" />
                ) : (
                  <input value={vivaForm.apiBaseUrl} onChange={(e) => setVivaForm({ ...vivaForm, apiBaseUrl: e.target.value })} placeholder="https://ecr-bridge.local:8443/api" className="w-full px-3 py-2 rounded-xl border border-stone-300 font-mono-num" />
                )}
              </div>

              <div className="md:col-span-2 flex flex-wrap items-center justify-between gap-3 bg-stone-50 rounded-2xl p-3.5 border border-stone-200">
                <label className="inline-flex items-center gap-2 font-bold text-stone-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={vivaForm.aadeInterconnectionEnabled}
                    onChange={(e) => setVivaForm({ ...vivaForm, aadeInterconnectionEnabled: e.target.checked })}
                    className="accent-amber-500 w-4 h-4"
                  />
                  <span>{lang === 'el' ? 'Διασύνδεση ΑΑΔΕ Α.1098 (Αποστολή υπογραφής ΥΠΑΗΕΣ στο EFT-POS)' : 'AADE A.1098 Interconnection (Attach fiscal signature to EFT-POS)'}</span>
                </label>
                <button
                  type="button"
                  onClick={() => copyText(`${origin}/api/webhooks/viva`)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-stone-200 hover:bg-stone-100 font-mono-num text-[11px] font-bold cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5 text-amber-600" />
                  <span>Webhook: /api/webhooks/viva</span>
                </button>
              </div>
            </div>
          )}

          {/* MODULE 2: IRIS PAYMENTS (DIAS / VIVA / GREEK BANKS) */}
          {activeTab === 'iris' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="md:col-span-2 flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-stone-100">
                <label className="inline-flex items-center gap-2 font-extrabold text-sm text-stone-900 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={irisForm.enabled}
                    onChange={(e) => setIrisForm({ ...irisForm, enabled: e.target.checked })}
                    className="accent-amber-500 w-4 h-4"
                  />
                  <span>{lang === 'el' ? 'Ενεργοποίηση Άμεσων Πληρωμών IRIS (Ελλάδα)' : 'Enable Greek IRIS Instant Payments'}</span>
                </label>

                <div className="flex items-center gap-1.5">
                  {MODE_OPTIONS.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setIrisForm({ ...irisForm, mode: m.id })}
                      className={`px-3 py-1.5 rounded-xl font-extrabold border transition cursor-pointer ${
                        irisForm.mode === m.id
                          ? 'border-stone-900 bg-stone-900 text-white'
                          : 'border-stone-200 bg-stone-50 text-stone-600'
                      }`}
                    >
                      {lang === 'el' ? m.labelEl : m.labelEn}
                    </button>
                  ))}
                </div>
              </div>

              <div className="md:col-span-2">
                <label className="block font-bold text-stone-600 mb-1">{lang === 'el' ? 'Πάροχος / Τράπεζα IRIS' : 'IRIS Bank / DIAS Provider'}</label>
                <select
                  value={irisForm.provider}
                  onChange={(e) => setIrisForm({ ...irisForm, provider: e.target.value as IrisProviderType })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 font-semibold"
                >
                  {IRIS_PROVIDERS.map((p) => (
                    <option key={p.id} value={p.id}>{p.label}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-stone-600 mb-1">IRIS Merchant ID</label>
                <input value={irisForm.merchantId} onChange={(e) => setIrisForm({ ...irisForm, merchantId: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-stone-300 font-mono-num" />
              </div>
              <div>
                <label className="block font-bold text-stone-600 mb-1">{lang === 'el' ? 'Α.Φ.Μ. Επιχείρησης (IRIS)' : 'Business Greek AFM'}</label>
                <input value={irisForm.merchantAfm} onChange={(e) => setIrisForm({ ...irisForm, merchantAfm: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-stone-300 font-mono-num" />
              </div>
              <div>
                <label className="block font-bold text-stone-600 mb-1">IBAN {lang === 'el' ? 'Εκκαθάρισης (προαιρετικό)' : '(optional)'}</label>
                <input value={irisForm.iban} onChange={(e) => setIrisForm({ ...irisForm, iban: e.target.value })} placeholder="GR16 0110 ..." className="w-full px-3 py-2 rounded-xl border border-stone-300 font-mono-num" />
              </div>
              <div>
                <label className="block font-bold text-stone-600 mb-1">DIAS / Bank API Base URL</label>
                <input value={irisForm.apiBaseUrl} onChange={(e) => setIrisForm({ ...irisForm, apiBaseUrl: e.target.value })} placeholder="https://api.dias.com.gr/iris/v1" className="w-full px-3 py-2 rounded-xl border border-stone-300 font-mono-num" />
              </div>
              <div className="md:col-span-2">
                <label className="block font-bold text-stone-600 mb-1 flex items-center justify-between">
                  <span>DIAS / Bank IRIS API Key</span>
                  {integrations.iris.hasApiKey && (
                    <span className="text-[10px] text-emerald-700 font-mono-num flex items-center gap-1">
                      <KeyRound className="w-3 h-3" /> {integrations.iris.apiKeyPreview}
                    </span>
                  )}
                </label>
                <input
                  type="password"
                  value={irisForm.apiKey}
                  onChange={(e) => setIrisForm({ ...irisForm, apiKey: e.target.value })}
                  placeholder={integrations.iris.hasApiKey ? 'Κενό για διατήρηση υφιστάμενου' : 'Bank / DIAS Bearer API Key (προαιρετικό αν χρησιμοποιείτε Viva IRIS)'}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 font-mono-num"
                />
              </div>

              <div className="md:col-span-2 bg-indigo-50 rounded-2xl p-3.5 border border-indigo-200 flex flex-wrap items-center justify-between gap-2 text-indigo-950">
                <span>
                  {lang === 'el'
                    ? 'Τα QR Codes του IRIS παράγονται πλέον με πραγματικό πρότυπο ISO QR (scannable) από τον server.'
                    : 'IRIS QR Codes are generated server-side as genuine scannable ISO QR codes.'}
                </span>
                <button
                  type="button"
                  onClick={() => copyText(`${origin}/api/webhooks/iris`)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-indigo-200 hover:bg-indigo-100 font-mono-num text-[11px] font-bold cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>Webhook: /api/webhooks/iris</span>
                </button>
              </div>
            </div>
          )}

          {/* MODULE 3: APPLE PAY & GOOGLE PAY */}
          {activeTab === 'wallets' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="md:col-span-2 flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-stone-100">
                <label className="inline-flex items-center gap-2 font-extrabold text-sm text-stone-900 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={walletForm.enabled}
                    onChange={(e) => setWalletForm({ ...walletForm, enabled: e.target.checked })}
                    className="accent-amber-500 w-4 h-4"
                  />
                  <span>{lang === 'el' ? 'Ενεργοποίηση Apple Pay & Google Pay' : 'Enable Apple Pay & Google Pay'}</span>
                </label>

                <div className="flex items-center gap-1.5">
                  {MODE_OPTIONS.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setWalletForm({ ...walletForm, mode: m.id })}
                      className={`px-3 py-1.5 rounded-xl font-extrabold border transition cursor-pointer ${
                        walletForm.mode === m.id
                          ? 'border-stone-900 bg-stone-900 text-white'
                          : 'border-stone-200 bg-stone-50 text-stone-600'
                      }`}
                    >
                      {lang === 'el' ? m.labelEl : m.labelEn}
                    </button>
                  ))}
                </div>
              </div>

              <div className="md:col-span-2">
                <label className="block font-bold text-stone-600 mb-1">{lang === 'el' ? 'Τρόπος Διεκπεραίωσης Digital Wallets' : 'Digital Wallet Gateway'}</label>
                <select
                  value={walletForm.provider}
                  onChange={(e) => setWalletForm({ ...walletForm, provider: e.target.value as WalletProviderType })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 font-semibold"
                >
                  {WALLET_PROVIDERS.map((p) => (
                    <option key={p.id} value={p.id}>{p.label}</option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-2 flex items-center gap-6 bg-stone-50 rounded-2xl p-3.5 border border-stone-200">
                <label className="inline-flex items-center gap-2 font-bold text-stone-900 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={walletForm.applePayEnabled}
                    onChange={(e) => setWalletForm({ ...walletForm, applePayEnabled: e.target.checked })}
                    className="accent-stone-900 w-4 h-4"
                  />
                  <span>Apple Pay</span>
                </label>
                <label className="inline-flex items-center gap-2 font-bold text-stone-900 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={walletForm.googlePayEnabled}
                    onChange={(e) => setWalletForm({ ...walletForm, googlePayEnabled: e.target.checked })}
                    className="accent-stone-900 w-4 h-4"
                  />
                  <span>Google Pay</span>
                </label>
              </div>

              <div>
                <label className="block font-bold text-stone-600 mb-1">Apple Pay Merchant Identifier</label>
                <input value={walletForm.appleMerchantId} onChange={(e) => setWalletForm({ ...walletForm, appleMerchantId: e.target.value })} placeholder="merchant.gr.roastline.pos" className="w-full px-3 py-2 rounded-xl border border-stone-300 font-mono-num" />
              </div>
              <div>
                <label className="block font-bold text-stone-600 mb-1">Google Pay Merchant ID</label>
                <input value={walletForm.googleMerchantId} onChange={(e) => setWalletForm({ ...walletForm, googleMerchantId: e.target.value })} placeholder="BCR2DN4T..." className="w-full px-3 py-2 rounded-xl border border-stone-300 font-mono-num" />
              </div>
              <div>
                <label className="block font-bold text-stone-600 mb-1">Gateway API URL (Stripe / Direct)</label>
                <input value={walletForm.gatewayApiUrl} onChange={(e) => setWalletForm({ ...walletForm, gatewayApiUrl: e.target.value })} placeholder="https://api.stripe.com/v1" className="w-full px-3 py-2 rounded-xl border border-stone-300 font-mono-num" />
              </div>
              <div>
                <label className="block font-bold text-stone-600 mb-1 flex items-center justify-between">
                  <span>Gateway Secret Key</span>
                  {integrations.wallets.hasGatewayApiKey && (
                    <span className="text-[10px] text-emerald-700 font-mono-num flex items-center gap-1">
                      <KeyRound className="w-3 h-3" /> {integrations.wallets.gatewayApiKeyPreview}
                    </span>
                  )}
                </label>
                <input
                  type="password"
                  value={walletForm.gatewayApiKey}
                  onChange={(e) => setWalletForm({ ...walletForm, gatewayApiKey: e.target.value })}
                  placeholder={integrations.wallets.hasGatewayApiKey ? 'Κενό για διατήρηση υφιστάμενου' : 'Secret API Key...'}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 font-mono-num"
                />
              </div>
            </div>
          )}

          {/* MODULE 4: AADE myDATA & ΥΠΑΗΕΣ (MANDATORY IN GREECE) */}
          {activeTab === 'mydata' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="md:col-span-2 flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-stone-100">
                <label className="inline-flex items-center gap-2 font-extrabold text-sm text-stone-900 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={mydataForm.enabled}
                    onChange={(e) => setMydataForm({ ...mydataForm, enabled: e.target.checked })}
                    className="accent-amber-500 w-4 h-4"
                  />
                  <span>{lang === 'el' ? 'Ενεργοποίηση Διαβίβασης ΑΑΔΕ myDATA (Υποχρεωτικό)' : 'Enable AADE myDATA Fiscal Transmission (Mandatory)'}</span>
                </label>

                <div className="flex items-center gap-1.5">
                  {MODE_OPTIONS.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setMydataForm({ ...mydataForm, mode: m.id })}
                      className={`px-3 py-1.5 rounded-xl font-extrabold border transition cursor-pointer ${
                        mydataForm.mode === m.id
                          ? 'border-stone-900 bg-stone-900 text-white'
                          : 'border-stone-200 bg-stone-50 text-stone-600'
                      }`}
                    >
                      {lang === 'el' ? m.labelEl : m.labelEn}
                    </button>
                  ))}
                </div>
              </div>

              <div className="md:col-span-2">
                <label className="block font-bold text-stone-600 mb-1">
                  {lang === 'el' ? 'Μέθοδος / Πάροχος Ηλεκτρονικής Τιμολόγησης (myDATA / ΥΠΑΗΕΣ)' : 'myDATA / Greek E-Invoicing Provider (YPAHES)'}
                </label>
                <select
                  value={mydataForm.provider}
                  onChange={(e) => setMydataForm({ ...mydataForm, provider: e.target.value as MyDataProviderType })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 font-semibold"
                >
                  {MYDATA_PROVIDERS.map((p) => (
                    <option key={p.id} value={p.id}>{p.label}</option>
                  ))}
                </select>
              </div>

              {mydataForm.provider === 'aade_mydata_direct' ? (
                <>
                  <div>
                    <label className="block font-bold text-stone-600 mb-1">aade-user-id (myDATA REST Username)</label>
                    <input value={mydataForm.aadeUserId} onChange={(e) => setMydataForm({ ...mydataForm, aadeUserId: e.target.value })} placeholder="username από myDATA REST API" className="w-full px-3 py-2 rounded-xl border border-stone-300 font-mono-num" />
                  </div>
                  <div>
                    <label className="block font-bold text-stone-600 mb-1 flex items-center justify-between">
                      <span>Ocp-Apim-Subscription-Key</span>
                      {integrations.mydata.hasSubscriptionKey && (
                        <span className="text-[10px] text-emerald-700 font-mono-num flex items-center gap-1">
                          <KeyRound className="w-3 h-3" /> {integrations.mydata.subscriptionKeyPreview}
                        </span>
                      )}
                    </label>
                    <input
                      type="password"
                      value={mydataForm.subscriptionKey}
                      onChange={(e) => setMydataForm({ ...mydataForm, subscriptionKey: e.target.value })}
                      placeholder={integrations.mydata.hasSubscriptionKey ? 'Κενό για διατήρηση υφιστάμενου' : '32-char AADE Subscription Key'}
                      className="w-full px-3 py-2 rounded-xl border border-stone-300 font-mono-num"
                    />
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <label className="block font-bold text-stone-600 mb-1">{lang === 'el' ? 'URL Παρόχου ΥΠΑΗΕΣ / ΦΗΜ' : 'YPAHES / FHM API Endpoint URL'}</label>
                    <input value={mydataForm.ypahesApiUrl} onChange={(e) => setMydataForm({ ...mydataForm, ypahesApiUrl: e.target.value })} placeholder="https://api.provider.gr/v1" className="w-full px-3 py-2 rounded-xl border border-stone-300 font-mono-num" />
                  </div>
                  <div>
                    <label className="block font-bold text-stone-600 mb-1 flex items-center justify-between">
                      <span>{lang === 'el' ? 'Κλειδί API Παρόχου ΥΠΑΗΕΣ' : 'YPAHES Provider API Key'}</span>
                      {integrations.mydata.hasYpahesApiKey && (
                        <span className="text-[10px] text-emerald-700 font-mono-num flex items-center gap-1">
                          <KeyRound className="w-3 h-3" /> {integrations.mydata.ypahesApiKeyPreview}
                        </span>
                      )}
                    </label>
                    <input
                      type="password"
                      value={mydataForm.ypahesApiKey}
                      onChange={(e) => setMydataForm({ ...mydataForm, ypahesApiKey: e.target.value })}
                      placeholder={integrations.mydata.hasYpahesApiKey ? 'Κενό για διατήρηση υφιστάμενου' : 'Provider API Key...'}
                      className="w-full px-3 py-2 rounded-xl border border-stone-300 font-mono-num"
                    />
                  </div>
                </>
              )}

              <div className="grid grid-cols-3 gap-3 md:col-span-2">
                <div>
                  <label className="block font-bold text-stone-600 mb-1">{lang === 'el' ? 'Εγκατάσταση (0 = Έδρα)' : 'Branch Code (0 = HQ)'}</label>
                  <input type="number" min="0" value={mydataForm.branchCode} onChange={(e) => setMydataForm({ ...mydataForm, branchCode: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-stone-300 font-mono-num" />
                </div>
                <div>
                  <label className="block font-bold text-stone-600 mb-1">{lang === 'el' ? 'Σειρά Α.Λ.Π. (11.1)' : 'Receipt Series'}</label>
                  <input value={mydataForm.receiptSeries} onChange={(e) => setMydataForm({ ...mydataForm, receiptSeries: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-stone-300 font-mono-num" />
                </div>
                <div>
                  <label className="block font-bold text-stone-600 mb-1">{lang === 'el' ? 'Σειρά Τιμολογίου (1.1)' : 'Invoice Series'}</label>
                  <input value={mydataForm.invoiceSeries} onChange={(e) => setMydataForm({ ...mydataForm, invoiceSeries: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-stone-300 font-mono-num" />
                </div>
              </div>

              <label className="md:col-span-2 inline-flex items-center gap-2 font-bold text-stone-800 bg-stone-50 p-3.5 rounded-2xl border border-stone-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={mydataForm.autoTransmitOnPay}
                  onChange={(e) => setMydataForm({ ...mydataForm, autoTransmitOnPay: e.target.checked })}
                  className="accent-amber-500 w-4 h-4"
                />
                <span>
                  {lang === 'el'
                    ? 'Αυτόματη έκδοση & διαβίβαση XML v1.0.8 στο ΑΑΔΕ myDATA μόλις εξοφληθεί κάθε παραγγελία'
                    : 'Automatically generate & transmit myDATA v1.0.8 XML on every full payment'}
                </span>
              </label>
            </div>
          )}
        </div>

        {/* Footer Actions: Test Connection & Save */}
        <div className="px-6 py-4 bg-stone-50 border-t border-stone-200 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            disabled={testing || saving}
            onClick={() => handleTest(activeTab)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white hover:bg-stone-100 border border-stone-300 text-stone-800 text-xs font-extrabold cursor-pointer"
          >
            {testing ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4 text-amber-600" />}
            <span>{lang === 'el' ? 'Έλεγχος Σύνδεσης (Test API)' : 'Test Connection'}</span>
          </button>

          <button
            type="button"
            disabled={saving || testing}
            onClick={() => handleSave(activeTab)}
            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-stone-950 hover:bg-stone-800 text-amber-400 text-xs font-black shadow-md cursor-pointer"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            <span>{lang === 'el' ? 'Αποθήκευση Ρυθμίσεων' : 'Save Module Configuration'}</span>
          </button>
        </div>
      </div>
      </>
      )}
    </div>
  );
}
