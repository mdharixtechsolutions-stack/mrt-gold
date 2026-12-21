/**
 * Zero-dependency Code128B SVG Barcode Generator
 * Generates crisp, scannable Code128 barcodes for thermal/sheet price tag printing.
 */

const CODE128_PATTERNS = [
  '11011001100', '11001101100', '11001100110', '10010011000', '10010001100',
  '10001001100', '10011001000', '10011000100', '10001100100', '11001001000',
  '11001000100', '11000100100', '10110011100', '10011011100', '10011001110',
  '10111001100', '10011101100', '10011100110', '11001110010', '11001011100',
  '11001001110', '11011100100', '11001110100', '11101101110', '11101001100',
  '11100101100', '11100100110', '11101100100', '11100110100', '11100110010',
  '11011011000', '11011000110', '11000110110', '10100011000', '10001011000',
  '10001000110', '10110001000', '10001101000', '10001100010', '11010001000',
  '11000101000', '11000100010', '10110111000', '10110001110', '10001101110',
  '10111011000', '10111000110', '10001110110', '11101110110', '11010001110',
  '11000101110', '11011101000', '11011100010', '11011101110', '11101011000',
  '11101000110', '11100010110', '11101101000', '11101100010', '11100011010',
  '11101111010', '11001000010', '11110001010', '10100110000', '10100001100',
  '10010110000', '10010000110', '10000101100', '10000100110', '10110010000',
  '10110000100', '10011010000', '10011000010', '10000110100', '10000110010',
  '11000010010', '11001010000', '11110111010', '11000010100', '10001111010',
  '10100111100', '10010111100', '10010011110', '10111100100', '10011110100',
  '10011110010', '11110100100', '11110010100', '11110010010', '11011011110',
  '11011110110', '11110110110', '10101111000', '10100011110', '10001011110',
  '10111101000', '10111100010', '11110101000', '11110100010', '10111011110',
  '10111101110', '11101011110', '11110101110', '11010000100', '11010010000',
  '11010011100', '1100011101011'
];

export function generateCode128SvgString(text, { height = 38, moduleWidth = 1.4 } = {}) {
  const str = String(text || 'MRTG-0000').trim();
  const START_B = 104;
  const STOP = 106;

  const codes = [START_B];
  let checksum = START_B;
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i) - 32;
    const val = code >= 0 && code <= 94 ? code : 0;
    codes.push(val);
    checksum += val * (i + 1);
  }
  codes.push(checksum % 103);
  codes.push(STOP);

  const bits = codes.map((c) => CODE128_PATTERNS[c]).join('');
  const quiet = 6;
  const totalWidth = (bits.length + quiet * 2) * moduleWidth;

  let rects = '';
  for (let i = 0; i < bits.length; i++) {
    if (bits[i] === '1') {
      const x = (i + quiet) * moduleWidth;
      rects += `<rect x="${x.toFixed(2)}" y="0" width="${moduleWidth}" height="${height}" fill="#000"/>`;
    }
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalWidth.toFixed(2)} ${height}" width="100%" height="${height}" preserveAspectRatio="none" style="display:block;max-width:100%;">${rects}</svg>`;
}

export function buildPriceTagPrintHtml(list, { shopName = 'M.R THANGAMAIYL', showPrice = true, showVa = true } = {}) {
  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${shopName} - Price Tags</title>
  <style>
    @page { margin: 6mm; }
    body { font-family: Arial, sans-serif; margin: 0; padding: 8px; display: flex; flex-wrap: wrap; gap: 8px; }
    .tag { border: 1.5px solid #0f172a; border-radius: 5px; padding: 6px 8px; width: 195px; box-sizing: border-box; page-break-inside: avoid; }
    .brand { font-size: 10px; font-weight: 800; color: #1e3a8a; letter-spacing: 0.4px; text-align: center; border-bottom: 1px solid #cbd5e1; padding-bottom: 2px; margin-bottom: 3px; }
    .name { font-size: 11px; font-weight: 700; color: #0f172a; text-align: center; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .meta { font-size: 9.5px; color: #334155; text-align: center; margin: 2px 0; }
    .price { font-size: 11.5px; font-weight: 800; color: #0f172a; text-align: center; margin: 2px 0; }
    .barcode { margin-top: 3px; padding: 0 2px; }
    .code { font-family: monospace; font-size: 9.5px; font-weight: 700; text-align: center; letter-spacing: 0.8px; margin-top: 2px; }
  </style>
</head>
<body>
  ${list.map((i) => {
    const code = i.barcode || i.item_code || 'MRTG-0000';
    const svg = generateCode128SvgString(code, { height: 30, moduleWidth: 1.25 });
    const gross = Number(i.gross_weight || i.net_weight || 0).toFixed(3);
    const net = Number(i.net_weight || 0).toFixed(3);
    const va = Number(i.wastage_percent || 0);
    const price = Number(i.tag_price || i.purchase_value || 0).toLocaleString('en-IN');
    return `
      <div class="tag">
        <div class="brand">${shopName}</div>
        <div class="name">${i.item_name || 'New Gold'} (${i.category || 'Gold'})</div>
        <div class="meta">${i.purity || '22K'} • G: ${gross}g • N: ${net}g</div>
        ${showPrice ? `<div class="price">₹${price}${showVa && va > 0 ? ` <span style="font-size:8.5px;font-weight:600;color:#475569;">(VA ${va}%)</span>` : ''}</div>` : ''}
        <div class="barcode">${svg}</div>
        <div class="code">${code}</div>
      </div>
    `;
  }).join('')}
  <script>window.onload = function(){ window.print(); };</script>
</body>
</html>`;
}
