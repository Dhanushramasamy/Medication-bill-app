import { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  Download,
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
} from '../types/inventory';

interface WhatsAppModalProps {
  open: boolean;
  mode: 'post_submit' | 'live_summary';
  submission: SubmissionRecord | null;
  kpis: KpiSummary | null;
  stocks: MedicineStockItem[];
  liveSummaryText: string;
  reportDate: string;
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
  onClose,
}: WhatsAppModalProps) {
  const [imageResult, setImageResult] = useState<SummaryImageResult | null>(
    null
  );
  const [rendering, setRendering] = useState(false);
  const [renderError, setRenderError] = useState<string | null>(null);
  const [shareStatus, setShareStatus] = useState<string | null>(null);
  const [copiedImage, setCopiedImage] = useState(false);
  const [showTextFallback, setShowTextFallback] = useState(false);
  const [copiedText, setCopiedText] = useState(false);

  useEffect(() => {
    if (!open) {
      setShareStatus(null);
      setCopiedImage(false);
      setCopiedText(false);
      setShowTextFallback(false);
      return;
    }

    let cancelled = false;
    setRendering(true);
    setRenderError(null);

    renderWhatsAppSummaryImage({
      mode,
      submission,
      kpis,
      stocks,
      reportDate,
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
  }, [open, mode, submission, kpis, stocks, reportDate]);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const messageText =
    mode === 'post_submit' && submission
      ? submission.whatsappText
      : liveSummaryText;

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

  async function handleShareImage() {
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
          title: 'NSR Poultry Farm — Medicine Mill Summary',
          text: `NSR Poultry Farm — Medicine Mill (${formatDisplayDate(
            mode === 'post_submit' && submission
              ? submission.entryDate
              : kpis?.reportDate || reportDate
          )})`,
        });
        setShareStatus('Shared image via device share sheet.');
        return;
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') {
          return;
        }
      }
    }

    // Desktop browser fallback: copy image to clipboard AND download PNG so user can paste directly into WhatsApp Web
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
        setCopiedImage(true);
        window.setTimeout(() => setCopiedImage(false), 3000);
      }
    } catch {
      copiedToClip = false;
    }

    triggerDownload(imageResult);
    setShareStatus(
      copiedToClip
        ? 'Image copied & downloaded — open WhatsApp and paste (Ctrl+V / Cmd+V) or attach the PNG.'
        : 'PNG report downloaded — attach it directly in WhatsApp.'
    );
  }

  async function handleCopyImage() {
    if (!imageResult) return;
    setShareStatus(null);
    try {
      if (
        typeof ClipboardItem !== 'undefined' &&
        navigator.clipboard &&
        typeof navigator.clipboard.write === 'function'
      ) {
        await navigator.clipboard.write([
          new ClipboardItem({ 'image/png': imageResult.blob }),
        ]);
        setCopiedImage(true);
        setShareStatus('Image copied — paste directly into any WhatsApp chat.');
        window.setTimeout(() => setCopiedImage(false), 2500);
        return;
      }
    } catch {
      // Fall through to download
    }
    triggerDownload(imageResult);
    setShareStatus('Clipboard image copy not supported here — PNG downloaded instead.');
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
      <div className="w-full sm:max-w-2xl max-h-[92vh] bg-white rounded-t-3xl sm:rounded-2xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden">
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
                  ? 'Entry Saved — Share Image on WhatsApp'
                  : 'WhatsApp Stock Summary Image'}
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                {mode === 'post_submit' && submission
                  ? `${formatDisplayDate(submission.entryDate)} · ${submission.items.length} ${
                      submission.items.length === 1 ? 'medicine' : 'medicines'
                    } · ${submission.rowsAppended} Form Responses ${
                      submission.rowsAppended === 1 ? 'row' : 'rows'
                    }`
                  : `Report Date: ${formatDisplayDate(
                      kpis?.reportDate || reportDate
                    )} · High-resolution PNG ready for WhatsApp`}
              </p>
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

        {/* Scrollable Content: High-Res Image Preview */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-4 bg-slate-50/70">
          {shareStatus && (
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs font-semibold text-emerald-900">
              {shareStatus}
            </div>
          )}

          {rendering ? (
            <div className="py-16 flex flex-col items-center justify-center gap-2.5 text-slate-600">
              <Loader2 className="w-6 h-6 animate-spin text-[#15803D]" />
              <span className="text-xs font-semibold">
                Generating WhatsApp report image...
              </span>
            </div>
          ) : renderError ? (
            <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs font-semibold text-red-800">
              {renderError}
            </div>
          ) : imageResult ? (
            <div className="rounded-xl overflow-hidden border border-slate-200 bg-white shadow-sm">
              <img
                src={imageResult.dataUrl}
                alt="NSR Poultry Farm Medicine Mill Stock Summary Report"
                className="w-full h-auto block"
              />
            </div>
          ) : null}

          {/* Optional collapsible text copy fallback */}
          <div className="border-t border-slate-200 pt-3">
            <button
              type="button"
              onClick={() => setShowTextFallback((v) => !v)}
              className="w-full min-h-[38px] flex items-center justify-between text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              <span>Text version (optional fallback)</span>
              <ChevronDown
                className={`w-4 h-4 transition-transform ${
                  showTextFallback ? 'rotate-180' : ''
                }`}
              />
            </button>
            {showTextFallback && (
              <div className="mt-2 space-y-2">
                <pre className="w-full p-3 rounded-xl bg-white border border-slate-200 font-mono text-xs leading-relaxed text-slate-800 whitespace-pre-wrap break-words max-h-48 overflow-y-auto">
                  {messageText}
                </pre>
                <button
                  type="button"
                  onClick={() => void handleCopyText()}
                  className="min-h-[38px] px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {copiedText ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[#15803D]" />
                      <span className="text-[#15803D]">Text Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy Plain Text</span>
                    </>
                  )}
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Footer Image Share Actions */}
        <div className="px-5 py-4 pb-safe border-t border-slate-200 bg-white flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <button
            type="button"
            disabled={!imageResult}
            onClick={() => void handleShareImage()}
            className="flex-1 min-h-[48px] px-4 rounded-xl bg-[#15803D] hover:bg-[#166534] disabled:bg-slate-200 disabled:text-slate-500 text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:cursor-not-allowed"
          >
            <Share2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Share Image on WhatsApp</span>
          </button>

          <button
            type="button"
            disabled={!imageResult}
            onClick={() => void handleCopyImage()}
            className="min-h-[46px] px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50 text-sm font-semibold text-slate-900 inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            {copiedImage ? (
              <>
                <Check className="w-4 h-4 text-[#15803D]" aria-hidden="true" />
                <span className="text-[#15803D]">Copied PNG</span>
              </>
            ) : (
              <>
                <Copy className="w-4 h-4" aria-hidden="true" />
                <span>Copy Image</span>
              </>
            )}
          </button>

          <button
            type="button"
            disabled={!imageResult}
            onClick={() => imageResult && triggerDownload(imageResult)}
            className="min-h-[46px] px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50 text-sm font-semibold text-slate-900 inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Download className="w-4 h-4" aria-hidden="true" />
            <span>Save PNG</span>
          </button>
        </div>
      </div>
    </div>
  );
}
