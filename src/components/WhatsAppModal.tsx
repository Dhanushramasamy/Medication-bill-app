import { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Share2,
  X,
} from 'lucide-react';
import { formatDisplayDate, formatQty } from '../lib/sheetSchema';
import type { SubmissionRecord } from '../types/inventory';

interface WhatsAppModalProps {
  open: boolean;
  mode: 'post_submit' | 'live_summary';
  submission: SubmissionRecord | null;
  liveSummaryText: string;
  reportDate: string;
  onClose: () => void;
}

export function WhatsAppModal({
  open,
  mode,
  submission,
  liveSummaryText,
  reportDate,
  onClose,
}: WhatsAppModalProps) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) {
      setCopied(false);
    }
  }, [open]);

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

  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(messageText)}`;
  const supportsNativeShare =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(messageText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = messageText;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    }
  }

  async function handleNativeShare() {
    if (!supportsNativeShare) return;
    try {
      await navigator.share({
        title: 'NSR Poultry Farm — Medicine Mill Summary',
        text: messageText,
      });
    } catch {
      // User dismissed share sheet; ignore cleanly
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="whatsapp-modal-title"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 backdrop-blur-xs p-0 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full sm:max-w-xl max-h-[90vh] bg-white rounded-t-3xl sm:rounded-2xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden">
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
                  ? 'Entry Saved & Ready to Share'
                  : 'Live WhatsApp Summary'}
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                {mode === 'post_submit' && submission
                  ? `${formatDisplayDate(submission.entryDate)} · ${submission.items.length} ${
                      submission.items.length === 1 ? 'medicine' : 'medicines'
                    } · ${submission.rowsAppended} Form Responses ${
                      submission.rowsAppended === 1 ? 'row' : 'rows'
                    }`
                  : `Latest mill summary for ${formatDisplayDate(reportDate)}`}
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

        {/* Scrollable Content */}
        <div className="p-5 overflow-y-auto space-y-4">
          {mode === 'post_submit' && submission && (
            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                    <th className="py-2 pl-3 pr-2">Medicine</th>
                    <th className="py-2 px-2 text-right">In</th>
                    <th className="py-2 px-2 text-right">Used</th>
                    <th className="py-2 pl-2 pr-3 text-right">Closing</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {submission.items.map((item, i) => (
                    <tr key={`${item.medicineName}-${i}`}>
                      <td className="py-2 pl-3 pr-2 font-semibold text-slate-900">
                        {item.medicineName}
                      </td>
                      <td className="py-2 px-2 text-right font-mono tabular-nums text-[#15803D] font-semibold">
                        +{formatQty(item.fromGodown)}
                      </td>
                      <td className="py-2 px-2 text-right font-mono tabular-nums text-slate-700">
                        -{formatQty(item.totalBatchUsage)}
                      </td>
                      <td className="py-2 pl-2 pr-3 text-right font-mono font-bold tabular-nums text-slate-950">
                        {formatQty(item.closingStock)} {item.uom}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <span className="text-xs font-semibold text-slate-700">
                WhatsApp Message Preview
              </span>
              <span className="text-[11px] text-slate-500">
                Formatted for WhatsApp bold &amp; line breaks
              </span>
            </div>
            <pre className="w-full p-3.5 rounded-xl bg-slate-50 border border-slate-200 font-mono text-xs leading-relaxed text-slate-900 whitespace-pre-wrap break-words max-h-64 overflow-y-auto">
              {messageText}
            </pre>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-4 pb-safe border-t border-slate-200 bg-white flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <button
            type="button"
            onClick={handleCopy}
            className="min-h-[46px] px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-sm font-semibold text-slate-900 inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            {copied ? (
              <>
                <Check className="w-4 h-4 text-[#15803D]" aria-hidden="true" />
                <span className="text-[#15803D]">Copied to Clipboard</span>
              </>
            ) : (
              <>
                <Copy className="w-4 h-4" aria-hidden="true" />
                <span>Copy Text</span>
              </>
            )}
          </button>

          {supportsNativeShare && (
            <button
              type="button"
              onClick={handleNativeShare}
              className="min-h-[46px] px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-sm font-semibold text-slate-900 inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Share2 className="w-4 h-4" aria-hidden="true" />
              <span>Share</span>
            </button>
          )}

          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex-1 min-h-[46px] px-4 rounded-xl bg-[#15803D] hover:bg-[#166534] text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors"
          >
            <span>Open in WhatsApp</span>
            <ExternalLink className="w-4 h-4" aria-hidden="true" />
          </a>
        </div>
      </div>
    </div>
  );
}
