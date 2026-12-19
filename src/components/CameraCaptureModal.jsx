import React, { useEffect, useRef, useState } from 'react';
import { Camera, RefreshCw, X, Check, Upload, RotateCcw, AlertCircle } from 'lucide-react';
import { compressImageFile } from '../utils/imageCompress.js';

export default function CameraCaptureModal({
  title = 'Capture Photo',
  subtitle = 'Position subject clearly inside the frame and capture.',
  initialFacingMode = 'environment',
  onCaptureFile,
  onClose
}) {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const fallbackInputRef = useRef(null);

  const [facingMode, setFacingMode] = useState(initialFacingMode);
  const [cameraError, setCameraError] = useState('');
  const [isStarting, setIsStarting] = useState(true);
  const [capturedPreview, setCapturedPreview] = useState('');
  const [capturedFile, setCapturedFile] = useState(null);

  const stopStream = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
  };

  const startCamera = async (mode) => {
    stopStream();
    setCameraError('');
    setIsStarting(true);

    if (!navigator?.mediaDevices?.getUserMedia) {
      setCameraError('Live camera access is not available in this browser context. You can still take or select a photo using the device picker below.');
      setIsStarting(false);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: mode },
          width: { ideal: 1280 },
          height: { ideal: 960 }
        },
        audio: false
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }
    } catch (err) {
      setCameraError(
        err?.name === 'NotAllowedError'
          ? 'Camera permission was denied. Please allow camera access or use the device photo picker below.'
          : 'No live camera detected or camera is busy. Use the device photo picker below to upload or capture an image.'
      );
    } finally {
      setIsStarting(false);
    }
  };

  useEffect(() => {
    if (!capturedPreview) {
      startCamera(facingMode);
    }
    return () => {
      stopStream();
    };
  }, [facingMode, capturedPreview]);

  const handleFlipCamera = () => {
    setFacingMode((prev) => (prev === 'user' ? 'environment' : 'user'));
  };

  const handleCaptureFrame = () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;

    const rawW = video.videoWidth || 960;
    const rawH = video.videoHeight || 720;
    const scale = Math.min(1200 / rawW, 1200 / rawH, 1);
    const width = Math.max(1, Math.round(rawW * scale));
    const height = Math.max(1, Math.round(rawH * scale));
    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext('2d');
    if (facingMode === 'user') {
      ctx.translate(width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, 0, 0, width, height);

    const dataUrl = canvas.toDataURL('image/jpeg', 0.78);
    setCapturedPreview(dataUrl);
    stopStream();

    canvas.toBlob(
      (blob) => {
        if (blob) {
          const file = new File([blob], `camera-capture-${Date.now()}.jpg`, {
            type: 'image/jpeg'
          });
          setCapturedFile(file);
        }
      },
      'image/jpeg',
      0.78
    );
  };

  const handleRetake = () => {
    setCapturedPreview('');
    setCapturedFile(null);
  };

  const handleConfirmPhoto = () => {
    if (capturedFile && onCaptureFile) {
      onCaptureFile(capturedFile, capturedPreview);
      onClose();
    }
  };

  const handleFallbackFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const { file: compressedFile, dataUrl, error } = await compressImageFile(file);
    if (error) {
      setCameraError(error);
      return;
    }
    if (onCaptureFile) {
      onCaptureFile(compressedFile, dataUrl);
    }
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/45 backdrop-blur-xs animate-in fade-in">
      <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 bg-slate-50 border-b border-slate-200">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-lg bg-amber-100 text-amber-800 border border-amber-200 flex items-center justify-center shrink-0">
              <Camera className="w-4 h-4" />
            </span>
            <div>
              <h3 className="font-bold text-sm text-slate-900">{title}</h3>
              <p className="text-[11px] text-slate-500">{subtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              stopStream();
              onClose();
            }}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200 transition-colors"
            title="Close camera"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Viewport */}
        <div className="p-5 space-y-4">
          <canvas ref={canvasRef} className="hidden" />
          <input
            ref={fallbackInputRef}
            type="file"
            accept="image/*"
            capture={facingMode === 'user' ? 'user' : 'environment'}
            onChange={handleFallbackFileChange}
            className="hidden"
          />

          <div className="relative aspect-4/3 w-full rounded-xl overflow-hidden border border-slate-200 bg-slate-100 flex items-center justify-center">
            {capturedPreview ? (
              <img
                src={capturedPreview}
                alt="Captured preview"
                className="w-full h-full object-cover"
              />
            ) : cameraError ? (
              <div className="p-6 text-center space-y-3 max-w-sm">
                <div className="w-11 h-11 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center mx-auto">
                  <AlertCircle className="w-5 h-5" />
                </div>
                <p className="text-xs font-semibold text-slate-700 leading-relaxed">
                  {cameraError}
                </p>
                <button
                  type="button"
                  onClick={() => fallbackInputRef.current?.click()}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs shadow-xs"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Open Device Camera / Photo Picker</span>
                </button>
              </div>
            ) : (
              <>
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className={`w-full h-full object-cover ${facingMode === 'user' ? '-scale-x-100' : ''}`}
                />
                {isStarting && (
                  <div className="absolute inset-0 bg-white/80 flex flex-col items-center justify-center gap-2 text-xs font-semibold text-slate-700">
                    <RefreshCw className="w-5 h-5 text-amber-600 animate-spin" />
                    <span>Initializing camera...</span>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Controls */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            {!capturedPreview ? (
              <>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleFlipCamera}
                    className="px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 text-xs font-semibold flex items-center gap-1.5"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Switch Camera</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => fallbackInputRef.current?.click()}
                    className="px-3 py-2 rounded-lg bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 text-xs font-semibold flex items-center gap-1.5"
                  >
                    <Upload className="w-3.5 h-3.5 text-amber-600" />
                    <span>Upload File</span>
                  </button>
                </div>

                {!cameraError && (
                  <button
                    type="button"
                    disabled={isStarting}
                    onClick={handleCaptureFrame}
                    className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-600 disabled:opacity-50 text-slate-950 font-bold text-xs flex items-center gap-1.5 shadow-xs"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    <span>Capture Snapshot</span>
                  </button>
                )}
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={handleRetake}
                  className="px-4 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 text-xs font-bold flex items-center gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Retake</span>
                </button>
                <button
                  type="button"
                  onClick={handleConfirmPhoto}
                  className="px-5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-xs"
                >
                  <Check className="w-4 h-4" />
                  <span>Use This Photo</span>
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
