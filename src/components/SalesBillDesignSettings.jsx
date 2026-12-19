import React, { useState, useEffect } from 'react';
import { Printer, Save } from 'lucide-react';
import api from '../services/api';

export default function SalesBillDesignSettings() {
  const [design, setDesign] = useState({
    shopName: 'M.R Thangamaiyl (MRT Gold)',
    address: 'Main Bazaar, Tamil Nadu',
    phone: '+91 98765 43210',
    gstin: '33AAAAA0000A1Z5',
    logoUrl: '',
    layoutSize: 'A4',
    showBarcode: true,
    showPurity: true,
    showMaking: true,
    showWastage: true,
    showGst: true,
    terms: '1. Goods once sold cannot be taken back.\n2. Certified 916 BIS Hallmarked New Gold.',
    footerText: 'Thank you for shopping with M.R Thangamaiyl!',
    signatureLabel: 'Authorized Signatory'
  });
  const [savedMsg, setSavedMsg] = useState('');

  useEffect(() => {
    api.get('/gold-trade/bill-design')
      .then((res) => { if (res.data?.design) setDesign(res.data.design); })
      .catch(() => {});
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    setSavedMsg('');
    await api.put('/gold-trade/bill-design', design);
    setSavedMsg('Sales Bill Design saved!');
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <form onSubmit={handleSave} className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-bold text-slate-800 flex items-center gap-2"><Printer className="w-4 h-4" /> Sales Bill Design</h3>
          {savedMsg && <span className="text-xs text-emerald-700 font-medium">{savedMsg}</span>}
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <input type="text" placeholder="Shop Name" value={design.shopName} onChange={(e) => setDesign({ ...design, shopName: e.target.value })} className="px-3 py-2 border rounded-lg text-sm" />
          <input type="text" placeholder="Phone" value={design.phone} onChange={(e) => setDesign({ ...design, phone: e.target.value })} className="px-3 py-2 border rounded-lg text-sm" />
          <input type="text" placeholder="Address" value={design.address} onChange={(e) => setDesign({ ...design, address: e.target.value })} className="px-3 py-2 border rounded-lg text-sm md:col-span-2" />
          <input type="text" placeholder="GSTIN" value={design.gstin} onChange={(e) => setDesign({ ...design, gstin: e.target.value })} className="px-3 py-2 border rounded-lg text-sm" />
          <select value={design.layoutSize} onChange={(e) => setDesign({ ...design, layoutSize: e.target.value })} className="px-3 py-2 border rounded-lg text-sm">
            <option value="A4">A4 Standard Invoice</option>
            <option value="THERMAL_80">Thermal 80mm</option>
            <option value="THERMAL_54">Thermal 54mm</option>
          </select>
        </div>
        <div className="flex flex-wrap gap-4 text-xs text-slate-700 pt-1">
          {['showBarcode', 'showPurity', 'showMaking', 'showWastage', 'showGst'].map((k) => (
            <label key={k} className="flex items-center gap-1.5 cursor-pointer">
              <input type="checkbox" checked={Boolean(design[k])} onChange={(e) => setDesign({ ...design, [k]: e.target.checked })} />
              {k.replace('show', '')}
            </label>
          ))}
        </div>
        <textarea rows="3" placeholder="Terms & Conditions" value={design.terms} onChange={(e) => setDesign({ ...design, terms: e.target.value })} className="w-full px-3 py-2 border rounded-lg text-sm" />
        <div className="grid grid-cols-2 gap-3">
          <input type="text" placeholder="Footer Text" value={design.footerText} onChange={(e) => setDesign({ ...design, footerText: e.target.value })} className="px-3 py-2 border rounded-lg text-sm" />
          <input type="text" placeholder="Signature Label" value={design.signatureLabel} onChange={(e) => setDesign({ ...design, signatureLabel: e.target.value })} className="px-3 py-2 border rounded-lg text-sm" />
        </div>
        <button type="submit" className="px-4 py-2 bg-blue-700 hover:bg-blue-800 text-white rounded-lg text-sm font-medium flex items-center gap-2">
          <Save className="w-4 h-4" /> Save Bill Design
        </button>
      </form>

      <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 flex flex-col items-center justify-center">
        <div className="text-xs text-slate-500 mb-2">Live Preview ({design.layoutSize})</div>
        <div className={`bg-white border shadow-sm p-4 text-xs ${design.layoutSize === 'THERMAL_54' ? 'w-56' : design.layoutSize === 'THERMAL_80' ? 'w-72' : 'w-full max-w-md'}`}>
          <div className="text-center border-b pb-2 mb-2">
            <div className="font-bold text-sm text-slate-900">{design.shopName}</div>
            <div className="text-slate-600">{design.address}</div>
            <div className="text-slate-600">Ph: {design.phone} {design.gstin ? `• GSTIN: ${design.gstin}` : ''}</div>
          </div>
          <div className="flex justify-between text-[11px] mb-2">
            <span>Inv: <b>INV-102401</b></span>
            <span>Date: {new Date().toISOString().slice(0, 10)}</span>
          </div>
          <table className="w-full text-[11px] border-t border-b my-2">
            <thead><tr className="text-left"><th>Item</th><th>Wt</th><th className="text-right">Amt</th></tr></thead>
            <tbody>
              <tr><td>22K Gold Ring {design.showPurity ? '(916)' : ''}</td><td>4.500g</td><td className="text-right">₹36,450</td></tr>
            </tbody>
          </table>
          {design.showGst && <div className="text-right text-[11px]">GST (3%): ₹1,094</div>}
          <div className="text-right font-bold text-sm">Net: ₹37,544</div>
          <div className="text-[10px] text-slate-500 mt-2 whitespace-pre-line">{design.terms}</div>
          <div className="text-center text-[11px] font-medium mt-2">{design.footerText}</div>
          <div className="text-right text-[10px] mt-4">{design.signatureLabel}</div>
        </div>
      </div>
    </div>
  );
}
