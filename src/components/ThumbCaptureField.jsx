import React, { useRef, useState } from 'react';
import { Fingerprint, Upload, Camera, Scan, Trash2, CheckCircle2 } from 'lucide-react';
import CameraCaptureModal from './CameraCaptureModal.jsx';
import { compressImageFile } from '../utils/imageCompress.js';
import { api } from '../services/api.js';

/**
 * Reusable Customer Thumb Capture & Upload Field
 * Supports:
 * 1. Upload Thumb Image (PNG / JPG / BMP / WEBP)
 * 2. Live Camera Thumb Capture (via CameraCaptureModal)
 * 3. Biometric Fingerprint Scanner Capture (probes local RD/bridge endpoints, falls back to scanner file picker)
 */
export default function ThumbCaptureField({
  value = '',
  onChange,
  title = 'Customer Thumb Impression (KYC)',
  compact = false
}) {
  const uploadInputRef = useRef(null);
  const scannerInputRef = useRef(null);
  const [showCamera, setShowCamera] = useState(false);
  const [busy, setBusy] = useState(false);
  const [scanningBio, setScanningBio] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');

  const processFile = async (file, presetPreview = '') => {
    if (!file) return;
    setBusy(true);
    setStatusMsg('');
    try {
      const { file: compressedFile, dataUrl, error } = await compressImageFile(file, {
        maxWidth: 640,
        maxHeight: 640,
        quality: 0.85
      });
      if (error) {
        setStatusMsg(error);
        return;
      }
      const localUrl = presetPreview || dataUrl;
      if (localUrl && typeof onChange === 'function') {
        onChange(localUrl);
      }
      // Best-effort server upload for persistent URL; keeps dataUrl offline/on-failure
      try {
        const fd = new FormData();
        fd.append('customer_photo', compressedFile);
        const res = await api.uploadCustomerPhoto(fd);
        if (res?.photo_url && typeof onChange === 'function') {
          onChange(res.photo_url);
        }
      } catch {
        // Offline or network hiccup: compressed dataUrl stays persisted
      }
      setStatusMsg('Thumb impression saved.');
    } finally {
      setBusy(false);
    }
  };

  const handleFileInput = async (e) => {
    const file = e.target.files?.[0];
    if (file) {
      await processFile(file);
    }
    e.target.value = '';
  };

  const handleBiometricScan = async () => {
    setScanningBio(true);
    setStatusMsg('Checking biometric fingerprint scanner...');
    const endpoints = [
      'http://127.0.0.1:11100/rd/capture',
      'http://localhost:8765/fingerprint/latest',
      '/api/biometric/latest'
    ];

    for (const url of endpoints) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 1400);
        const res = await fetch(url, { signal: controller.signal });
        clearTimeout(timer);
        if (res.ok) {
          const contentType = res.headers.get('content-type') || '';
          if (contentType.includes('application/json')) {
            const json = await res.json();
            const imgData = json.image || json.thumb_url || json.dataUrl || json.bitmap;
            if (imgData && typeof onChange === 'function') {
              const normalized = String(imgData).startsWith('data:')
                ? imgData
                : `data:image/png;base64,${imgData}`;
              onChange(normalized);
              setStatusMsg('Biometric thumb captured from scanner.');
              setScanningBio(false);
              return;
            }
          } else if (contentType.startsWith('image/')) {
            const blob = await res.blob();
            const file = new File([blob], `biometric-thumb-${Date.now()}.png`, { type: blob.type });
            await processFile(file);
            setScanningBio(false);
            return;
          }
        }
      } catch {
        // Try next local bridge or fall back to scanner file picker
      }
    }

    setScanningBio(false);
    setStatusMsg('Select scanned fingerprint image (.png/.jpg/.bmp) from scanner folder.');
    scannerInputRef.current?.click();
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Fingerprint className="w-4 h-4 text-[#B8934A] shrink-0" />
          <span className="text-xs font-bold text-slate-800">{title}</span>
        </div>
        {value && (
          <button
            type="button"
            onClick={() => {
              if (typeof onChange === 'function') onChange('');
              setStatusMsg('');
            }}
            className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-600 hover:text-rose-700 cursor-pointer"
          >
            <Trash2 className="w-3 h-3" />
            <span>Clear</span>
          </button>
        )}
      </div>

      <div className={`flex ${compact ? 'flex-row items-center' : 'flex-col sm:flex-row sm:items-center'} gap-3`}>
        {/* Preview Box */}
        <div className="w-20 h-20 rounded-xl bg-white border border-slate-200 flex items-center justify-center overflow-hidden shrink-0 shadow-2xs">
          {value ? (
            <img
              src={value}
              alt="Customer Thumb"
              className="w-full h-full object-contain p-1"
            />
          ) : (
            <div className="text-center px-1">
              <Fingerprint className="w-6 h-6 text-slate-300 mx-auto" />
              <span className="text-[9px] font-semibold text-slate-400 block mt-0.5">No Thumb</span>
            </div>
          )}
        </div>

        {/* Action Buttons */}
        <div className="flex-1 flex flex-wrap gap-1.5">
          <button
            type="button"
            disabled={busy || scanningBio}
            onClick={() => uploadInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 text-[11px] font-bold cursor-pointer disabled:opacity-50"
          >
            <Upload className="w-3.5 h-3.5 text-slate-600" />
            <span>{busy ? 'Saving...' : 'Upload Thumb'}</span>
          </button>

          <button
            type="button"
            disabled={busy || scanningBio}
            onClick={() => setShowCamera(true)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#0B1E3D] hover:bg-[#132E5B] text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
          >
            <Camera className="w-3.5 h-3.5 text-amber-300" />
            <span>Live Camera</span>
          </button>

          <button
            type="button"
            disabled={busy || scanningBio}
            onClick={handleBiometricScan}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 text-[11px] font-bold cursor-pointer disabled:opacity-50"
          >
            <Scan className="w-3.5 h-3.5 text-amber-700" />
            <span>{scanningBio ? 'Scanning...' : 'Scan Biometric'}</span>
          </button>
        </div>
      </div>

      {statusMsg && (
        <p className="text-[11px] font-medium text-slate-600 flex items-center gap-1">
          <CheckCircle2 className="w-3 h-3 text-emerald-600 shrink-0" />
          <span>{statusMsg}</span>
        </p>
      )}

      <input
        ref={uploadInputRef}
        type="file"
        accept=".png,.jpg,.jpeg,.bmp,.webp,image/*"
        onChange={handleFileInput}
        className="hidden"
      />
      <input
        ref={scannerInputRef}
        type="file"
        accept=".png,.jpg,.jpeg,.bmp,.webp,image/*"
        onChange={handleFileInput}
        className="hidden"
      />

      {showCamera && (
        <CameraCaptureModal
          title="Capture Customer Thumb"
          subtitle="Hold thumb steady in front of camera or upload image."
          initialFacingMode="environment"
          onCaptureFile={processFile}
          onClose={() => setShowCamera(false)}
        />
      )}
    </div>
  );
}
