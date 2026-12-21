import React, { useState, useEffect } from 'react';
import { Package, Search, Tag, RefreshCw, Printer } from 'lucide-react';
import api from '../services/api';
import { buildPriceTagPrintHtml } from '../utils/barcodeSvg';

export default function GoldInventoryView() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [statusFilter, setStatusFilter] = useState('IN_STOCK');
  const [search, setSearch] = useState('');
  const [selectedIds, setSelectedIds] = useState([]);

  const loadInventory = async () => {
    setLoading(true);
    try {
      const res = await api.get('/gold-trade/inventory', {
        params: { status: statusFilter || undefined, q: search || undefined }
      });
      setItems(res.data?.items || []);
      setSelectedIds([]);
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

  const printTags = (list) => {
    if (!list || list.length === 0) return;
    const w = window.open('', '_blank', 'width=820,height=620');
    if (!w) return;
    w.document.write(buildPriceTagPrintHtml(list, { shopName: 'M.R THANGAMAIYL', showPrice: true, showVa: true }));
    w.document.close();
  };

  const toggleSelect = (id) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const toggleSelectAll = () => {
    if (selectedIds.length === items.length) setSelectedIds([]);
    else setSelectedIds(items.map((i) => i.id));
  };

  const selectedItems = items.filter((i) => selectedIds.includes(i.id));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white/90 p-4 rounded-xl border border-slate-200 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-lg bg-emerald-100 text-emerald-700"><Package className="w-6 h-6" /></div>
          <div>
            <h2 className="text-lg font-bold text-slate-800">New Gold Inventory Stock</h2>
            <p className="text-xs text-slate-500">Live Stock: {items.length} tags • {totalWeight.toFixed(3)}g • ₹{totalValue.toLocaleString('en-IN')}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {selectedItems.length > 0 && (
            <button onClick={() => printTags(selectedItems)} className="px-3 py-1.5 bg-blue-700 hover:bg-blue-800 text-white rounded-lg text-xs font-medium flex items-center gap-1.5">
              <Printer className="w-3.5 h-3.5" /> Print Selected ({selectedItems.length})
            </button>
          )}
          <div className="relative">
            <Search className="w-4 h-4 absolute left-2.5 top-2 text-slate-400" />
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
          <button onClick={loadInventory} className="p-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600" title="Refresh">
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="bg-slate-50 text-slate-600 text-xs uppercase">
            <tr>
              <th className="p-2 w-8"><input type="checkbox" checked={items.length > 0 && selectedIds.length === items.length} onChange={toggleSelectAll} /></th>
              <th className="p-2">Tag / Barcode</th>
              <th className="p-2">Item</th>
              <th className="p-2">Carat</th>
              <th className="p-2">Gross / Net (g)</th>
              <th className="p-2">WS % / Making</th>
              <th className="p-2">Tag Price</th>
              <th className="p-2">Supplier</th>
              <th className="p-2">Status</th>
              <th className="p-2">Tag</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {items.map((i) => (
              <tr key={i.id} className="hover:bg-slate-50">
                <td className="p-2"><input type="checkbox" checked={selectedIds.includes(i.id)} onChange={() => toggleSelect(i.id)} /></td>
                <td className="p-2 font-mono font-semibold text-blue-700 text-xs">{i.item_code}</td>
                <td className="p-2">
                  <div className="flex items-center gap-2">
                    {i.image_url && <img src={i.image_url} alt={i.item_name} className="w-7 h-7 rounded object-cover border" />}
                    <div>
                      <div className="font-medium text-slate-800">{i.item_name}</div>
                      <div className="text-[11px] text-slate-500">{i.category}</div>
                    </div>
                  </div>
                </td>
                <td className="p-2 text-xs">{i.purity}</td>
                <td className="p-2 text-xs">
                  <div>G: {Number(i.gross_weight || i.net_weight).toFixed(3)}g</div>
                  <div className="font-semibold">N: {Number(i.net_weight).toFixed(3)}g</div>
                </td>
                <td className="p-2 text-xs">{i.wastage_percent || 0}% / ₹{Number(i.making_cost || 0).toLocaleString('en-IN')}</td>
                <td className="p-2 font-semibold">₹{Number(i.tag_price || i.purchase_value).toLocaleString('en-IN')}</td>
                <td className="p-2 text-xs text-slate-600">{i.supplier_name || '-'}</td>
                <td className="p-2">
                  <span className={`px-2 py-0.5 rounded text-xs font-medium ${i.status === 'IN_STOCK' ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>
                    {i.status}
                  </span>
                </td>
                <td className="p-2">
                  <button onClick={() => printTags([i])} className="px-2 py-1 bg-slate-100 hover:bg-slate-200 rounded text-xs flex items-center gap-1">
                    <Tag className="w-3 h-3" /> Print
                  </button>
                </td>
              </tr>
            ))}
            {items.length === 0 && <tr><td colSpan="10" className="p-4 text-center text-slate-500">No inventory items found.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
