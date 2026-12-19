import React, { useState, useEffect } from 'react';
import { Building2, Plus, RefreshCw } from 'lucide-react';
import api from '../services/api';

export default function SupplierMasterView() {
  const [suppliers, setSuppliers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState({ name: '', phone: '', gstin: '', pan: '', address: '', openingBalance: 0, active: true });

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
    await api.post('/gold-trade/suppliers', form);
    setForm({ name: '', phone: '', gstin: '', pan: '', address: '', openingBalance: 0, active: true });
    loadSuppliers();
  };

  const toggleActive = async (s) => {
    await api.put(`/gold-trade/suppliers/${s.id}`, { active: !s.active });
    loadSuppliers();
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between bg-white/90 p-4 rounded-xl border border-slate-200 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-lg bg-blue-100 text-blue-700"><Building2 className="w-6 h-6" /></div>
          <div>
            <h2 className="text-lg font-bold text-slate-800">Supplier Master</h2>
            <p className="text-xs text-slate-500">New Gold Bullion & Jewellery Suppliers • Linked to Purchases & Accounts</p>
          </div>
        </div>
        <button onClick={loadSuppliers} className="p-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600">
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <form onSubmit={handleSave} className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm space-y-3 h-fit">
          <h3 className="font-semibold text-slate-800 flex items-center gap-2"><Plus className="w-4 h-4" /> Add Supplier</h3>
          <input type="text" required placeholder="Supplier Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full px-3 py-2 border rounded-lg text-sm" />
          <input type="text" placeholder="Contact Phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="w-full px-3 py-2 border rounded-lg text-sm" />
          <div className="grid grid-cols-2 gap-2">
            <input type="text" placeholder="GSTIN" value={form.gstin} onChange={(e) => setForm({ ...form, gstin: e.target.value })} className="px-3 py-2 border rounded-lg text-sm" />
            <input type="text" placeholder="PAN" value={form.pan} onChange={(e) => setForm({ ...form, pan: e.target.value })} className="px-3 py-2 border rounded-lg text-sm" />
          </div>
          <input type="text" placeholder="Address" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} className="w-full px-3 py-2 border rounded-lg text-sm" />
          <input type="number" placeholder="Opening Balance ₹" value={form.openingBalance} onChange={(e) => setForm({ ...form, openingBalance: e.target.value })} className="w-full px-3 py-2 border rounded-lg text-sm" />
          <button type="submit" className="w-full py-2 bg-blue-700 hover:bg-blue-800 text-white rounded-lg text-sm font-medium">Save Supplier</button>
        </form>

        <div className="lg:col-span-2 bg-white p-4 rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 text-slate-600 text-xs uppercase">
              <tr>
                <th className="p-2">Name</th>
                <th className="p-2">Phone</th>
                <th className="p-2">GSTIN / PAN</th>
                <th className="p-2">Opening Bal</th>
                <th className="p-2">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {suppliers.map((s) => (
                <tr key={s.id} className="hover:bg-slate-50">
                  <td className="p-2 font-semibold">{s.name}</td>
                  <td className="p-2">{s.phone}</td>
                  <td className="p-2 text-xs">{s.gstin || '-'} {s.pan ? `/ ${s.pan}` : ''}</td>
                  <td className="p-2">₹{Number(s.opening_balance || 0).toLocaleString()}</td>
                  <td className="p-2">
                    <button onClick={() => toggleActive(s)} className={`px-2 py-0.5 rounded text-xs font-medium ${s.active ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>
                      {s.active ? 'Active' : 'Inactive'}
                    </button>
                  </td>
                </tr>
              ))}
              {suppliers.length === 0 && <tr><td colSpan="5" className="p-4 text-center text-slate-500">No suppliers added yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
