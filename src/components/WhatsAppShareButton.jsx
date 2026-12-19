import React, { useState } from 'react';
import { MessageCircle, Copy, Check, ExternalLink, X, Phone } from 'lucide-react';
import { buildWhatsAppLink, normalizeWhatsAppPhone } from '../utils/whatsappUtils.js';

/**
 * Reusable WhatsApp Share & Preview Control
 * Uses standard <a target="_blank" rel="noopener noreferrer"> (no window.open)
 * plus one-click copy and editable 10-digit mobile / message preview modal.
 */
export default function WhatsAppShareButton({
  phone = '',
  message = '',
  label = 'WhatsApp',
  title = 'Send WhatsApp Message',
  compact = false,
  variant = 'emerald', // 'emerald' | 'amber' | 'rose' | 'outline'
  className = ''
}) {
  const [showPreview, setShowPreview] = useState(false);
  const [draftPhone, setDraftPhone] = useState(phone);
  const [draftMessage, setDraftMessage] = useState(message);
  const [copied, setCopied] = useState(false);

  const openModal = (e) => {
    e.stopPropagation();
    setDraftPhone(String(phone || '').replace(/\D/g, '').slice(-10));
    setDraftMessage(message || '');
    setCopied(false);
    setShowPreview(true);
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(draftMessage);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // ignore clipboard errors
    }
  };

  const variantClasses = {
    emerald: 'bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-700',
    amber: 'bg-amber-500 hover:bg-amber-600 text-slate-950 border-amber-600',
    rose: 'bg-rose-600 hover:bg-rose-700 text-white border-rose-700',
    outline: 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-300'
  }[variant] || 'bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-700';

  const normalizedPhone = normalizeWhatsAppPhone(draftPhone);
  const waHref = buildWhatsAppLink(draftPhone, draftMessage);

  return (
    <>
      <button
        type="button"
        onClick={openModal}
        title={title}
        className={
          compact
            ? `p-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 transition-colors cursor-pointer ${className}`
            : `inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${variantClasses} ${className}`
        }
      >
        <MessageCircle className={compact ? 'w-3.5 h-3.5' : 'w-3.5 h-3.5 shrink-0'} />
        {!compact && <span>{label}</span>}
      </button>

      {showPreview && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs"
          onClick={(e) => {
            e.stopPropagation();
            setShowPreview(false);
          }}
        >
          <div
            className="bg-white border border-slate-200 rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden text-left"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 bg-emerald-600 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <MessageCircle className="w-5 h-5" />
                <div>
                  <h4 className="font-extrabold text-sm">{title}</h4>
                  <p className="text-[11px] text-emerald-100">
                    Prefilled WhatsApp dispatch with 10-digit customer mobile
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowPreview(false)}
                className="p-1 rounded-lg hover:bg-emerald-700 text-white/90 cursor-pointer"
                aria-label="Close WhatsApp preview"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Customer 10-Digit Mobile Number (India +91)
                </label>
                <div className="relative">
                  <Phone className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="tel"
                    maxLength={10}
                    value={draftPhone}
                    onChange={(e) => setDraftPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                    placeholder="9840112233"
                    className="w-full pl-9 pr-24 py-2 rounded-xl border border-slate-300 font-mono font-bold text-slate-900 focus:border-emerald-500 focus:outline-none"
                  />
                  <span className="absolute right-3 top-2 text-[11px] font-mono text-slate-500">
                    +{normalizedPhone || '91...'}
                  </span>
                </div>
                {draftPhone.length > 0 && draftPhone.length !== 10 && (
                  <p className="text-[11px] text-amber-700 mt-1 font-medium">
                    Enter a valid 10-digit mobile number for direct WhatsApp routing.
                  </p>
                )}
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-bold text-slate-700">Formatted WhatsApp Message</label>
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 hover:text-emerald-900 cursor-pointer"
                  >
                    {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copied ? 'Copied!' : 'Copy Text'}</span>
                  </button>
                </div>
                <textarea
                  rows={10}
                  value={draftMessage}
                  onChange={(e) => setDraftMessage(e.target.value)}
                  className="w-full p-3 rounded-xl border border-slate-300 bg-slate-50 font-mono text-[11px] leading-relaxed text-slate-800 focus:bg-white focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowPreview(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Close
                </button>
                <a
                  href={waHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-sm transition-colors"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>Open in WhatsApp</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
