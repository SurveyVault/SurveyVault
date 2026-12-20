import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import {
  collection,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  query,
  where,
  onSnapshot,
  serverTimestamp,
} from "firebase/firestore";
import { db, auth } from "../../services/firebase";
import { CheckCircle, Clock, CreditCard, ChevronRight, PlusCircle, CheckSquare, Square, X } from 'lucide-react';
import { processVaultTransaction } from '../../services/vaultService';
import { createNotification } from '../../services/notificationService';
import useAuth from '../../hooks/useAuth';
import { isMasterAdmin } from '../../utils/masterAccess';

function formatINR(amount) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount || 0);
}

export default function InvoiceGenerator({ clientId, clientName, clientPhone, clientAddress, clientVaultBalance = 0, onCreated, prefillRequestIds = [], editInvoice = null, isConverting = false, onClose }) {
  const { user: authUser } = useAuth();
  const canEditInvoice = isMasterAdmin(authUser);
  const navigate = useNavigate();
  const [invoices, setInvoices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  
  const [localEditInvoice, setLocalEditInvoice] = useState(null);
  const [localIsConverting, setLocalIsConverting] = useState(false);

  const activeEditInvoice = editInvoice || localEditInvoice;
  const activeIsConverting = isConverting || localIsConverting;

  // Form fields for "Create Payment Request"
  const [requestType, setRequestType] = useState('full'); // 'full', 'token', or 'quotation'
  
  // Dynamic Items Array
  const [items, setItems] = useState([
    { id: Date.now(), description: 'Land Survey Services', hsn: '9983', qty: 1, rate: 0, per: '' }
  ]);

  const [cgstPercent, setCgstPercent] = useState(0);
  const [sgstPercent, setSgstPercent] = useState(0);
  const [tokenAmount, setTokenAmount] = useState('');
  const [notes, setNotes] = useState('');

  // Editable Customer Details
  const [editName, setEditName] = useState(clientName || '');
  const [editPhone, setEditPhone] = useState(clientPhone || '');
  const [editAddress, setEditAddress] = useState(clientAddress || '');

  useEffect(() => {
    if (activeEditInvoice) {
      setRequestType(activeIsConverting ? 'partial' : (activeEditInvoice.invoice_type === 'quotation' ? 'quotation' : activeEditInvoice.payment_stage || 'full'));
      setItems(activeEditInvoice.items || [{ id: Date.now(), description: 'Land Survey Services', hsn: '9983', qty: 1, rate: 0, per: '' }]);
      const savedCgst = activeEditInvoice.cgst_percent != null
        ? Number(activeEditInvoice.cgst_percent)
        : Number(activeEditInvoice.gst_percentage || 0) / 2;
      const savedSgst = activeEditInvoice.sgst_percent != null
        ? Number(activeEditInvoice.sgst_percent)
        : savedCgst;
      setCgstPercent(Number.isFinite(savedCgst) ? savedCgst : 0);
      setSgstPercent(Number.isFinite(savedSgst) ? savedSgst : 0);
      setTokenAmount(activeEditInvoice.token_amount || '');
      setNotes(activeEditInvoice.notes || '');
      setEditName(activeEditInvoice.client_name || '');
      setEditPhone(activeEditInvoice.client_phone || '');
      setEditAddress(activeEditInvoice.client_address || '');
      setSelectedRequests(activeEditInvoice.request_ids || (activeEditInvoice.request_id ? [activeEditInvoice.request_id] : []));
      setShowForm(true);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      setEditName(clientName || '');
      setEditPhone(clientPhone || '');
      setEditAddress(clientAddress || '');
    }
  }, [activeEditInvoice, activeIsConverting, clientName, clientPhone, clientAddress]);

  // Offline Clear Bill state
  const [clearingId, setClearingId] = useState(null);
  const [clearNote, setClearNote] = useState('');
  const [clearTarget, setClearTarget] = useState(null); // invoice object
  const [useVault, setUseVault] = useState(false);
  const [clearAmountType, setClearAmountType] = useState('token'); // 'token' or 'full'

  // Link requests state
  const [selectedRequests, setSelectedRequests] = useState(prefillRequestIds || []);
  const [clientRequests, setClientRequests] = useState([]);

  useEffect(() => {
    if (prefillRequestIds && prefillRequestIds.length > 0) {
      setSelectedRequests(prefillRequestIds);
    }
  }, [prefillRequestIds]);

  useEffect(() => {
    if (!clientId) return;
    const q = query(collection(db, "service_requests"), where("client_id", "==", clientId));
    const unsub = onSnapshot(q, (snap) => {
      const reqs = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      reqs.sort((a, b) => (b.created_at?.seconds || 0) - (a.created_at?.seconds || 0));
      setClientRequests(reqs);
    });
    return unsub;
  }, [clientId]);

  // Real-time invoice listener
  useEffect(() => {
    const q = query(collection(db, "invoices"), where("client_id", "==", clientId));
    const unsub = onSnapshot(q, (snap) => {
      const data = snap.docs
        .map((d) => {
          const docData = d.data();
          return { id: d.id, ...docData, invoice_id: docData.invoice_id || d.id };
        })
        .sort((a, b) => (b.created_at?.seconds || 0) - (a.created_at?.seconds || 0));
      setInvoices(data);
      setLoading(false);
    });
    return unsub;
  }, [clientId]);

  // Derived Project Totals from all invoices
  const totalInvoiced = invoices.reduce((sum, inv) => sum + (inv.total_amount || 0), 0);
  const totalPaid = invoices.reduce((sum, inv) => sum + (inv.advance_paid || inv.paid_amount || 0) + (inv.wallet_discount || 0), 0);
  const remainingBalance = totalInvoiced - totalPaid;
  const progressPercent = totalInvoiced > 0 ? Math.min(Math.round((totalPaid / totalInvoiced) * 100), 100) : 0;

  let workflowStage = 'new';
  if (totalInvoiced > 0) {
    if (totalPaid === 0) workflowStage = 'token_requested';
    else if (remainingBalance > 0) workflowStage = 'in_progress';
    else workflowStage = 'completed';
  }

  // Dynamic Item Handlers
  const handleAddItem = () => {
    setItems([...items, { id: Date.now(), description: '', hsn: '', qty: 1, rate: 0, per: '' }]);
  };

  const handleRemoveItem = (id) => {
    if (items.length === 1) return;
    setItems(items.filter(item => item.id !== id));
  };

  const handleItemChange = (id, field, value) => {
    setItems(items.map(item => item.id === id ? { ...item, [field]: value } : item));
  };

  // Auto Calculations for the Form
  const numProjectCost = items.reduce((sum, item) => sum + (Number(item.qty) || 0) * (Number(item.rate) || 0), 0);
  const cgstAmount = numProjectCost * (Number(cgstPercent) || 0) / 100;
  const sgstAmount = numProjectCost * (Number(sgstPercent) || 0) / 100;
  const gstAmount = cgstAmount + sgstAmount;
  const finalTotal = Math.round(numProjectCost + gstAmount);
  
  // Token handling
  const payableToken = (requestType === 'token' || requestType === 'partial') ? (Number(tokenAmount) || 0) : 0;

  const handleCreate = async () => {
    if (!canEditInvoice) return alert('Only the Master Admin can create or edit an invoice.');
    if (numProjectCost <= 0) return alert('Enter valid project items with rates.');
    if ((requestType === 'token' || requestType === 'partial') && (payableToken <= 0 || payableToken > finalTotal)) {
      return alert('Enter a valid payment amount.');
    }

    setSaving(true);
    try {
      const { generateInvoiceId } = await import('../../services/invoiceService');

      let newInvoiceId = activeEditInvoice?.invoice_id || null;
      if (!newInvoiceId && (!activeEditInvoice || isConverting)) {
        newInvoiceId = await generateInvoiceId();
      }

      const cleanedItems = items.map(i => ({
        id: i.id,
        description: i.description.trim() || 'Service Item',
        hsn: i.hsn.trim(),
        qty: Number(i.qty) || 1,
        rate: Number(i.rate) || 0,
        per: i.per || ''
      }));

      const invoice = {
        ...(newInvoiceId && { invoice_id: newInvoiceId }),
        client_id: clientId || activeEditInvoice?.client_id || `CUSTOM_${Date.now()}`,
        client_name: editName.trim() || 'Unknown Client',
        client_phone: editPhone.trim() || '',
        client_address: editAddress.trim() || '',
        
        request_ids: selectedRequests,
        request_id: selectedRequests.length === 1 ? selectedRequests[0] : null,
        
        items: cleanedItems,
        
        invoice_type: requestType === 'quotation' ? 'quotation' : ((requestType === 'token' || requestType === 'partial') ? 'advance' : 'final'),
        payment_stage: requestType === 'quotation' ? 'quotation' : requestType,
        
        taxable_amount: numProjectCost,
        cgst_percent: Number(cgstPercent) || 0,
        sgst_percent: Number(sgstPercent) || 0,
        cgst_amount: cgstAmount,
        sgst_amount: sgstAmount,
        round_off: finalTotal - (numProjectCost + gstAmount),
        
        token_amount: payableToken,
        total_amount: finalTotal,
        balance_due: finalTotal,
        advance_paid: activeEditInvoice?.advance_paid || 0,
        paid_amount: activeEditInvoice?.paid_amount || 0,
        
        payment_status: activeEditInvoice?.payment_status || 'unpaid',
        status: requestType === 'quotation' ? 'quotation' : (activeEditInvoice?.status && activeEditInvoice.status !== 'quotation' ? activeEditInvoice.status : 'pending'),
        notes: notes.trim(),
        created_at: activeEditInvoice?.created_at || serverTimestamp(),
      };

      if (activeEditInvoice) {
        await updateDoc(doc(db, 'invoices', activeEditInvoice.id), invoice);
      } else {
        await addDoc(collection(db, 'invoices'), invoice);
      }

      // Reset form
      setItems([{ id: Date.now(), description: 'Land Survey Services', hsn: '9983', qty: 1, rate: 0, per: '' }]);
      setTokenAmount('');
      setNotes('');
      setSelectedRequests([]);
      setShowForm(false);
      setLocalEditInvoice(null);
      setLocalIsConverting(false);
      onCreated?.();
    } catch (err) {
      console.error(err);
      alert('Failed to create payment request.');
    } finally {
      setSaving(false);
    }
  };

  const handleClearBill = async () => {
    if (!canEditInvoice) return alert('Only the Master Admin can clear invoices.');
    if (!clearTarget) return;
    setClearingId(clearTarget.id);
    try {
      const inv = clearTarget;
      
      const isAdvance = inv.invoice_type === 'advance' || inv.payment_stage === 'token';
      const isTokenPending = isAdvance && (inv.advance_paid || 0) === 0;
      
      const amountToClear = (isTokenPending && clearAmountType === 'token') 
        ? (inv.token_amount || inv.balance_due || inv.total_amount)
        : (inv.balance_due || inv.total_amount);

      const newAdvancePaid = (inv.advance_paid || 0) + amountToClear;
      const newBalanceDue = Math.max(0, (inv.balance_due || inv.total_amount) - amountToClear);
      const newPaymentStatus = newBalanceDue <= 0 ? 'paid' : 'partial';

      let vaultDeducted = 0;
      if (useVault && clientVaultBalance > 0) {
        vaultDeducted = Math.min(clientVaultBalance, amountToClear);
        await processVaultTransaction(
          clientId,
          auth.currentUser?.uid || '',
          vaultDeducted,
          'debit',
          `Auto-deducted for Invoice #${inv.invoice_id?.slice(0,6).toUpperCase()}`,
          inv.id
        );
      }

      const isTokenInvoice = inv.payment_stage === 'token';
      const adminUid = auth.currentUser?.uid || '';
      const updateData = {
        advance_paid: newAdvancePaid,
        paid_amount: newAdvancePaid,
        balance_due: newBalanceDue,
        status: newPaymentStatus,
        payment_status: newPaymentStatus,
        payment_mode: vaultDeducted > 0 ? (vaultDeducted === amountToClear ? 'vault' : 'vault+offline') : 'offline',
        notes: clearNote.trim() || inv.notes || `Paid offline${vaultDeducted > 0 ? ` (₹${vaultDeducted} from Vault)` : ''}`,
        paid_at: serverTimestamp(),
        settlement_verified: true,
        settlement_source: 'admin_manual_offline',
        settlement_verified_at: serverTimestamp(),
        settlement_verified_by: adminUid,
        updated_at: serverTimestamp(),
      };

      if (newBalanceDue <= 0) {
        updateData.invoice_type = 'final';
        updateData.payment_stage = 'final';
      }

      await updateDoc(doc(db, 'invoices', inv.id), updateData);

      if (newBalanceDue <= 0 && !isTokenInvoice) {
        const reqIds = inv.request_ids ? [...inv.request_ids] : [];
        if (inv.request_id && !reqIds.includes(inv.request_id)) reqIds.push(inv.request_id);
        for (const reqId of reqIds) {
          try {
            await updateDoc(doc(db, 'service_requests', reqId), { status: 'completed' });
          } catch (e) {
            console.error('Failed to complete request:', reqId, e);
          }
        }
      }

      const newStatus = (newPaymentStatus === 'paid' && !isTokenInvoice) ? 'active' : 'in-progress';
      const userUpdate = { status: newStatus };
      const trustedExpertInvoice = inv.expert_access_authorized === true &&
        (inv.service_type === 'call_experts' || inv.service_id === 'call_experts');
      if (newBalanceDue <= 0 && trustedExpertInvoice) {
        userUpdate.expert_access_granted = true;
      }
      await updateDoc(doc(db, 'users', clientId), userUpdate);

      await createNotification({
        userId: clientId,
        title: 'Payment Cleared',
        message: `Your payment has been cleared. Account status is now ${newStatus.toUpperCase()}.`,
        type: 'payment_received',
        link: '/client/invoice',
      });

      setClearTarget(null);
      setClearNote('');
    } catch (err) {
      console.error(err);
      alert('Failed to clear bill.');
    } finally {
      setClearingId(null);
    }
  };

  const handleDeleteInvoice = async (invoiceId) => {
    if (!canEditInvoice) return alert('Only the Master Admin can delete invoices.');
    if (!window.confirm("Are you sure you want to delete this payment request?")) return;
    try {
      await deleteDoc(doc(db, "invoices", invoiceId));
    } catch (err) {
      console.error(err);
      alert("Failed to delete request.");
    }
  };

  const handleShareLink = (invId) => {
    const link = `https://thesurveyvault.com/pay/${invId}`;
    if (navigator.share) {
      navigator.share({ title: 'Payment Request', text: 'Please pay your invoice using this link:', url: link }).catch(console.error);
    } else {
      navigator.clipboard.writeText(link);
      alert('Payment link copied to clipboard!');
    }
  };

  if (loading) return <div className="animate-pulse bg-slate-100 h-64 rounded-2xl"></div>;

  return (
    <div className="space-y-6">
      
      {/* 1. PAYMENT SUMMARY & TIMELINE CARD */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-5 lg:p-6 bg-slate-900 text-white flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div>
            <h3 className="text-xl font-bold" style={{ fontFamily: "'Sora', sans-serif" }}>Project Billing</h3>
            <p className="text-slate-400 text-sm mt-1">Track financial milestones and file access</p>
          </div>
          <div className="flex gap-2">
            <span className={`px-3 py-1 text-xs font-bold rounded-full uppercase tracking-wider ${
              workflowStage === 'completed' ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' :
              workflowStage === 'in_progress' ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30' :
              'bg-blue-500/20 text-blue-400 border border-blue-500/30'
            }`}>
              {workflowStage === 'completed' ? 'Active / Completed' : workflowStage.replace('_', ' ')}
            </span>
          </div>
        </div>

        <div className="p-5 lg:p-6 border-b border-slate-100 grid grid-cols-2 md:grid-cols-4 gap-4">
          <div>
            <p className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">Project Total</p>
            <p className="text-2xl font-bold text-slate-900">{formatINR(totalInvoiced)}</p>
          </div>
          <div>
            <p className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">Paid Amount</p>
            <p className="text-2xl font-bold text-emerald-600">{formatINR(totalPaid)}</p>
          </div>
          <div className="col-span-2">
            <p className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">Remaining Balance</p>
            <div className="flex items-center gap-4">
              <p className={`text-2xl font-bold ${remainingBalance > 0 ? 'text-amber-600' : 'text-slate-400'}`}>{formatINR(remainingBalance)}</p>
              <div className="flex-1 max-w-[200px]">
                <div className="flex justify-between text-[10px] font-bold text-slate-400 mb-1">
                  <span>Progress</span>
                  <span>{progressPercent}%</span>
                </div>
                <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                  <div className={`h-full rounded-full transition-all duration-500 ${progressPercent === 100 ? 'bg-emerald-500' : 'bg-amber-500'}`} style={{ width: `${progressPercent}%` }}></div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Visual Timeline */}
        <div className="px-5 py-4 bg-slate-50 flex items-center justify-between text-xs font-semibold text-slate-400 overflow-x-auto hide-scrollbar gap-2">
          <div className={`flex flex-col items-center gap-1 shrink-0 ${totalInvoiced > 0 ? 'text-blue-600' : ''}`}>
            <div className={`w-3 h-3 rounded-full ${totalInvoiced > 0 ? 'bg-blue-600 shadow-[0_0_0_3px_rgba(37,99,235,0.2)]' : 'bg-slate-300'}`}></div>
            <span>Token Req</span>
          </div>
          <div className={`flex-1 h-0.5 min-w-[20px] ${totalPaid > 0 ? 'bg-blue-600' : 'bg-slate-200'}`}></div>
          
          <div className={`flex flex-col items-center gap-1 shrink-0 ${totalPaid > 0 ? 'text-blue-600' : ''}`}>
            <div className={`w-3 h-3 rounded-full ${totalPaid > 0 ? 'bg-blue-600 shadow-[0_0_0_3px_rgba(37,99,235,0.2)]' : 'bg-slate-300'}`}></div>
            <span>In-Progress</span>
          </div>
          <div className={`flex-1 h-0.5 min-w-[20px] ${(totalInvoiced > 0 && remainingBalance === 0) ? 'bg-emerald-500' : 'bg-slate-200'}`}></div>
          
          <div className={`flex flex-col items-center gap-1 shrink-0 ${(totalInvoiced > 0 && remainingBalance === 0) ? 'text-emerald-600' : ''}`}>
            <div className={`w-3 h-3 rounded-full ${(totalInvoiced > 0 && remainingBalance === 0) ? 'bg-emerald-500 shadow-[0_0_0_3px_rgba(16,185,129,0.2)]' : 'bg-slate-300'}`}></div>
            <span>Active (All Access)</span>
          </div>
        </div>
      </div>

      {/* 2. CREATE PAYMENT REQUEST */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex items-center justify-between cursor-pointer hover:bg-slate-50 transition-colors" onClick={() => setShowForm(!showForm)}>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center"><CreditCard size={20} /></div>
            <div>
              <h3 className="font-bold text-slate-800">{activeIsConverting ? 'Convert Quotation to Payment' : (activeEditInvoice ? 'Edit Request / Quotation' : 'Create Payment Request')}</h3>
              <p className="text-xs text-slate-500">Request token, balance, full payment, or send quotation</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {onClose && (
              <button onClick={(e) => { e.stopPropagation(); onClose(); }} className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-full transition-colors"><X size={20} /></button>
            )}
            {localEditInvoice && (
              <button onClick={(e) => { e.stopPropagation(); setLocalEditInvoice(null); setLocalIsConverting(false); setShowForm(false); }} className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-full transition-colors"><X size={20} /></button>
            )}
            <button className={`p-2 rounded-full transition-transform duration-300 text-slate-400 ${showForm ? 'rotate-90 bg-slate-100' : 'hover:bg-slate-100'}`}>
              <ChevronRight size={20} />
            </button>
          </div>
        </div>

        {showForm && (
          <div className="p-5 border-t border-slate-100 bg-slate-50/50">
            {/* Request Type Selector */}
            <div className="flex flex-wrap gap-2 mb-6">
              <button
                type="button"
                onClick={() => setRequestType('full')}
                className={`px-4 py-2 rounded-xl text-sm font-bold border shadow-md transition-all ${
                  requestType === 'full' ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                }`}
              >
                Full Payment
              </button>
              <button
                type="button"
                onClick={() => setRequestType('partial')}
                className={`px-4 py-2 rounded-xl text-sm font-bold border shadow-md transition-all ${
                  requestType === 'partial' ? 'bg-orange-600 text-white border-orange-600' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                }`}
              >
                Partial Payment
              </button>
              <button
                type="button"
                onClick={() => setRequestType('quotation')}
                disabled={activeIsConverting}
                className={`px-4 py-2 rounded-xl text-sm font-bold border shadow-md transition-all ${
                  requestType === 'quotation' ? 'bg-purple-600 text-white border-purple-600' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                } ${activeIsConverting ? 'opacity-50 cursor-not-allowed hidden' : ''}`}
              >
                Quotation
              </button>
            </div>

            {(requestType === 'token' || requestType === 'partial') && (
              <div className="mb-6 bg-amber-50 p-4 rounded-xl border border-amber-200">
                <label className="block text-xs font-bold text-amber-800 uppercase tracking-wider mb-2">{requestType === 'token' ? 'Token Payment Amount' : 'Partial Payment Amount'} (₹)</label>
                <input
                  type="number"
                  value={tokenAmount}
                  onChange={e => setTokenAmount(e.target.value)}
                  className="w-full max-w-xs px-4 py-2 border border-amber-300 rounded-lg text-sm font-bold focus:ring-2 focus:ring-amber-500 outline-none bg-white text-slate-800"
                  placeholder="Enter amount to request now"
                />
              </div>
            )}

            <div className="grid grid-cols-1 xl:grid-cols-3 gap-8 items-start">
              
              {/* Left Column: Form Elements */}
              <div className="space-y-6 xl:col-span-2">
                
                {/* Linked Surveys Selection */}
                <div className="space-y-3 bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
                  <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider border-b border-slate-100 pb-2 mb-3">Linked Surveys (Optional)</h4>
                  <div className="flex flex-col gap-2 max-h-40 overflow-y-auto">
                    {(() => {
                      const visibleRequests = clientRequests.filter(req => {
                        // Always show if currently selected
                        if (selectedRequests.includes(req.id)) return true;
                        
                        // Hide if completed by admin
                        if (req.status === 'completed') return false;

                        // Hide Call Experts and Subscriptions
                        const st = (req.service_type || req.serviceType || '').toLowerCase();
                        if (st === 'call_experts' || st === 'subscriptions' || st === 'subscriptions_virtual') {
                          return false;
                        }
                        
                        // Hide if a final invoice already exists for this request
                        const hasFinalInvoice = invoices.some(inv => {
                          // Ignore the invoice we are currently editing
                          if (activeEditInvoice && inv.id === activeEditInvoice.id) return false;
                          
                          const isLinked = inv.request_id === req.id || (inv.request_ids && inv.request_ids.includes(req.id));
                          const isFinal = inv.invoice_type === 'final' || inv.payment_stage === 'final';
                          return isLinked && isFinal;
                        });
                        
                        return !hasFinalInvoice;
                      });

                      if (visibleRequests.length === 0) {
                        return <p className="text-xs text-slate-400">No active surveys found to link.</p>;
                      }

                      return visibleRequests.map(req => (
                        <label key={req.id} className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer p-1 hover:bg-slate-50 rounded transition-colors">
                          <input 
                            type="checkbox" 
                            checked={selectedRequests.includes(req.id)} 
                            onChange={(e) => {
                              if (e.target.checked) setSelectedRequests([...selectedRequests, req.id]);
                              else setSelectedRequests(selectedRequests.filter(id => id !== req.id));
                            }} 
                            className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 w-4 h-4 cursor-pointer" 
                          />
                          <span className="flex-1 truncate font-medium">{req.service_type || 'Service Request'} - {req.created_at?.toDate?.()?.toLocaleDateString()}</span>
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded uppercase ${req.status === 'pending' ? 'bg-orange-100 text-orange-700' : 'bg-blue-100 text-blue-700'}`}>
                            {req.status}
                          </span>
                        </label>
                      ));
                    })()}
                  </div>
                </div>

                {/* Customer Details Editing */}
                <div className="space-y-3 bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
                  <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider border-b border-slate-100 pb-2 mb-3">Customer Details</h4>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-600 mb-1">Name</label>
                      <input type="text" value={editName} onChange={e => setEditName(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none" />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-600 mb-1">Phone</label>
                      <input type="text" value={editPhone} onChange={e => setEditPhone(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none" />
                    </div>
                    <div className="md:col-span-2">
                      <label className="block text-xs font-bold text-slate-600 mb-1">Billing Address / Details</label>
                      <input type="text" value={editAddress} onChange={e => setEditAddress(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none" placeholder="Village, Mandal, District etc." />
                    </div>
                  </div>
                </div>

                {/* Items Table */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider">Project Items & Services</label>
                    <button onClick={handleAddItem} className="text-xs font-bold text-blue-600 hover:text-blue-800 flex items-center gap-1.5 px-3 py-1.5 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors">
                      <PlusCircle size={14} /> Add Item
                    </button>
                  </div>
                  
                  <div className="overflow-x-auto border border-slate-200 rounded-xl bg-white shadow-sm">
                    <table className="w-full text-left text-sm whitespace-nowrap min-w-[700px]">
                      <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 text-[10px] uppercase tracking-wider font-bold">
                        <tr>
                          <th className="px-4 py-3 w-10 text-center">#</th>
                          <th className="px-4 py-3">Description</th>
                          <th className="px-4 py-3 w-28">HSN/SAC</th>
                          <th className="px-4 py-3 w-24">Qty</th>
                          <th className="px-4 py-3 w-32">Rate (₹)</th>
                          <th className="px-4 py-3 w-28">Per</th>
                          <th className="px-4 py-3 w-32 text-right">Amount</th>
                          <th className="px-4 py-3 w-10"></th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {items.map((item, index) => {
                          const amount = (Number(item.qty) || 0) * (Number(item.rate) || 0);
                          return (
                            <tr key={item.id} className="hover:bg-slate-50/50 transition-colors group">
                              <td className="px-4 py-3 text-center text-slate-400 font-medium text-xs">{index + 1}</td>
                              <td className="px-4 py-3">
                                <input type="text" value={item.description} onChange={e => handleItemChange(item.id, 'description', e.target.value)} className="w-full bg-transparent border-none focus:ring-0 p-0 text-slate-900 font-semibold text-sm placeholder-slate-300" placeholder="E.g. Digital Land Survey" />
                              </td>
                              <td className="px-4 py-3">
                                <input type="text" value={item.hsn} onChange={e => handleItemChange(item.id, 'hsn', e.target.value)} className="w-full bg-transparent border-none focus:ring-0 p-0 text-slate-600 font-medium text-sm placeholder-slate-300" placeholder="9983" />
                              </td>
                              <td className="px-4 py-3">
                                <input type="number" step="any" value={item.qty} onChange={e => handleItemChange(item.id, 'qty', e.target.value)} className="w-full bg-transparent border-none focus:ring-0 p-0 text-slate-900 font-semibold text-sm" placeholder="1" />
                              </td>
                              <td className="px-4 py-3">
                                <input type="number" value={item.rate || ''} onChange={e => handleItemChange(item.id, 'rate', e.target.value)} className="w-full bg-transparent border-none focus:ring-0 p-0 text-slate-900 font-semibold text-sm" placeholder="0.00" />
                              </td>
                              <td className="px-4 py-3">
                                <select value={item.per || ''} onChange={e => handleItemChange(item.id, 'per', e.target.value)} className="w-full bg-transparent border-none focus:ring-0 p-0 text-slate-900 font-semibold text-sm">
                                  <option value="" disabled hidden>Select...</option>
                                  <option value="LS">LS</option>
                                  <option value="Acres">Acres</option>
                                  <option value="Guntas">Guntas</option>
                                  <option value="Sq. Yards">Sq. Yards</option>
                                  <option value="Sq. Feet">Sq. Feet</option>
                                  <option value="Hectares">Hectares</option>
                                  <option value="Sq. Meters">Sq. Meters</option>
                                  <option value="Day">Day</option>
                                  <option value="Plot">Plot</option>
                                  <option value="Cent">Cent</option>
                                  <option value="Interaction">Interaction</option>
                                  <option value="Site">Site</option>
                                  <option value="Half Day">Half Day</option>
                                </select>
                              </td>
                              <td className="px-4 py-3 text-right font-bold text-slate-800">
                                {formatINR(amount)}
                              </td>
                              <td className="px-4 py-3 text-center">
                                <button onClick={() => handleRemoveItem(item.id)} disabled={items.length === 1} className="text-red-500 hover:text-red-700 disabled:opacity-30 transition-colors flex items-center justify-center w-full" title="Remove Item">
                                  <Trash2Icon />
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                        <tr>
                          <td colSpan="8" className="px-4 py-3 text-center border-t border-slate-100 bg-slate-50/30">
                            <button onClick={handleAddItem} className="text-xs font-bold text-blue-600 hover:text-blue-800 flex items-center gap-1.5 justify-center w-full py-1.5 transition-colors">
                              <PlusCircle size={14} /> Add Another Item
                            </button>
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div>
                    <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">GST / CGST / SGST</label>
                    <div className="flex flex-wrap gap-2 mb-3">
                      {[0, 5, 12, 18].map(pct => (
                        <button
                          key={pct}
                          type="button"
                          onClick={() => { setCgstPercent(pct / 2); setSgstPercent(pct / 2); }}
                          className={`flex-1 min-w-[50px] py-2 rounded-xl text-sm font-bold transition-all border ${
                            Number(cgstPercent) + Number(sgstPercent) === pct ? 'bg-amber-100 text-amber-800 border-amber-300 shadow-sm' : 'bg-white text-slate-500 border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          GST {pct}%
                        </button>
                      ))}
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <label className="text-xs font-bold text-slate-500">
                        CGST %
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={cgstPercent}
                          onChange={e => setCgstPercent(Number(e.target.value) || 0)}
                          className="mt-1 w-full py-2 px-3 text-sm font-bold border border-slate-200 rounded-xl outline-none"
                        />
                      </label>
                      <label className="text-xs font-bold text-slate-500">
                        SGST %
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={sgstPercent}
                          onChange={e => setSgstPercent(Number(e.target.value) || 0)}
                          className="mt-1 w-full py-2 px-3 text-sm font-bold border border-slate-200 rounded-xl outline-none"
                        />
                      </label>
                    </div>
                  </div>
                </div>
              </div>

              {/* Right Column: Sticky Live Calculation Summary */}
              <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-md xl:sticky xl:top-24">
                <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-4 border-b border-slate-100 pb-3 flex items-center gap-2">
                  <CheckCircle size={14} className="text-blue-500" /> Payment Summary
                </h4>
                
                <div className="space-y-3">
                  <div className="flex justify-between text-sm">
                    <span className="text-slate-500 font-medium">Subtotal ({items.length} items):</span>
                    <span className="font-bold text-slate-700">{formatINR(numProjectCost)}</span>
                  </div>
                  
                  {(Number(cgstPercent) > 0 || Number(sgstPercent) > 0) && (
                    <>
                      <div className="flex justify-between text-xs text-slate-400">
                        <span>CGST ({cgstPercent}%):</span>
                        <span>{formatINR(cgstAmount)}</span>
                      </div>
                      <div className="flex justify-between text-xs text-slate-400">
                        <span>SGST ({sgstPercent}%):</span>
                        <span>{formatINR(sgstAmount)}</span>
                      </div>
                    </>
                  )}
                  <div className="flex justify-between text-sm">
                    <span className="text-slate-500 font-medium">Total GST ({Number(cgstPercent) + Number(sgstPercent)}%):</span>
                    <span className="font-bold text-slate-700">{formatINR(gstAmount)}</span>
                  </div>
                  
                  <div className="pt-3 border-t border-slate-100 flex justify-between items-center">
                    <span className="text-sm font-bold text-slate-800">Final Total:</span>
                    <span className="text-xl font-black text-slate-900">{formatINR(finalTotal)}</span>
                  </div>

                  <div className="pt-4 mt-2">
                    <div className="bg-gradient-to-br from-amber-50 to-amber-100 rounded-xl p-4 border border-amber-200 flex justify-between items-center shadow-inner">
                      <div>
                        <span className="block text-[10px] font-bold text-amber-800 uppercase tracking-wider">Amount to Request:</span>
                        <span className="block text-[10px] text-amber-600/80 font-medium mt-0.5">{requestType === 'token' ? 'Token Advance' : requestType === 'partial' ? 'Partial Advance' : requestType === 'quotation' ? 'Quotation Amount' : 'Final Payable Amount'}</span>
                      </div>
                      <span className="text-2xl font-black text-amber-600">
                        {(requestType === 'token' || requestType === 'partial') ? formatINR(payableToken) : formatINR(finalTotal)}
                      </span>
                    </div>
                  </div>

                  {canEditInvoice && (
                    <button onClick={handleCreate} disabled={saving} className="w-full mt-4 py-3.5 bg-blue-600 hover:bg-blue-700 active:scale-95 text-white text-sm font-bold rounded-xl transition-all disabled:opacity-60 flex justify-center items-center gap-2 shadow-sm shadow-blue-500/30">
                      {saving ? "Processing..." : (activeIsConverting ? "Convert to Payment" : (activeEditInvoice ? "Save Changes" : (requestType === 'quotation' ? 'Send Quotation' : 'Send Payment Request')))}
                    </button>
                  )}
                </div>
              </div>
              
            </div>
          </div>
        )}
      </div>

      {/* 3. PAYMENT HISTORY CARDS */}
      <div className="space-y-4">
        <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wider mb-2 ml-1">Payment Requests History</h3>
        {invoices.length === 0 ? (
          <div className="p-8 text-center bg-white border border-slate-200 rounded-2xl">
            <p className="text-sm font-medium text-slate-400">No payment requests generated yet.</p>
          </div>
        ) : (
          invoices.map((inv) => {
            const isQuotation = inv.status === 'quotation';
            const isPaid = inv.status === 'paid';
            const isPartial = inv.status === 'partial';
            const isPending = (inv.status === 'pending' || inv.status === 'unpaid') && !isQuotation;
            const isAdvance = inv.invoice_type === 'advance' || inv.payment_stage === 'token';
            
            return (
              <div key={inv.invoice_id} className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm hover:shadow-md transition-shadow">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="flex items-center gap-4">
                    <div className={`w-12 h-12 rounded-full flex items-center justify-center shrink-0 ${
                      isQuotation ? 'bg-purple-100 text-purple-600' :
                      isPaid ? 'bg-emerald-100 text-emerald-600' : 'bg-amber-100 text-amber-600'
                    }`}>
                      {isPaid ? <CheckCircle size={24} /> : <Clock size={24} />}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h4 className="font-bold text-slate-900">
                          {(() => {
                            if (isQuotation) return 'Quotation';
                            if (inv.service_id === 'call_experts' || inv.service_type === 'call_experts') return 'Call Experts Payment Request';
                            if (isAdvance) return inv.payment_stage === 'partial' ? 'Partial Payment Request' : 'Token Payment Request';
                            return inv.payment_stage === 'full' ? 'Full Payment Request' : 'Final Payment Request';
                          })()}
                        </h4>
                        <span className={`px-2 py-0.5 text-[10px] font-bold rounded uppercase ${
                          isPaid ? 'bg-emerald-100 text-emerald-700' :
                          isQuotation ? 'bg-purple-100 text-purple-700' : 'bg-amber-100 text-amber-700'
                        }`}>
                          {inv.status}
                        </span>
                      </div>
                      <p className="text-xs font-medium text-slate-500 mt-0.5">
                        {inv.created_at?.toDate?.()?.toLocaleDateString()} · #{inv.invoice_id?.slice(0, 8).toUpperCase()}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 sm:gap-4 bg-slate-50 p-3 rounded-xl border border-slate-100">
                    <div>
                      <p className="text-[10px] font-bold text-slate-400 uppercase">Total</p>
                      <p className="font-bold text-slate-800">{formatINR(inv.total_amount)}</p>
                    </div>
                    <div className="w-px h-8 bg-slate-200 hidden sm:block"></div>
                    <div>
                      <p className="text-[10px] font-bold text-slate-400 uppercase">Paid</p>
                      <p className="font-bold text-emerald-600">{formatINR(inv.advance_paid || inv.paid_amount)}</p>
                    </div>
                    <div className="w-px h-8 bg-slate-200 hidden sm:block"></div>
                    <div>
                      <p className="text-[10px] font-bold text-slate-400 uppercase">Due</p>
                      <p className={`font-bold ${inv.balance_due > 0 ? 'text-orange-600' : 'text-slate-400'}`}>{formatINR(inv.balance_due)}</p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 justify-end">
                    <button onClick={() => navigate(`/invoice/${inv.id}`)}
                       className="px-3 py-2 text-slate-600 hover:bg-slate-100 text-xs font-bold rounded-xl transition-all shadow-sm border border-slate-200"
                    >
                      View Invoice
                    </button>
                    {isQuotation && canEditInvoice && (
                      <>
                        <button
                          onClick={() => { setLocalEditInvoice(inv); setLocalIsConverting(false); }}
                          className="px-3 py-2 text-purple-600 hover:bg-purple-50 text-xs font-bold rounded-xl transition-all shadow-sm border border-purple-100"
                        >
                          Edit Quotation
                        </button>
                        <button
                          onClick={() => { setLocalEditInvoice(inv); setLocalIsConverting(true); }}
                          className="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold rounded-xl transition-all whitespace-nowrap shadow-sm"
                        >
                          Convert
                        </button>
                      </>
                    )}
                    {(isPending || isPartial) && (
                      <>
                        <button
                          onClick={() => handleShareLink(inv.id)}
                          className="px-3 py-2 text-blue-600 hover:bg-blue-50 text-xs font-bold rounded-xl transition-all shadow-sm border border-blue-100"
                        >
                          Share Link
                        </button>
                        {canEditInvoice && (
                          <button
                            onClick={() => { setClearTarget(inv); setClearNote(''); setClearAmountType('token'); }}
                            className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl transition-all whitespace-nowrap shadow-sm"
                          >
                            Clear Bill (Offline)
                          </button>
                        )}
                      </>
                    )}
                    {canEditInvoice && (
                      <button
                        onClick={() => handleDeleteInvoice(inv.id)}
                        className="px-3 py-2 text-red-500 hover:bg-red-50 text-xs font-bold rounded-xl transition-all shadow-sm border border-red-100"
                      >
                        Delete
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Clear Bill Modal */}
      {clearTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm" onClick={() => setClearTarget(null)}>
          <div className="bg-white rounded-3xl shadow-xl w-full max-w-sm p-6" onClick={e => e.stopPropagation()}>
            <div className="flex items-center gap-3 mb-5">
              <div className="w-12 h-12 rounded-2xl bg-emerald-100 text-emerald-600 flex items-center justify-center text-xl">💵</div>
              <div>
                <h3 className="font-bold text-slate-900">Clear Bill Offline</h3>
                <p className="text-xs text-slate-500">Record cash/UPI payment</p>
              </div>
            </div>
            
            <div className="bg-slate-50 rounded-xl border border-slate-100 p-4 mb-5 space-y-2 text-sm">
              <div className="flex justify-between"><span className="text-slate-500 font-medium">Total Billed</span><span className="font-bold">{formatINR(clearTarget.total_amount)}</span></div>
              <div className="flex justify-between"><span className="text-slate-500 font-medium">Already Paid</span><span className="font-bold text-emerald-600">{formatINR(clearTarget.advance_paid || 0)}</span></div>
              
              {(() => {
                const isAdvance = clearTarget.invoice_type === 'advance' || clearTarget.payment_stage === 'token';
                const isTokenPending = isAdvance && (clearTarget.advance_paid || 0) === 0;
                
                if (isTokenPending) {
                  return (
                    <div className="pt-2 mt-2 border-t border-slate-200">
                      <p className="text-xs font-bold text-slate-500 uppercase mb-2">Clear Amount Options</p>
                      <div className="flex gap-2">
                        <label className={`flex-1 p-2 rounded-lg border cursor-pointer text-center transition-colors ${clearAmountType === 'token' ? 'bg-amber-50 border-amber-300 text-amber-700' : 'bg-white border-slate-200 text-slate-600'}`}>
                          <input type="radio" name="clearAmt" checked={clearAmountType === 'token'} onChange={() => setClearAmountType('token')} className="hidden" />
                          <div className="text-[10px] font-bold uppercase mb-0.5">Token Only</div>
                          <div className="font-black">{formatINR(clearTarget.token_amount || clearTarget.balance_due || clearTarget.total_amount)}</div>
                        </label>
                        <label className={`flex-1 p-2 rounded-lg border cursor-pointer text-center transition-colors ${clearAmountType === 'full' ? 'bg-emerald-50 border-emerald-300 text-emerald-700' : 'bg-white border-slate-200 text-slate-600'}`}>
                          <input type="radio" name="clearAmt" checked={clearAmountType === 'full'} onChange={() => setClearAmountType('full')} className="hidden" />
                          <div className="text-[10px] font-bold uppercase mb-0.5">Full Balance</div>
                          <div className="font-black">{formatINR(clearTarget.balance_due || clearTarget.total_amount)}</div>
                        </label>
                      </div>
                    </div>
                  );
                } else {
                  return (
                    <div className="flex justify-between pt-2 mt-2 border-t border-slate-200"><span className="text-slate-800 font-bold">Amount to Clear</span><span className="font-black text-amber-600">{formatINR(clearTarget.balance_due || clearTarget.total_amount)}</span></div>
                  );
                }
              })()}
            </div>

            {canEditInvoice && clientVaultBalance > 0 && (
              <div className="mb-5 bg-amber-50 rounded-xl border border-amber-200 p-4 flex items-start gap-3 cursor-pointer" onClick={() => setUseVault(!useVault)}>
                <div className="mt-0.5 text-amber-600">
                  {useVault ? <CheckSquare size={18} /> : <Square size={18} />}
                </div>
                <div>
                  <p className="font-bold text-amber-900 text-sm">Use Vault Balance</p>
                  <p className="text-xs text-amber-700 mt-0.5">Available: {formatINR(clientVaultBalance)}</p>
                </div>
              </div>
            )}
            
            {canEditInvoice && (
              <div className="mb-6">
                <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Payment Note (optional)</label>
                <input type="text" value={clearNote} onChange={e => setClearNote(e.target.value)} placeholder="e.g. Paid via Cash / UPI"
                  className="w-full border border-slate-200 rounded-xl px-4 py-3 text-sm focus:ring-2 focus:ring-emerald-500 outline-none transition-all bg-slate-50 focus:bg-white" />
              </div>
            )}
            
            <div className="flex gap-3">
              <button onClick={() => setClearTarget(null)} className="flex-1 py-3 text-slate-500 font-bold rounded-xl text-sm hover:bg-slate-100 transition-colors">Cancel</button>
              {canEditInvoice && (
                <button onClick={handleClearBill} disabled={!!clearingId} className="flex-1 py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-sm disabled:opacity-60 transition-colors shadow-sm shadow-emerald-500/30">
                  {clearingId ? 'Clearing...' : 'Confirm Clear'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Trash2Icon() {
  return (
    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
    </svg>
  )
}
