import React, { useState, useEffect, useRef } from 'react';
import { 
  Camera, 
  X, 
  Barcode, 
  CheckCircle2, 
  AlertCircle, 
  RefreshCw, 
  FlipHorizontal, 
  Zap, 
  ZapOff, 
  Eye, 
  CreditCard, 
  Coins, 
  Building2, 
  Search,
  Sparkles,
  Volume2
} from 'lucide-react';
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode';

export default function BarcodeScannerModal({ 
  isOpen, 
  onClose, 
  pledges = [], 
  onSelectPledge,
  onBarcodeMatched = null
}) {
  const [scanning, setScanning] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [cameras, setCameras] = useState([]);
  const [selectedCameraId, setSelectedCameraId] = useState('');
  const [detectedPacket, setDetectedPacket] = useState(null);
  const [scannedCode, setScannedCode] = useState('');
  const [manualInput, setManualInput] = useState('');
  const [torchOn, setTorchOn] = useState(false);
  const [hasTorch, setHasTorch] = useState(false);

  const html5QrCodeRef = useRef(null);
  const readerElementId = 'MRT Gold-barcode-reader';

  // Sound beep on scan
  const playBeep = () => {
    try {
      const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, audioCtx.currentTime); // 880Hz A5 beep
      gain.gain.setValueAtTime(0.15, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.15);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + 0.16);
    } catch {
      // Audio context might be restricted, ignore
    }
  };

  // Find pledge from code
  const lookupPledge = (code) => {
    if (!code) return null;
    const clean = code.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');

    // Match exact pledge_no, barcode, customer_code, or numeric serial
    return pledges.find(p => {
      const pNo = (p.pledge_no || '').toUpperCase();
      const bCode = (p.packet_barcode || '').toUpperCase();
      const cCode = (p.customer_code || '').toUpperCase();
      return (
        pNo === clean ||
        bCode === clean ||
        cCode === clean ||
        (pNo && clean.includes(pNo)) ||
        (pNo && pNo.includes(clean)) ||
        (bCode && bCode.includes(clean))
      );
    });
  };

  const handleBarcodeDetected = (decodedText) => {
    if (!decodedText) return;
    playBeep();
    setScannedCode(decodedText);

    const found = lookupPledge(decodedText);
    if (found) {
      stopScanner();
      if (typeof onBarcodeMatched === 'function') {
        onBarcodeMatched(found);
        if (typeof onClose === 'function') onClose();
        return;
      }
      setDetectedPacket(found);
    } else {
      // Still show code even if not in DB yet
      setDetectedPacket({
        isUnregistered: true,
        scannedCode: decodedText
      });
      stopScanner();
    }
  };

  const startScanner = async (cameraId = null) => {
    setCameraError('');
    setDetectedPacket(null);

    try {
      if (!html5QrCodeRef.current) {
        html5QrCodeRef.current = new Html5Qrcode(readerElementId, {
          formatsToSupport: [
            Html5QrcodeSupportedFormats.CODE_128,
            Html5QrcodeSupportedFormats.CODE_39,
            Html5QrcodeSupportedFormats.EAN_13,
            Html5QrcodeSupportedFormats.EAN_8,
            Html5QrcodeSupportedFormats.UPC_A,
            Html5QrcodeSupportedFormats.QR_CODE
          ],
          verbose: false
        });
      }

      const availableCameras = await Html5Qrcode.getCameras();
      setCameras(availableCameras);

      let targetCamId = cameraId;
      if (!targetCamId && availableCameras.length > 0) {
        // Prefer back / environment camera for barcode labels
        const backCam = availableCameras.find(c => 
          c.label.toLowerCase().includes('back') || 
          c.label.toLowerCase().includes('rear') || 
          c.label.toLowerCase().includes('environment')
        );
        targetCamId = backCam ? backCam.id : availableCameras[0].id;
        setSelectedCameraId(targetCamId);
      }

      const config = {
        fps: 15,
        qrbox: { width: 300, height: 160 },
        aspectRatio: 1.777778
      };

      await html5QrCodeRef.current.start(
        targetCamId ? { deviceId: { exact: targetCamId } } : { facingMode: 'environment' },
        config,
        (decodedText) => {
          handleBarcodeDetected(decodedText);
        },
        () => {
          // Continuous frame parsing error (normal during searching)
        }
      );

      setScanning(true);

      // Check torch capability
      try {
        const capabilities = html5QrCodeRef.current.getRunningTrackCapabilities();
        if (capabilities && capabilities.torch) {
          setHasTorch(true);
        }
      } catch {
        // Torch not available on some devices
      }
    } catch (err) {
      console.warn('Camera initiation failed:', err);
      setCameraError(
        err.message || 'Unable to access device camera. Please grant camera permission or use manual barcode entry below.'
      );
      setScanning(false);
    }
  };

  const stopScanner = async () => {
    if (html5QrCodeRef.current && html5QrCodeRef.current.isScanning) {
      try {
        await html5QrCodeRef.current.stop();
      } catch {
        // Ignore stop error
      }
    }
    setScanning(false);
  };

  const toggleTorch = async () => {
    if (html5QrCodeRef.current && hasTorch) {
      try {
        await html5QrCodeRef.current.applyVideoConstraints({
          advanced: [{ torch: !torchOn }]
        });
        setTorchOn(!torchOn);
      } catch {
        // Ignore
      }
    }
  };

  const handleManualSearch = (e) => {
    e.preventDefault();
    if (!manualInput.trim()) return;
    handleBarcodeDetected(manualInput.trim());
  };

  const handleSwitchCamera = async (newCamId) => {
    setSelectedCameraId(newCamId);
    await stopScanner();
    await startScanner(newCamId);
  };

  useEffect(() => {
    if (isOpen) {
      // Delay slightly for DOM mount of reader element
      const timer = setTimeout(() => {
        startScanner();
      }, 250);
      return () => {
        clearTimeout(timer);
        stopScanner();
      };
    } else {
      stopScanner();
      setDetectedPacket(null);
      setScannedCode('');
    }
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs animate-in fade-in">
      <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-xl shadow-2xl overflow-hidden my-4 flex flex-col max-h-[92vh]">
        {/* Modal Top Header */}
        <div className="flex items-center justify-between p-4 bg-slate-50 border-b border-slate-200">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-amber-100 text-amber-700 flex items-center justify-center font-bold border border-amber-200">
              <Barcode className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
                Live Camera Barcode Scanner
                <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-mono font-bold border border-amber-200">
                  CAMERA ACCESS
                </span>
              </h3>
              <p className="text-[11px] text-slate-500">
                Scan gold packet label (பார்கோடு ஸ்கேன்) for instant desk retrieval
              </p>
            </div>
          </div>

          <button
            onClick={() => {
              stopScanner();
              onClose();
            }}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-5 space-y-4 overflow-y-auto flex-1">
          {/* Scanner Viewport Section */}
          <div className="relative rounded-xl overflow-hidden bg-slate-900 border-2 border-dashed border-amber-400/80 min-h-[220px] flex flex-col items-center justify-center shadow-inner">
            {/* The element where html5-qrcode attaches video */}
            <div id={readerElementId} className="w-full h-full max-w-md mx-auto" />

            {/* Visual Laser Scanning Animation Overlay when active */}
            {scanning && (
              <div className="absolute inset-0 pointer-events-none flex flex-col justify-between p-6">
                <div className="flex justify-between">
                  <div className="w-6 h-6 border-t-2 border-l-2 border-amber-400" />
                  <div className="w-6 h-6 border-t-2 border-r-2 border-amber-400" />
                </div>

                {/* Laser Bar */}
                <div className="w-full h-0.5 bg-gradient-to-r from-transparent via-amber-400 to-transparent shadow-[0_0_12px_rgba(251,191,36,0.9)] animate-pulse" />

                <div className="flex justify-between">
                  <div className="w-6 h-6 border-b-2 border-l-2 border-amber-400" />
                  <div className="w-6 h-6 border-b-2 border-r-2 border-amber-400" />
                </div>
              </div>
            )}

            {/* Error or Fallback Message if camera unavailable */}
            {cameraError && (
              <div className="p-4 text-center max-w-sm space-y-2 bg-slate-900/90 rounded-lg">
                <div className="w-10 h-10 rounded-full bg-amber-500/20 text-amber-400 flex items-center justify-center mx-auto">
                  <Camera className="w-5 h-5" />
                </div>
                <h4 className="text-xs font-bold text-slate-100">Camera Access Notice</h4>
                <p className="text-[11px] text-slate-300 leading-relaxed">
                  {cameraError}
                </p>
                <button
                  type="button"
                  onClick={() => startScanner()}
                  className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold inline-flex items-center gap-1 mt-1 shadow-xs"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Retry Camera
                </button>
              </div>
            )}
          </div>

          {/* Camera Controls Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2">
              {cameras.length > 1 && (
                <div className="flex items-center gap-1.5 bg-slate-100 rounded-lg px-2.5 py-1.5 border border-slate-300">
                  <FlipHorizontal className="w-3.5 h-3.5 text-slate-500" />
                  <select
                    value={selectedCameraId}
                    onChange={(e) => handleSwitchCamera(e.target.value)}
                    className="bg-transparent text-slate-800 text-[11px] focus:outline-none font-medium"
                  >
                    {cameras.map(c => (
                      <option key={c.id} value={c.id} className="bg-white text-slate-800">
                        {c.label || `Camera ${c.id.slice(0, 5)}`}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {hasTorch && (
                <button
                  type="button"
                  onClick={toggleTorch}
                  className={`p-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1 transition-all ${
                    torchOn 
                      ? 'bg-amber-500 text-white border-amber-600 font-bold shadow-xs' 
                      : 'bg-slate-100 text-slate-700 border-slate-300 hover:bg-slate-200'
                  }`}
                  title="Toggle Flashlight / Torch"
                >
                  {torchOn ? <Zap className="w-3.5 h-3.5" /> : <ZapOff className="w-3.5 h-3.5" />}
                  <span>Torch</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              {scanning ? (
                <span className="text-[11px] text-emerald-700 font-bold flex items-center gap-1 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-200">
                  <span className="relative flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-500 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-600"></span>
                  </span>
                  Align packet barcode in frame
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => startScanner(selectedCameraId)}
                  className="text-xs text-amber-800 hover:text-amber-900 font-bold flex items-center gap-1 bg-amber-50 px-2 py-1 rounded border border-amber-200"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Start Scanner
                </button>
              )}
            </div>
          </div>

          {/* Result Card: When a Packet is Recognized */}
          {detectedPacket && (
            <div className="p-4 rounded-xl bg-emerald-50/70 border-2 border-emerald-300 space-y-3 animate-in zoom-in-95 duration-200 shadow-sm">
              <div className="flex items-start justify-between gap-3 border-b border-emerald-200 pb-2.5">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold border border-emerald-300">
                    <CheckCircle2 className="w-5 h-5" />
                  </div>
                  <div>
                    <span className="text-[10px] text-emerald-800 font-bold uppercase tracking-wider block">
                      Packet Identified Successfully
                    </span>
                    <h4 className="font-mono font-extrabold text-base text-slate-900">
                      {detectedPacket.pledge_no || detectedPacket.scannedCode}
                    </h4>
                  </div>
                </div>

                {detectedPacket.status && (
                  <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                    detectedPacket.status === 'repledged'
                      ? 'bg-blue-100 text-blue-800 border border-blue-200'
                      : detectedPacket.status === 'closed'
                        ? 'bg-slate-200 text-slate-700 border border-slate-300'
                        : 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                  }`}>
                    {detectedPacket.status === 'repledged' ? 'Bank Repledged' : detectedPacket.status === 'closed' ? 'Closed' : 'In Shop Vault'}
                  </span>
                )}
              </div>

              {!detectedPacket.isUnregistered ? (
                <>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs font-mono">
                    <div className="p-2.5 rounded-lg bg-white border border-slate-200 shadow-2xs">
                      <span className="text-[10px] text-slate-500 block font-sans font-medium">Borrower:</span>
                      <span className="font-bold text-slate-900 block truncate">{detectedPacket.customer_name}</span>
                      <span className="text-[10px] text-slate-500">{detectedPacket.customer_phone}</span>
                    </div>

                    <div className="p-2.5 rounded-lg bg-white border border-slate-200 shadow-2xs">
                      <span className="text-[10px] text-slate-500 block font-sans font-medium">Net Gold Wt:</span>
                      <span className="font-bold text-amber-800 block">
                        {Number(detectedPacket.net_weight).toFixed(3)}g ({detectedPacket.purity_karat || '22K'})
                      </span>
                      <span className="text-[10px] text-slate-500 truncate block">{detectedPacket.item_summary}</span>
                    </div>

                    <div className="p-2.5 rounded-lg bg-white border border-slate-200 shadow-2xs col-span-2 sm:col-span-1">
                      <span className="text-[10px] text-slate-500 block font-sans font-medium">Loan Principal:</span>
                      <span className="font-bold text-emerald-700 block text-sm">
                        ₹{Number(detectedPacket.current_principal_balance).toLocaleString()}
                      </span>
                      <span className="text-[10px] text-slate-500">{detectedPacket.vault_location}</span>
                    </div>
                  </div>

                  {/* Quick Action Triggers */}
                  <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-emerald-200">
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onSelectPledge(detectedPacket, 'view');
                      }}
                      className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold flex items-center gap-1.5 border border-slate-300 shadow-2xs"
                    >
                      <Eye className="w-3.5 h-3.5 text-amber-600" />
                      Open Pawn Ticket (ரசீது)
                    </button>

                    {detectedPacket.status !== 'closed' && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onSelectPledge(detectedPacket, 'repay');
                        }}
                        className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-xs"
                      >
                        <CreditCard className="w-3.5 h-3.5" />
                        Repay / Release Gold
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        setDetectedPacket(null);
                        startScanner(selectedCameraId);
                      }}
                      className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold shadow-2xs"
                    >
                      Scan Next Packet
                    </button>
                  </div>
                </>
              ) : (
                <div className="space-y-2 text-xs">
                  <p className="text-amber-800 font-semibold">
                    Scanned code <strong>"{detectedPacket.scannedCode}"</strong> does not match any existing pledge packet.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setDetectedPacket(null);
                      startScanner(selectedCameraId);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 text-xs font-semibold"
                  >
                    Scan Again
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Quick Item Retrieval Test Barcodes */}
          <div className="pt-2 border-t border-slate-200">
            <span className="text-[11px] font-semibold text-slate-500 block mb-1.5">
              Quick Test Barcodes (Click to simulate instant packet scan):
            </span>
            <div className="flex flex-wrap gap-1.5">
              {pledges.slice(0, 4).map(p => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => handleBarcodeDetected(p.pledge_no)}
                  className="px-2.5 py-1 rounded bg-slate-100 hover:bg-amber-100 border border-slate-200 hover:border-amber-300 text-[11px] font-mono text-slate-700 hover:text-amber-900 transition-colors flex items-center gap-1"
                >
                  <Barcode className="w-3 h-3 text-amber-600" />
                  <span>{p.pledge_no}</span>
                  <span className="text-[9px] text-slate-500">({p.customer_name?.split(' ')[0]})</span>
                </button>
              ))}
            </div>
          </div>

          {/* Manual Input Search Fallback */}
          <form onSubmit={handleManualSearch} className="flex gap-2 pt-1">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={manualInput}
                onChange={(e) => setManualInput(e.target.value)}
                placeholder="Or manually type packet ID e.g. PKT-2026-0041..."
                className="w-full bg-white border border-slate-300 rounded-lg pl-8 pr-3 py-1.5 text-xs text-slate-800 focus:border-amber-500 focus:outline-none font-mono"
              />
            </div>
            <button
              type="submit"
              className="px-3.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs shadow-xs"
            >
              Lookup
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
