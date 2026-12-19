import React, { useState, useEffect } from 'react';
import { PiggyBank, Plus, Users, Receipt, Award, CheckCircle2, RefreshCw } from 'lucide-react';
import api from '../services/api';

export default function GoldSavingsView({ customers = [], onRefresh, defaultTab = 'enrollments' }) {
  const [activeTab, setActiveTab] = useState(defaultTab);
  const [schemes, setSchemes] = useState([]);
  const [enrollments, setEnrollments] = useState([]);
  const [dashStats, setDashStats] = useState({
    totalCustomers: 0,
    todayGoldSales: 0,
    cashBalance: 0,
    bankBalance: 0,
    supplierOutstanding: 0,
    suppliers: []
  });
  const [activeCardModal, setActiveCardModal] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Scheme form
  const [schemeForm, setSchemeForm] = useState({
    name: '',
    type: 'AMOUNT',
    durationMonths: 11,
    monthlyAmount: 2000,
    bonusPercent: 5,
    description: ''
  });

  // Enrollment form
  const [enrollForm, setEnrollForm] = useState({
    customerId: '',
    schemeId: '',
    monthlyAmount: ''
  });

  // Installment modal/inline
  const [selectedEnrollment, setSelectedEnrollment] = useState(null);
  const [installmentForm, setInstallmentForm] = useState({
    amount: '',
    goldRate: 7200,
    paymentMode: 'CASH',
    remarks: ''
  });

  const loadData = async () => {
    setLoading(true);
    setError('');
    try {
      const [sRes, eRes, stRes, supRes] = await Promise.all([
        api.get('/gold-savings/schemes'),
        api.get('/gold-savings/enrollments'),
        api.get('/stats').catch(() => ({ data: {} })),
        api.get('/gold-trade/suppliers').catch(() => ({ data: { suppliers: [] } }))
      ]);
      setSchemes(sRes.data?.schemes || []);
      setEnrollments(eRes.data?.enrollments || []);
      const supOut = (supRes.data?.suppliers || []).reduce(
        (sum, s) => sum + Number(s.payable_balance ?? s.opening_balance ?? 0),
        0
      );
      setDashStats({
        totalCustomers: stRes.data?.totalCustomers || customers.length || 0,
        todayGoldSales: stRes.data?.todayGoldSales || 0,
        cashBalance: stRes.data?.cashBalance || 0,
        bankBalance: stRes.data?.bankBalance || 0,
        supplierOutstanding: supOut,
        suppliers: supRes.data?.suppliers || []
      });
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to load Gold Savings data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleCreateScheme = async (e) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    try {
      await api.post('/gold-savings/schemes', schemeForm);
      setSuccessMsg('Gold Savings Scheme created!');
      setSchemeForm({ name: '', type: 'AMOUNT', durationMonths: 11, monthlyAmount: 2000, bonusPercent: 5, description: '' });
      loadData();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to create scheme');
    }
  };

  const handleEnrollCustomer = async (e) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    try {
      await api.post('/gold-savings/enrollments', enrollForm);
      setSuccessMsg('Customer enrolled in Gold Savings!');
      setEnrollForm({ customerId: '', schemeId: '', monthlyAmount: '' });
      loadData();
      if (onRefresh) onRefresh();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to enroll customer');
    }
  };

  const handleCollectInstallment = async (e) => {
    e.preventDefault();
    if (!selectedEnrollment) return;
    setError('');
    setSuccessMsg('');
    try {
      await api.post('/gold-savings/installments', {
        enrollmentId: selectedEnrollment.id,
        ...installmentForm
      });
      setSuccessMsg(`Installment collected for ${selectedEnrollment.passbook_no}!`);
      setSelectedEnrollment(null);
      setInstallmentForm({ amount: '', goldRate: 7200, paymentMode: 'CASH', remarks: '' });
      loadData();
      if (onRefresh) onRefresh();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to collect installment');
    }
  };

  const handleRedeem = async (enr) => {
    if (!window.confirm(`Redeem passbook ${enr.passbook_no} (${enr.customer_name})?`)) return;
    setError('');
    try {
      await api.post(`/gold-savings/enrollments/${enr.id}/redeem`, { bonusAmount: 0 });
      setSuccessMsg(`Passbook ${enr.passbook_no} redeemed and synced to Accounts.`);
      loadData();
      if (onRefresh) onRefresh();
    } catch (err) {
      setError(err.response?.data?.error || 'Redemption failed');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white/90 backdrop-blur p-4 rounded-xl border border-slate-200 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-lg bg-amber-100 text-amber-700">
            <PiggyBank className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-800">Gold Savings & Chit Schemes</h2>
            <p className="text-xs text-slate-500">M.R Thangamaiyl • Digital Passbook, Installments & Maturity</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setActiveTab('enrollments')}
            className={`px-3 py-1.5 rounded-lg text-sm font-medium ${activeTab === 'enrollments' ? 'bg-blue-700 text-white' : 'bg-slate-100 text-slate-700'}`}
          >
            Passbooks ({enrollments.length})
          </button>
          <button
            onClick={() => setActiveTab('schemes')}
            className={`px-3 py-1.5 rounded-lg text-sm font-medium ${activeTab === 'schemes' ? 'bg-blue-700 text-white' : 'bg-slate-100 text-slate-700'}`}
          >
            Schemes ({schemes.length})
          </button>
          <button onClick={loadData} className="p-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600" title="Refresh">
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {error && <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">{error}</div>}
      {successMsg && <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm">{successMsg}</div>}

      {/* Gold Dashboard Summary Cards (Clickable) */}
      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-3">
        <button type="button" onClick={() => setActiveCardModal('customers')} className="text-left bg-white p-3 rounded-xl border border-slate-200 hover:border-blue-400 shadow-sm cursor-pointer transition">
          <div className="text-[11px] font-medium text-slate-500">Total Customers</div>
          <div className="text-lg font-bold text-slate-800">{dashStats.totalCustomers}</div>
        </button>
        <button type="button" onClick={() => setActiveCardModal('active_savings')} className="text-left bg-white p-3 rounded-xl border border-slate-200 hover:border-blue-400 shadow-sm cursor-pointer transition">
          <div className="text-[11px] font-medium text-slate-500">Active Savings</div>
          <div className="text-lg font-bold text-amber-700">{enrollments.filter((e) => e.status === 'ACTIVE').length}</div>
        </button>
        <button type="button" onClick={() => setActiveCardModal('redeemed_savings')} className="text-left bg-white p-3 rounded-xl border border-slate-200 hover:border-blue-400 shadow-sm cursor-pointer transition">
          <div className="text-[11px] font-medium text-slate-500">Redeemed Savings</div>
          <div className="text-lg font-bold text-emerald-700">{enrollments.filter((e) => e.status === 'REDEEMED').length}</div>
        </button>
        <button type="button" onClick={() => setActiveCardModal('today_sales')} className="text-left bg-white p-3 rounded-xl border border-slate-200 hover:border-blue-400 shadow-sm cursor-pointer transition">
          <div className="text-[11px] font-medium text-slate-500">Today's Sales</div>
          <div className="text-lg font-bold text-indigo-700">₹{Number(dashStats.todayGoldSales).toLocaleString('en-IN')}</div>
        </button>
        <button type="button" onClick={() => setActiveCardModal('active_savings')} className="text-left bg-white p-3 rounded-xl border border-slate-200 hover:border-blue-400 shadow-sm cursor-pointer transition">
          <div className="text-[11px] font-medium text-slate-500">Total Savings</div>
          <div className="text-lg font-bold text-amber-700">₹{enrollments.reduce((s, e) => s + Number(e.paid_amount || 0), 0).toLocaleString('en-IN')}</div>
        </button>
        <button type="button" onClick={() => setActiveCardModal('cash_bank')} className="text-left bg-white p-3 rounded-xl border border-slate-200 hover:border-blue-400 shadow-sm cursor-pointer transition">
          <div className="text-[11px] font-medium text-slate-500">Cash</div>
          <div className="text-lg font-bold text-slate-800">₹{Number(dashStats.cashBalance).toLocaleString('en-IN')}</div>
        </button>
        <button type="button" onClick={() => setActiveCardModal('cash_bank')} className="text-left bg-white p-3 rounded-xl border border-slate-200 hover:border-blue-400 shadow-sm cursor-pointer transition">
          <div className="text-[11px] font-medium text-slate-500">Bank</div>
          <div className="text-lg font-bold text-blue-700">₹{Number(dashStats.bankBalance).toLocaleString('en-IN')}</div>
        </button>
        <button type="button" onClick={() => setActiveCardModal('supplier_outstanding')} className="text-left bg-white p-3 rounded-xl border border-slate-200 hover:border-blue-400 shadow-sm cursor-pointer transition">
          <div className="text-[11px] font-medium text-slate-500">Supplier Outstanding</div>
          <div className="text-lg font-bold text-rose-700">₹{Number(dashStats.supplierOutstanding).toLocaleString('en-IN')}</div>
        </button>
      </div>

      {activeCardModal && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl p-5 w-full max-w-lg max-h-[80vh] overflow-y-auto shadow-xl space-y-3">
            <div className="flex items-center justify-between border-b pb-2">
              <h3 className="font-bold text-slate-800 capitalize">{activeCardModal.replace('_', ' ')} Details</h3>
              <button onClick={() => setActiveCardModal(null)} className="px-2.5 py-1 rounded bg-slate-100 text-xs">Close</button>
            </div>
            {activeCardModal === 'customers' && (
              <div className="space-y-1.5 text-sm">
                {customers.map((c) => (
                  <div key={c.id} className="flex justify-between p-2 bg-slate-50 rounded">
                    <span className="font-medium">{c.name || c.full_name}</span>
                    <span className="text-slate-500">{c.phone || c.mobile || '-'}</span>
                  </div>
                ))}
              </div>
            )}
            {(activeCardModal === 'active_savings' || activeCardModal === 'redeemed_savings') && (
              <div className="space-y-1.5 text-sm">
                {enrollments.filter((e) => e.status === (activeCardModal === 'active_savings' ? 'ACTIVE' : 'REDEEMED')).map((e) => (
                  <div key={e.id} className="flex justify-between p-2 bg-slate-50 rounded">
                    <span><b>{e.passbook_no}</b> • {e.customer_name}</span>
                    <span className="font-semibold">₹{Number(e.paid_amount || 0).toLocaleString('en-IN')}</span>
                  </div>
                ))}
              </div>
            )}
            {activeCardModal === 'today_sales' && (
              <div className="text-sm p-2 bg-indigo-50 rounded text-indigo-900">
                Today's New Gold Sales Total: <b>₹{Number(dashStats.todayGoldSales).toLocaleString('en-IN')}</b>
              </div>
            )}
            {activeCardModal === 'cash_bank' && (
              <div className="space-y-2 text-sm">
                <div className="flex justify-between p-2 bg-slate-50 rounded"><span>Cash Balance</span><b>₹{Number(dashStats.cashBalance).toLocaleString('en-IN')}</b></div>
                <div className="flex justify-between p-2 bg-slate-50 rounded"><span>Bank Balance</span><b>₹{Number(dashStats.bankBalance).toLocaleString('en-IN')}</b></div>
              </div>
            )}
            {activeCardModal === 'supplier_outstanding' && (
              <div className="space-y-1.5 text-sm">
                {(dashStats.suppliers || []).map((s) => (
                  <div key={s.id} className="flex justify-between p-2 bg-slate-50 rounded">
                    <span>{s.name}</span>
                    <span className="font-semibold text-rose-700">₹{Number(s.payable_balance ?? s.opening_balance ?? 0).toLocaleString('en-IN')}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'schemes' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <form onSubmit={handleCreateScheme} className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm space-y-3">
            <h3 className="font-semibold text-slate-800 flex items-center gap-2"><Plus className="w-4 h-4" /> Create Savings Scheme</h3>
            <input
              type="text"
              required
              placeholder="Scheme Name (e.g., 11-Month Gold Chit)"
              value={schemeForm.name}
              onChange={(e) => setSchemeForm({ ...schemeForm, name: e.target.value })}
              className="w-full px-3 py-2 border rounded-lg text-sm"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={schemeForm.type}
                onChange={(e) => setSchemeForm({ ...schemeForm, type: e.target.value })}
                className="px-3 py-2 border rounded-lg text-sm"
              >
                <option value="AMOUNT">Amount-Based</option>
                <option value="WEIGHT">Weight-Based (g)</option>
              </select>
              <input
                type="number"
                required
                min="1"
                placeholder="Months"
                value={schemeForm.durationMonths}
                onChange={(e) => setSchemeForm({ ...schemeForm, durationMonths: e.target.value })}
                className="px-3 py-2 border rounded-lg text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                placeholder="Monthly ₹"
                value={schemeForm.monthlyAmount}
                onChange={(e) => setSchemeForm({ ...schemeForm, monthlyAmount: e.target.value })}
                className="px-3 py-2 border rounded-lg text-sm"
              />
              <input
                type="number"
                step="0.1"
                placeholder="Bonus %"
                value={schemeForm.bonusPercent}
                onChange={(e) => setSchemeForm({ ...schemeForm, bonusPercent: e.target.value })}
                className="px-3 py-2 border rounded-lg text-sm"
              />
            </div>
            <button type="submit" className="w-full py-2 bg-blue-700 hover:bg-blue-800 text-white rounded-lg text-sm font-medium">
              Save Scheme
            </button>
          </form>

          <div className="lg:col-span-2 bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
            <h3 className="font-semibold text-slate-800 mb-3">Active Schemes</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {schemes.map((s) => (
                <div key={s.id} className="p-3 rounded-lg border border-slate-200 bg-slate-50">
                  <div className="flex justify-between items-start">
                    <div className="font-semibold text-slate-800">{s.name}</div>
                    <span className="text-xs px-2 py-0.5 rounded bg-blue-100 text-blue-700">{s.type}</span>
                  </div>
                  <div className="text-xs text-slate-600 mt-1">
                    Duration: {s.duration_months} months • Monthly: ₹{Number(s.monthly_amount).toLocaleString()} • Bonus: {s.bonus_percent}%
                  </div>
                </div>
              ))}
              {schemes.length === 0 && <p className="text-sm text-slate-500">No schemes created yet.</p>}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'enrollments' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <form onSubmit={handleEnrollCustomer} className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm space-y-3 h-fit">
            <h3 className="font-semibold text-slate-800 flex items-center gap-2"><Users className="w-4 h-4" /> Enroll Customer</h3>
            <select
              required
              value={enrollForm.customerId}
              onChange={(e) => setEnrollForm({ ...enrollForm, customerId: e.target.value })}
              className="w-full px-3 py-2 border rounded-lg text-sm"
            >
              <option value="">Select Customer</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>{c.name || c.full_name} ({c.phone || c.mobile || c.id})</option>
              ))}
            </select>
            <select
              required
              value={enrollForm.schemeId}
              onChange={(e) => setEnrollForm({ ...enrollForm, schemeId: e.target.value })}
              className="w-full px-3 py-2 border rounded-lg text-sm"
            >
              <option value="">Select Scheme</option>
              {schemes.map((s) => (
                <option key={s.id} value={s.id}>{s.name} ({s.duration_months}m)</option>
              ))}
            </select>
            <input
              type="number"
              placeholder="Monthly Installment ₹ (optional)"
              value={enrollForm.monthlyAmount}
              onChange={(e) => setEnrollForm({ ...enrollForm, monthlyAmount: e.target.value })}
              className="w-full px-3 py-2 border rounded-lg text-sm"
            />
            <button type="submit" className="w-full py-2 bg-blue-700 hover:bg-blue-800 text-white rounded-lg text-sm font-medium">
              Enroll & Issue Passbook
            </button>
          </form>

          <div className="lg:col-span-2 bg-white p-4 rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
            <h3 className="font-semibold text-slate-800 mb-3">Customer Digital Passbooks</h3>
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-slate-600 text-xs uppercase">
                <tr>
                  <th className="p-2">Passbook</th>
                  <th className="p-2">Customer</th>
                  <th className="p-2">Scheme</th>
                  <th className="p-2">Paid</th>
                  <th className="p-2">Status</th>
                  <th className="p-2">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {enrollments.map((enr) => (
                  <tr key={enr.id} className="hover:bg-slate-50">
                    <td className="p-2 font-mono font-semibold text-blue-700">{enr.passbook_no}</td>
                    <td className="p-2">{enr.customer_name}</td>
                    <td className="p-2">{enr.scheme_name}</td>
                    <td className="p-2">
                      ₹{Number(enr.paid_amount).toLocaleString()}
                      <div className="text-xs text-slate-500">{enr.installments_paid}/{enr.duration_months} inst • {enr.paid_grams}g</div>
                    </td>
                    <td className="p-2">
                      <span className={`px-2 py-0.5 rounded text-xs font-medium ${enr.status === 'REDEEMED' ? 'bg-slate-100 text-slate-600' : enr.status === 'MATURED' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>
                        {enr.status}
                      </span>
                    </td>
                    <td className="p-2 flex gap-1">
                      {enr.status !== 'REDEEMED' && (
                        <>
                          <button
                            onClick={() => {
                              setSelectedEnrollment(enr);
                              setInstallmentForm({ ...installmentForm, amount: enr.monthly_amount || 2000 });
                            }}
                            className="px-2 py-1 bg-blue-600 text-white rounded text-xs flex items-center gap-1"
                          >
                            <Receipt className="w-3 h-3" /> Collect
                          </button>
                          <button
                            onClick={() => handleRedeem(enr)}
                            className="px-2 py-1 bg-emerald-600 text-white rounded text-xs flex items-center gap-1"
                          >
                            <Award className="w-3 h-3" /> Redeem
                          </button>
                        </>
                      )}
                      {enr.status === 'REDEEMED' && <CheckCircle2 className="w-4 h-4 text-emerald-600" />}
                    </td>
                  </tr>
                ))}
                {enrollments.length === 0 && (
                  <tr><td colSpan="6" className="p-4 text-center text-slate-500">No enrollments yet.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {selectedEnrollment && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <form onSubmit={handleCollectInstallment} className="bg-white rounded-xl p-5 w-full max-w-md space-y-3 shadow-xl">
            <h3 className="font-bold text-slate-800">Collect Installment • {selectedEnrollment.passbook_no}</h3>
            <p className="text-xs text-slate-500">{selectedEnrollment.customer_name} ({selectedEnrollment.scheme_name})</p>
            <input
              type="number"
              required
              min="1"
              placeholder="Amount ₹"
              value={installmentForm.amount}
              onChange={(e) => setInstallmentForm({ ...installmentForm, amount: e.target.value })}
              className="w-full px-3 py-2 border rounded-lg text-sm"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                placeholder="Gold Rate /g ₹"
                value={installmentForm.goldRate}
                onChange={(e) => setInstallmentForm({ ...installmentForm, goldRate: e.target.value })}
                className="px-3 py-2 border rounded-lg text-sm"
              />
              <select
                value={installmentForm.paymentMode}
                onChange={(e) => setInstallmentForm({ ...installmentForm, paymentMode: e.target.value })}
                className="px-3 py-2 border rounded-lg text-sm"
              >
                <option value="CASH">Cash</option>
                <option value="BANK">Bank / UPI</option>
              </select>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setSelectedEnrollment(null)} className="px-4 py-2 rounded-lg bg-slate-100 text-sm">Cancel</button>
              <button type="submit" className="px-4 py-2 rounded-lg bg-blue-700 text-white text-sm font-medium">Save Receipt</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
