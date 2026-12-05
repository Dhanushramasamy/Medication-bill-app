import { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  Download,
  ExternalLink,
  Loader2,
  Share2,
  X,
} from 'lucide-react';
import { formatDisplayDate } from '../lib/sheetSchema';
import {
  renderWhatsAppSummaryImage,
  type SummaryImageResult,
} from '../lib/whatsappImage';
import type {
  KpiSummary,
  MedicineStockItem,
  SubmissionRecord,
  StockSummaryResponse,
} from '../types/inventory';

interface WhatsAppModalProps {
  open: boolean;
  mode: 'post_submit' | 'live_summary';
  submission: SubmissionRecord | null;
  kpis: KpiSummary | null;
  stocks: MedicineStockItem[];
  liveSummaryText: string;
  reportDate: string;
  onLoadSummary: (date: string) => Promise<StockSummaryResponse>;
  onClose: () => void;
}

export function WhatsAppModal({
  open,
  mode,
  submission,
  kpis,
  stocks,
  liveSummaryText,
  reportDate,
  onLoadSummary,
  onClose,
}: WhatsAppModalProps) {
  const [imageResult, setImageResult] = useState<SummaryImageResult | null>(
    null
  );
  const [rendering, setRendering] = useState(false);
  const [renderError, setRenderError] = useState<string | null>(null);
  const [shareStatus, setShareStatus] = useState<string | null>(null);
  const [showTextPreview, setShowTextPreview] = useState(false);
  const [copiedText, setCopiedText] = useState(false);
  const [selectedDate, setSelectedDate] = useState(reportDate);
  const [selectedSummary, setSelectedSummary] = useState<StockSummaryResponse | null>(null);
  const [loadingDate, setLoadingDate] = useState(false);

  const viewKpis = selectedSummary?.kpis ?? kpis;
  const viewStocks = selectedSummary?.stocks ?? stocks;
  const viewText = selectedSummary?.whatsappSummaryText ?? liveSummaryText;
  const viewDate = selectedSummary?.kpis.reportDate ?? selectedDate;

  useEffect(() => {
    if (open) {
      setSelectedDate(reportDate);
      setSelectedSummary(null);
    }
  }, [open, reportDate]);

  useEffect(() => {
    if (!open || mode === 'post_submit') return;
    let cancelled = false;
    setLoadingDate(true);
    onLoadSummary(selectedDate)
      .then((summary) => { if (!cancelled) setSelectedSummary(summary); })
      .catch((err) => { if (!cancelled) setRenderError(err instanceof Error ? err.message : 'Could not load this date.'); })
      .finally(() => { if (!cancelled) setLoadingDate(false); });
    return () => { cancelled = true; };
  }, [open, mode, selectedDate, onLoadSummary]);

  useEffect(() => {
    if (!open) {
      setShareStatus(null);
      setCopiedText(false);
      setShowTextPreview(false);
      return;
    }

    let cancelled = false;
    setRendering(true);
    setRenderError(null);

    renderWhatsAppSummaryImage({
      mode,
      submission,
      kpis: viewKpis,
      stocks: viewStocks,
      reportDate: viewDate,
    })
      .then((res) => {
        if (!cancelled) {
          setImageResult(res);
          setRendering(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setRenderError(
            err instanceof Error
              ? err.message
              : 'Could not generate report image.'
          );
          setRendering(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [open, mode, submission, viewKpis, viewStocks, viewDate]);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const effectiveDate =
    mode === 'post_submit' && submission
      ? submission.entryDate
      : viewDate;

  const messageText =
    mode === 'post_submit' && submission
      ? submission.whatsappText
      : viewText;

  function triggerDownload(result: SummaryImageResult) {
    const url = URL.createObjectURL(result.blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = result.fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  async function handleShareReportImage() {
    if (!imageResult) return;
    setShareStatus(null);

    const pngFile = new File([imageResult.blob], imageResult.fileName, {
      type: 'image/png',
    });

    const nav = navigator as Navigator & {
      canShare?: (data: { files?: File[] }) => boolean;
    };

    if (
      typeof nav.share === 'function' &&
      typeof nav.canShare === 'function' &&
      nav.canShare({ files: [pngFile] })
    ) {
      try {
        await nav.share({
          files: [pngFile],
          title: 'Medicine Mill Daily Report',
        });
        setShareStatus('Report image shared via device share sheet.');
        return;
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') {
          return;
        }
      }
    }

    // Desktop fallback: download PNG automatically (and copy to clipboard if allowed)
    let copiedToClip = false;
    try {
      if (
        typeof ClipboardItem !== 'undefined' &&
        navigator.clipboard &&
        typeof navigator.clipboard.write === 'function'
      ) {
        await navigator.clipboard.write([
          new ClipboardItem({ 'image/png': imageResult.blob }),
        ]);
        copiedToClip = true;
      }
    } catch {
      copiedToClip = false;
    }

    triggerDownload(imageResult);
    setShareStatus(
      copiedToClip
        ? `Saved ${imageResult.fileName} and copied to clipboard — paste or attach directly in WhatsApp.`
        : `Saved ${imageResult.fileName} — attach it directly in WhatsApp.`
    );
  }

  function handleDownloadPng() {
    if (!imageResult) return;
    triggerDownload(imageResult);
    setShareStatus(`Downloaded ${imageResult.fileName}`);
  }

  async function handleCopyText() {
    try {
      await navigator.clipboard.writeText(messageText);
      setCopiedText(true);
      window.setTimeout(() => setCopiedText(false), 2000);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = messageText;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      setCopiedText(true);
      window.setTimeout(() => setCopiedText(false), 2000);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="whatsapp-modal-title"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/55 backdrop-blur-xs p-0 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full sm:max-w-4xl max-h-[94vh] bg-white rounded-t-3xl sm:rounded-2xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden">
        {/* Mobile grab handle */}
        <div className="sm:hidden pt-3 pb-1 flex justify-center">
          <div className="w-10 h-1.5 rounded-full bg-slate-300" />
        </div>

        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-start justify-between gap-4">
          <div className="flex items-start gap-2.5 min-w-0">
            {mode === 'post_submit' && (
              <CheckCircle2
                className="w-5 h-5 text-[#15803D] mt-0.5 shrink-0"
                aria-hidden="true"
              />
            )}
            <div className="min-w-0">
              <h2
                id="whatsapp-modal-title"
                className="text-base sm:text-lg font-bold text-slate-950"
              >
                {mode === 'post_submit'
                  ? 'Entry Saved — WhatsApp Daily Report'
                  : 'WhatsApp Summary — Share Report as Image'}
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                Report Date:{' '}
                <span className="font-mono font-semibold text-slate-900">
                  {effectiveDate}
                </span>{' '}
                ({formatDisplayDate(effectiveDate)})
                {mode === 'post_submit' && submission
                  ? ` · ${submission.items.length} ${
                      submission.items.length === 1 ? 'medicine' : 'medicines'
                    }`
                  : ''}
              </p>
              {mode === 'live_summary' && (
                <label className="mt-3 flex items-center gap-2 text-sm font-bold text-slate-700">
                  Choose report date
                  <input
                    type="date"
                    value={selectedDate}
                    onChange={(event) => setSelectedDate(event.target.value)}
                    className="min-h-[40px] rounded-lg border border-slate-300 px-2 text-sm font-bold text-slate-900"
                  />
                  {loadingDate && <Loader2 className="w-4 h-4 animate-spin text-[#15803D]" aria-label="Loading report" />}
                </label>
              )}
            </div>
          </div>

          <button
            type="button"
            aria-label="Close modal"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] -mr-2 -mt-2 flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-800 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Top Primary Image Share & Download Bar */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 bg-white space-y-2.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={!imageResult || rendering}
              onClick={() => void handleShareReportImage()}
              className="w-full min-h-[50px] px-4 rounded-xl bg-[#15803D] hover:bg-[#166534] active:scale-[0.99] disabled:bg-slate-200 disabled:text-slate-500 text-white text-sm sm:text-base font-bold inline-flex items-center justify-center gap-2 transition-all cursor-pointer disabled:cursor-not-allowed"
            >
              <Share2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Share Report Image (WhatsApp)</span>
            </button>

            <button
              type="button"
              disabled={!imageResult || rendering}
              onClick={handleDownloadPng}
              className="w-full min-h-[50px] px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 active:scale-[0.99] disabled:opacity-50 text-slate-900 text-sm sm:text-base font-bold inline-flex items-center justify-center gap-2 transition-all cursor-pointer disabled:cursor-not-allowed"
            >
              <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Download Image (PNG)</span>
            </button>
          </div>

          {shareStatus && (
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2 text-xs font-semibold text-emerald-900">
              {shareStatus}
            </div>
          )}
        </div>

        {/* Scrollable Content: High-Res PNG Preview + Secondary Text Option */}
        <div className="p-4 sm:p-5 pb-safe overflow-y-auto space-y-5 bg-slate-50/70">
          {rendering ? (
            <div className="py-16 flex flex-col items-center justify-center gap-2.5 text-slate-600">
              <Loader2 className="w-6 h-6 animate-spin text-[#15803D]" />
              <span className="text-xs font-semibold">
                Generating high-resolution report card PNG...
              </span>
            </div>
          ) : renderError ? (
            <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs font-semibold text-red-800">
              {renderError}
            </div>
          ) : imageResult ? (
            <div className="space-y-2">
              <div className="rounded-xl overflow-hidden border border-slate-200 bg-white shadow-sm">
                <img
                  src={imageResult.dataUrl}
                  alt="NSR Poultry Farm Medicine Mill Daily Report Card"
                  className="w-full h-auto block"
                />
              </div>
              <p className="text-[11px] text-slate-500 text-center">
                2× Retina PNG ({imageResult.fileName}) · Ready for WhatsApp
                without clipping
              </p>
            </div>
          ) : null}

          {/* Secondary Option: Formatted WhatsApp Text Copy / Share */}
          <section className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Formatted WhatsApp Text (Secondary)
                </h3>
                <p className="text-xs text-slate-500">
                  Copy or open directly as a text message if preferred.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => void handleCopyText()}
                className="min-h-[44px] px-3.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs sm:text-sm font-semibold text-slate-900 inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {copiedText ? (
                  <>
                    <Check
                      className="w-4 h-4 text-[#15803D]"
                      aria-hidden="true"
                    />
                    <span className="text-[#15803D]">Text Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4" aria-hidden="true" />
                    <span>Copy Text</span>
                  </>
                )}
              </button>

              <a
                href={`https://wa.me/?text=${encodeURIComponent(messageText)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[44px] px-3.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs sm:text-sm font-semibold text-slate-900 inline-flex items-center justify-center gap-1.5"
              >
                <ExternalLink className="w-4 h-4" aria-hidden="true" />
                <span>Share Text</span>
              </a>
            </div>

            <div className="pt-1 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowTextPreview((v) => !v)}
                className="w-full min-h-[36px] flex items-center justify-between text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                <span>
                  {showTextPreview ? 'Hide text preview' : 'Preview text message'}
                </span>
                <ChevronDown
                  className={`w-4 h-4 transition-transform ${
                    showTextPreview ? 'rotate-180' : ''
                  }`}
                />
              </button>
              {showTextPreview && (
                <pre className="mt-2 w-full p-3 rounded-xl bg-slate-50 border border-slate-200 font-mono text-xs leading-relaxed text-slate-800 whitespace-pre-wrap break-words max-h-52 overflow-y-auto">
                  {messageText}
                </pre>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
