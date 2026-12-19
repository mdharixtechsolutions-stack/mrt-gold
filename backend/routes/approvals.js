import { Router } from 'express';
import { getStore, persistStore } from '../db.js';
import { filterListByCompany } from '../utils/companyUtils.js';

const router = Router();

// GET /api/approvals/pending — Unified pending approvals for Top Bar Bell / Request icon
router.get('/pending', (req, res) => {
  try {
    const store = getStore();
    const threshold = Number(store.settings?.high_value_approval_threshold || 100000);
    const scopedPledges = filterListByCompany(store.pledges || [], req, store);

    const highValueLoans = scopedPledges
      .filter((p) => {
        const amt = Number(p.loan_amount || 0);
        const isClosed = p.status === 'closed' || p.status === 'released' || p.status === 'cancelled';
        return (
          !isClosed &&
          amt >= threshold &&
          p.high_value_approved !== true &&
          p.approval_status !== 'approved' &&
          p.approval_status !== 'rejected'
        );
      })
      .map((p) => ({
        id: p.id,
        category: 'high_value',
        pledge_no: p.pledge_no,
        customer_id: p.customer_id,
        customer_name: p.customer_name || 'Customer',
        customer_phone: p.customer_phone || '',
        loan_amount: Number(p.loan_amount || 0),
        net_weight: Number(p.total_net_weight_grams ?? p.net_weight ?? 0),
        purity_karat: p.purity_karat || '22K (916)',
        disbursement_date: p.disbursement_date || p.loan_date,
        status: p.approval_status || 'Pending High-Value Approval',
        created_at: p.created_at
      }));

    const allRequests = Array.isArray(store.customerLoanRequests) ? store.customerLoanRequests : [];
    const pendingReqs = allRequests.filter((r) => String(r.status || 'Pending Review') === 'Pending Review');

    const loanRequests = pendingReqs
      .filter((r) => !r.wants_part_release)
      .map((r) => ({ ...r, category: 'loan_request' }));

    const jewelRequests = pendingReqs
      .filter((r) => Boolean(r.wants_part_release))
      .map((r) => ({ ...r, category: 'jewel_request' }));

    return res.json({
      threshold,
      highValueLoans,
      loanRequests,
      jewelRequests,
      totalCount: highValueLoans.length + loanRequests.length + jewelRequests.length
    });
  } catch (err) {
    console.error('[MRT Gold Approvals] Failed to fetch pending approvals:', err);
    return res.status(500).json({ error: 'Failed to load pending approvals.' });
  }
});

// POST /api/approvals/action — Approve or Reject a pending High-Value Loan, Customer Loan Request, or Part Jewel Request
router.post('/action', (req, res) => {
  try {
    const store = getStore();
    const { category, id, action = 'approve', notes = '' } = req.body || {};
    const reviewer = req.auth?.user?.full_name || req.auth?.user?.username || 'Admin';
    const nowIso = new Date().toISOString();
    const isApprove = action === 'approve';

    if (category === 'high_value') {
      const pledge = (store.pledges || []).find((p) => Number(p.id) === Number(id));
      if (!pledge) return res.status(404).json({ error: 'Loan packet not found.' });
      pledge.high_value_approved = isApprove;
      pledge.approval_status = isApprove ? 'approved' : 'rejected';
      pledge.approved_by = reviewer;
      pledge.approved_at = nowIso;
      if (notes) pledge.approval_notes = String(notes).trim();
      persistStore();
      return res.json({
        success: true,
        message: `High-value loan ${pledge.pledge_no} ${isApprove ? 'approved' : 'rejected'}.`,
        item: pledge
      });
    }

    if (category === 'loan_request' || category === 'jewel_request') {
      const reqItem = (store.customerLoanRequests || []).find((r) => Number(r.id) === Number(id));
      if (!reqItem) return res.status(404).json({ error: 'Customer request not found.' });
      reqItem.status = isApprove ? 'Approved' : 'Rejected';
      reqItem.reviewed_by = reviewer;
      reqItem.reviewed_at = nowIso;
      reqItem.review_notes = String(notes || '').trim();
      persistStore();
      return res.json({
        success: true,
        message: `${reqItem.request_no} ${isApprove ? 'approved' : 'rejected'}.`,
        item: reqItem
      });
    }

    return res.status(400).json({ error: 'Invalid approval category.' });
  } catch (err) {
    console.error('[MRT Gold Approvals] Action failed:', err);
    return res.status(500).json({ error: 'Failed to process approval.' });
  }
});

export default router;
