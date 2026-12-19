import React, { useState, useEffect } from 'react';
import { compressImageFile } from '../utils/imageCompress.js';
import ThumbCaptureField from './ThumbCaptureField.jsx';
import { 
  Users, 
  Search, 
  Plus, 
  ShieldCheck, 
  Phone, 
  MapPin, 
  Eye, 
  Camera, 
  Edit3, 
  Trash2,
  X,
  CreditCard,
  CheckCircle2,
  Calendar,
  FileText,
  ArrowLeft,
  Upload,
  RefreshCw,
  AlertCircle,
  Receipt,
  UserCheck,
  PhoneCall,
  Clock
} from 'lucide-react';
import { api } from '../services/api.js';
import CameraCaptureModal from './CameraCaptureModal.jsx';
import ActionDropdown from './ActionDropdown.jsx';
import RowActionsMenu from './RowActionsMenu.jsx';
import CascadingLocationSelector from './CascadingLocationSelector.jsx';
import IndicInput from './IndicInput.jsx';
import IndicTextarea from './IndicTextarea.jsx';
import { canDo } from '../utils/permissions.js';
import {
  sanitizeMobile,
  formatAadhaar,
  sanitizePan,
  validateCustomerIdentity
} from '../utils/validationUtils.js';

function formatINR(val) {
  return '₹' + Math.round(Number(val) || 0).toLocaleString('en-IN');
}

export default function CustomerManager({ 
  customers = [], 
  pledges = [],
  repayments = [],
  authUser = null,
  onSaveCustomer, 
  onRefreshData,
  showAddModalDirectly = false,
  onCloseDirectAddModal,
  searchQuery = '',
  onOpenVoiceCall = null,
  voiceCallLogs = []
}) {
  const [search, setSearch] = useState(searchQuery || '');
  const [showAddModal, setShowAddModal] = useState(showAddModalDirectly);
  const [editingCustomer, setEditingCustomer] = useState(null);
  const [viewingCustomer, setViewingCustomer] = useState(null);
  const [customerBills, setCustomerBills] = useState([]);
  const [loadingCustomerBills, setLoadingCustomerBills] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [showCameraModal, setShowCameraModal] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [statusBanner, setStatusBanner] = useState(null);
  const [confirmDeleteCustomer, setConfirmDeleteCustomer] = useState(null);
  const photoInputRef = React.useRef(null);

  const canCreateCustomer = canDo(authUser, 'customer', 'create');
  const canViewCustomer = canDo(authUser, 'customer', 'view');
  const canEditCustomer = canDo(authUser, 'customer', 'edit');
  const canDeleteCustomer = canDo(authUser, 'customer', 'delete');

  useEffect(() => {
    if (searchQuery) {
      setSearch(searchQuery);
    }
  }, [searchQuery]);

  const loadBillsForCustomer = async (customerId) => {
    if (!customerId) return;
    setLoadingCustomerBills(true);
    try {
      const res = await api.getBillsReport({ customer_id: customerId });
      setCustomerBills(Array.isArray(res?.bills) ? res.bills : []);
    } catch {
      setCustomerBills([]);
    } finally {
      setLoadingCustomerBills(false);
    }
  };

  useEffect(() => {
    if (viewingCustomer?.id) {
      loadBillsForCustomer(viewingCustomer.id);
    } else {
      setCustomerBills([]);
    }
  }, [viewingCustomer?.id, pledges.length, repayments.length]);

  // Form state
  const [formData, setFormData] = useState({
    full_name: '',
    relative_relation: 'S/O',
    relative_name: '',
    phone: '',
    secondary_phone: '',
    email: '',
    aadhaar_number: '',
    pan_number: '',
    address: '',
    door_no: '',
    area: '',
    taluk: 'Mambalam',
    city: 'Chennai',
    district: 'Chennai',
    state: 'Tamil Nadu',
    pincode: '600001',
    landmark: '',
    photo_url: '',
    thumb_url: '',
    id_proof_type: 'Aadhaar',
    kyc_status: 'verified'
  });

  const filteredCustomers = customers.filter(c => {
    const q = search.toLowerCase();
    return (
      c.customer_code?.toLowerCase().includes(q) ||
      c.full_name?.toLowerCase().includes(q) ||
      c.phone?.includes(q) ||
      c.aadhaar_number?.toLowerCase().includes(q)
    );
  });

  // Open Create Modal
  const handleOpenCreate = () => {
    setEditingCustomer(null);
    setFieldErrors({});
    setFormData({
      full_name: '',
      relative_relation: 'S/O',
      relative_name: '',
      phone: '',
      secondary_phone: '',
      email: '',
      aadhaar_number: '',
      pan_number: '',
      address: '',
      door_no: '',
      area: '',
      taluk: 'Mambalam',
      city: 'Chennai',
      district: 'Chennai',
      state: 'Tamil Nadu',
      pincode: '600001',
      landmark: '',
      photo_url: '',
      thumb_url: '',
      id_proof_type: 'Aadhaar',
      kyc_status: 'verified'
    });
    setShowAddModal(true);
  };

  // Open Edit Modal
  const handleOpenEdit = (customer) => {
    setEditingCustomer(customer);
    setFieldErrors({});
    setFormData({
      full_name: customer.full_name || '',
      relative_relation: customer.relative_relation || 'S/O',
      relative_name: customer.relative_name || '',
      phone: sanitizeMobile(customer.phone || ''),
      secondary_phone: sanitizeMobile(customer.secondary_phone || ''),
      email: customer.email || '',
      aadhaar_number: formatAadhaar(customer.aadhaar_number || ''),
      pan_number: sanitizePan(customer.pan_number || ''),
      address: customer.address || '',
      door_no: customer.door_no || '',
      area: customer.area || '',
      taluk: customer.taluk || 'Mambalam',
      city: customer.city || 'Chennai',
      district: customer.district || 'Chennai',
      state: customer.state || 'Tamil Nadu',
      pincode: customer.pincode || '600001',
      landmark: customer.landmark || '',
      photo_url: customer.photo_url || '',
      thumb_url: customer.thumb_url || '',
      id_proof_type: customer.id_proof_type || 'Aadhaar',
      kyc_status: customer.kyc_status || 'verified'
    });
    setShowAddModal(true);
  };

  // Open View Modal
  const handleOpenView = (customer) => {
    setViewingCustomer(customer);
  };

  // Delete Customer (confirmed inline)
  const handleConfirmDeleteCustomer = async () => {
    if (!confirmDeleteCustomer) return;
    const target = confirmDeleteCustomer;
    try {
      await api.deleteCustomer(target.id);
      const idx = customers.findIndex(c => c.id === target.id);
      if (idx !== -1) customers.splice(idx, 1);
      setStatusBanner({ type: 'success', message: `Customer ${target.customer_code} (${target.full_name}) deleted successfully.` });
      if (viewingCustomer?.id === target.id) setViewingCustomer(null);
    } catch (err) {
      setStatusBanner({ type: 'error', message: 'Failed to delete customer: ' + err.message });
    } finally {
      setConfirmDeleteCustomer(null);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setStatusBanner(null);

    const nextErrors = {};
    if (!formData.full_name.trim()) nextErrors.full_name = 'Borrower full name is required.';
    if (!formData.relative_name.trim()) nextErrors.relative_name = 'Relative name is required.';
    if (!formData.address.trim()) nextErrors.address = 'Permanent address is required.';

    const idCheck = validateCustomerIdentity({
      phone: formData.phone,
      aadhaar_number: formData.aadhaar_number,
      pan_number: formData.pan_number,
      aadhaarRequired: true,
      panRequired: false
    });

    const combinedErrors = { ...nextErrors, ...idCheck.errors };
    if (Object.keys(combinedErrors).length > 0) {
      setFieldErrors(combinedErrors);
      return;
    }

    setFieldErrors({});
    const cleanPayload = {
      ...formData,
      phone: idCheck.normalized.phone,
      aadhaar_number: idCheck.normalized.aadhaar_number,
      pan_number: idCheck.normalized.pan_number
    };

    setIsSubmitting(true);
    try {
      if (editingCustomer) {
        await api.updateCustomer(editingCustomer.id, cleanPayload);
        Object.assign(editingCustomer, cleanPayload);
        setStatusBanner({ type: 'success', message: `Customer ${editingCustomer.customer_code} updated successfully.` });
      } else {
        await onSaveCustomer(cleanPayload);
        setStatusBanner({ type: 'success', message: `New customer ${cleanPayload.full_name} registered with verified KYC format.` });
      }

      setShowAddModal(false);
      setEditingCustomer(null);
      if (onCloseDirectAddModal) onCloseDirectAddModal();
    } catch (err) {
      setFieldErrors({ form: err.message });
    } finally {
      setIsSubmitting(false);
    }
  };

  const uploadCustomerImageFile = async (file, presetPreview = '') => {
    if (!file) return;
    const { file: compressedFile, dataUrl, error } = await compressImageFile(file);
    if (error) {
      setStatusBanner({ type: 'error', message: error });
      return;
    }
    const preview = presetPreview || dataUrl;
    if (preview) {
      setFormData((prev) => ({ ...prev, photo_url: preview }));
    }
    setUploadingPhoto(true);
    try {
      const fd = new FormData();
      fd.append('customer_photo', compressedFile);
      const res = await api.uploadCustomerPhoto(fd);
      if (res?.photo_url) {
        setFormData((prev) => ({ ...prev, photo_url: res.photo_url }));
      }
    } catch (err) {
      console.warn('Customer photo upload failed:', err.message);
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleCustomerPhotoFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (file) {
      await uploadCustomerImageFile(file);
    }
    e.target.value = '';
  };

  return (
    <div className="space-y-6">
      {/* Standard Header Banner */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
              CUSTOMER ID DIRECTORY
            </span>
            <span className="text-slate-500 text-xs">MRT Gold Borrower Management</span>
          </div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2">
            Customer Management (வாடிக்கையாளர் பட்டியல்)
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Search strictly by Customer ID to inspect lifetime pawn history, active packets, and legal KYC documentation.
          </p>
        </div>

        {/* Standard Top Create Button */}
        {canCreateCustomer && (
          <button
            onClick={handleOpenCreate}
            className="flex items-center gap-2 px-5 py-2.5 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs rounded-xl shadow-xs transition-all hover:scale-[1.01] cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Create Customer</span>
          </button>
        )}
      </div>

      {statusBanner && (
        <div
          className={`flex items-center justify-between gap-3 px-4 py-3 rounded-xl border text-xs font-semibold ${
            statusBanner.type === 'error'
              ? 'bg-red-50 border-red-200 text-red-800'
              : 'bg-emerald-50 border-emerald-200 text-emerald-800'
          }`}
        >
          <span>{statusBanner.message}</span>
          <button type="button" onClick={() => setStatusBanner(null)} className="opacity-70 hover:opacity-100">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {confirmDeleteCustomer && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 rounded-xl border border-red-200 bg-red-50 text-xs">
          <span className="font-semibold text-red-900">
            Delete borrower profile for <strong>{confirmDeleteCustomer.full_name}</strong> ({confirmDeleteCustomer.customer_code})?
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setConfirmDeleteCustomer(null)}
              className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-slate-700 font-bold"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleConfirmDeleteCustomer}
              className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white font-bold"
            >
              Confirm Delete
            </button>
          </div>
        </div>
      )}

      {/* Filter and Search Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-3 flex flex-col sm:flex-row items-center justify-between gap-3 shadow-xs">
        <div className="relative flex-1 w-full max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search strictly by Customer ID (e.g. CUST-1001), mobile, or name..."
            className="w-full bg-slate-50 border border-slate-200 rounded-lg pl-9 pr-4 py-2 text-xs text-slate-900 focus:bg-white focus:border-amber-500 focus:outline-none"
          />
        </div>
        <div className="text-xs text-slate-500 font-mono">
          Total <strong>{filteredCustomers.length}</strong> borrowers registered
        </div>
      </div>

      {/* Standard List View Table */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500 font-bold uppercase tracking-wider text-[11px] bg-slate-50">
                <th className="p-3">Customer ID</th>
                <th className="p-3">Borrower Profile</th>
                <th className="p-3">Relationship</th>
                <th className="p-3">Contact</th>
                <th className="p-3">Aadhaar / KYC</th>
                <th className="p-3 text-center">Active Loans</th>
                <th className="p-3 text-right">Gold Pledged</th>
                <th className="p-3">Status</th>
                <th className="p-3 text-center w-28">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-sans">
              {filteredCustomers.length === 0 ? (
                <tr>
                  <td colSpan={9} className="p-8 text-center text-slate-500">
                    No customers found matching search criteria.
                  </td>
                </tr>
              ) : (
                filteredCustomers.map(cust => (
                  <tr key={cust.id} className="hover:bg-slate-50 transition-colors">
                    <td className="p-3 font-mono font-bold text-amber-900 whitespace-nowrap">
                      {cust.customer_code}
                    </td>

                    <td className="p-3">
                      <div className="flex items-center gap-2.5">
                        <img
                          src={cust.photo_url || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=100'}
                          alt={cust.full_name}
                          className="w-8 h-8 rounded-full object-cover border border-amber-300 shrink-0"
                        />
                        <div>
                          <span className="font-bold text-slate-900 block">{cust.full_name}</span>
                          <span className="text-[11px] text-slate-500 line-clamp-1">{cust.city}</span>
                        </div>
                      </div>
                    </td>

                    <td className="p-3 text-slate-700">
                      <span>{cust.relative_relation} {cust.relative_name}</span>
                    </td>

                    <td className="p-3 font-mono text-slate-800">
                      {cust.phone}
                    </td>

                    <td className="p-3 font-mono text-slate-600">
                      <span className="block">{cust.aadhaar_number}</span>
                      {cust.pan_number && <span className="text-[10px] text-slate-500">PAN: {cust.pan_number}</span>}
                    </td>

                    <td className="p-3 text-center font-mono font-bold text-slate-800">
                      {cust.activePledgesCount || 0}
                    </td>

                    <td className="p-3 text-right font-mono font-bold text-amber-900">
                      {cust.goldPledgedGrams || 0}g
                    </td>

                    <td className="p-3">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                        <ShieldCheck className="w-3 h-3" />
                        Verified
                      </span>
                    </td>

                    {/* Standardized Actions Column (RowActionsMenu with ONLY View, Edit, Delete) */}
                    <td className="p-3 text-center">
                      <div className="flex items-center justify-center gap-1">
                        {onOpenVoiceCall && (
                          <button
                            type="button"
                            onClick={() => {
                              const latestPledge = pledges.find((p) => Number(p.customer_id) === Number(cust.id) && p.status !== 'closed') || pledges.find((p) => Number(p.customer_id) === Number(cust.id));
                              onOpenVoiceCall({
                                customer_id: cust.id,
                                customer_code: cust.customer_code,
                                customer_name: cust.full_name,
                                mobile_number: cust.phone,
                                pledge_id: latestPledge?.id || null,
                                pledge_no: latestPledge?.pledge_no || '',
                                company_id: latestPledge?.company_id || 1,
                                company_name: latestPledge?.company_name || '',
                                due_amount: latestPledge ? Number(latestPledge.current_principal_balance || 0) + Number(latestPledge.accrued_interest || 0) : 0,
                                due_date: latestPledge?.due_date || '',
                                defaultReminderType: 'interest_due'
                              });
                            }}
                            className="p-1.5 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 transition-colors cursor-pointer"
                            title="Voice Call / Automated IVR Reminder"
                          >
                            <PhoneCall className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <RowActionsMenu
                          onView={canViewCustomer ? () => handleOpenView(cust) : null}
                          onEdit={canEditCustomer ? () => handleOpenEdit(cust) : null}
                          onDelete={canDeleteCustomer ? () => setConfirmDeleteCustomer(cust) : null}
                          viewTitle="View Customer Full Profile & Bills"
                          editTitle="Edit Customer Profile"
                          deleteTitle="Delete Customer"
                        />
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* VIEW CUSTOMER 360 FULL VIEW & BILL/RECEIPT HISTORY MODAL */}
      {viewingCustomer && (() => {
        const liveCustomer = customers.find((c) => c.id === viewingCustomer.id) || viewingCustomer;
        const custPledges = pledges.filter((p) => Number(p.customer_id) === Number(liveCustomer.id) && p.status !== 'cancelled' && p.bill_status !== 'cancelled');
        const activePrincipalTotal = custPledges
          .filter((p) => p.status === 'active' || p.status === 'repledged')
          .reduce((s, p) => s + Number(p.current_principal_balance ?? p.loan_amount ?? 0), 0);
        const totalPaidByCustomer = customerBills
          .filter((b) => b.source_type === 'repayment' && b.bill_status !== 'cancelled')
          .reduce((s, b) => s + Number(b.total_amount || 0), 0);

        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs overflow-y-auto"
            onClick={() => setViewingCustomer(null)}
          >
            <div
              className="bg-white border border-slate-200 rounded-2xl w-full max-w-4xl p-6 shadow-2xl space-y-5 max-h-[92vh] overflow-y-auto"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between pb-3 border-b border-slate-200">
                <div className="flex items-center gap-3">
                  <img
                    src={liveCustomer.photo_url || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=120'}
                    alt={liveCustomer.full_name}
                    className="w-14 h-14 rounded-full object-cover border-2 border-amber-300"
                  />
                  <div>
                    <h3 className="font-black text-lg text-slate-900">{liveCustomer.full_name}</h3>
                    <span className="text-xs font-mono font-bold text-amber-800">
                      Customer ID: {liveCustomer.customer_code} · {liveCustomer.phone}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {onOpenVoiceCall && (
                    <button
                      type="button"
                      onClick={() => {
                        const latestPledge = custPledges.find((p) => p.status !== 'closed') || custPledges[0];
                        onOpenVoiceCall({
                          customer_id: liveCustomer.id,
                          customer_code: liveCustomer.customer_code,
                          customer_name: liveCustomer.full_name,
                          mobile_number: liveCustomer.phone,
                          pledge_id: latestPledge?.id || null,
                          pledge_no: latestPledge?.pledge_no || '',
                          company_id: latestPledge?.company_id || 1,
                          company_name: latestPledge?.company_name || '',
                          due_amount: activePrincipalTotal,
                          due_date: latestPledge?.due_date || '',
                          defaultReminderType: 'interest_due'
                        });
                      }}
                      className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs cursor-pointer"
                    >
                      <PhoneCall className="w-3.5 h-3.5" />
                      <span>Voice Call</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setViewingCustomer(null)}
                    className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {/* KYC Summary */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                <div>
                  <span className="text-slate-500 block font-medium">Father / Spouse</span>
                  <span className="text-slate-900 font-bold">{liveCustomer.relative_relation} {liveCustomer.relative_name}</span>
                </div>
                <div>
                  <span className="text-slate-500 block font-medium">Aadhaar Card</span>
                  <span className="text-slate-900 font-mono font-bold">{liveCustomer.aadhaar_number}</span>
                </div>
                <div>
                  <span className="text-slate-500 block font-medium">PAN Card</span>
                  <span className="text-slate-900 font-mono font-bold">{liveCustomer.pan_number || 'N/A'}</span>
                </div>
                <div>
                  <span className="text-slate-500 block font-medium">Address</span>
                  <span className="text-slate-800 font-medium">{liveCustomer.address}, {liveCustomer.city}</span>
                </div>
              </div>

              {/* Live Customer Balance KPIs */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-200">
                  <span className="text-amber-800 font-semibold block">Active Pledges</span>
                  <strong className="text-lg font-black font-mono text-amber-950">{liveCustomer.activePledgesCount || 0} Packets</strong>
                </div>
                <div className="p-3.5 rounded-xl bg-blue-50/70 border border-blue-200">
                  <span className="text-blue-800 font-semibold block">Active Principal Due</span>
                  <strong className="text-lg font-black font-mono text-blue-950">{formatINR(activePrincipalTotal)}</strong>
                </div>
                <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200">
                  <span className="text-emerald-800 font-semibold block">Valid Receipts Paid</span>
                  <strong className="text-lg font-black font-mono text-emerald-950">{formatINR(totalPaidByCustomer)}</strong>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="text-slate-600 font-semibold block">Total Gold Pledged</span>
                  <strong className="text-lg font-black font-mono text-slate-900">{liveCustomer.goldPledgedGrams || 0}g</strong>
                </div>
              </div>

              {/* Customer Receipts & Bills History (Read-Only Summary — Edit/Cancel available inside Loan Full View) */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Receipt className="w-4 h-4 text-amber-600" />
                    <h4 className="font-extrabold text-sm text-slate-900">
                      Customer Receipts &amp; Bills History ({customerBills.length})
                    </h4>
                  </div>
                  <span className="text-xs text-slate-500">
                    Read-only summary — open Loan Full View to edit or cancel payment receipts
                  </span>
                </div>

                <div className="border border-slate-200 rounded-xl overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase">
                          <th className="p-2.5">Bill / Receipt No</th>
                          <th className="p-2.5">Date</th>
                          <th className="p-2.5">Type</th>
                          <th className="p-2.5 text-right">Amount</th>
                          <th className="p-2.5">Status &amp; Audit Summary</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {loadingCustomerBills ? (
                          <tr>
                            <td colSpan={5} className="p-6 text-center text-slate-500">Loading customer bills...</td>
                          </tr>
                        ) : customerBills.length === 0 ? (
                          <tr>
                            <td colSpan={5} className="p-6 text-center text-slate-400">No bills or receipts recorded yet for this customer.</td>
                          </tr>
                        ) : (
                          customerBills.map((b) => {
                            const isCancelled = b.bill_status === 'cancelled';
                            const isEdited = b.bill_status === 'edited';
                            return (
                              <tr key={b.bill_uid} className={isCancelled ? 'bg-rose-50/40' : 'hover:bg-slate-50'}>
                                <td className="p-2.5 align-top">
                                  <span className={`font-mono font-extrabold block ${isCancelled ? 'line-through text-slate-400' : 'text-slate-900'}`}>
                                    {b.bill_no}
                                  </span>
                                  <span className="font-mono text-slate-500">Pledge: {b.pledge_no}</span>
                                </td>
                                <td className="p-2.5 align-top font-mono text-slate-600 whitespace-nowrap">{b.bill_date}</td>
                                <td className="p-2.5 align-top font-semibold text-slate-800">{b.bill_type_label}</td>
                                <td className="p-2.5 align-top text-right whitespace-nowrap">
                                  <span className={`font-mono font-black block ${isCancelled ? 'line-through text-rose-500' : 'text-slate-900'}`}>
                                    {formatINR(b.total_amount)}
                                  </span>
                                  {b.source_type === 'repayment' && (
                                    <span className="text-slate-500 font-mono">
                                      P: {formatINR(b.principal_amount)} · I: {formatINR(b.interest_amount)}
                                    </span>
                                  )}
                                </td>
                                <td className="p-2.5 align-top min-w-[200px]">
                                  <span
                                    className={`inline-block px-2 py-0.5 rounded font-bold uppercase text-xs ${
                                      isCancelled
                                        ? 'bg-rose-100 text-rose-800'
                                        : isEdited
                                        ? 'bg-amber-100 text-amber-900'
                                        : 'bg-emerald-100 text-emerald-800'
                                    }`}
                                  >
                                    {b.bill_status}
                                  </span>
                                  {b.last_audit && (
                                    <div className="mt-1 text-xs text-slate-600 bg-white border border-slate-200 rounded-md p-1.5 space-y-0.5">
                                      <div className="font-bold text-slate-900 flex items-center gap-1">
                                        <UserCheck className="w-3 h-3 text-slate-500 shrink-0" />
                                        <span>{b.last_audit.staff_name} ({b.last_audit.staff_code})</span>
                                      </div>
                                      <div className="font-mono text-slate-500">{b.last_audit.formatted_time}</div>
                                      <div className="italic text-slate-700">&ldquo;{b.last_audit.reason}&rdquo;</div>
                                    </div>
                                  )}
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>

              {/* Customer Voice Call & Follow-up History */}
              {(() => {
                const cleanPhone = String(liveCustomer.phone || '').replace(/\D/g, '');
                const custCalls = (Array.isArray(voiceCallLogs) ? voiceCallLogs : []).filter(
                  (log) =>
                    (log.customer_id && Number(log.customer_id) === Number(liveCustomer.id)) ||
                    (log.customer_code && liveCustomer.customer_code && log.customer_code === liveCustomer.customer_code) ||
                    (cleanPhone && String(log.mobile_number || '').replace(/\D/g, '') === cleanPhone)
                );
                return (
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <h4 className="font-extrabold text-sm text-slate-900 flex items-center gap-2">
                        <PhoneCall className="w-4 h-4 text-indigo-600" />
                        <span>Voice Call &amp; Follow-up History ({custCalls.length})</span>
                      </h4>
                    </div>
                    {custCalls.length === 0 ? (
                      <div className="p-4 rounded-xl border border-dashed border-slate-300 bg-slate-50 text-xs text-slate-500 text-center">
                        No voice calls logged for {liveCustomer.full_name} yet. Click <strong>Voice Call</strong> above to dial or trigger an automated voice reminder.
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {custCalls.map((call) => (
                          <div key={call.id} className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                            <div className="space-y-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                                  call.call_status === 'Answered'
                                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                    : 'bg-amber-50 text-amber-800 border-amber-200'
                                }`}>
                                  {call.call_status}
                                </span>
                                <span className="font-mono font-bold text-amber-900">{call.pledge_no || 'General'}</span>
                                <span className="text-[10px] text-slate-500">{call.call_type}</span>
                              </div>
                              {call.staff_remarks && <p className="text-slate-800">{call.staff_remarks}</p>}
                              <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono">
                                {call.promise_to_pay_date && (
                                  <span className="text-emerald-700 font-bold">Promise: {call.promise_to_pay_date}</span>
                                )}
                                {call.next_followup_at && (
                                  <span className="text-indigo-700 font-bold inline-flex items-center gap-1">
                                    <Clock className="w-3 h-3" />
                                    Follow-up: {call.next_followup_at.replace('T', ' ')}
                                  </span>
                                )}
                              </div>
                            </div>
                            <div className="text-left sm:text-right text-[10px] font-mono text-slate-500 shrink-0">
                              <span className="font-sans font-bold text-slate-700 block">{call.staff_name}</span>
                              <span>{call.created_at ? new Date(call.created_at).toLocaleString('en-IN') : ''}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })()}

              <div className="flex justify-between items-center pt-3 border-t border-slate-200">
                {canEditCustomer ? (
                  <button
                    type="button"
                    onClick={() => {
                      const cust = liveCustomer;
                      setViewingCustomer(null);
                      handleOpenEdit(cust);
                    }}
                    className="px-4 py-2 bg-amber-100 hover:bg-amber-200 text-amber-950 font-bold rounded-xl text-xs flex items-center gap-1.5 cursor-pointer"
                  >
                    <Edit3 className="w-4 h-4" />
                    <span>Edit Customer Profile</span>
                  </button>
                ) : <div />}
                <button
                  type="button"
                  onClick={() => setViewingCustomer(null)}
                  className="px-5 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 cursor-pointer"
                >
                  Close Full View
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* CREATE / EDIT CUSTOMER MODAL */}
      {(showAddModal || showAddModalDirectly) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-2xl p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setShowAddModal(false);
                    setEditingCustomer(null);
                    if (onCloseDirectAddModal) onCloseDirectAddModal();
                  }}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-colors"
                  title="Return to Customer List"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back to List</span>
                </button>
                <div className="flex items-center gap-2">
                  <Users className="w-5 h-5 text-amber-600" />
                  <h3 className="font-extrabold text-base text-slate-900">
                    {editingCustomer ? `Edit Customer (${editingCustomer.customer_code})` : 'Create Customer & Generate Customer ID'}
                  </h3>
                </div>
              </div>
              <button 
                onClick={() => {
                  setShowAddModal(false);
                  setEditingCustomer(null);
                  if (onCloseDirectAddModal) onCloseDirectAddModal();
                }} 
                className="text-slate-400 hover:text-slate-700 p-1"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Borrower Full Name *</label>
                  <IndicInput
                    value={formData.full_name}
                    onChange={(e) => setFormData({ ...formData, full_name: e.target.value })}
                    placeholder="e.g. S. Murugan / எஸ். முருகன்"
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-slate-900 focus:bg-white focus:border-amber-500 focus:outline-none"
                    required
                  />
                </div>

                <div className="flex gap-2">
                  <div className="w-24">
                    <label className="block font-bold text-slate-700 mb-1">Relation</label>
                    <select
                      value={formData.relative_relation}
                      onChange={(e) => setFormData({ ...formData, relative_relation: e.target.value })}
                      className="w-full bg-slate-50 border border-slate-300 rounded-lg px-2 py-2 text-slate-900 focus:border-amber-500 focus:outline-none"
                    >
                      <option value="S/O">S/O</option>
                      <option value="D/O">D/O</option>
                      <option value="W/O">W/O</option>
                      <option value="C/O">C/O</option>
                    </select>
                  </div>
                  <div className="flex-1">
                    <label className="block font-bold text-slate-700 mb-1">Relative Name *</label>
                    <IndicInput
                      value={formData.relative_name}
                      onChange={(e) => setFormData({ ...formData, relative_name: e.target.value })}
                      placeholder="Father / Husband name"
                      className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-slate-900 focus:bg-white focus:border-amber-500 focus:outline-none"
                      required
                    />
                  </div>
                </div>
              </div>

              {fieldErrors.form && (
                <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-red-50 border border-red-200 text-red-800 font-semibold">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{fieldErrors.form}</span>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Primary Mobile (10 Digits) *</label>
                  <input
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    value={formData.phone}
                    onChange={(e) => {
                      const val = sanitizeMobile(e.target.value);
                      setFormData({ ...formData, phone: val });
                      if (fieldErrors.phone) setFieldErrors((prev) => ({ ...prev, phone: '' }));
                    }}
                    placeholder="e.g. 9840112233"
                    className={`w-full bg-slate-50 border rounded-lg px-3 py-2 text-slate-900 font-mono focus:bg-white focus:outline-none ${
                      fieldErrors.phone ? 'border-red-400 focus:border-red-500' : 'border-slate-300 focus:border-amber-500'
                    }`}
                    required
                  />
                  {fieldErrors.phone && (
                    <p className="text-[11px] text-red-600 font-semibold mt-1">{fieldErrors.phone}</p>
                  )}
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Aadhaar Card No (12 Digits)</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={14}
                    value={formData.aadhaar_number}
                    onChange={(e) => {
                      const val = formatAadhaar(e.target.value);
                      setFormData({ ...formData, aadhaar_number: val });
                      if (fieldErrors.aadhaar_number) setFieldErrors((prev) => ({ ...prev, aadhaar_number: '' }));
                    }}
                    placeholder="1234 5678 9012"
                    className={`w-full bg-slate-50 border rounded-lg px-3 py-2 text-slate-900 font-mono focus:bg-white focus:outline-none ${
                      fieldErrors.aadhaar_number ? 'border-red-400 focus:border-red-500' : 'border-slate-300 focus:border-amber-500'
                    }`}
                    required
                  />
                  {fieldErrors.aadhaar_number && (
                    <p className="text-[11px] text-red-600 font-semibold mt-1">{fieldErrors.aadhaar_number}</p>
                  )}
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">PAN Card No (ABCDE1234F)</label>
                  <input
                    type="text"
                    maxLength={10}
                    value={formData.pan_number}
                    onChange={(e) => {
                      const val = sanitizePan(e.target.value);
                      setFormData({ ...formData, pan_number: val });
                      if (fieldErrors.pan_number) setFieldErrors((prev) => ({ ...prev, pan_number: '' }));
                    }}
                    placeholder="ABCDE1234F"
                    className={`w-full bg-slate-50 border rounded-lg px-3 py-2 text-slate-900 font-mono uppercase focus:bg-white focus:outline-none ${
                      fieldErrors.pan_number ? 'border-red-400 focus:border-red-500' : 'border-slate-300 focus:border-amber-500'
                    }`}
                  />
                  {fieldErrors.pan_number && (
                    <p className="text-[11px] text-red-600 font-semibold mt-1">{fieldErrors.pan_number}</p>
                  )}
                </div>
              </div>

              <div className="space-y-1">
                <CascadingLocationSelector
                  state={formData.state || 'Tamil Nadu'}
                  district={formData.district || 'Chennai'}
                  city={formData.city || 'Chennai'}
                  taluk={formData.taluk || 'Mambalam'}
                  area={formData.area || ''}
                  doorNo={formData.door_no || ''}
                  pincode={formData.pincode || '600001'}
                  onChange={(loc) => {
                    setFormData((prev) => ({
                      ...prev,
                      state: loc.state,
                      district: loc.district,
                      city: loc.city,
                      taluk: loc.taluk,
                      area: loc.area,
                      door_no: loc.doorNo,
                      pincode: loc.pincode || prev.pincode,
                      address: loc.full_address || loc.area || prev.address
                    }));
                  }}
                />
                {fieldErrors.address && (
                  <p className="text-[11px] text-red-600 font-semibold mt-1">{fieldErrors.address}</p>
                )}
              </div>

              <div className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  {formData.photo_url ? (
                    <img
                      src={formData.photo_url}
                      alt="Customer Preview"
                      className="w-12 h-12 rounded-xl object-cover border border-amber-300 bg-white shrink-0"
                    />
                  ) : (
                    <div className="w-12 h-12 rounded-xl bg-white border border-dashed border-amber-300 flex items-center justify-center text-amber-500 shrink-0">
                      <Camera className="w-5 h-5" />
                    </div>
                  )}
                  <div>
                    <span className="text-amber-950 font-bold block">Customer e-KYC Photograph</span>
                    <span className="text-[11px] text-slate-600">
                      {uploadingPhoto ? 'Uploading photo...' : formData.photo_url ? 'Photo attached & ready to save' : 'Upload image or capture live via camera'}
                    </span>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="file"
                    ref={photoInputRef}
                    onChange={handleCustomerPhotoFileChange}
                    accept="image/*"
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={uploadingPhoto}
                    onClick={() => photoInputRef.current?.click()}
                    className="px-3 py-1.5 bg-white hover:bg-slate-50 text-slate-800 border border-amber-300 font-bold rounded-lg flex items-center gap-1.5"
                  >
                    <Upload className="w-3.5 h-3.5 text-amber-600" />
                    <span>Upload Photo</span>
                  </button>
                  <button
                    type="button"
                    disabled={uploadingPhoto}
                    onClick={() => setShowCameraModal(true)}
                    className="px-3 py-1.5 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold rounded-lg flex items-center gap-1.5"
                  >
                    {uploadingPhoto ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Camera className="w-3.5 h-3.5" />}
                    <span>Live Camera</span>
                  </button>
                </div>
              </div>

              <ThumbCaptureField
                value={formData.thumb_url}
                onChange={(val) => setFormData((prev) => ({ ...prev, thumb_url: val }))}
                title="Customer Thumb Impression (Upload / Camera / Biometric Scanner)"
              />

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setShowAddModal(false);
                    setEditingCustomer(null);
                    if (onCloseDirectAddModal) onCloseDirectAddModal();
                  }}
                  className="px-4 py-2 rounded-lg text-slate-600 hover:bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting || uploadingPhoto}
                  className="px-5 py-2 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 font-black"
                >
                  {editingCustomer ? 'Update Profile' : 'Save & Register Customer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showCameraModal && (
        <CameraCaptureModal
          title="Capture Customer e-KYC Photo"
          subtitle="Ensure borrower face is clearly visible."
          initialFacingMode="user"
          onCaptureFile={uploadCustomerImageFile}
          onClose={() => setShowCameraModal(false)}
        />
      )}
    </div>
  );
}
