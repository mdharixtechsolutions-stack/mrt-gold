import React, { useState, useEffect } from 'react';
import { Building2, Plus, RefreshCw, Eye, Pencil, Trash2, IndianRupee } from 'lucide-react';
import api from '../services/api';

const EMPTY_FORM = { name: '', phone: '', gstin: '', pan: '', address: '', openingBalance: 0, active: true };

export default function SupplierMasterView() {
  const [suppliers, setSuppliers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [viewingSupplier, setViewingSupplier] = useState(null);
  const [payingSupplier, setPayingSupplier] = useState(null);
  const [payForm, setPayForm] = useState({ amount: '', paymentMode: 'CASH', remarks: '' });
  const [form, setForm] = useState(EMPTY_FORM);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const loadSuppliers = async () => {
    setLoading(true);
    try {
      const res = await api.get('/gold-trade/suppliers');
      setSuppliers(res.data?.suppliers || []);
    } catch {
      setSuppliers([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSuppliers();
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      if (editingId) {
        await api.put(`/gold-trade/suppliers/${editingId}`, form);
      } else {
        await api.post('/gold-trade/suppliers', form);
      }
      setShowModal(false);
      setEditingId(null);
      setForm(EMPTY_FORM);
      await loadSuppliers();
    } catch (err) {
      setError(err.response?.data?.error || err.message || 'Failed to save supplier');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (s) => {
    if (!window.confirm(`Delete supplier "${s.name}"?`)) return;
    await api.delete(`/gold-trade/suppliers/${s.id}`);
    loadSuppliers();
  };

  const handlePaySupplier = async (e) => {
    e.preventDefault();
    if (!payingSupplier) return;
    const res = await api.post(`/gold-trade/suppliers/${payingSupplier.id}/pay`, payForm);
    const payment = res.data?.payment;
    setPayingSupplier(null);
    setPayForm({ amount: '', paymentMode: 'CASH', remarks: '' });
    loadSuppliers();
    if (payment) {
      const w = window.open('', '_blank', 'width=500,height=400');
      if (w) {
        w.document.write(`
          <html><body style="font-family:sans-serif;padding:20px;">
            <h3>M.R THANGAMAIYL (MRT GOLD)</h3>
            <h4>SUPPLIER PAYMENT VOUCHER</h4>
            <p><b>Voucher No:</b> ${payment.voucher_no}<br/>
            <b>Date:</b> ${payment.payment_date}<br/>
            <b>Supplier:</b> ${payment.supplier_name}<br/>
            <b>Paid Amount:</b> ₹${Number(payment.amount).toLocaleString()}<br/>
            <b>Mode:</b> ${payment.payment_mode}<br/>
            <b>Remaining Payable:</b> ₹${Number(payment.remaining_balance).toLocaleString()}</p>
            <script>window.print();</script>
          </body></html>
        `);
        w.document.close();
      }
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white/90 p-4 rounded-xl border border-slate-200 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-lg bg-blue-100 text-blue-700"><Building2 className="w-6 h-6" /></div>
          <div>
            <h2 className="text-lg font-bold text-slate-800">Supplier Master</h2>
            <p className="text-xs text-slate-500">New Gold Suppliers • Payables & Payment Vouchers</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => { setEditingId(null); setForm(EMPTY_FORM); setShowModal(true); }}
            className="px-3.5 py-2 bg-blue-700 hover:bg-blue-800 text-white rounded-lg text-sm font-medium flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" /> Add Supplier
          </button>
          <button onClick={loadSuppliers} className="p-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600">
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="bg-slate-50 text-slate-600 text-xs uppercase">
            <tr>
              <th className="p-2">Name</th>
              <th className="p-2">Phone</th>
              <th className="p-2">GSTIN / PAN</th>
              <th className="p-2">Payable Bal</th>
              <th className="p-2">Status</th>
              <th className="p-2 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {suppliers.map((s) => (
              <tr key={s.id} className="hover:bg-slate-50">
                <td className="p-2 font-semibold">{s.name}</td>
                <td className="p-2">{s.phone}</td>
                <td className="p-2 text-xs">{s.gstin || '-'} {s.pan ? `/ ${s.pan}` : ''}</td>
                <td className="p-2 font-semibold text-amber-700">₹{Number(s.payable_balance ?? s.opening_balance ?? 0).toLocaleString()}</td>
                <td className="p-2">
                  <span className={`px-2 py-0.5 rounded text-xs font-medium ${s.active ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>
                    {s.active ? 'Active' : 'Inactive'}
                  </span>
                </td>
                <td className="p-2 flex justify-end gap-1">
                  <button onClick={() => setViewingSupplier(s)} className="p-1.5 rounded hover:bg-slate-100 text-slate-600" title="View"><Eye className="w-4 h-4" /></button>
                  <button onClick={() => { setEditingId(s.id); setForm({ name: s.name, phone: s.phone, gstin: s.gstin, pan: s.pan, address: s.address, openingBalance: s.opening_balance, active: s.active }); setShowModal(true); }} className="p-1.5 rounded hover:bg-blue-50 text-blue-600" title="Edit"><Pencil className="w-4 h-4" /></button>
                  <button onClick={() => { setPayingSupplier(s); setPayForm({ amount: s.payable_balance ?? s.opening_balance ?? 0, paymentMode: 'CASH', remarks: '' }); }} className="p-1.5 rounded hover:bg-emerald-50 text-emerald-700" title="Pay Supplier"><IndianRupee className="w-4 h-4" /></button>
                  <button onClick={() => handleDelete(s)} className="p-1.5 rounded hover:bg-red-50 text-red-600" title="Delete"><Trash2 className="w-4 h-4" /></button>
                </td>
              </tr>
            ))}
            {suppliers.length === 0 && <tr><td colSpan="6" className="p-4 text-center text-slate-500">No suppliers added yet.</td></tr>}
          </tbody>
        </table>
      </div>

      {showModal && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <form onSubmit={handleSave} className="bg-white rounded-xl p-5 w-full max-w-md space-y-3 shadow-xl">
            <h3 className="font-bold text-slate-800">{editingId ? 'Edit Supplier' : 'Add Supplier'}</h3>
            {error && <div className="p-2 rounded bg-red-50 border border-red-200 text-red-700 text-xs">{error}</div>}
            <input type="text" required placeholder="Supplier Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full px-3 py-2 border rounded-lg text-sm" />
            <input type="text" placeholder="Contact Phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="w-full px-3 py-2 border rounded-lg text-sm" />
            <div className="grid grid-cols-2 gap-2">
              <input type="text" placeholder="GSTIN" value={form.gstin} onChange={(e) => setForm({ ...form, gstin: e.target.value })} className="px-3 py-2 border rounded-lg text-sm" />
              <input type="text" placeholder="PAN" value={form.pan} onChange={(e) => setForm({ ...form, pan: e.target.value })} className="px-3 py-2 border rounded-lg text-sm" />
            </div>
            <input type="text" placeholder="Address" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} className="w-full px-3 py-2 border rounded-lg text-sm" />
            <input type="number" placeholder="Opening Balance ₹" value={form.openingBalance} onChange={(e) => setForm({ ...form, openingBalance: e.target.value })} className="w-full px-3 py-2 border rounded-lg text-sm" />
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowModal(false)} className="px-4 py-2 rounded-lg bg-slate-100 text-sm">Cancel</button>
              <button type="submit" disabled={saving} className="px-4 py-2 rounded-lg bg-blue-700 text-white text-sm font-medium disabled:opacity-50">{saving ? 'Saving...' : 'Save'}</button>
            </div>
          </form>
        </div>
      )}

      {viewingSupplier && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl p-5 w-full max-w-md space-y-2 shadow-xl text-sm">
            <h3 className="font-bold text-slate-800 text-base">{viewingSupplier.name}</h3>
            <div><b>Phone:</b> {viewingSupplier.phone || '-'}</div>
            <div><b>GSTIN:</b> {viewingSupplier.gstin || '-'} • <b>PAN:</b> {viewingSupplier.pan || '-'}</div>
            <div><b>Address:</b> {viewingSupplier.address || '-'}</div>
            <div><b>Payable Balance:</b> ₹{Number(viewingSupplier.payable_balance ?? viewingSupplier.opening_balance ?? 0).toLocaleString()}</div>
            <div className="flex justify-end pt-3">
              <button onClick={() => setViewingSupplier(null)} className="px-4 py-2 rounded-lg bg-slate-100 text-sm">Close</button>
            </div>
          </div>
        </div>
      )}

      {payingSupplier && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <form onSubmit={handlePaySupplier} className="bg-white rounded-xl p-5 w-full max-w-md space-y-3 shadow-xl">
            <h3 className="font-bold text-slate-800">Pay Supplier • {payingSupplier.name}</h3>
            <input type="number" required min="1" placeholder="Amount ₹" value={payForm.amount} onChange={(e) => setPayForm({ ...payForm, amount: e.target.value })} className="w-full px-3 py-2 border rounded-lg text-sm" />
            <select value={payForm.paymentMode} onChange={(e) => setPayForm({ ...payForm, paymentMode: e.target.value })} className="w-full px-3 py-2 border rounded-lg text-sm">
              <option value="CASH">Cash</option>
              <option value="BANK">Bank / UPI</option>
            </select>
            <input type="text" placeholder="Remarks" value={payForm.remarks} onChange={(e) => setPayForm({ ...payForm, remarks: e.target.value })} className="w-full px-3 py-2 border rounded-lg text-sm" />
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setPayingSupplier(null)} className="px-4 py-2 rounded-lg bg-slate-100 text-sm">Cancel</button>
              <button type="submit" className="px-4 py-2 rounded-lg bg-emerald-700 text-white text-sm font-medium">Pay & Print Voucher</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
