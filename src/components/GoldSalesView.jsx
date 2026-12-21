import React, { useState, useEffect } from 'react';
import { Receipt, Plus, Trash2, Printer, RefreshCw } from 'lucide-react';
import api from '../services/api';

export default function GoldSalesView({ customers = [], onRefresh }) {
  const [sales, setSales] = useState([]);
  const [stock, setStock] = useState([]);
  const [billDesign, setBillDesign] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [lastSale, setLastSale] = useState(null);

  const [barcodeInput, setBarcodeInput] = useState('');
  const [cart, setCart] = useState([]);
  const [form, setForm] = useState({
    customerId: '',
    customerName: 'Walk-in Customer',
    customerPhone: '',
    paymentMode: 'CASH',
    cashAmount: '',
    bankAmount: '',
    gstPercent: 3,
    discountAmount: 0,
    oldGoldEnabled: false,
    oldGoldWeight: '',
    oldGoldPurity: '22K (916)',
    oldGoldRate: '6800'
  });

  const loadData = async () => {
    setLoading(true);
    try {
      const [salesRes, invRes, designRes] = await Promise.all([
        api.get('/gold-trade/sales'),
        api.get('/gold-trade/inventory', { params: { status: 'IN_STOCK' } }),
        api.get('/gold-trade/bill-design')
      ]);
      setSales(salesRes.data?.sales || []);
      setStock(invRes.data?.items || []);
      setBillDesign(designRes.data?.design || null);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const addItemByCode = (codeOrId) => {
    const q = String(codeOrId || '').trim().toLowerCase();
    if (!q) return;
    const found = stock.find(
      (i) =>
        (String(i.item_code).toLowerCase() === q ||
          String(i.barcode).toLowerCase() === q ||
          String(i.id) === q) &&
        !cart.some((c) => c.inventoryId === i.id)
    );
    if (!found) {
      setError(`Item "${codeOrId}" not found in stock or already added.`);
      return;
    }
    setError('');
    setCart([
      ...cart,
      {
        inventoryId: found.id,
        itemCode: found.item_code,
        itemName: found.item_name,
        purity: found.purity,
        netWeight: found.net_weight,
        ratePerGram: found.rate_per_gram || 7200,
        wastagePercent: Number(found.wastage_percent ?? 8),
        makingCharges: found.making_cost || 500,
        imageUrl: found.image_url || ''
      }
    ]);
    setBarcodeInput('');
  };

  const calcLine = (c) => {
    const goldVal = Number(c.netWeight) * Number(c.ratePerGram);
    const wastage = (goldVal * Number(c.wastagePercent || 0)) / 100;
    return goldVal + wastage + Number(c.makingCharges || 0);
  };

  const subTotal = cart.reduce((s, c) => s + calcLine(c), 0);
  const taxable = Math.max(0, subTotal - Number(form.discountAmount || 0));
  const gstAmt = (taxable * Number(form.gstPercent || 0)) / 100;
  const oldGoldVal = form.oldGoldEnabled ? Number(form.oldGoldWeight || 0) * Number(form.oldGoldRate || 0) : 0;
  const netPayable = Math.max(0, taxable + gstAmt - oldGoldVal);

  const handleCheckout = async (e) => {
    e.preventDefault();
    if (cart.length === 0) return setError('Add at least one item to bill.');
    setError('');
    setSuccessMsg('');
    try {
      const res = await api.post('/gold-trade/sales', {
        ...form,
        oldGoldValue: oldGoldVal,
        oldGoldDetails: form.oldGoldEnabled ? { weight: form.oldGoldWeight, purity: form.oldGoldPurity, rate: form.oldGoldRate } : null,
        items: cart.map((c) => ({ ...c, lineTotal: calcLine(c) }))
      });
      setLastSale(res.data?.sale);
      setSuccessMsg(`Invoice ${res.data?.sale?.invoice_no} saved & stock deducted!`);
      setCart([]);
      loadData();
      if (onRefresh) onRefresh();
    } catch (err) {
      setError(err.response?.data?.error || err.message || 'Failed to complete sale');
    }
  };

  const printInvoice = (sale) => {
    const d = billDesign || {
      shopName: 'M.R Thangamaiyl (MRT Gold)',
      address: 'Main Bazaar, Tamil Nadu',
      phone: '+91 98765 43210',
      gstin: '',
      layoutSize: 'A4',
      terms: 'Goods once sold cannot be taken back.',
      footerText: 'Thank you!',
      signatureLabel: 'Authorized Signatory'
    };
    const isThermal = d.layoutSize === 'THERMAL_80' || d.layoutSize === 'THERMAL_54';
    const width = d.layoutSize === 'THERMAL_54' ? '54mm' : d.layoutSize === 'THERMAL_80' ? '80mm' : '210mm';

    const w = window.open('', '_blank', 'width=800,height=700');
    if (!w) return;
    w.document.write(`
      <html><head><title>Invoice ${sale.invoice_no}</title>
      <style>
        body { font-family: sans-serif; margin: 0 auto; padding: ${isThermal ? '6px' : '20px'}; width: ${width}; font-size: ${isThermal ? '11px' : '13px'}; }
        .center { text-align: center; }
        table { width: 100%; border-collapse: collapse; margin-top: 10px; }
        th, td { border-bottom: 1px solid #ddd; padding: 4px; text-align: left; }
        .right { text-align: right; }
        .bold { font-weight: bold; }
      </style></head><body>
        <div class="center">
          <div class="bold" style="font-size:${isThermal ? '14px' : '18px'}">${d.shopName}</div>
          <div>${d.address}</div>
          <div>Ph: ${d.phone} ${d.gstin ? `• GSTIN: ${d.gstin}` : ''}</div>
          <hr/>
          <div class="bold">NEW GOLD TAX INVOICE</div>
        </div>
        <div>Invoice: <b>${sale.invoice_no}</b> • Date: ${sale.sale_date}</div>
        <div>Customer: ${sale.customer_name} ${sale.customer_phone ? `(${sale.customer_phone})` : ''}</div>
        <table>
          <thead><tr><th>Item</th><th>Wt(g)</th><th class="right">Amount</th></tr></thead>
          <tbody>
            ${(sale.items || []).map((i) => `
              <tr>
                <td>${i.item_name} (${i.purity})</td>
                <td>${i.net_weight}</td>
                <td class="right">₹${Number(i.line_total).toLocaleString()}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
        <div style="margin-top:8px;" class="right">
          <div>Sub Total: ₹${Number(sale.sub_total).toLocaleString()}</div>
          ${sale.discount_amount > 0 ? `<div>Discount: -₹${Number(sale.discount_amount).toLocaleString()}</div>` : ''}
          <div>GST (${sale.gst_percent}%): ₹${Number(sale.gst_amount).toLocaleString('en-IN')}</div>
          ${Number(sale.old_gold_value || 0) > 0 ? `<div>Old Gold Exchange${sale.old_gold_details?.weight ? ` (${sale.old_gold_details.weight}g ${sale.old_gold_details.purity || ''})` : ''}: -₹${Number(sale.old_gold_value).toLocaleString('en-IN')}</div>` : ''}
          <div class="bold" style="font-size:15px;">Net Payable: ₹${Number(sale.net_payable).toLocaleString('en-IN')}</div>
          <div style="font-size:11px;margin-top:4px;">Mode: <b>${sale.payment_mode}</b>${sale.payment_mode === 'SPLIT' ? ` (Cash: ₹${Number(sale.cash_amount || 0).toLocaleString('en-IN')} | Bank: ₹${Number(sale.bank_amount || 0).toLocaleString('en-IN')})` : ''}</div>
          ${Number(sale.balance_amount || 0) > 0 ? `<div style="font-size:11px;color:#b91c1c;"><b>Pending Balance: ₹${Number(sale.balance_amount).toLocaleString('en-IN')}</b></div>` : ''}
        </div>
        <hr/>
        <div style="font-size:10px;">${(d.terms || '').replace(/\n/g, '<br/>')}</div>
        <div class="center" style="margin-top:10px;">${d.footerText || ''}</div>
        <div class="right" style="margin-top:20px;">${d.signatureLabel || 'Authorized Signatory'}</div>
        <script>window.print();</script>
      </body></html>
    `);
    w.document.close();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white/90 p-4 rounded-xl border border-slate-200 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-lg bg-indigo-100 text-indigo-700"><Receipt className="w-6 h-6" /></div>
          <div>
            <h2 className="text-lg font-bold text-slate-800">New Gold Sales Billing</h2>
            <p className="text-xs text-slate-500">Barcode/Tag Selection • Auto Stock Deduction • A4 & Thermal Print</p>
          </div>
        </div>
        <button onClick={loadData} className="p-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600">
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {error && <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">{error}</div>}
      {successMsg && (
        <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm flex items-center justify-between">
          <span>{successMsg}</span>
          {lastSale && (
            <button onClick={() => printInvoice(lastSale)} className="px-3 py-1 bg-emerald-700 text-white rounded-lg text-xs flex items-center gap-1">
              <Printer className="w-3.5 h-3.5" /> Print Invoice
            </button>
          )}
        </div>
      )}

      <form onSubmit={handleCheckout} className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <select
            value={form.customerId}
            onChange={(e) => {
              const c = customers.find((x) => String(x.id) === e.target.value);
              setForm({
                ...form,
                customerId: e.target.value,
                customerName: c ? (c.name || c.full_name) : 'Walk-in Customer',
                customerPhone: c ? (c.phone || c.mobile || '') : ''
              });
            }}
            className="px-3 py-2 border rounded-lg text-sm"
          >
            <option value="">Walk-in Customer</option>
            {customers.map((c) => (
              <option key={c.id} value={c.id}>{c.name || c.full_name} ({c.phone || c.mobile || c.id})</option>
            ))}
          </select>
          <input type="text" placeholder="Customer Name" value={form.customerName} onChange={(e) => setForm({ ...form, customerName: e.target.value })} className="px-3 py-2 border rounded-lg text-sm" />
          <input type="text" placeholder="Customer Phone" value={form.customerPhone} onChange={(e) => setForm({ ...form, customerPhone: e.target.value })} className="px-3 py-2 border rounded-lg text-sm" />
          <select value={form.paymentMode} onChange={(e) => setForm({ ...form, paymentMode: e.target.value })} className="px-3 py-2 border rounded-lg text-sm">
            <option value="CASH">Cash</option>
            <option value="BANK">Bank / UPI / Card</option>
            <option value="SPLIT">Split (Cash + Bank)</option>
          </select>
        </div>
        {form.paymentMode === 'SPLIT' && (
          <div className="grid grid-cols-2 gap-3 bg-blue-50 p-3 rounded-lg">
            <input type="number" placeholder="Cash Amount ₹" value={form.cashAmount} onChange={(e) => setForm({ ...form, cashAmount: e.target.value })} className="px-3 py-2 border rounded-lg text-sm bg-white" />
            <input type="number" placeholder="Bank / UPI Amount ₹" value={form.bankAmount} onChange={(e) => setForm({ ...form, bankAmount: e.target.value })} className="px-3 py-2 border rounded-lg text-sm bg-white" />
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          <input
            type="text"
            placeholder="Scan Barcode or Enter Item Code (e.g. MRTG-...)"
            value={barcodeInput}
            onChange={(e) => setBarcodeInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                addItemByCode(barcodeInput);
              }
            }}
            className="flex-1 min-w-[220px] px-3 py-2 border rounded-lg text-sm"
          />
          <button type="button" onClick={() => addItemByCode(barcodeInput)} className="px-4 py-2 bg-blue-700 text-white rounded-lg text-sm flex items-center gap-1">
            <Plus className="w-4 h-4" /> Add Item
          </button>
          <select onChange={(e) => { if (e.target.value) addItemByCode(e.target.value); e.target.value = ''; }} className="px-3 py-2 border rounded-lg text-sm">
            <option value="">Or Pick from In-Stock ({stock.length})</option>
            {stock.map((s) => (
              <option key={s.id} value={s.item_code}>{s.item_code} - {s.item_name} ({s.net_weight}g)</option>
            ))}
          </select>
        </div>

        {cart.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-slate-600 text-xs uppercase">
                <tr>
                  <th className="p-2">Item</th>
                  <th className="p-2">Net Wt</th>
                  <th className="p-2">Rate/g ₹</th>
                  <th className="p-2">Wastage %</th>
                  <th className="p-2">Making ₹</th>
                  <th className="p-2">Line Total</th>
                  <th className="p-2"></th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {cart.map((c, idx) => (
                  <tr key={c.inventoryId}>
                    <td className="p-2 font-medium">{c.itemName} <span className="text-xs text-slate-500">({c.itemCode})</span></td>
                    <td className="p-2">{c.netWeight}g</td>
                    <td className="p-2"><input type="number" value={c.ratePerGram} onChange={(e) => { const n = [...cart]; n[idx].ratePerGram = e.target.value; setCart(n); }} className="w-20 px-2 py-1 border rounded text-xs" /></td>
                    <td className="p-2"><input type="number" value={c.wastagePercent} onChange={(e) => { const n = [...cart]; n[idx].wastagePercent = e.target.value; setCart(n); }} className="w-16 px-2 py-1 border rounded text-xs" /></td>
                    <td className="p-2"><input type="number" value={c.makingCharges} onChange={(e) => { const n = [...cart]; n[idx].makingCharges = e.target.value; setCart(n); }} className="w-20 px-2 py-1 border rounded text-xs" /></td>
                    <td className="p-2 font-semibold">₹{calcLine(c).toLocaleString(undefined, { maximumFractionDigits: 2 })}</td>
                    <td className="p-2"><button type="button" onClick={() => setCart(cart.filter((_, i) => i !== idx))} className="text-red-600"><Trash2 className="w-4 h-4" /></button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t">
          <div className="flex flex-wrap items-center gap-3">
            <label className="text-xs text-slate-600">
              Discount ₹
              <input type="number" value={form.discountAmount} onChange={(e) => setForm({ ...form, discountAmount: e.target.value })} className="ml-2 w-24 px-2 py-1 border rounded text-sm" />
            </label>
            <label className="text-xs text-slate-600">
              GST %
              <input type="number" step="0.1" value={form.gstPercent} onChange={(e) => setForm({ ...form, gstPercent: e.target.value })} className="ml-2 w-16 px-2 py-1 border rounded text-sm" />
            </label>
            <label className="text-xs font-medium text-amber-800 flex items-center gap-1.5 cursor-pointer">
              <input type="checkbox" checked={form.oldGoldEnabled} onChange={(e) => setForm({ ...form, oldGoldEnabled: e.target.checked })} />
              Old Gold Exchange
            </label>
          </div>
          {form.oldGoldEnabled && (
            <div className="w-full grid grid-cols-3 gap-2 bg-amber-50 p-2.5 rounded-lg border border-amber-200">
              <input type="number" step="0.001" placeholder="Old Gold Wt (g)" value={form.oldGoldWeight} onChange={(e) => setForm({ ...form, oldGoldWeight: e.target.value })} className="px-2 py-1.5 border rounded text-xs bg-white" />
              <select value={form.oldGoldPurity} onChange={(e) => setForm({ ...form, oldGoldPurity: e.target.value })} className="px-2 py-1.5 border rounded text-xs bg-white">
                <option>22K (916)</option><option>18K (750)</option><option>24K (999)</option>
              </select>
              <input type="number" placeholder="Old Gold Rate/g ₹" value={form.oldGoldRate} onChange={(e) => setForm({ ...form, oldGoldRate: e.target.value })} className="px-2 py-1.5 border rounded text-xs bg-white" />
            </div>
          )}
          <div className="flex items-center gap-4">
            <div className="text-right">
              <div className="text-xs text-slate-500">
                GST: ₹{gstAmt.toFixed(2)}
                {oldGoldVal > 0 && <span className="text-amber-700 font-semibold"> • Old Gold: -₹{oldGoldVal.toLocaleString('en-IN')}</span>}
              </div>
              {form.paymentMode === 'SPLIT' && (
                <div className="text-[11px] text-blue-700">
                  Split Paid: ₹{(Number(form.cashAmount || 0) + Number(form.bankAmount || 0)).toLocaleString('en-IN')}
                  {Math.max(0, netPayable - (Number(form.cashAmount || 0) + Number(form.bankAmount || 0))) > 0 && (
                    <span className="text-rose-600 font-semibold"> • Bal: ₹{Math.max(0, netPayable - (Number(form.cashAmount || 0) + Number(form.bankAmount || 0))).toLocaleString('en-IN', { maximumFractionDigits: 2 })}</span>
                  )}
                </div>
              )}
              <div className="text-lg font-bold text-slate-800">Net Payable: ₹{netPayable.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</div>
            </div>
            <button type="submit" className="px-5 py-2.5 bg-blue-700 hover:bg-blue-800 text-white rounded-lg text-sm font-medium">
              Complete Sale & Print
            </button>
          </div>
        </div>
      </form>

      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
        <h3 className="font-semibold text-slate-800 mb-3">Recent New Gold Sales</h3>
        <table className="w-full text-sm text-left">
          <thead className="bg-slate-50 text-slate-600 text-xs uppercase">
            <tr>
              <th className="p-2">Invoice</th>
              <th className="p-2">Date</th>
              <th className="p-2">Customer</th>
              <th className="p-2">Items / Wt</th>
              <th className="p-2">Net Payable</th>
              <th className="p-2">Print</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {sales.map((s) => (
              <tr key={s.id} className="hover:bg-slate-50">
                <td className="p-2 font-mono font-semibold text-blue-700">{s.invoice_no}</td>
                <td className="p-2">{s.sale_date}</td>
                <td className="p-2">{s.customer_name}</td>
                <td className="p-2">{s.item_count} items • {s.total_net_weight}g</td>
                <td className="p-2 font-semibold">₹{Number(s.net_payable).toLocaleString()}</td>
                <td className="p-2">
                  <button onClick={() => printInvoice(s)} className="px-2 py-1 bg-slate-100 hover:bg-slate-200 rounded text-xs flex items-center gap-1">
                    <Printer className="w-3 h-3" /> Print
                  </button>
                </td>
              </tr>
            ))}
            {sales.length === 0 && <tr><td colSpan="6" className="p-4 text-center text-slate-500">No sales recorded yet.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
