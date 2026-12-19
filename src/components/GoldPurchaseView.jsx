import React, { useState, useEffect } from 'react';
import { ShoppingBag, Plus, Trash2, Printer, Tag, RefreshCw } from 'lucide-react';
import api from '../services/api';

const EMPTY_ITEM = {
  itemName: '',
  category: 'Ring',
  purity: '22K (916)',
  grossWeight: '',
  lessWeight: '0',
  netWeight: '',
  ratePerGram: '7200',
  makingCost: '0',
  imageUrl: ''
};

export default function GoldPurchaseView({ onRefresh }) {
  const [purchases, setPurchases] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [selectedSupplier, setSelectedSupplier] = useState(null);
  const [showAddSupplier, setShowAddSupplier] = useState(false);
  const [newSupplierName, setNewSupplierName] = useState('');
  const [newSupplierPhone, setNewSupplierPhone] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [tagItems, setTagItems] = useState([]);

  const [form, setForm] = useState({
    supplierName: '',
    supplierPhone: '',
    supplierGstin: '',
    paymentMode: 'BANK',
    paidAmount: '',
    gstPercent: 3
  });
  const [items, setItems] = useState([{ ...EMPTY_ITEM }]);

  const loadPurchases = async () => {
    setLoading(true);
    try {
      const [pRes, sRes] = await Promise.all([
        api.get('/gold-trade/purchases'),
        api.get('/gold-trade/suppliers')
      ]);
      setPurchases(pRes.data?.purchases || []);
      setSuppliers((sRes.data?.suppliers || []).filter((s) => s.active !== false));
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to load purchases');
    } finally {
      setLoading(false);
    }
  };

  const handleQuickAddSupplier = async (e) => {
    e.preventDefault();
    if (!newSupplierName.trim()) return;
    const res = await api.post('/gold-trade/suppliers', { name: newSupplierName, phone: newSupplierPhone, active: true });
    const created = res.data?.supplier;
    setShowAddSupplier(false);
    setNewSupplierName('');
    setNewSupplierPhone('');
    await loadPurchases();
    if (created) {
      setSelectedSupplier(created);
      setForm({ ...form, supplierName: created.name, supplierPhone: created.phone || '', supplierGstin: created.gstin || '' });
    }
  };

  useEffect(() => {
    loadPurchases();
  }, []);

  const updateItem = (idx, field, val) => {
    const next = [...items];
    next[idx] = { ...next[idx], [field]: val };
    if (field === 'grossWeight' || field === 'lessWeight') {
      const g = Number(next[idx].grossWeight || 0);
      const l = Number(next[idx].lessWeight || 0);
      next[idx].netWeight = Math.max(0, g - l).toFixed(3);
    }
    setItems(next);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    try {
      const res = await api.post('/gold-trade/purchases', {
        ...form,
        supplierId: selectedSupplier?.id || null,
        items
      });
      const created = res.data?.inventoryItems || [];
      setTagItems(created);
      setSuccessMsg(`New Gold Purchase saved! ${created.length} item(s) added to Inventory.`);
      setForm({ supplierName: '', supplierPhone: '', supplierGstin: '', paymentMode: 'BANK', gstPercent: 3 });
      setItems([{ ...EMPTY_ITEM }]);
      loadPurchases();
      if (onRefresh) onRefresh();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to save purchase');
    }
  };

  const printTags = (list) => {
    const w = window.open('', '_blank', 'width=800,height=600');
    if (!w) return;
    const html = `
      <html><head><title>MRT Gold Price Tags</title>
      <style>
        body { font-family: sans-serif; display: flex; flex-wrap: wrap; gap: 12px; padding: 16px; }
        .tag { border: 1.5px solid #1e3a8a; border-radius: 6px; padding: 8px 12px; width: 210px; }
        .brand { font-size: 11px; font-weight: bold; color: #1e3a8a; }
        .name { font-size: 13px; font-weight: bold; margin: 2px 0; }
        .meta { font-size: 11px; color: #334155; }
        .code { font-family: monospace; font-size: 12px; font-weight: bold; margin-top: 4px; letter-spacing: 1px; }
        .price { font-size: 14px; font-weight: bold; color: #0f172a; margin-top: 2px; }
      </style></head><body>
      ${list.map((i) => `
        <div class="tag">
          <div class="brand">M.R THANGAMAIYL • MRT GOLD</div>
          <div class="name">${i.item_name} (${i.category})</div>
          <div class="meta">Purity: ${i.purity} • Net: ${i.net_weight}g</div>
          <div class="price">₹${Number(i.tag_price || i.purchase_value).toLocaleString()}</div>
          <div class="code">*${i.barcode || i.item_code}*</div>
        </div>
      `).join('')}
      <script>window.print();</script></body></html>`;
    w.document.write(html);
    w.document.close();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white/90 p-4 rounded-xl border border-slate-200 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-lg bg-blue-100 text-blue-700"><ShoppingBag className="w-6 h-6" /></div>
          <div>
            <h2 className="text-lg font-bold text-slate-800">New Gold Purchase (Inward)</h2>
            <p className="text-xs text-slate-500">Strictly New Gold Only • Auto-updates Inventory & Accounts</p>
          </div>
        </div>
        <button onClick={loadPurchases} className="p-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600">
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {error && <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">{error}</div>}
      {successMsg && (
        <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm flex items-center justify-between">
          <span>{successMsg}</span>
          {tagItems.length > 0 && (
            <button onClick={() => printTags(tagItems)} className="px-3 py-1 bg-emerald-700 text-white rounded-lg text-xs flex items-center gap-1">
              <Printer className="w-3.5 h-3.5" /> Print Price Tags
            </button>
          )}
        </div>
      )}

      <form onSubmit={handleSubmit} className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
          <div className="flex gap-1">
            <select
              required
              value={selectedSupplier?.id || ''}
              onChange={(e) => {
                const sup = suppliers.find((s) => String(s.id) === e.target.value);
                setSelectedSupplier(sup || null);
                setForm({
                  ...form,
                  supplierName: sup ? sup.name : '',
                  supplierPhone: sup ? (sup.phone || '') : '',
                  supplierGstin: sup ? (sup.gstin || '') : ''
                });
              }}
              className="w-full px-3 py-2 border rounded-lg text-sm"
            >
              <option value="">Select Supplier</option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
            <button type="button" onClick={() => setShowAddSupplier(true)} className="px-2.5 py-2 bg-blue-50 text-blue-700 rounded-lg text-xs font-bold" title="Quick Add Supplier">+</button>
          </div>
          <input type="text" placeholder="Supplier Phone" value={form.supplierPhone} onChange={(e) => setForm({ ...form, supplierPhone: e.target.value })} className="px-3 py-2 border rounded-lg text-sm" />
          <input type="text" placeholder="Supplier GSTIN" value={form.supplierGstin} onChange={(e) => setForm({ ...form, supplierGstin: e.target.value })} className="px-3 py-2 border rounded-lg text-sm" />
          <select value={form.paymentMode} onChange={(e) => setForm({ ...form, paymentMode: e.target.value })} className="px-3 py-2 border rounded-lg text-sm">
            <option value="BANK">Bank / RTGS</option>
            <option value="CASH">Cash</option>
            <option value="CREDIT">Credit (Pay Later)</option>
          </select>
          <input type="number" placeholder="Paid Amount ₹ (optional)" value={form.paidAmount} onChange={(e) => setForm({ ...form, paidAmount: e.target.value })} className="px-3 py-2 border rounded-lg text-sm" />
          <input type="number" step="0.1" placeholder="GST %" value={form.gstPercent} onChange={(e) => setForm({ ...form, gstPercent: e.target.value })} className="px-3 py-2 border rounded-lg text-sm" />
        </div>
        {selectedSupplier && (
          <div className="text-xs bg-blue-50 text-blue-800 px-3 py-2 rounded-lg flex flex-wrap gap-4">
            <span><b>Supplier:</b> {selectedSupplier.name}</span>
            <span><b>Phone:</b> {selectedSupplier.phone || '-'}</span>
            <span><b>GSTIN:</b> {selectedSupplier.gstin || '-'}</span>
            <span><b>Current Payable Balance:</b> ₹{Number(selectedSupplier.payable_balance ?? selectedSupplier.opening_balance ?? 0).toLocaleString()}</span>
          </div>
        )}

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-700">New Gold Items</h3>
            <button type="button" onClick={() => setItems([...items, { ...EMPTY_ITEM }])} className="px-3 py-1 bg-blue-50 text-blue-700 rounded-lg text-xs font-medium flex items-center gap-1">
              <Plus className="w-3.5 h-3.5" /> Add Item
            </button>
          </div>
          {items.map((item, idx) => (
            <div key={idx} className="grid grid-cols-2 md:grid-cols-9 gap-2 p-2.5 bg-slate-50 rounded-lg border border-slate-200 items-center">
              <input type="text" required placeholder="Item Name" value={item.itemName} onChange={(e) => updateItem(idx, 'itemName', e.target.value)} className="px-2 py-1.5 border rounded text-xs col-span-2 md:col-span-2" />
              <select value={item.category} onChange={(e) => updateItem(idx, 'category', e.target.value)} className="px-2 py-1.5 border rounded text-xs">
                <option>Ring</option><option>Chain</option><option>Bangle</option><option>Necklace</option><option>Earring</option><option>Coin</option>
              </select>
              <select value={item.purity} onChange={(e) => updateItem(idx, 'purity', e.target.value)} className="px-2 py-1.5 border rounded text-xs">
                <option>22K (916)</option><option>24K (999)</option><option>18K (750)</option>
              </select>
              <input type="number" step="0.001" required placeholder="Gross (g)" value={item.grossWeight} onChange={(e) => updateItem(idx, 'grossWeight', e.target.value)} className="px-2 py-1.5 border rounded text-xs" />
              <input type="number" step="0.001" placeholder="Less (g)" value={item.lessWeight} onChange={(e) => updateItem(idx, 'lessWeight', e.target.value)} className="px-2 py-1.5 border rounded text-xs" />
              <input type="number" step="0.001" readOnly placeholder="Net (g)" value={item.netWeight} className="px-2 py-1.5 border rounded text-xs bg-slate-100" />
              <input type="number" required placeholder="Rate/g ₹" value={item.ratePerGram} onChange={(e) => updateItem(idx, 'ratePerGram', e.target.value)} className="px-2 py-1.5 border rounded text-xs" />
              <div className="flex items-center gap-1">
                <input type="number" placeholder="Making ₹" value={item.makingCost} onChange={(e) => updateItem(idx, 'makingCost', e.target.value)} className="px-2 py-1.5 border rounded text-xs w-full" />
                <label className="px-2 py-1.5 bg-white border rounded text-[11px] cursor-pointer shrink-0 flex items-center gap-1" title="Upload Product Image">
                  {item.imageUrl ? <img src={item.imageUrl} alt="item" className="w-5 h-5 object-cover rounded" /> : '📷'}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      const reader = new FileReader();
                      reader.onload = () => updateItem(idx, 'imageUrl', reader.result);
                      reader.readAsDataURL(file);
                    }}
                  />
                </label>
                {items.length > 1 && (
                  <button type="button" onClick={() => setItems(items.filter((_, i) => i !== idx))} className="p-1.5 text-red-600 hover:bg-red-50 rounded">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>

        <div className="flex justify-end">
          <button type="submit" className="px-5 py-2 bg-blue-700 hover:bg-blue-800 text-white rounded-lg text-sm font-medium">
            Save Purchase & Add to Stock
          </button>
        </div>
      </form>

      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
        <h3 className="font-semibold text-slate-800 mb-3">Recent New Gold Purchases</h3>
        <table className="w-full text-sm text-left">
          <thead className="bg-slate-50 text-slate-600 text-xs uppercase">
            <tr>
              <th className="p-2">Purchase No</th>
              <th className="p-2">Date</th>
              <th className="p-2">Supplier</th>
              <th className="p-2">Items / Net Wt</th>
              <th className="p-2">Grand Total</th>
              <th className="p-2">Tags</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {purchases.map((p) => (
              <tr key={p.id} className="hover:bg-slate-50">
                <td className="p-2 font-mono font-semibold text-blue-700">{p.purchase_no}</td>
                <td className="p-2">{p.purchase_date}</td>
                <td className="p-2">{p.supplier_name}</td>
                <td className="p-2">{p.item_count} items • {p.total_net_weight}g</td>
                <td className="p-2 font-semibold">₹{Number(p.grand_total).toLocaleString()}</td>
                <td className="p-2">
                  <button onClick={() => printTags(p.items || [])} className="px-2 py-1 bg-slate-100 hover:bg-slate-200 rounded text-xs flex items-center gap-1">
                    <Tag className="w-3 h-3" /> Print Tags
                  </button>
                </td>
              </tr>
            ))}
            {purchases.length === 0 && <tr><td colSpan="6" className="p-4 text-center text-slate-500">No purchases recorded yet.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
