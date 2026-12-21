import React, { useState, useEffect } from 'react';
import { ShoppingBag, Plus, Trash2, Printer, Tag, RefreshCw, X } from 'lucide-react';
import api from '../services/api';
import { buildPriceTagPrintHtml } from '../utils/barcodeSvg';

const EMPTY_ITEM = {
  itemName: '',
  category: 'Ring',
  purity: '22K (916)',
  qty: '1',
  grossWeight: '',
  lessWeight: '0',
  netWeight: '',
  ratePerGram: '7200',
  makingCost: '0',
  wastagePercent: '8',
  imageUrl: ''
};

export default function GoldPurchaseView({ onRefresh }) {
  const [purchases, setPurchases] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [selectedSupplier, setSelectedSupplier] = useState(null);
  const [showAddSupplier, setShowAddSupplier] = useState(false);
  const [newSupplierName, setNewSupplierName] = useState('');
  const [newSupplierPhone, setNewSupplierPhone] = useState('');
  const [newSupplierGstin, setNewSupplierGstin] = useState('');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [tagItems, setTagItems] = useState([]);

  const [form, setForm] = useState({
    supplierName: '',
    supplierPhone: '',
    supplierGstin: '',
    invoiceNo: '',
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
      setError(err.response?.data?.error || err.message || 'Failed to load purchases');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPurchases();
  }, []);

  const handleQuickAddSupplier = async (e) => {
    e.preventDefault();
    if (!newSupplierName.trim()) return;
    try {
      const res = await api.post('/gold-trade/suppliers', {
        name: newSupplierName.trim(),
        phone: newSupplierPhone.trim(),
        gstin: newSupplierGstin.trim(),
        active: true
      });
      const created = res.data?.supplier;
      setShowAddSupplier(false);
      setNewSupplierName('');
      setNewSupplierPhone('');
      setNewSupplierGstin('');
      await loadPurchases();
      if (created) {
        setSelectedSupplier(created);
        setForm((prev) => ({
          ...prev,
          supplierName: created.name,
          supplierPhone: created.phone || '',
          supplierGstin: created.gstin || ''
        }));
      }
    } catch (err) {
      setError(err.message || 'Failed to add supplier');
    }
  };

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

  const calcSubTotal = () =>
    items.reduce((sum, i) => {
      const net = Number(i.netWeight || 0);
      const rate = Number(i.ratePerGram || 0);
      const making = Number(i.makingCost || 0);
      return sum + net * rate + making;
    }, 0);

  const subTotal = calcSubTotal();
  const gstAmt = (subTotal * Number(form.gstPercent || 0)) / 100;
  const grandTotal = subTotal + gstAmt;
  const effectivePaid =
    form.paidAmount !== ''
      ? Math.min(grandTotal, Math.max(0, Number(form.paidAmount)))
      : form.paymentMode === 'CREDIT'
      ? 0
      : grandTotal;
  const remainingBalance = Math.max(0, grandTotal - effectivePaid);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    if (!form.supplierName) return setError('Please select a supplier.');
    setSaving(true);
    try {
      const res = await api.post('/gold-trade/purchases', {
        ...form,
        supplierId: selectedSupplier?.id || null,
        items
      });
      const created = res.data?.inventoryItems || [];
      setTagItems(created);
      setSuccessMsg(`New Gold Purchase saved! ${created.length} barcode tag(s) added to Inventory.`);
      setSelectedSupplier(null);
      setForm({
        supplierName: '',
        supplierPhone: '',
        supplierGstin: '',
        invoiceNo: '',
        paymentMode: 'BANK',
        paidAmount: '',
        gstPercent: 3
      });
      setItems([{ ...EMPTY_ITEM }]);
      await loadPurchases();
      if (onRefresh) onRefresh();
    } catch (err) {
      setError(err.response?.data?.error || err.message || 'Failed to save purchase');
    } finally {
      setSaving(false);
    }
  };

  const printTags = (list) => {
    if (!list || list.length === 0) return;
    const w = window.open('', '_blank', 'width=820,height=620');
    if (!w) return;
    w.document.write(buildPriceTagPrintHtml(list, { shopName: 'M.R THANGAMAIYL', showPrice: true, showVa: true }));
    w.document.close();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white/90 p-4 rounded-xl border border-slate-200 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-lg bg-blue-100 text-blue-700"><ShoppingBag className="w-6 h-6" /></div>
          <div>
            <h2 className="text-lg font-bold text-slate-800">New Gold Purchase (Inward)</h2>
            <p className="text-xs text-slate-500">Strictly New Gold Only • Qty Tags, Code128 Barcodes, Supplier Payables & Accounts</p>
          </div>
        </div>
        <button onClick={loadPurchases} className="p-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600" title="Refresh">
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {error && <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">{error}</div>}
      {successMsg && (
        <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm flex flex-wrap items-center justify-between gap-2">
          <span>{successMsg}</span>
          {tagItems.length > 0 && (
            <button onClick={() => printTags(tagItems)} className="px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-medium flex items-center gap-1.5">
              <Printer className="w-3.5 h-3.5" /> Print {tagItems.length} Price Tag(s)
            </button>
          )}
        </div>
      )}

      <form onSubmit={handleSubmit} className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-6 gap-3">
          <div className="lg:col-span-2">
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Supplier (from Master) *</label>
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
              <button
                type="button"
                onClick={() => setShowAddSupplier(true)}
                className="px-2.5 py-2 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded-lg text-xs font-bold"
                title="Quick Add Supplier"
              >
                +
              </button>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Invoice No</label>
            <input type="text" placeholder="Auto" value={form.invoiceNo} onChange={(e) => setForm({ ...form, invoiceNo: e.target.value })} className="w-full px-3 py-2 border rounded-lg text-sm" />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Payment Mode</label>
            <select value={form.paymentMode} onChange={(e) => setForm({ ...form, paymentMode: e.target.value })} className="w-full px-3 py-2 border rounded-lg text-sm">
              <option value="BANK">Bank / RTGS</option>
              <option value="CASH">Cash</option>
              <option value="CREDIT">Credit (Pay Later)</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Paid Amount ₹</label>
            <input type="number" min="0" step="0.01" placeholder={form.paymentMode === 'CREDIT' ? '0' : grandTotal.toFixed(0)} value={form.paidAmount} onChange={(e) => setForm({ ...form, paidAmount: e.target.value })} className="w-full px-3 py-2 border rounded-lg text-sm" />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">GST %</label>
            <input type="number" step="0.1" value={form.gstPercent} onChange={(e) => setForm({ ...form, gstPercent: e.target.value })} className="w-full px-3 py-2 border rounded-lg text-sm" />
          </div>
        </div>

        {selectedSupplier && (
          <div className="text-xs bg-blue-50 text-blue-800 px-3 py-2 rounded-lg flex flex-wrap gap-4 border border-blue-100">
            <span><b>Supplier:</b> {selectedSupplier.name}</span>
            <span><b>Phone:</b> {selectedSupplier.phone || '-'}</span>
            <span><b>GSTIN:</b> {selectedSupplier.gstin || '-'}</span>
            <span><b>Current Payable Balance:</b> ₹{Number(selectedSupplier.payable_balance ?? selectedSupplier.opening_balance ?? 0).toLocaleString('en-IN')}</span>
          </div>
        )}

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-700">New Gold Items (Qty creates individual barcode tags)</h3>
            <button type="button" onClick={() => setItems([...items, { ...EMPTY_ITEM }])} className="px-3 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 rounded-lg text-xs font-medium flex items-center gap-1">
              <Plus className="w-3.5 h-3.5" /> Add Item
            </button>
          </div>
          {items.map((item, idx) => (
            <div key={idx} className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-12 gap-2 p-2.5 bg-slate-50 rounded-lg border border-slate-200 items-end">
              <div className="col-span-2">
                <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">Item Name *</label>
                <input type="text" required value={item.itemName} onChange={(e) => updateItem(idx, 'itemName', e.target.value)} className="w-full px-2 py-1.5 border rounded text-xs bg-white" />
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">Category</label>
                <select value={item.category} onChange={(e) => updateItem(idx, 'category', e.target.value)} className="w-full px-2 py-1.5 border rounded text-xs bg-white">
                  <option>Ring</option><option>Chain</option><option>Bangle</option><option>Necklace</option><option>Earring</option><option>Coin</option>
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">Carat</label>
                <select value={item.purity} onChange={(e) => updateItem(idx, 'purity', e.target.value)} className="w-full px-2 py-1.5 border rounded text-xs bg-white">
                  <option>22K (916)</option><option>24K (999)</option><option>18K (750)</option>
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">Qty (Tags)</label>
                <input type="number" min="1" value={item.qty} onChange={(e) => updateItem(idx, 'qty', e.target.value)} className="w-full px-2 py-1.5 border rounded text-xs bg-white" />
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">Gross Wt (g) *</label>
                <input type="number" step="0.001" required value={item.grossWeight} onChange={(e) => updateItem(idx, 'grossWeight', e.target.value)} className="w-full px-2 py-1.5 border rounded text-xs bg-white" />
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">Less Wt (g)</label>
                <input type="number" step="0.001" value={item.lessWeight} onChange={(e) => updateItem(idx, 'lessWeight', e.target.value)} className="w-full px-2 py-1.5 border rounded text-xs bg-white" />
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">Net Wt (g)</label>
                <input type="number" step="0.001" readOnly value={item.netWeight} className="w-full px-2 py-1.5 border rounded text-xs bg-slate-100" />
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">Rate/g ₹ *</label>
                <input type="number" required value={item.ratePerGram} onChange={(e) => updateItem(idx, 'ratePerGram', e.target.value)} className="w-full px-2 py-1.5 border rounded text-xs bg-white" />
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">Making ₹</label>
                <input type="number" value={item.makingCost} onChange={(e) => updateItem(idx, 'makingCost', e.target.value)} className="w-full px-2 py-1.5 border rounded text-xs bg-white" />
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">WS / VA %</label>
                <input type="number" step="0.1" value={item.wastagePercent} onChange={(e) => updateItem(idx, 'wastagePercent', e.target.value)} className="w-full px-2 py-1.5 border rounded text-xs bg-white" />
              </div>
              <div className="flex items-center gap-1">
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

        <div className="flex flex-wrap items-center justify-between gap-4 pt-3 border-t">
          <div className="flex flex-wrap gap-4 text-xs text-slate-600">
            <span>Sub Total: <b>₹{subTotal.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</b></span>
            <span>GST ({form.gstPercent}%): <b>₹{gstAmt.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</b></span>
            <span>Grand Total: <b className="text-slate-900">₹{grandTotal.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</b></span>
            <span>Paid: <b className="text-emerald-700">₹{effectivePaid.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</b></span>
            <span>Balance (Payable): <b className={remainingBalance > 0 ? 'text-rose-700' : 'text-slate-600'}>₹{remainingBalance.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</b></span>
          </div>
          <button type="submit" disabled={saving} className="px-5 py-2 bg-blue-700 hover:bg-blue-800 text-white rounded-lg text-sm font-medium disabled:opacity-50">
            {saving ? 'Saving...' : 'Save Purchase & Add to Stock'}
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
              <th className="p-2">Tags / Net Wt</th>
              <th className="p-2">Total / Paid / Bal</th>
              <th className="p-2">Mode</th>
              <th className="p-2">Price Tags</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {purchases.map((p) => (
              <tr key={p.id} className="hover:bg-slate-50">
                <td className="p-2 font-mono font-semibold text-blue-700">{p.purchase_no}</td>
                <td className="p-2">{p.purchase_date}</td>
                <td className="p-2">{p.supplier_name}</td>
                <td className="p-2">{p.item_count} tags • {p.total_net_weight}g</td>
                <td className="p-2">
                  <div className="font-semibold">₹{Number(p.grand_total).toLocaleString('en-IN')}</div>
                  <div className="text-[11px] text-slate-500">
                    Paid: ₹{Number(p.paid_amount ?? p.grand_total).toLocaleString('en-IN')}
                    {Number(p.balance_amount || 0) > 0 && <span className="text-rose-600 font-semibold"> • Bal: ₹{Number(p.balance_amount).toLocaleString('en-IN')}</span>}
                  </div>
                </td>
                <td className="p-2"><span className="px-2 py-0.5 rounded bg-slate-100 text-xs font-medium">{p.payment_mode}</span></td>
                <td className="p-2">
                  <button onClick={() => printTags(p.items || [])} className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 rounded text-xs font-medium flex items-center gap-1">
                    <Tag className="w-3 h-3" /> Print Price Tags
                  </button>
                </td>
              </tr>
            ))}
            {purchases.length === 0 && <tr><td colSpan="7" className="p-4 text-center text-slate-500">No purchases recorded yet.</td></tr>}
          </tbody>
        </table>
      </div>

      {showAddSupplier && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <form onSubmit={handleQuickAddSupplier} className="bg-white rounded-xl p-5 w-full max-w-sm space-y-3 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-slate-800">Quick Add Supplier</h3>
              <button type="button" onClick={() => setShowAddSupplier(false)} className="p-1 text-slate-500 hover:bg-slate-100 rounded"><X className="w-4 h-4" /></button>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Supplier Name *</label>
              <input type="text" required value={newSupplierName} onChange={(e) => setNewSupplierName(e.target.value)} className="w-full px-3 py-2 border rounded-lg text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Phone</label>
              <input type="text" value={newSupplierPhone} onChange={(e) => setNewSupplierPhone(e.target.value)} className="w-full px-3 py-2 border rounded-lg text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">GSTIN</label>
              <input type="text" value={newSupplierGstin} onChange={(e) => setNewSupplierGstin(e.target.value)} className="w-full px-3 py-2 border rounded-lg text-sm" />
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => setShowAddSupplier(false)} className="px-4 py-2 bg-slate-100 rounded-lg text-sm">Cancel</button>
              <button type="submit" className="px-4 py-2 bg-blue-700 text-white rounded-lg text-sm font-medium">Save Supplier</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
