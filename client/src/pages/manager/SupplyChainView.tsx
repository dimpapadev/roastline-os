import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, ClipboardCheck, FileText, PackageCheck, ScanText, Send, Sparkles } from 'lucide-react';
import { formatEur, type PurchaseOrder, type StocktakeSession } from '@roastline/shared';
import { useStore } from '../../context/StoreContext';
import { api } from '../../api/client';

export function SupplyChainView() {
  const { lang, ingredients, currentStaff, showToast } = useStore();
  const [subTab, setSubTab] = useState<'po' | 'ocr' | 'stocktake'>('po');
  const [pos, setPos] = useState<PurchaseOrder[]>([]);
  const [stocktakes, setStocktakes] = useState<StocktakeSession[]>([]);
  const [busy, setBusy] = useState(false);

  // Receive PO inline state
  const [receivingPoId, setReceivingPoId] = useState<string | null>(null);
  const [invoiceNum, setInvoiceNum] = useState('');

  // OCR state
  const [ocrText, setOcrText] = useState(
    'Espresso Specialty 5000 125.00\nΓάλα Βρώμης 6000 18.60\nΚρουασάν Βουτύρου 40 36.00'
  );
  const [ocrResult, setOcrResult] = useState<{
    matchedLines: { ingredientId: string; nameEl: string; unit: string; qty: number; totalEur: number; unitCost: number }[];
    unmatchedLines: string[];
  } | null>(null);

  // Stocktake state
  const [counts, setCounts] = useState<Record<string, string>>({});
  const [applyAdjust, setApplyAdjust] = useState(true);

  const load = useCallback(() => {
    api.listPurchaseOrders().then(setPos).catch(() => {});
    api.listStocktakes().then(setStocktakes).catch(() => {});
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    setCounts((prev) => {
      if (Object.keys(prev).length > 0) return prev;
      const init: Record<string, string> = {};
      for (const ing of ingredients.slice(0, 14)) {
        init[ing.id] = String(ing.currentStock);
      }
      return init;
    });
  }, [ingredients]);

  const handleAutoDraft = async () => {
    setBusy(true);
    try {
      const created = await api.autoDraftPurchaseOrders();
      load();
      showToast({
        type: created.length > 0 ? 'success' : 'info',
        title:
          created.length > 0
            ? lang === 'el'
              ? `Δημιουργήθηκαν ${created.length} παραγγελίες προμηθευτών!`
              : `Drafted ${created.length} vendor POs!`
            : lang === 'el'
            ? 'Όλα τα αποθέματα είναι σε ικανοποιητικό επίπεδο.'
            : 'All stock levels are healthy — no POs needed.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleMarkSent = async (po: PurchaseOrder) => {
    await api.sendPurchaseOrder(po.id);
    const summary = `${po.poNumber} — ${po.vendorName}\n${po.items.map((i) => `- ${i.ingredientNameEl}: ${i.orderedQty} ${i.unit}`).join('\n')}`;
    navigator.clipboard?.writeText(summary).catch(() => {});
    load();
    showToast({
      type: 'success',
      title: lang === 'el' ? 'Η παραγγελία σημάνθηκε ως Απεσταλμένη & αντιγράφηκε για WhatsApp/Email!' : 'PO marked Sent & copied for WhatsApp/Email!',
    });
  };

  const handleReceivePo = async (po: PurchaseOrder) => {
    setBusy(true);
    try {
      await api.receivePurchaseOrder(po.id, {
        invoiceNumber: invoiceNum.trim() || `INV-${Date.now().toString().slice(-5)}`,
        staffId: currentStaff?.id ?? null,
        staffName: currentStaff?.name ?? 'Manager',
      });
      setReceivingPoId(null);
      setInvoiceNum('');
      load();
      showToast({
        type: 'success',
        title: lang === 'el' ? 'Παραλαβή ολοκληρώθηκε! Ενημερώθηκε απόθεμα & μέσο κόστος μονάδας.' : 'Goods received! Stock & weighted unit costs updated.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleParseOcr = async () => {
    const res = await api.parseInvoiceOcr(ocrText);
    setOcrResult(res);
  };

  const handleUploadInvoicePhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      const res = await api.parseInvoiceImage(base64, file.type || 'image/jpeg');
      setOcrResult({ matchedLines: res.matchedLines, unmatchedLines: res.unmatchedLines });
      showToast({
        type: 'success',
        title: `Vision OCR: ${res.vendorName || file.name} (${res.matchedLines.length} items)`,
      });
    } catch (err) {
      showToast({ type: 'error', title: err instanceof Error ? err.message : 'Vision OCR error' });
    } finally {
      setBusy(false);
    }
  };

  const handleApplyOcrToStock = async () => {
    if (!ocrResult || ocrResult.matchedLines.length === 0) return;
    setBusy(true);
    try {
      for (const line of ocrResult.matchedLines) {
        await api.adjustStock(line.ingredientId, {
          delta: line.qty,
          reason: 'restock',
          note: `Invoice OCR (${formatEur(line.totalEur, lang)})`,
          staffId: currentStaff?.id ?? undefined,
          staffName: currentStaff?.name ?? 'Manager',
        });
      }
      showToast({
        type: 'success',
        title: lang === 'el' ? `Προστέθηκαν ${ocrResult.matchedLines.length} υλικά από το τιμολόγιο!` : `Applied ${ocrResult.matchedLines.length} OCR lines to stock!`,
      });
    } finally {
      setBusy(false);
    }
  };

  const handleSaveStocktake = async () => {
    setBusy(true);
    try {
      const payloadCounts = Object.entries(counts).map(([ingredientId, val]) => ({
        ingredientId,
        countedQty: Number(val) || 0,
      }));
      const sess = await api.createStocktake({
        title: `${lang === 'el' ? 'Απογραφή' : 'Stocktake'} ${new Date().toLocaleDateString('el-GR')}`,
        staffId: currentStaff?.id ?? null,
        staffName: currentStaff?.name ?? 'Manager',
        counts: payloadCounts,
        applyAdjustments: applyAdjust,
      });
      load();
      showToast({
        type: 'success',
        title:
          lang === 'el'
            ? `Απογραφή αποθηκεύτηκε (Απόκλιση: ${formatEur(sess.totalVarianceCost, lang)})`
            : `Stocktake saved (Variance: ${formatEur(sess.totalVarianceCost, lang)})`,
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Sub-Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-2 rounded-2xl border border-zinc-200/80 shadow-card">
        <div className="flex gap-1.5 flex-wrap">
          {(
            [
              ['po', lang === 'el' ? 'Παραγγελίες Προμηθευτών (PO)' : 'Purchase Orders', FileText],
              ['ocr', lang === 'el' ? 'Σάρωση Τιμολογίου (OCR)' : 'Invoice OCR Import', ScanText],
              ['stocktake', lang === 'el' ? 'Φυσική Απογραφή & Shrinkage' : 'Stocktake & Shrinkage', ClipboardCheck],
            ] as ['po' | 'ocr' | 'stocktake', string, React.ComponentType<{ className?: string }>][]
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => setSubTab(id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                subTab === id ? 'bg-[#141418] text-white' : 'text-zinc-600 hover:bg-zinc-100'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        {subTab === 'po' && (
          <button
            type="button"
            disabled={busy}
            onClick={handleAutoDraft}
            className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#c58242] to-[#b06b2c] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{lang === 'el' ? 'Αυτόματη Πρόταση PO από Ελλείψεις' : 'Auto-Draft POs from Low Stock'}</span>
          </button>
        )}
      </div>

      {subTab === 'po' && (
        <div className="space-y-3">
          {pos.length === 0 ? (
            <div className="bg-white rounded-3xl border border-zinc-200 p-10 text-center space-y-2">
              <PackageCheck className="w-10 h-10 text-zinc-300 mx-auto" />
              <div className="text-sm font-bold text-zinc-800">
                {lang === 'el' ? 'Δεν υπάρχουν παραγγελίες προμηθευτών ακόμα' : 'No Purchase Orders yet'}
              </div>
              <p className="text-xs text-zinc-500">
                {lang === 'el'
                  ? 'Πατήστε "Αυτόματη Πρόταση PO" για να δημιουργήσετε έτοιμες παραγγελίες ανά προμηθευτή.'
                  : 'Click "Auto-Draft POs" to generate ready-to-send vendor orders from low-stock items.'}
              </p>
            </div>
          ) : (
            pos.map((po) => (
              <div key={po.id} className="bg-white rounded-3xl border border-zinc-200/80 p-5 shadow-card space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono-num font-extrabold text-sm text-zinc-950">{po.poNumber}</span>
                      <span className="text-sm font-bold text-zinc-700">• {po.vendorName}</span>
                      <span
                        className={`text-[10px] font-bold uppercase px-2.5 py-0.5 rounded-full ${
                          po.status === 'received'
                            ? 'bg-emerald-100 text-emerald-800'
                            : po.status === 'sent'
                            ? 'bg-sky-100 text-sky-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {po.status}
                      </span>
                    </div>
                    <div className="text-[11px] text-zinc-500 mt-0.5">
                      {po.items.length} {lang === 'el' ? 'είδη' : 'lines'} • {lang === 'el' ? 'Εκτίμηση:' : 'Est:'}{' '}
                      <strong className="font-mono-num">{formatEur(po.totalEstimated, lang)}</strong>
                      {po.invoiceNumber ? ` • Τιμ. ${po.invoiceNumber}` : ''}
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {po.status === 'draft' && (
                      <button
                        type="button"
                        onClick={() => handleMarkSent(po)}
                        className="px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>{lang === 'el' ? 'Αποστολή (Copy)' : 'Send (Copy)'}</span>
                      </button>
                    )}
                    {po.status !== 'received' && (
                      <button
                        type="button"
                        onClick={() => setReceivingPoId(receivingPoId === po.id ? null : po.id)}
                        className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>{lang === 'el' ? 'Παραλαβή (Goods-In)' : 'Receive Goods'}</span>
                      </button>
                    )}
                  </div>
                </div>

                {receivingPoId === po.id && (
                  <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-3 flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={invoiceNum}
                      onChange={(e) => setInvoiceNum(e.target.value)}
                      placeholder={lang === 'el' ? 'Αρ. Τιμολογίου Προμηθευτή (π.χ. ΤΔΑ-4920)' : 'Supplier Invoice #'}
                      className="flex-1 px-3 py-2 rounded-xl border border-emerald-300 bg-white text-xs"
                    />
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleReceivePo(po)}
                      className="px-4 py-2 rounded-xl bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                    >
                      {lang === 'el' ? 'Επιβεβαίωση Παραλαβής & Ενημέρωση Κόστους' : 'Confirm Receive & Update Costs'}
                    </button>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {po.items.map((it) => (
                    <div key={it.id} className="bg-zinc-50 rounded-xl px-3 py-2 border border-zinc-100 flex items-center justify-between text-xs">
                      <span className="font-semibold text-zinc-800 truncate">{lang === 'el' ? it.ingredientNameEl : it.ingredientNameEn}</span>
                      <span className="font-mono-num text-zinc-600 shrink-0 ml-2">
                        {it.orderedQty} {it.unit} ({formatEur(it.lineTotal, lang)})
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {subTab === 'ocr' && (
        <div className="bg-white rounded-3xl border border-zinc-200/80 p-5 shadow-card space-y-4">
          <div>
            <h3 className="text-sm font-extrabold text-zinc-900">
              {lang === 'el' ? 'Αυτόματη Ανάγνωση Γραμμών Τιμολογίου Προμηθευτή (OCR Parser)' : 'Supplier Invoice OCR Line Parser'}
            </h3>
            <p className="text-xs text-zinc-500 mt-0.5">
              {lang === 'el'
                ? 'Επικολλήστε κείμενο από σάρωση/PDF τιμολογίου (π.χ. Όνομα Υλικού, Ποσότητα, Αξία €) για άμεση ενημέρωση αποθήκης & κόστους.'
                : 'Paste scanned invoice lines (Ingredient Name, Qty, Line Total €) to auto-match ingredients & recalculate unit cost.'}
            </p>
          </div>
          <textarea
            rows={5}
            value={ocrText}
            onChange={(e) => setOcrText(e.target.value)}
            className="w-full rounded-2xl border border-zinc-300 p-3 text-xs font-mono-num"
          />
          <div className="flex flex-wrap items-center gap-2">
            <label className="px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-bold cursor-pointer inline-flex items-center gap-1.5">
              <ScanText className="w-3.5 h-3.5" />
              <span>{lang === 'el' ? 'Ανέβασμα Φωτογραφίας/PDF Τιμολογίου (Gemini Vision)' : 'Upload Invoice Photo/PDF (Gemini Vision)'}</span>
              <input type="file" accept="image/*,application/pdf" onChange={handleUploadInvoicePhoto} className="hidden" />
            </label>
            <button
              type="button"
              onClick={handleParseOcr}
              className="px-4 py-2 rounded-xl bg-[#141418] text-white text-xs font-bold cursor-pointer"
            >
              {lang === 'el' ? 'Ανάλυση Κειμένου' : 'Parse Text Lines'}
            </button>
            {ocrResult && ocrResult.matchedLines.length > 0 && (
              <button
                type="button"
                disabled={busy}
                onClick={handleApplyOcrToStock}
                className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold cursor-pointer"
              >
                {lang === 'el'
                  ? `Καταχώρηση ${ocrResult.matchedLines.length} Υλικών στην Αποθήκη`
                  : `Apply ${ocrResult.matchedLines.length} Matched Lines to Stock`}
              </button>
            )}
          </div>
          {ocrResult && (
            <div className="space-y-2">
              {ocrResult.matchedLines.map((m, idx) => (
                <div key={idx} className="bg-emerald-50 border border-emerald-200 rounded-xl px-3.5 py-2 flex items-center justify-between text-xs">
                  <span className="font-bold text-emerald-950">{m.nameEl}</span>
                  <span className="font-mono-num text-emerald-800">
                    +{m.qty} {m.unit} • {formatEur(m.totalEur, lang)} ({m.unitCost.toFixed(4)}€/{m.unit})
                  </span>
                </div>
              ))}
              {ocrResult.unmatchedLines.map((u, idx) => (
                <div key={idx} className="bg-zinc-100 rounded-xl px-3.5 py-2 text-xs text-zinc-500">
                  {lang === 'el' ? 'Μη αντιστοιχισμένη γραμμή:' : 'Unmatched:'} {u}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {subTab === 'stocktake' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 bg-white rounded-3xl border border-zinc-200/80 p-5 shadow-card space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-zinc-900">
                {lang === 'el' ? 'Φύλλο Φυσικής Καταμέτρησης' : 'Physical Stocktake Count Sheet'}
              </h3>
              <label className="text-xs font-semibold flex items-center gap-1.5 cursor-pointer">
                <input type="checkbox" checked={applyAdjust} onChange={(e) => setApplyAdjust(e.target.checked)} />
                <span>{lang === 'el' ? 'Ενημέρωση αποθήκης' : 'Apply adjustments'}</span>
              </label>
            </div>
            <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
              {ingredients.slice(0, 14).map((ing) => {
                const val = Number(counts[ing.id] ?? ing.currentStock);
                const diff = Math.round((val - ing.currentStock) * 100) / 100;
                return (
                  <div key={ing.id} className="grid grid-cols-12 items-center gap-2 py-1.5 border-b border-zinc-100 text-xs">
                    <div className="col-span-5 font-semibold truncate">{lang === 'el' ? ing.nameEl : ing.nameEn}</div>
                    <div className="col-span-2 text-right font-mono-num text-zinc-500">
                      {ing.currentStock} {ing.unit}
                    </div>
                    <div className="col-span-3">
                      <input
                        type="number"
                        value={counts[ing.id] ?? String(ing.currentStock)}
                        onChange={(e) => setCounts((p) => ({ ...p, [ing.id]: e.target.value }))}
                        className="w-full px-2 py-1 rounded-lg border border-zinc-300 font-mono-num text-right"
                      />
                    </div>
                    <div className={`col-span-2 text-right font-mono-num font-bold ${diff < 0 ? 'text-rose-600' : diff > 0 ? 'text-emerald-600' : 'text-zinc-400'}`}>
                      {diff > 0 ? `+${diff}` : diff}
                    </div>
                  </div>
                );
              })}
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={handleSaveStocktake}
              className="w-full py-2.5 rounded-xl bg-[#141418] text-white text-xs font-bold cursor-pointer"
            >
              {lang === 'el' ? 'Ολοκλήρωση Απογραφής & Υπολογισμός Shrinkage' : 'Complete Stocktake & Compute Shrinkage'}
            </button>
          </div>

          <div className="lg:col-span-5 bg-white rounded-3xl border border-zinc-200/80 p-5 shadow-card space-y-3">
            <h3 className="text-sm font-extrabold text-zinc-900">
              {lang === 'el' ? 'Ιστορικό Απογραφών & Αποκλίσεων' : 'Stocktake & Shrinkage History'}
            </h3>
            {stocktakes.length === 0 ? (
              <p className="text-xs text-zinc-500">
                {lang === 'el' ? 'Δεν έχει καταχωρηθεί απογραφή.' : 'No stocktakes recorded yet.'}
              </p>
            ) : (
              stocktakes.map((s) => (
                <div key={s.id} className="bg-zinc-50 rounded-2xl p-3 border border-zinc-200/70">
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span>{s.title}</span>
                    <span className={`font-mono-num ${s.totalVarianceCost < 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                      {formatEur(s.totalVarianceCost, lang)}
                    </span>
                  </div>
                  <div className="text-[11px] text-zinc-500 mt-0.5">
                    {s.staffName} • {new Date(s.createdAt).toLocaleString('el-GR')}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
