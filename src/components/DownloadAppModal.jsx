import React, { useState, useEffect } from 'react';
import {
  Smartphone,
  Download,
  QrCode,
  CheckCircle2,
  Copy,
  ExternalLink,
  ShieldCheck,
  AlertCircle,
  X,
  Share2,
  HardDrive,
  Cpu,
  Layers,
  Sparkles,
  Zap,
  Globe
} from 'lucide-react';
import QRCode from 'qrcode';

export default function DownloadAppModal({ isOpen, onClose, deferredPrompt = null, customerAppEnabled = true }) {
  const [activeTab, setActiveTab] = useState('apk'); // 'apk' | 'pwa'
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [copied, setCopied] = useState(false);
  const [isInstallingPwa, setIsInstallingPwa] = useState(false);
  const [pwaInstalled, setPwaInstalled] = useState(false);

  const downloadUrl = typeof window !== 'undefined'
    ? `${window.location.origin}/downloads/MRT Gold-Admin.apk`
    : '/downloads/MRT Gold-Admin.apk';

  // Generate Phone QR code for instant phone camera scanning
  useEffect(() => {
    if (!isOpen) return;
    let isMounted = true;
    QRCode.toDataURL(downloadUrl, {
      width: 220,
      margin: 2,
      color: {
        dark: '#071738',
        light: '#FFFFFF'
      }
    })
      .then((url) => {
        if (isMounted) setQrDataUrl(url);
      })
      .catch((err) => console.warn('QR code generation notice:', err));

    return () => {
      isMounted = false;
    };
  }, [isOpen, downloadUrl]);

  // Check if already running in standalone PWA mode
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const isStandalone =
        window.matchMedia('(display-mode: standalone)').matches ||
        window.navigator.standalone === true;
      if (isStandalone) setPwaInstalled(true);
    }
  }, []);

  const handleCopyLink = () => {
    try {
      navigator.clipboard.writeText(downloadUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 3000);
    } catch {
      // fallback
    }
  };

  const handleTriggerPwaInstall = async () => {
    const promptEvent = deferredPrompt || window.deferredPwaPrompt;
    if (!promptEvent) {
      alert('PWA installation is supported directly in your browser menu (e.g. Chrome "Install app" or Safari "Add to Home Screen").');
      return;
    }
    setIsInstallingPwa(true);
    try {
      promptEvent.prompt();
      const choice = await promptEvent.userChoice;
      if (choice.outcome === 'accepted') {
        setPwaInstalled(true);
      }
    } catch (err) {
      console.warn('PWA install prompt error:', err);
    } finally {
      setIsInstallingPwa(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="download-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#050E23]/75 backdrop-blur-md overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-2xl bg-white rounded-3xl shadow-[0_25px_70px_-15px_rgba(4,13,30,0.65)] border border-amber-300/40 overflow-hidden my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header Ribbon */}
        <div className="bg-gradient-to-r from-[#071738] via-[#0D2456] to-[#0A1A3E] px-6 py-5 text-white flex items-center justify-between border-b border-white/10">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-amber-400 to-yellow-300 p-0.5 shadow-md shadow-amber-500/30 shrink-0">
              <div className="w-full h-full bg-[#071738] rounded-[14px] flex items-center justify-center">
                <Smartphone className="w-5 h-5 text-amber-400" />
              </div>
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 id="download-modal-title" className="text-lg font-black tracking-tight text-white">
                  MRT Gold Admin Mobile
                </h2>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-amber-400 text-slate-950">
                  Android APK
                </span>
              </div>
              <p className="text-xs text-slate-300/90 font-medium">
                Install on your smartphone or tablet for portable vault operations &amp; appraisal
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            aria-label="Close download dialog"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Toggle Navigation */}
        <div className="px-6 pt-4 bg-slate-50/90 border-b border-slate-200/80 flex items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('apk')}
            className={`px-4 py-2.5 text-xs font-bold rounded-t-xl transition-all cursor-pointer flex items-center gap-2 border-b-2 ${
              activeTab === 'apk'
                ? 'bg-white text-[#071738] border-[#D4A017] shadow-xs'
                : 'text-slate-600 hover:text-slate-900 border-transparent'
            }`}
          >
            <Smartphone className="w-4 h-4 text-amber-600" />
            <span>Android APK Package</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('pwa')}
            className={`px-4 py-2.5 text-xs font-bold rounded-t-xl transition-all cursor-pointer flex items-center gap-2 border-b-2 ${
              activeTab === 'pwa'
                ? 'bg-white text-[#071738] border-[#D4A017] shadow-xs'
                : 'text-slate-600 hover:text-slate-900 border-transparent'
            }`}
          >
            <Zap className="w-4 h-4 text-amber-600" />
            <span>Progressive Web App (PWA)</span>
          </button>
        </div>

        {/* Tab Content */}
        <div className="p-6 max-h-[75vh] overflow-y-auto space-y-6">
          {activeTab === 'apk' ? (
            <div className="space-y-6">
              {/* Top Banner Card: Direct APK Download Button + Specs */}
              <div className="p-5 rounded-2xl bg-gradient-to-br from-amber-500/10 via-amber-50/70 to-slate-50 border border-amber-300/40 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <h3 className="text-base font-extrabold text-[#071738] flex items-center gap-2">
                      <Smartphone className="w-4 h-4 text-amber-600 shrink-0" />
                      Direct Android APK Download
                    </h3>
                    <p className="text-xs text-slate-600 mt-0.5">
                      Installable on Android phones, tablets, and POS devices without Google Play restrictions.
                    </p>
                  </div>

                  {/* Big Gold Download APK Buttons (Admin + Customer) */}
                  <div className="flex flex-col gap-2 shrink-0">
                    <a
                      href="/downloads/MRT Gold-Admin.apk"
                      download="MRT Gold-Admin.apk"
                      className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 font-black text-xs shadow-md shadow-amber-500/25 border border-amber-400/50 transition-all transform active:scale-95 text-center"
                    >
                      <Download className="w-4 h-4 text-slate-950" />
                      <span>Download Admin App (APK)</span>
                    </a>
                    {customerAppEnabled !== false && (
                      <a
                        href="/downloads/MRT Gold-customer.apk"
                        download="MRT Gold-customer.apk"
                        className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs shadow-md transition-all transform active:scale-95 text-center"
                      >
                        <Download className="w-4 h-4 text-white" />
                        <span>Download Customer App (APK)</span>
                      </a>
                    )}
                  </div>
                </div>

                {/* Technical Specs Pill Matrix */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-amber-300/30 text-xs">
                  <div className="p-2 rounded-xl bg-white/80 border border-slate-200/80">
                    <span className="text-[10px] uppercase font-bold text-slate-600 block">Package</span>
                    <span className="font-mono font-bold text-slate-900 truncate block">com.MRT Gold.admin</span>
                  </div>
                  <div className="p-2 rounded-xl bg-white/80 border border-slate-200/80">
                    <span className="text-[10px] uppercase font-bold text-slate-600 block">Version</span>
                    <span className="font-bold text-slate-900 block">v2.4.0 (Build 240)</span>
                  </div>
                  <div className="p-2 rounded-xl bg-white/80 border border-slate-200/80">
                    <span className="text-[10px] uppercase font-bold text-slate-600 block">Platform</span>
                    <span className="font-bold text-slate-900 block">Android 8.0 to 14+</span>
                  </div>
                  <div className="p-2 rounded-xl bg-white/80 border border-slate-200/80">
                    <span className="text-[10px] uppercase font-bold text-slate-600 block">Arch</span>
                    <span className="font-bold text-slate-900 block">Universal (arm64/x86)</span>
                  </div>
                </div>
              </div>

              {/* QR Code & Phone Camera Scanning Section */}
              <div className="flex flex-col sm:flex-row items-center gap-5 p-4 rounded-2xl bg-slate-50 border border-slate-200">
                <div className="w-36 h-36 bg-white p-2 rounded-xl border border-slate-200 shadow-xs flex items-center justify-center shrink-0">
                  {qrDataUrl ? (
                    <img
                      src={qrDataUrl}
                      alt="Scan to Download MRT Gold APK"
                      className="w-full h-full object-contain"
                    />
                  ) : (
                    <div className="text-center text-xs text-slate-400">Loading QR...</div>
                  )}
                </div>

                <div className="space-y-2 text-center sm:text-left flex-1 min-w-0">
                  <div className="flex items-center justify-center sm:justify-start gap-2">
                    <QrCode className="w-4 h-4 text-amber-600 shrink-0" />
                    <h4 className="text-sm font-extrabold text-[#071738]">Scan With Phone Camera</h4>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Point your mobile device&apos;s camera at this QR code to download and install the APK directly to your phone.
                  </p>
                  <div className="pt-1 flex flex-wrap items-center justify-center sm:justify-start gap-2">
                    <button
                      type="button"
                      onClick={handleCopyLink}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-xs font-bold text-slate-800 transition-colors cursor-pointer"
                    >
                      {copied ? (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                          <span className="text-emerald-700">Link Copied!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5 text-slate-600" />
                          <span>Copy Download Link</span>
                        </>
                      )}
                    </button>
                    <span className="text-[11px] font-mono text-slate-600 truncate max-w-[200px]">
                      {downloadUrl}
                    </span>
                  </div>
                </div>
              </div>

              {/* 3-Step Installation Guide */}
              <div className="space-y-3">
                <h4 className="text-xs font-black uppercase tracking-wider text-slate-600">
                  Quick 3-Step Android Installation Guide
                </h4>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div className="p-3.5 rounded-xl bg-white border border-slate-200/90 shadow-xs space-y-1">
                    <div className="w-6 h-6 rounded-full bg-amber-100 text-amber-800 font-black flex items-center justify-center text-xs">
                      1
                    </div>
                    <span className="font-extrabold text-[#071738] block pt-1">Tap Download</span>
                    <p className="text-slate-600 text-[11px] leading-relaxed">
                      Tap the gold button above or scan the QR code to save <strong className="text-slate-800">MRT Gold-Admin.apk</strong> to your device.
                    </p>
                  </div>

                  <div className="p-3.5 rounded-xl bg-white border border-slate-200/90 shadow-xs space-y-1">
                    <div className="w-6 h-6 rounded-full bg-amber-100 text-amber-800 font-black flex items-center justify-center text-xs">
                      2
                    </div>
                    <span className="font-extrabold text-[#071738] block pt-1">Allow Install</span>
                    <p className="text-slate-600 text-[11px] leading-relaxed">
                      Tap open on the downloaded file. If prompted, toggle <strong className="text-slate-800">&quot;Allow from this source&quot;</strong> in Android Settings.
                    </p>
                  </div>

                  <div className="p-3.5 rounded-xl bg-white border border-slate-200/90 shadow-xs space-y-1">
                    <div className="w-6 h-6 rounded-full bg-amber-100 text-amber-800 font-black flex items-center justify-center text-xs">
                      3
                    </div>
                    <span className="font-extrabold text-[#071738] block pt-1">Sign In &amp; Work</span>
                    <p className="text-slate-600 text-[11px] leading-relaxed">
                      Tap &quot;Install&quot; and launch MRT Gold. Log in with your staff username and start managing gold loans instantly!
                    </p>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-6">
              {/* PWA One-Tap Install Banner */}
              <div className="p-5 rounded-2xl bg-gradient-to-br from-indigo-50/80 via-white to-amber-50/60 border border-indigo-200/80 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-indigo-600" />
                      <h3 className="text-base font-extrabold text-[#071738]">
                        Progressive Web App (PWA)
                      </h3>
                      {pwaInstalled && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
                          Installed
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-600">
                      Runs in a native full-screen window with zero install size, offline caching, and instant startup.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={handleTriggerPwaInstall}
                    disabled={pwaInstalled || isInstallingPwa}
                    className={`inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl font-black text-sm shadow-md transition-all transform active:scale-95 shrink-0 cursor-pointer ${
                      pwaInstalled
                        ? 'bg-emerald-600 text-white cursor-default'
                        : 'bg-[#071738] hover:bg-[#0D2456] text-amber-300 border border-amber-300/40 shadow-slate-900/20'
                    }`}
                  >
                    {isInstallingPwa ? (
                      <span>Opening Prompt...</span>
                    ) : pwaInstalled ? (
                      <>
                        <CheckCircle2 className="w-4 h-4 text-white" />
                        <span>Installed on Device</span>
                      </>
                    ) : (
                      <>
                        <Zap className="w-4 h-4 text-amber-400" />
                        <span>Install Web App Now</span>
                      </>
                    )}
                  </button>
                </div>

                {/* Features List */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2 border-t border-indigo-100 text-xs">
                  <div className="flex items-center gap-2 text-slate-700">
                    <CheckCircle2 className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                    <span>Works on iOS, Android &amp; PC</span>
                  </div>
                  <div className="flex items-center gap-2 text-slate-700">
                    <CheckCircle2 className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                    <span>Full-Screen Native Feel</span>
                  </div>
                  <div className="flex items-center gap-2 text-slate-700">
                    <CheckCircle2 className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                    <span>Automatic Cloud Updates</span>
                  </div>
                </div>
              </div>

              {/* Browser-Specific Instructions */}
              <div className="space-y-3">
                <h4 className="text-xs font-black uppercase tracking-wider text-slate-600">
                  Manual Install Instructions
                </h4>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                    <span className="font-extrabold text-[#071738] flex items-center gap-1.5">
                      <Globe className="w-3.5 h-3.5 text-amber-600" />
                      Google Chrome (Android / Desktop)
                    </span>
                    <ol className="list-decimal pl-4 space-y-1 text-slate-600 text-[11px]">
                      <li>Tap the three dots menu (⋮) in the top-right corner.</li>
                      <li>Select <strong className="text-slate-800">&quot;Install app&quot;</strong> or <strong className="text-slate-800">&quot;Add to Home screen&quot;</strong>.</li>
                      <li>Tap &quot;Install&quot; to pin MRT Gold to your home screen.</li>
                    </ol>
                  </div>

                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                    <span className="font-extrabold text-[#071738] flex items-center gap-1.5">
                      <Share2 className="w-3.5 h-3.5 text-indigo-600" />
                      Safari (iPhone / iPad / Mac)
                    </span>
                    <ol className="list-decimal pl-4 space-y-1 text-slate-600 text-[11px]">
                      <li>Tap the <strong className="text-slate-800">Share</strong> icon (square with arrow up) at the bottom.</li>
                      <li>Scroll down and tap <strong className="text-slate-800">&quot;Add to Home Screen&quot;</strong>.</li>
                      <li>Tap &quot;Add&quot; in the top-right corner to finish.</li>
                    </ol>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 bg-slate-100 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
          <div className="flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>Verified Secure · Official MRT Gold Gold ERP Release</span>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-xl bg-white border border-slate-300 hover:bg-slate-200 text-slate-700 font-bold transition-colors cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
