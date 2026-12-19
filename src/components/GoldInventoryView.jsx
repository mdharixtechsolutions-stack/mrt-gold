import React, { useState, useEffect } from 'react';
import { Package, Search, Tag, RefreshCw } from 'lucide-react';
import api from '../services/api';

export default function GoldInventoryView() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [statusFilter, setStatusFilter] = useState('IN_STOCK');
  const [search, setSearch] = useState('');

  const loadInventory = async () => {
    setLoading(true);
    try {
      const res = await api.get('/gold-trade/inventory', {
        params: { status: statusFilter || undefined, q: search || undefined }
      });
      setItems(res.data?.items || []);
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadInventory();
  }, [statusFilter]);

  const totalWeight = items.reduce((s, i) => s + Number(i.net_weight || 0), 0);
  const totalValue = items.reduce((s, i) => s + Number(i.purchase_value || 0), 0);

  const printSingleTag = (i) => {
    const w = window.open('', '_blank', 'width=400,height=300');
    if (!w) return;
    w.document.write(`
      <html><body style="font-family:sans-serif;padding:16px;">
        <div style="border:1.5px solid #1e3a8a;border-radius:6px;padding:10px;width:220px;">
          <div style="font-size:11px;font-weight:bold;color:#1e3a8a;">M.R THANGAMAIYL • MRT GOLD</div>
          <div style="font-size:13px;font-weight:bold;margin:3px 0;">${i.item_name} (${i.category})</div>
          <div style="font-size:11px;color:#334155;">Purity: ${i.purity} • Net: ${i.net_weight}g</div>
          <div style="font-size:14px;font-weight:bold;margin-top:3px;">₹${Number(i.tag_price || i.purchase_value).toLocaleString()}</div>
          <div style="font-family:monospace;font-size:12px;font-weight:bold;margin-top:4px;">*${i.barcode || i.item_code}*</div>
        </div>
        <script>window.print();</script>
      </body></html>
    `);
    w.document.close();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white/90 p-4 rounded-xl border border-slate-200 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-lg bg-emerald-100 text-emerald-700"><Package className="w-6 h-6" /></div>
          <div>
            <h2 className="text-lg font-bold text-slate-800">New Gold Inventory Stock</h2>
            <p className="text-xs text-slate-500">Live Stock: {items.length} items • {totalWeight.toFixed(3)}g • ₹{totalValue.toLocaleString()}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-4 h-4 absolute left-2.5 top-2.5 text-slate-400" />
            <input
              type="text"
              placeholder="Search code / barcode / name"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && loadInventory()}
              className="pl-8 pr-3 py-1.5 border rounded-lg text-sm"
            />
          </div>
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="px-3 py-1.5 border rounded-lg text-sm">
            <option value="IN_STOCK">In Stock</option>
            <option value="SOLD">Sold</option>
            <option value="">All</option>
          </select>
          <button onClick={loadInventory} className="p-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600">
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="bg-slate-50 text-slate-600 text-xs uppercase">
            <tr>
              <th className="p-2">Item Code / Barcode</th>
              <th className="p-2">Item Name</th>
              <th className="p-2">Category</th>
              <th className="p-2">Purity</th>
              <th className="p-2">Net Wt (g)</th>
              <th className="p-2">Tag Price</th>
              <th className="p-2">Status</th>
              <th className="p-2">Tag</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {items.map((i) => (
              <tr key={i.id} className="hover:bg-slate-50">
                <td className="p-2 font-mono font-semibold text-blue-700">{i.item_code}</td>
                <td className="p-2">{i.item_name}</td>
                <td className="p-2">{i.category}</td>
                <td className="p-2">{i.purity}</td>
                <td className="p-2 font-semibold">{i.net_weight}g</td>
                <td className="p-2">₹{Number(i.tag_price || i.purchase_value).toLocaleString()}</td>
                <td className="p-2">
                  <span className={`px-2 py-0.5 rounded text-xs font-medium ${i.status === 'IN_STOCK' ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>
                    {i.status}
                  </span>
                </td>
                <td className="p-2">
                  <button onClick={() => printSingleTag(i)} className="px-2 py-1 bg-slate-100 hover:bg-slate-200 rounded text-xs flex items-center gap-1">
                    <Tag className="w-3 h-3" /> Print
                  </button>
                </td>
              </tr>
            ))}
            {items.length === 0 && <tr><td colSpan="8" className="p-4 text-center text-slate-500">No inventory items found.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
