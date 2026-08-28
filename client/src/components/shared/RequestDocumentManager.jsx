import React, { useState, useEffect, useRef } from 'react';
import { collection, query, where, onSnapshot, addDoc, serverTimestamp, deleteDoc, doc, updateDoc, getDocs, limit } from 'firebase/firestore';
import { ref, uploadBytesResumable, getDownloadURL, deleteObject } from 'firebase/storage';
import { db, storage } from '../../services/firebase';
import { ChevronDown, ChevronRight, UploadCloud, FileText, CheckCircle, Clock, Trash2, Eye, Lock } from 'lucide-react';
import { DOCUMENT_CATEGORIES } from './DocumentManager';

// Badge colors
const BADGE_COLORS = {
  blue:    'bg-blue-100 text-blue-700 border-blue-200',
  purple:  'bg-purple-100 text-purple-700 border-purple-200',
  slate:   'bg-slate-100 text-slate-700 border-slate-200',
  orange:  'bg-orange-100 text-orange-700 border-orange-200',
  green:   'bg-green-100 text-green-700 border-green-200',
  teal:    'bg-teal-100 text-teal-700 border-teal-200',
  red:     'bg-red-100 text-red-700 border-red-200',
  amber:   'bg-amber-100 text-amber-700 border-amber-200',
  indigo:  'bg-indigo-100 text-indigo-700 border-indigo-200',
  cyan:    'bg-cyan-100 text-cyan-700 border-cyan-200',
  emerald: 'bg-emerald-100 text-emerald-700 border-emerald-200',
};

function formatBytes(bytes) {
  if (!bytes) return '';
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
  return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
}

function friendlyMimeType(raw) {
  if (!raw) return '';
  const map = {
    'application/pdf': 'PDF Document',
    'application/msword': 'Word Document',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'Word Document',
    'text/csv': 'CSV File',
    'image/png': 'PNG Image',
    'image/jpeg': 'JPEG Image',
    'video/mp4': 'MP4 Video',
  };
  if (map[raw]) return map[raw];
  const ext = raw.split('/').pop()?.split('.').pop()?.toUpperCase();
  return ext ? ext + ' File' : raw;
}

export default function RequestDocumentManager({ clientId, readOnly = false, isAdmin = false, currentUserId, isSubAdmin = false, userStatus }) {
  const [requests, setRequests] = useState([]);
  const [files, setFiles] = useState([]);
  const [invoices, setInvoices] = useState([]);
  const [expandedReqs, setExpandedReqs] = useState({});
  const [activeReqTab, setActiveReqTab] = useState({}); // { reqId: 'client_uploads' }
  const [uploading, setUploading] = useState({}); // { [reqId_catId]: progress }
  const fileInputRef = useRef(null);
  const activeUploadContextRef = useRef(null);
  const [activeUploadContext, setActiveUploadContext] = useState(null); // { reqId, catId }
  const [documentRules, setDocumentRules] = useState([]);
  const [clientData, setClientData] = useState(null);

  useEffect(() => {
    if (!clientId) return;
    let reqQuery = query(collection(db, 'service_requests'), where('client_id', '==', clientId));
    if (isSubAdmin && currentUserId) {
      reqQuery = query(collection(db, 'service_requests'), where('client_id', '==', clientId), where('assigned_subadmin_id', '==', currentUserId));
    }
    const reqSub = onSnapshot(reqQuery, (snap) => {
      const rs = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      rs.sort((a,b) => (b.created_at?.toMillis?.() || 0) - (a.created_at?.toMillis?.() || 0));
      setRequests(rs);
      // auto expand the latest one if none expanded
      if (rs.length > 0) {
        setExpandedReqs(prev => Object.keys(prev).length === 0 ? { [rs[0].id]: true } : prev);
      }
    });
    const fileSub = onSnapshot(query(collection(db, 'files'), where('client_id', '==', clientId)), (snap) => {
      setFiles(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    });
    const invSub = isSubAdmin ? () => {} : onSnapshot(query(collection(db, 'invoices'), where('client_id', '==', clientId)), (snap) => {
      setInvoices(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    });
    
    const unsubRules = onSnapshot(collection(db, 'service_document_rules'), (snap) => {
      setDocumentRules(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    });

    const unsubClient = onSnapshot(doc(db, 'users', clientId), (docSnap) => {
      if (docSnap.exists()) {
        setClientData(docSnap.data());
      }
    });
    
    return () => { reqSub(); fileSub(); invSub(); unsubRules(); unsubClient(); };
  }, [clientId, isSubAdmin]);

  const checkFileAccess = (req, reqInvoices) => {
    // 1. Admin Manual Access overrides everything
    if (clientData?.file_access_granted || req.file_access_granted) {
      return true;
    }

    if (!reqInvoices || reqInvoices.length === 0) return false;

    // 2. Check for ANY pending invoices related to THIS survey
    const hasPendingInvoices = reqInvoices.some(inv => 
      inv.status === 'pending' || inv.status === 'partial' || (inv.balance_due !== undefined && inv.balance_due > 0)
    );
    if (hasPendingInvoices) {
      return false;
    }

    // 3. Count fully paid invoices EXCLUDING token payments
    const paidInvoicesCount = reqInvoices.filter(inv => 
      (inv.status === 'paid' || inv.status === 'completed' || inv.balance_due === 0) && inv.payment_stage !== 'token'
    ).length;

    // 4. Check if fully paid via total amounts
    const totalAmount = reqInvoices.reduce((sum, inv) => sum + (Number(inv.total_amount) || 0), 0);
    const totalPaid = reqInvoices.reduce((sum, inv) => sum + (Number(inv.advance_paid) || Number(inv.paid_amount) || 0), 0);
    const isFullyPaid = totalAmount > 0 && totalPaid >= totalAmount;

    // If fully paid, or if they have completed at least 2 POST-TOKEN payments
    if (req.payment_status === 'fully_paid' || isFullyPaid || paidInvoicesCount >= 2) {
      return true;
    }

    return false;
  };

  const handleFileSelect = async (e) => {
    const file = e.target.files[0];
    const context = activeUploadContextRef.current || activeUploadContext;
    if (!file || !context) return;
    e.target.value = null;

    const { reqId, catId } = context;
    const ext = file.name.split('.').pop().toLowerCase();
    const uploadKey = reqId + '_' + catId;
    setUploading(prev => ({ ...prev, [uploadKey]: { progress: 0, file: file.name } }));

    try {
      const safeName = Date.now() + '_' + file.name;
      const storageRef = ref(storage, 'clients/' + clientId + '/' + catId + '_' + safeName);
      
      let uploadData = file;
      try {
        if (file.arrayBuffer) {
          uploadData = await file.arrayBuffer();
        } else {
          uploadData = new Blob([file], { type: file.type || 'application/octet-stream' });
        }
      } catch (e) {
        console.warn('Fallback file conversion failed', e);
      }

      const task = uploadBytesResumable(storageRef, uploadData, { contentType: file.type || 'application/octet-stream' });

      task.on('state_changed',
        (snap) => {
          const progress = Math.round((snap.bytesTransferred / snap.totalBytes) * 100);
          setUploading(prev => ({ ...prev, [uploadKey]: { ...prev[uploadKey], progress } }));
        },
        (error) => {
          console.error(error);
          setUploading(prev => { const n = { ...prev }; delete n[uploadKey]; return n; });
          alert('Upload failed: ' + error.message);
        },
        async () => {
          const url = await getDownloadURL(task.snapshot.ref);
          const reqFiles = files.filter(f => f.request_id === reqId && f.category === catId);
          const versionNumber = reqFiles.length + 1;

          await addDoc(collection(db, 'files'), {
            client_id: clientId,
            request_id: reqId,
            category: catId,
            url,
            file_name: file.name,
            file_type: ext,
            mime_type: file.type || '',
            size: file.size,
            timestamp: serverTimestamp(),
            storage_path: task.snapshot.ref.fullPath,
            uploaded_by: isAdmin ? (isSubAdmin ? 'subadmin' : 'admin') : 'client',
            uploaded_by_uid: currentUserId || clientId,
            version_number: versionNumber,
            visibility: isAdmin ? 'client_visible' : 'client_visible', // default visible
            status: isSubAdmin ? 'pending_approval' : 'approved',
          });

          const catLabel = DOCUMENT_CATEGORIES.find(c => c.id === catId)?.label || 'Document';
          if (isSubAdmin) {
             // Subadmin uploaded, notify master admin
             try {
               const adminSnap = await getDocs(query(collection(db, 'users'), where('role', '==', 'admin'), limit(1)));
               if (!adminSnap.empty) {
                 const masterAdminId = adminSnap.docs[0].id;
                 await addDoc(collection(db, 'notifications'), {
                   userId: masterAdminId,
                   title: 'Document Pending Approval',
                   message: `Subadmin has uploaded a new document (${file.name}) that requires your approval.`,
                   type: 'file_pending_approval',
                   read: false,
                   createdAt: serverTimestamp(),
                 });
               }
             } catch (err) { console.error('Failed to notify admin:', err); }
          } else if (isAdmin) {
             // Admin uploaded directly, notify client
             await addDoc(collection(db, 'notifications'), {
               userId: clientId,
               title: 'New Document Uploaded',
               message: `A new document (${file.name}) has been added to your request.`,
               type: 'file_uploaded',
               read: false,
               createdAt: serverTimestamp(),
             });
          }
          setUploading(prev => { const n = { ...prev }; delete n[uploadKey]; return n; });
        }
      );
    } catch (err) {
      console.error(err);
      setUploading(prev => { const n = { ...prev }; delete n[uploadKey]; return n; });
    }
  };

  const toggleGroup = (id) => setExpandedReqs(prev => ({ ...prev, [id]: !prev[id] }));
  const changeTab = (reqId, tab) => setActiveReqTab(prev => ({ ...prev, [reqId]: tab }));

  const handleDelete = async (fileDoc) => {
    if (!isAdmin && (fileDoc.uploaded_by === 'admin' || fileDoc.uploaded_by === 'subadmin')) {
      alert('You cannot delete files uploaded by the admin.');
      return;
    }
    if (!window.confirm('Are you sure you want to delete this document?')) return;
    try {
      if (fileDoc.storage_path) await deleteObject(ref(storage, fileDoc.storage_path));
      await deleteDoc(doc(db, 'files', fileDoc.id));
    } catch (err) {
      console.error('Delete error:', err);
    }
  };

  return (
    <div className="space-y-6">
      <input type="file" ref={fileInputRef} onChange={handleFileSelect} className="hidden" accept={activeUploadContext ? DOCUMENT_CATEGORIES.find(c => c.id === activeUploadContext.catId)?.accepts : '*'} />

      {requests.length === 0 ? (
        <div className="p-8 text-center text-muted-foreground italic text-sm border border-border rounded-xl bg-surface">
          No service requests found.
        </div>
      ) : (
        requests.map(req => {
          const isExpanded = expandedReqs[req.id];
          const reqFiles = files.filter(f => f.request_id === req.id || f.request_id === req.request_id || (!f.request_id && f.timestamp?.toMillis?.() > (req.created_at?.toMillis?.() || 0) - 86400000 && f.timestamp?.toMillis?.() < (req.created_at?.toMillis?.() || 0) + 86400000));
          // fallback grouping for old files without request_id

          const clientUploads = reqFiles.filter(f => f.uploaded_by === 'client' || f.uploadedBy === 'client');
          const adminUploads = reqFiles.filter(f => f.uploaded_by === 'admin' || f.uploaded_by === 'subadmin' || f.uploadedBy === 'admin');
          const activeTab = activeReqTab[req.id] || (adminUploads.length > 0 && clientUploads.length === 0 ? 'admin_uploads' : 'client_uploads');

          return (
            <div key={req.id} className="bg-surface rounded-2xl border border-border shadow-subtle overflow-hidden">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between p-4 bg-muted/30 cursor-pointer" onClick={() => toggleGroup(req.id)}>
                <div className="flex items-center gap-3">
                  <button className="text-muted-foreground hover:text-foreground">
                    {isExpanded ? <ChevronDown size={20} /> : <ChevronRight size={20} />}
                  </button>
                  <div>
                    <h4 className="text-sm font-bold text-foreground">Request: {req.service_type || 'Unknown Service'}</h4>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {req.created_at?.toDate ? req.created_at.toDate().toLocaleDateString('en-IN') : ''} • Status: <span className="uppercase text-primary font-bold">{req.status}</span>
                    </p>
                  </div>
                </div>
              </div>

              {isExpanded && (
                <div className="border-t border-border">
                  <div className="flex overflow-x-auto border-b border-border bg-surface hide-scrollbar">
                    {['client_uploads', 'admin_uploads'].map(tabId => (
                      <button
                        key={tabId}
                        onClick={() => changeTab(req.id, tabId)}
                        className={`px-4 py-3 text-sm font-bold whitespace-nowrap transition-colors border-b-2 ${activeTab === tabId ? 'border-primary text-primary' : 'border-transparent text-muted-foreground hover:text-foreground'}`}
                      >
                        {tabId === 'client_uploads' ? 'Client Uploads' : 'Survey Team Uploads'}
                        <span className="ml-2 px-2 py-0.5 rounded-full text-[10px] bg-muted text-muted-foreground">
                          {tabId === 'client_uploads' ? clientUploads.length : adminUploads.length}
                        </span>
                      </button>
                    ))}
                  </div>

                  <div className="p-4 bg-muted/10">
                    <div className="space-y-4">
                      {(() => {
                        let activeCategories = [];
                        const svcRules = documentRules.find(r => r.id === req.service_type)?.rules;
                        const globalRules = documentRules.find(r => r.id === 'global')?.rules;
                        
                        if (globalRules && globalRules.length > 0) {
                          activeCategories = [...globalRules];
                        } else {
                          activeCategories = [...DOCUMENT_CATEGORIES];
                        }
                        
                        if (svcRules && svcRules.length > 0) {
                          svcRules.forEach(rule => {
                            if (!activeCategories.find(c => c.id === rule.id)) {
                              activeCategories.push(rule);
                            }
                          });
                        }
                        
                        const allReqFiles = activeTab === 'client_uploads' ? clientUploads : adminUploads;
                        const uploadedCatIds = [...new Set(allReqFiles.map(f => f.category))];
                        
                        uploadedCatIds.forEach(catId => {
                           if (!activeCategories.find(c => c.id === catId)) {
                              const oldCat = DOCUMENT_CATEGORIES.find(c => c.id === catId);
                              activeCategories.push(oldCat || { id: catId, label: catId, accepts: '*' });
                           }
                        });
                        
                        return activeCategories;
                      })().map(category => {
                        let catFiles = (activeTab === 'client_uploads' ? clientUploads : adminUploads).filter(f => f.category === category.id).sort((a,b) => (b.version_number || 0) - (a.version_number || 0));
                        
                        // Hide pending and rejected files from client
                        if (!isAdmin && !isSubAdmin) {
                          catFiles = catFiles.filter(f => f.status !== 'pending_approval' && f.status !== 'rejected');
                        }

                        const uploadKey = req.id + '_' + category.id;
                        const isUp = uploading[uploadKey];
                        const badgeClass = category.color ? BADGE_COLORS[category.color] : BADGE_COLORS.slate;

                        const canUpload = !readOnly && ((isAdmin && activeTab === 'admin_uploads') || (!isAdmin && !isSubAdmin && activeTab === 'client_uploads'));
                        
                        if (catFiles.length === 0 && !canUpload) return null;

                        return (
                          <div key={category.id} className="bg-surface p-4 rounded-xl border border-border shadow-sm">
                            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 mb-3">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className={`px-2 py-0.5 text-[10px] font-bold rounded border uppercase tracking-wide ${badgeClass}`}>
                                  {category.badge}
                                </span>
                                <h4 className="text-xs font-semibold text-foreground leading-tight">{category.label}</h4>
                              </div>
                              {canUpload && (
                                <button
                                  onClick={() => {
                                    const ctx = { reqId: req.id, catId: category.id };
                                    activeUploadContextRef.current = ctx;
                                    setActiveUploadContext(ctx);
                                    setTimeout(() => fileInputRef.current?.click(), 0);
                                  }}
                                  disabled={!!isUp}
                                  className="shrink-0 px-3 py-1.5 bg-primary/10 text-primary hover:bg-primary/20 border border-primary/20 font-bold text-xs rounded-lg transition-colors flex items-center gap-1.5"
                                >
                                  <UploadCloud size={14} /> Upload
                                </button>
                              )}
                            </div>

                            {catFiles.length > 0 ? (
                              <div className="space-y-2 mt-3">
                                {catFiles.map((file, idx) => {
                                  const vNum = file.version_number || (catFiles.length - idx);
                                  const reqInvoices = invoices.filter(inv => inv.request_id === req.id || (inv.request_ids && inv.request_ids.includes(req.id)));
                                  const reqFullyPaid = checkFileAccess(req, reqInvoices);
                                  const isUnlocked = isAdmin || file.uploaded_by === 'client' || file.uploadedBy === 'client' || reqFullyPaid;
                                  const isPendingApproval = file.status === 'pending_approval';
                                  
                                  return (
                                    <div key={file.id} className="flex items-center justify-between gap-3 p-3 bg-muted/20 border border-border rounded-xl">
                                      <div className="flex items-center gap-3 min-w-0 flex-1">
                                        <span className="shrink-0 text-[10px] font-bold px-2 py-0.5 rounded bg-muted text-muted-foreground border border-border">V{vNum}</span>
                                        <div className="min-w-0 flex items-center gap-2">
                                          {isUnlocked ? (
                                            <a href={file.url} target="_blank" rel="noopener noreferrer" className="text-sm font-semibold text-primary hover:underline truncate block">{file.file_name}</a>
                                          ) : (
                                            <span className="text-sm font-semibold text-muted-foreground truncate block cursor-not-allowed flex items-center gap-2">
                                              <Lock size={12} /> {file.file_name}
                                            </span>
                                          )}
                                          {isPendingApproval && (isAdmin || isSubAdmin) && (
                                            <span className="px-1.5 py-0.5 text-[9px] font-bold bg-amber-100 text-amber-700 rounded border border-amber-200 shrink-0">PENDING APPROVAL</span>
                                          )}
                                          {file.status === 'rejected' && (isAdmin || isSubAdmin) && (
                                            <span className="px-1.5 py-0.5 text-[9px] font-bold bg-red-100 text-red-700 rounded border border-red-200 shrink-0">REJECTED</span>
                                          )}
                                        </div>
                                      </div>
                                      <div className="flex flex-col sm:flex-row gap-1 text-[10px] text-muted-foreground font-medium mt-0.5 whitespace-nowrap min-w-0">
                                        <span className="truncate">{friendlyMimeType(file.file_type || file.mime_type)}</span>
                                        <span className="hidden sm:inline">•</span>
                                        <span>{formatBytes(file.size)}</span>
                                        <span className="hidden sm:inline">•</span>
                                        <span>{file.timestamp?.toDate ? file.timestamp.toDate().toLocaleDateString('en-IN') : ''}</span>
                                      </div>
                                      <div className="flex items-center gap-2 ml-2">
                                        {isPendingApproval && isAdmin && !isSubAdmin && (
                                          <>
                                            <button 
                                              onClick={async () => {
                                                await updateDoc(doc(db, 'files', file.id), { status: 'approved' });
                                                await addDoc(collection(db, 'notifications'), {
                                                  userId: clientId,
                                                  title: 'New Document Added',
                                                  message: `A new document (${file.file_name}) has been approved and added to your request.`,
                                                  type: 'file_uploaded',
                                                  read: false,
                                                  createdAt: serverTimestamp(),
                                                });
                                              }}
                                              className="px-2.5 py-1 text-[10px] font-bold text-white bg-amber-500 hover:bg-amber-600 rounded-lg shadow-sm whitespace-nowrap transition-colors"
                                            >
                                              Approve
                                            </button>
                                            <button 
                                              onClick={async () => {
                                                await updateDoc(doc(db, 'files', file.id), { status: 'rejected' });
                                                // Optional: Notify subadmin here if required
                                              }}
                                              className="px-2.5 py-1 text-[10px] font-bold text-red-600 bg-red-50 border border-red-200 hover:bg-red-100 rounded-lg shadow-sm whitespace-nowrap transition-colors"
                                            >
                                              Reject
                                            </button>
                                          </>
                                        )}
                                        {isUnlocked ? (
                                          <a href={file.url} target="_blank" rel="noopener noreferrer" className="p-1.5 text-muted-foreground hover:text-primary transition-colors bg-surface border border-border rounded-lg shadow-sm"><Eye size={14}/></a>
                                        ) : (
                                          <button disabled title="Available after full payment" className="p-1.5 text-muted-foreground/30 bg-surface border border-border/50 rounded-lg shadow-sm cursor-not-allowed"><Lock size={14}/></button>
                                        )}
                                        {((isAdmin) || (!isAdmin && !isSubAdmin && (file.uploaded_by === 'client' || file.uploadedBy === 'client'))) && (
                                          <button onClick={() => handleDelete(file)} className="p-1.5 text-muted-foreground hover:text-red-500 hover:bg-red-50 transition-colors bg-surface border border-border rounded-lg shadow-sm"><Trash2 size={14}/></button>
                                        )}
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            ) : (
                              <p className="text-xs text-muted-foreground italic mt-2">No documents</p>
                            )}
                            
                            {isUp && (
                              <div className="mt-3 flex items-center gap-3 px-3 py-2 bg-primary/5 rounded-lg border border-primary/10">
                                <div className="flex-1 h-1.5 bg-muted rounded-full overflow-hidden">
                                  <div className="h-full bg-primary transition-all" style={{ width: `${isUp.progress}%` }}></div>
                                </div>
                                <span className="text-[10px] font-bold text-primary">{isUp.progress}%</span>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}
            </div>
          );
        })
      )}
    </div>
  );
}
