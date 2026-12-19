import React, { useState, useMemo } from 'react';
import {
  PhoneCall,
  Bot,
  X,
  Volume2,
  CheckCircle2,
  Calendar,
  Clock,
  FileText,
  Sparkles,
  Loader2,
  PhoneForwarded,
  AlertCircle
} from 'lucide-react';
import { api } from '../services/api';

const CALL_STATUS_OPTIONS = [
  'Answered',
  'No Answer',
  'Busy',
  'Switched Off',
  'Callback Requested'
];

const REMINDER_TEMPLATES = [
  { id: 'interest_due', label: 'Interest Due Reminder', badge: 'Standard' },
  { id: 'overdue_alert', label: 'Overdue Interest Alert', badge: 'Urgent' },
  { id: 'margin_call', label: 'Margin Call / Gold Rate Drop Alert', badge: 'LTV Margin' },
  { id: 'auction_notice', label: 'Final Auction Notice IVR', badge: 'Critical' }
];

export default function VoiceCallModal({
  target,
  telephonyConfig = {},
  telephonySettings = null,
  currentUser = null,
  authUser = null,
  onClose,
  onSaved
}) {
  const activeTelephony = telephonySettings || telephonyConfig || {};
  const activeUser = authUser || currentUser || null;

  const [callMode, setCallMode] = useState(target?.defaultMode === 'automated' ? 'automated' : 'manual');
  const [reminderType, setReminderType] = useState(target?.defaultReminderType || 'interest_due');
  const [language, setLanguage] = useState(activeTelephony?.default_voice_language || 'Tamil');

  const [initiating, setInitiating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [callResult, setCallResult] = useState(null);
  const [activeLogId, setActiveLogId] = useState(null);

  const [callStatus, setCallStatus] = useState('Answered');
  const [durationSeconds, setDurationSeconds] = useState('60');
  const [remarks, setRemarks] = useState('');
  const [promiseDate, setPromiseDate] = useState('');
  const [nextFollowupAt, setNextFollowupAt] = useState('');
  const [savedNotice, setSavedNotice] = useState('');

  const previewScript = useMemo(() => {
    const custName = target?.customer_name || 'Customer';
    const pledgeNo = target?.pledge_no || 'Gold Loan';
    const amt = Number(target?.due_amount || 0).toLocaleString('en-IN');
    const due = target?.due_date || 'this week';
    const comp = target?.company_name || 'MRT Gold Gold Finance';

    if (language === 'Tamil') {
      if (reminderType === 'margin_call') {
        return `வணக்கம் ${custName}, ${comp} நிறுவனத்திலிருந்து LTV பாதுகாப்பு விழிப்புணர்வு அழைப்பு. தங்க விலை சரிவு காரணமாக உங்கள் நகை கடன் எண் ${pledgeNo}-ன் அடமான பாதுகாப்பு விகிதம் குறைந்துள்ளது. கடன் பாதுகாப்பை உறுதி செய்ய அசல் தவணை மற்றும் வட்டித் தொகை ரூ.${amt}-ஐ உடனே செலுத்துமாறு கேட்டுக் கொள்கிறோம்.`;
      }
      if (reminderType === 'auction_notice') {
        return `வணக்கம் ${custName}, ${comp} நிறுவனத்திலிருந்து பேசுகிறோம். உங்கள் நகை கடன் எண் ${pledgeNo}-க்கான நிலுவைத் தொகை ரூ.${amt} நீண்ட நாட்களாக செலுத்தப்படாமல் உள்ளது. ஏல நடவடிக்கையைத் தவிர்க்க உடனடியாக கிளையைத் தொடர்பு கொண்டு செலுத்தவும்.`;
      }
      if (reminderType === 'overdue_alert') {
        return `வணக்கம் ${custName}, ${comp} நினைவூட்டல் அழைப்பு. உங்கள் நகை கடன் எண் ${pledgeNo} (${due}) காலாவதியாகி உள்ளது. அபராத வட்டியைத் தவிர்க்க ரூ.${amt} தொகையை விரைவில் செலுத்தவும்.`;
      }
      return `வணக்கம் ${custName}, ${comp} நிறுவனத்திலிருந்து அழைக்கிறோம். உங்கள் நகை கடன் எண் ${pledgeNo}-க்கான வட்டித் தொகை ரூ.${amt} செலுத்த வேண்டிய தேதி ${due}. நேரடியாகவோ UPI மூலமாகவோ செலுத்தலாம்.`;
    }

    if (reminderType === 'margin_call') {
      return `Hello ${custName}, important LTV margin call notice from ${comp}. Due to the recent gold rate drop, gold loan ${pledgeNo} requires a part-principal plus interest payment of Rs.${amt} to restore safe collateral coverage. Please visit our branch or pay via UPI promptly.`;
    }
    if (reminderType === 'auction_notice') {
      return `Hello ${custName}, urgent notice from ${comp}. Gold loan ${pledgeNo} with dues of Rs.${amt} is overdue for auction review. Please contact our branch immediately.`;
    }
    if (reminderType === 'overdue_alert') {
      return `Hello ${custName}, overdue alert from ${comp}. Gold loan ${pledgeNo} due on ${due} has pending dues of Rs.${amt}. Please settle promptly to avoid penal interest.`;
    }
    return `Hello ${custName}, courteous reminder from ${comp}. Interest dues of Rs.${amt} for gold loan ${pledgeNo} are due on ${due}. Pay at counter or via UPI.`;
  }, [language, reminderType, target]);

  const handleInitiateCall = async () => {
    setError('');
    setSavedNotice('');
    setInitiating(true);

    const cleanMobile = String(target?.mobile_number || '').replace(/[^\d+]/g, '');
    const hasLiveTelephony = Boolean(activeTelephony?.enabled && activeTelephony?.has_api_key);

    // If live telephony credentials are not configured or direct click-to-call, invoke device dialer
    if (!hasLiveTelephony || callMode === 'manual') {
      if (cleanMobile) {
        try {
          window.location.href = `tel:${cleanMobile}`;
        } catch (_) {}
      }
    }

    try {
      const res = await api.initiateVoiceCall({
        customer_id: target?.customer_id || null,
        customer_code: target?.customer_code || '',
        customer_name: target?.customer_name || '',
        mobile_number: target?.mobile_number || '',
        pledge_id: target?.pledge_id || null,
        pledge_no: target?.pledge_no || '',
        company_id: target?.company_id || null,
        call_type: callMode,
        reminder_type: reminderType,
        voice_language: language,
        due_amount: Number(target?.due_amount || 0),
        due_date: target?.due_date || ''
      });
      setCallResult(res);
      if (res?.callLog?.id) {
        setActiveLogId(res.callLog.id);
        setCallStatus(res.callLog.call_status === 'Initiated' ? 'Answered' : res.callLog.call_status);
        if (!remarks && res.callLog.remarks) {
          setRemarks(res.callLog.remarks);
        }
      }
      if (onSaved) onSaved(res.callLog);
    } catch (err) {
      setError(err.message || 'Unable to initiate voice call');
    } finally {
      setInitiating(false);
    }
  };

  const handleSaveFollowup = async (e) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      let res;
      if (activeLogId) {
        res = await api.updateVoiceCallLog(activeLogId, {
          call_status: callStatus,
          duration_seconds: Number(durationSeconds || 0),
          remarks,
          promise_to_pay_date: promiseDate,
          next_followup_at: nextFollowupAt
        });
      } else {
        res = await api.saveVoiceCallLog({
          customer_id: target?.customer_id || null,
          customer_code: target?.customer_code || '',
          customer_name: target?.customer_name || '',
          mobile_number: target?.mobile_number || '',
          pledge_id: target?.pledge_id || null,
          pledge_no: target?.pledge_no || '',
          company_id: target?.company_id || null,
          call_type: callMode,
          reminder_type: callMode === 'automated' ? reminderType : 'direct_call',
          voice_language: language,
          call_status: callStatus,
          duration_seconds: Number(durationSeconds || 0),
          remarks,
          promise_to_pay_date: promiseDate,
          next_followup_at: nextFollowupAt
        });
      }
      setSavedNotice(res?.message || 'Call log & follow-up remarks recorded.');
      if (onSaved) onSaved(res?.callLog);
      setTimeout(() => {
        if (onClose) onClose();
      }, 650);
    } catch (err) {
      setError(err.message || 'Failed to save call log.');
    } finally {
      setSaving(false);
    }
  };

  if (!target) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4 overflow-y-auto">
      <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 w-full max-w-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200 my-auto">
        {/* Header */}
        <div className="bg-gradient-to-r from-[#0B1B3B] via-[#132C60] to-[#1D428A] px-6 py-4 text-white flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-amber-400/20 border border-amber-300/40 flex items-center justify-center text-amber-300">
              <PhoneCall className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-extrabold tracking-tight">Voice Call & Follow-up Desk</h3>
              <p className="text-xs text-blue-200 font-medium">
                {target.customer_name} ({target.customer_code || `ID-${target.customer_id}`}) · {target.mobile_number}
                {target.pledge_no ? ` · Loan ${target.pledge_no}` : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center transition"
            aria-label="Close voice call modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5 max-h-[82vh] overflow-y-auto">
          {/* Customer Quick Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 border border-slate-200/80 rounded-2xl p-3.5 text-xs">
            <div>
              <span className="text-slate-400 font-semibold block">Customer</span>
              <span className="font-bold text-slate-900 truncate block">{target.customer_name}</span>
            </div>
            <div>
              <span className="text-slate-400 font-semibold block">Mobile No</span>
              {target.mobile_number ? (
                <a
                  href={`tel:${String(target.mobile_number).replace(/[^\d+]/g, '')}`}
                  className="font-bold text-blue-700 hover:text-blue-900 hover:underline flex items-center gap-1"
                  title="Click to dial on phone or computer"
                >
                  <span>{target.mobile_number}</span>
                  <PhoneForwarded className="w-3 h-3 text-emerald-600" />
                </a>
              ) : (
                <span className="font-bold text-slate-400">N/A</span>
              )}
            </div>
            <div>
              <span className="text-slate-400 font-semibold block">Linked Pledge</span>
              <span className="font-bold text-slate-900">{target.pledge_no || 'General Follow-up'}</span>
            </div>
            <div>
              <span className="text-slate-400 font-semibold block">Pending Dues</span>
              <span className="font-extrabold text-rose-600">
                ₹{Number(target.due_amount || 0).toLocaleString('en-IN')}
              </span>
            </div>
          </div>

          {/* Mode Selector Tabs */}
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setCallMode('manual')}
              className={`flex items-center gap-3 p-3.5 rounded-2xl border text-left transition ${
                callMode === 'manual'
                  ? 'bg-blue-50 border-blue-500 ring-2 ring-blue-500/20 text-blue-950'
                  : 'bg-white border-slate-200 hover:bg-slate-50 text-slate-700'
              }`}
            >
              <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${callMode === 'manual' ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-500'}`}>
                <PhoneForwarded className="w-4 h-4" />
              </div>
              <div>
                <div className="text-sm font-bold">Direct Click-to-Call</div>
                <div className="text-[11px] text-slate-500 font-medium">
                  Bridge agent via {telephonyConfig?.provider || 'Exotel / Twilio'}
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setCallMode('automated')}
              className={`flex items-center gap-3 p-3.5 rounded-2xl border text-left transition ${
                callMode === 'automated'
                  ? 'bg-amber-50 border-amber-500 ring-2 ring-amber-500/20 text-amber-950'
                  : 'bg-white border-slate-200 hover:bg-slate-50 text-slate-700'
              }`}
            >
              <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${callMode === 'automated' ? 'bg-amber-500 text-white' : 'bg-slate-100 text-slate-500'}`}>
                <Bot className="w-4 h-4" />
              </div>
              <div>
                <div className="text-sm font-bold">Automated Voice Reminder</div>
                <div className="text-[11px] text-slate-500 font-medium">
                  Tamil / English IVR TTS Dispatch
                </div>
              </div>
            </button>
          </div>

          {/* Automated IVR Controls */}
          {callMode === 'automated' && (
            <div className="rounded-2xl bg-amber-50/70 border border-amber-200/80 p-4 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">IVR Reminder Template</label>
                  <select
                    value={reminderType}
                    onChange={(e) => setReminderType(e.target.value)}
                    className="w-full rounded-xl border border-amber-300 bg-white px-3 py-2 text-sm font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-400"
                  >
                    {REMINDER_TEMPLATES.map((tpl) => (
                      <option key={tpl.id} value={tpl.id}>
                        {tpl.label} ({tpl.badge})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Voice Language</label>
                  <div className="flex gap-2">
                    {['Tamil', 'English'].map((lang) => (
                      <button
                        key={lang}
                        type="button"
                        onClick={() => setLanguage(lang)}
                        className={`flex-1 py-2 rounded-xl text-xs font-bold border transition ${
                          language === lang
                            ? 'bg-[#0B1B3B] text-white border-[#0B1B3B]'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        {lang === 'Tamil' ? 'தமிழ் (Tamil)' : 'English'}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="bg-white rounded-xl p-3 border border-amber-200/80">
                <div className="flex items-center gap-1.5 text-[11px] font-bold text-amber-800 uppercase tracking-wider mb-1">
                  <Volume2 className="w-3.5 h-3.5" /> Automated Voice Script Preview
                </div>
                <p className="text-xs leading-relaxed text-slate-700 font-medium">{previewScript}</p>
              </div>
            </div>
          )}

          {/* Trigger Call Action Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-900 text-white rounded-2xl p-4">
            <div className="text-xs">
              <div className="font-bold flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                Cloud Telephony: {activeTelephony?.provider || 'Exotel'}
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                  activeTelephony?.enabled && activeTelephony?.has_api_key
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : 'bg-amber-500/20 text-amber-300'
                }`}>
                  {activeTelephony?.enabled && activeTelephony?.has_api_key ? 'Live API Active' : 'Native tel: Dialer + Follow-up Log'}
                </span>
              </div>
              <p className="text-slate-300 mt-0.5">
                Caller ID: {activeTelephony?.caller_id || '+91-44-4000-3600'} · Configure live credentials anytime in Settings.
              </p>
            </div>
            <div className="flex items-center gap-2">
              {target.mobile_number && (
                <a
                  href={`tel:${String(target.mobile_number).replace(/[^\d+]/g, '')}`}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-semibold transition"
                  title="Direct tel: trigger to open phone dialer app"
                >
                  <PhoneCall className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Dialer (tel:)</span>
                </a>
              )}
              <button
                type="button"
                onClick={handleInitiateCall}
                disabled={initiating}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-white font-bold text-xs shadow-lg shadow-emerald-900/30 disabled:opacity-60 transition cursor-pointer"
              >
                {initiating ? <Loader2 className="w-4 h-4 animate-spin" /> : <PhoneCall className="w-4 h-4" />}
                {initiating
                  ? 'Connecting...'
                  : callMode === 'automated'
                    ? 'Trigger Voice Reminder'
                    : 'Initiate Click-to-Call'}
              </button>
            </div>
          </div>

          {callResult && (
            <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-3.5 flex items-start gap-2.5 text-xs text-emerald-900">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <div>
                <div className="font-bold">{callResult.message}</div>
                <div className="text-emerald-700 mt-0.5">
                  Session ID: <span className="font-mono font-bold">{callResult.callLog?.call_session_id}</span> · Update call status & follow-up remarks below.
                </div>
              </div>
            </div>
          )}

          {error && (
            <div className="rounded-2xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-700 font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" /> {error}
            </div>
          )}

          {savedNotice && (
            <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-800 font-bold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" /> {savedNotice}
            </div>
          )}

          {/* Call Log & Follow-up Remarks Form */}
          <form onSubmit={handleSaveFollowup} className="space-y-4 border-t border-slate-200 pt-4">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                <FileText className="w-4 h-4 text-indigo-600" />
                Call Log & Follow-up Remarks
              </h4>
              <span className="text-[11px] font-semibold text-slate-500">
                Staff: <strong className="text-slate-700">{currentUser?.full_name || 'Logged-in Staff'}</strong>
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Call Status</label>
                <select
                  value={callStatus}
                  onChange={(e) => setCallStatus(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  {CALL_STATUS_OPTIONS.map((status) => (
                    <option key={status} value={status}>
                      {status}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Call Duration (Seconds)</label>
                <input
                  type="number"
                  min="0"
                  max="3600"
                  value={durationSeconds}
                  onChange={(e) => setDurationSeconds(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5 text-emerald-600" /> Customer Promise-to-Pay Date
                </label>
                <input
                  type="date"
                  value={promiseDate}
                  onChange={(e) => setPromiseDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 text-amber-600" /> Next Follow-up Date & Time
                </label>
                <input
                  type="datetime-local"
                  value={nextFollowupAt}
                  onChange={(e) => setNextFollowupAt(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Staff Remarks / Outcome Notes</label>
              <textarea
                rows={3}
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                placeholder="e.g., Customer answered, agreed to pay interest via UPI by Friday evening..."
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-full border border-slate-300 text-slate-700 text-xs font-bold hover:bg-slate-50 transition"
              >
                Close
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#0B1B3B] hover:bg-[#163063] text-white text-xs font-bold shadow-md disabled:opacity-60 transition cursor-pointer"
              >
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                {activeLogId ? 'Update Call Log & Remarks' : 'Save Call Log & Follow-up'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
