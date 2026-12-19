import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';

export function QrCodeCanvas({ value = '', size = 120, className = '', alt = 'QR Code' }) {
  const [dataUrl, setDataUrl] = useState('');

  useEffect(() => {
    let active = true;
    if (!value) {
      setDataUrl('');
      return () => {
        active = false;
      };
    }

    QRCode.toDataURL(String(value), {
      width: Math.max(80, size * 2),
      margin: 1,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#0f172a',
        light: '#ffffff'
      }
    })
      .then((url) => {
        if (active) setDataUrl(url);
      })
      .catch(() => {
        if (active) setDataUrl('');
      });

    return () => {
      active = false;
    };
  }, [value, size]);

  if (!dataUrl) {
    return (
      <div
        style={{ width: size, height: size }}
        className={`bg-slate-100 border border-slate-200 rounded flex items-center justify-center text-[10px] text-slate-400 font-mono ${className}`}
      >
        QR
      </div>
    );
  }

  return (
    <img
      src={dataUrl}
      alt={alt}
      width={size}
      height={size}
      style={{ width: size, height: size }}
      className={`block bg-white border border-slate-200 rounded p-0.5 ${className}`}
    />
  );
}

export function PacketBarcodeSvg({ code = 'PKT20260001', width = 180, height = 36, className = '' }) {
  const text = String(code || 'PKT20260001').toUpperCase();
  const bars = [];
  let cursor = 4;

  // Deterministic Code-128 style bar pattern from characters
  for (let i = 0; i < text.length; i += 1) {
    const ch = text.charCodeAt(i);
    const pattern = [
      (ch % 3) + 1,
      ((ch >> 1) % 2) + 1,
      ((ch >> 2) % 3) + 1,
      ((ch >> 3) % 2) + 1
    ];
    for (let j = 0; j < pattern.length; j += 1) {
      const barWidth = pattern[j] * 1.15;
      if (j % 2 === 0) {
        bars.push({ x: cursor, w: barWidth });
      }
      cursor += barWidth;
    }
    cursor += 1.2;
  }

  const viewWidth = Math.max(cursor + 4, 120);

  return (
    <svg
      viewBox={`0 0 ${viewWidth} ${height}`}
      width={width}
      height={height}
      className={`block ${className}`}
      role="img"
      aria-label={`Barcode ${text}`}
    >
      <rect x="0" y="0" width={viewWidth} height={height} fill="#ffffff" />
      {bars.map((bar, idx) => (
        <rect
          key={idx}
          x={bar.x}
          y={2}
          width={bar.w}
          height={height - 4}
          fill="#0f172a"
        />
      ))}
    </svg>
  );
}

export default QrCodeCanvas;
