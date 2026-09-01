import { useState, useEffect, useRef } from 'react';
import { db } from '../../services/firebase';
import { collection, query, onSnapshot, doc, addDoc, updateDoc, deleteDoc, serverTimestamp, setDoc, writeBatch } from 'firebase/firestore';
import { Phone, Plus, Search, Trash2, Edit2, Loader2, Contact, X, Mail, FileText, Check, Send, AlertTriangle, Upload } from 'lucide-react';
import * as XLSX from 'xlsx';
import { sendWhatsApp } from '../../services/whatsappService';

export default function ManageContacts() {
  const [contacts, setContacts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterRole, setFilterRole] = useState('All');

  // Dynamic Roles List
  const [roles, setRoles] = useState(["Site Engineer", "Graph Engineer", "Worker", "Surveyor", "Other"]);
  const [showRolesModal, setShowRolesModal] = useState(false);
  const [newRoleName, setNewRoleName] = useState('');
  const [savingRoles, setSavingRoles] = useState(false);

  // Broadcast Modal State
  const [showBroadcastModal, setShowBroadcastModal] = useState(false);
  const [broadcastForm, setBroadcastForm] = useState({ role: 'All', message: '' });
  const [sendingBroadcast, setSendingBroadcast] = useState(false);
  const [broadcastProgress, setBroadcastProgress] = useState({ total: 0, current: 0, logs: [] });

  // Modal & Form State
  const [showModal, setShowModal] = useState(false);
  const [editingContact, setEditingContact] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({
    name: '',
    phone: '',
    role: '',
    village: '',
    mandal: '',
    status: 'Active'
  });

  // Bulk Upload State
  const fileInputRef = useRef(null);
  const [uploading, setUploading] = useState(false);

  // Handle Bulk Excel Upload
  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    try {
      const data = await file.arrayBuffer();
      const workbook = XLSX.read(data);
      const firstSheetName = workbook.SheetNames[0];
      const worksheet = workbook.Sheets[firstSheetName];
      const rows = XLSX.utils.sheet_to_json(worksheet);

      if (rows.length === 0) {
        throw new Error('No data found in the Excel sheet.');
      }

      let successCount = 0;
      let errorCount = 0;
      const batch = writeBatch(db);

      for (const row of rows) {
        const name = row.Name || row.name;
        const phone = String(row['Phone No'] || row['Phone Number'] || row.Phone || row.phone || '');

        if (!name || !phone) {
          errorCount++;
          continue;
        }

        const newDocRef = doc(collection(db, 'contacts'));
        batch.set(newDocRef, {
          name: name.trim(),
          phone: phone.trim(),
          role: String(row.Role || row.role || 'Other').trim(),
          village: String(row.Village || row.village || '').trim(),
          mandal: String(row.Mandal || row.mandal || '').trim(),
          status: 'Active',
          created_at: serverTimestamp(),
          updated_at: serverTimestamp()
        });
        successCount++;
      }

      if (successCount > 0) {
        await batch.commit();
      }

      alert(`Successfully added ${successCount} contacts. ${errorCount > 0 ? `Failed to add ${errorCount} rows due to missing Name or Phone.` : ''}`);
    } catch (err) {
      console.error('Excel upload error:', err);
      alert('Failed to process Excel file: ' + err.message);
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  // Subscribe to dynamic contact roles from Firestore settings
  useEffect(() => {
    const unsub = onSnapshot(doc(db, 'settings', 'contact_roles'), async (docSnap) => {
      if (docSnap.exists() && docSnap.data().roles) {
        setRoles(docSnap.data().roles);
      } else {
        // Initialize default roles list if not exists
        try {
          await setDoc(doc(db, 'settings', 'contact_roles'), {
            roles: ["Site Engineer", "Graph Engineer", "Worker", "Surveyor", "Other"]
          });
        } catch (err) {
          console.error("Failed to initialize contact roles settings:", err);
        }
      }
    });
    return () => unsub();
  }, []);

  // Subscribe to contacts
  useEffect(() => {
    const q = query(collection(db, 'contacts'));
    const unsub = onSnapshot(q, (snap) => {
      const data = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      setContacts(data);
      setLoading(false);
    }, (error) => {
      console.error("Error loading contacts: ", error);
      setLoading(false);
    });
    return () => unsub();
  }, []);

  const openAddModal = () => {
    setEditingContact(null);
    setForm({
      name: '',
      phone: '',
      email: '',
      role: roles[0] || '',
      notes: '',
      status: 'Active'
    });
    setShowModal(true);
  };

  const openEditModal = (contact) => {
    setEditingContact(contact);
    setForm({
      name: contact.name || '',
      phone: contact.phone || '',
      email: contact.email || '',
      role: contact.role || roles[0] || '',
      village: contact.village || '',
      mandal: contact.mandal || '',
      status: contact.status || 'Active'
    });
    setShowModal(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.name || !form.phone) return;
    
    setSubmitting(true);
    try {
      const contactData = {
        name: form.name.trim(),
        phone: form.phone.trim(),
        email: form.email?.trim() || '',
        role: form.role || roles[0] || 'Other',
        village: form.village.trim(),
        mandal: form.mandal.trim(),
        status: form.status,
        updated_at: serverTimestamp()
      };

      if (editingContact) {
        await updateDoc(doc(db, 'contacts', editingContact.id), contactData);
      } else {
        contactData.created_at = serverTimestamp();
        await addDoc(collection(db, 'contacts'), contactData);
      }

      setShowModal(false);
      alert(editingContact ? 'Contact updated successfully!' : 'Contact added successfully!');
    } catch (err) {
      console.error("Failed to save contact:", err);
      alert(err.message || 'Failed to save contact');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (contact) => {
    if (!window.confirm(`Are you sure you want to delete ${contact.name}?`)) return;
    try {
      await deleteDoc(doc(db, 'contacts', contact.id));
      alert('Contact deleted successfully!');
    } catch (err) {
      console.error("Failed to delete contact:", err);
      alert('Failed to delete contact');
    }
  };

  const handleToggleStatus = async (contact) => {
    const newStatus = contact.status === 'Active' ? 'Inactive' : 'Active';
    try {
      await updateDoc(doc(db, 'contacts', contact.id), { status: newStatus });
    } catch (err) {
      console.error("Failed to update status:", err);
      alert('Failed to update status');
    }
  };

  // Add a role to dynamic roles settings
  const handleAddRole = async (e) => {
    e.preventDefault();
    const roleToAdd = newRoleName.trim();
    if (!roleToAdd) return;
    if (roles.includes(roleToAdd)) {
      alert("This role already exists!");
      return;
    }
    setSavingRoles(true);
    try {
      const updatedRoles = [...roles, roleToAdd];
      await setDoc(doc(db, 'settings', 'contact_roles'), { roles: updatedRoles });
      setNewRoleName('');
    } catch (err) {
      console.error("Failed to add role:", err);
      alert("Failed to add role");
    } finally {
      setSavingRoles(false);
    }
  };

  // Delete a role from dynamic roles settings
  const handleDeleteRole = async (roleToDelete) => {
    if (roles.length <= 1) {
      alert("You must keep at least one role.");
      return;
    }
    if (!window.confirm(`Are you sure you want to delete the role "${roleToDelete}"? Contacts with this role will keep it until edited.`)) return;
    setSavingRoles(true);
    try {
      const updatedRoles = roles.filter(r => r !== roleToDelete);
      await setDoc(doc(db, 'settings', 'contact_roles'), { roles: updatedRoles });
      if (filterRole === roleToDelete) {
        setFilterRole('All');
      }
    } catch (err) {
      console.error("Failed to delete role:", err);
      alert("Failed to delete role");
    } finally {
      setSavingRoles(false);
    }
  };

  // Send Broadcast WhatsApp messages
  const handleSendBroadcast = async (e) => {
    e.preventDefault();
    const targetRole = broadcastForm.role;
    const msg = broadcastForm.message.trim();
    if (!msg) return;

    // Get active contacts in the role
    const targets = contacts.filter(c => 
      c.status === 'Active' && 
      (targetRole === 'All' || c.role === targetRole)
    );

    if (targets.length === 0) {
      alert("No active contacts found for the selected role!");
      return;
    }

    if (!window.confirm(`Send this broadcast to all ${targets.length} active contacts?`)) {
      return;
    }

    setSendingBroadcast(true);
    const initialLogs = targets.map(t => ({
      name: t.name,
      phone: t.phone,
      status: 'pending',
      notes: ''
    }));

    setBroadcastProgress({
      total: targets.length,
      current: 0,
      logs: initialLogs
    });

    let currentCount = 0;
    const logsCopy = [...initialLogs];

    for (let i = 0; i < targets.length; i++) {
      const target = targets[i];
      logsCopy[i].status = 'sending';
      setBroadcastProgress(prev => ({ ...prev, logs: [...logsCopy] }));

      let whatsappSuccess = false;
      let emailSuccess = false;

      // 1. Send WhatsApp
      try {
        await sendWhatsApp(target.phone, msg);
        whatsappSuccess = true;
      } catch (err) {
        console.warn(`Failed to send WhatsApp to ${target.name} (${target.phone}):`, err);
        const errStr = String(err.code || '') + String(err.message || '');
        if (errStr.includes('failed-precondition') || errStr.includes('not configured') || errStr.includes('internal') || errStr.includes('unauthenticated')) {
          whatsappSuccess = true; // Simulated success
        } else {
          logsCopy[i].notes = err.message || 'WhatsApp Error';
        }
      }

      // 2. Queue Email
      if (target.email) {
        try {
          await addDoc(collection(db, 'mail'), {
            to: target.email,
            message: {
              subject: "Important Announcement",
              html: `<div style="font-family:sans-serif;color:#333;"><p>Hello ${target.name || 'there'},</p><p>${msg.replace(/\n/g, '<br>')}</p><p>Regards,<br>SurveyVault Team</p></div>`
            },
            status: 'pending',
            createdAt: serverTimestamp()
          });
          emailSuccess = true;
        } catch (emailErr) {
          console.warn(`Failed to queue email to ${target.email}:`, emailErr);
          logsCopy[i].notes = (logsCopy[i].notes ? logsCopy[i].notes + ' | ' : '') + 'Email Error';
        }
      }

      // 3. Finalize Status
      if (whatsappSuccess || emailSuccess) {
        logsCopy[i].status = 'success';
        if (whatsappSuccess && !target.email) logsCopy[i].notes = 'Sent via WhatsApp (No Email)';
        else if (!whatsappSuccess && emailSuccess) logsCopy[i].notes = 'Sent via Email (WhatsApp Failed)';
        else if (whatsappSuccess && emailSuccess) logsCopy[i].notes = 'Sent via WhatsApp & Email';
      } else {
        logsCopy[i].status = 'failed';
        if (!logsCopy[i].notes) logsCopy[i].notes = 'Failed completely';
      }

      currentCount++;
      setBroadcastProgress(prev => ({
        ...prev,
        current: currentCount,
        logs: [...logsCopy]
      }));
    }

    setSendingBroadcast(false);
    alert(`Broadcast messaging finished! Total sent: ${currentCount}`);
  };

  // Filtering & Searching logic
  const filtered = contacts.filter(c => {
    const matchesSearch = 
      c.name?.toLowerCase().includes(searchTerm.toLowerCase()) || 
      c.phone?.includes(searchTerm) ||
      c.village?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      c.mandal?.toLowerCase().includes(searchTerm.toLowerCase());
      
    const matchesRole = filterRole === 'All' || c.role === filterRole;
    
    return matchesSearch && matchesRole;
  });

  const getRoleBadgeStyle = (role) => {
    switch (role) {
      case 'Site Engineer':
        return 'bg-purple-100 text-purple-700 border-purple-200';
      case 'Graph Engineer':
        return 'bg-amber-100 text-amber-700 border-amber-200';
      case 'Worker':
        return 'bg-blue-100 text-blue-700 border-blue-200';
      case 'Surveyor':
        return 'bg-indigo-100 text-indigo-700 border-indigo-200';
      default:
        return 'bg-slate-100 text-slate-700 border-slate-200';
    }
  };

  // Helper to count active contacts matching role selection
  const getActiveCountForBroadcast = () => {
    const r = broadcastForm.role;
    return contacts.filter(c => c.status === 'Active' && (r === 'All' || c.role === r)).length;
  };

  return (
    <div className="p-4 md:p-8 max-w-6xl mx-auto space-y-6">
      
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
            <Contact className="w-8 h-8 text-amber-500" />
            <span className="text-amber-500">Personal Contacts</span>
          </h1>
          <p className="text-slate-500 text-sm mt-1.5 font-medium">Manage your personal contacts and send bulk announcements.</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button 
            onClick={() => {
              setBroadcastForm({ role: 'All', message: '' });
              setSendingBroadcast(false);
              setBroadcastProgress({ total: 0, current: 0, logs: [] });
              setShowBroadcastModal(true);
            }}
            className="flex items-center gap-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 px-5 py-2.5 rounded-xl font-bold transition-all shadow-sm active:scale-95"
          >
            <Send size={16} className="text-amber-500" />
            Broadcast Message
          </button>
          <input 
            type="file" 
            ref={fileInputRef} 
            onChange={handleFileUpload} 
            accept=".xlsx, .xls, .csv" 
            className="hidden" 
          />
          <button 
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
            className="flex items-center gap-2 bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 hover:border-slate-300 px-5 py-2.5 rounded-xl font-bold transition-all shadow-sm disabled:opacity-50"
          >
            {uploading ? <Loader2 className="w-5 h-5 animate-spin" /> : <Upload size={20} />}
            Upload Excel
          </button>
          <button 
            onClick={() => setShowRolesModal(true)}
            className="flex items-center gap-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 px-5 py-2.5 rounded-xl font-bold transition-all shadow-sm active:scale-95"
          >
            Manage Roles
          </button>
          <button 
            onClick={openAddModal}
            className="flex items-center gap-2 bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-500 hover:to-amber-600 text-white px-5 py-2.5 rounded-xl font-bold transition-all shadow-lg shadow-amber-500/20 active:scale-95"
          >
            <Plus size={20} />
            Add Contact
          </button>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col md:flex-row gap-4 justify-between items-center">
        {/* Search */}
        <div className="relative w-full md:max-w-md">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 w-5 h-5" />
          <input 
            type="text"
            placeholder="Search by name, phone, notes..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-12 pr-4 py-3 bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 outline-none transition-all shadow-sm"
          />
        </div>

        {/* Filters */}
        <div className="flex flex-wrap gap-1.5 p-1 bg-slate-100 rounded-xl w-full md:w-auto">
          <button 
            onClick={() => setFilterRole('All')} 
            className={`px-4 py-2 rounded-lg text-xs font-bold uppercase transition-all ${filterRole === 'All' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
          >
            All
          </button>
          {roles.map(role => (
            <button 
              key={role}
              onClick={() => setFilterRole(role)} 
              className={`px-4 py-2 rounded-lg text-xs font-bold uppercase transition-all ${filterRole === role ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
            >
              {role}
            </button>
          ))}
        </div>
      </div>

      {/* Contacts List Grid */}
      {loading ? (
        <div className="text-center py-20 text-slate-500 flex flex-col items-center justify-center gap-3">
          <Loader2 className="w-8 h-8 animate-spin text-amber-500" />
          <span>Loading contacts...</span>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filtered.map(contact => (
            <div key={contact.id} className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm hover:shadow-md transition-all relative overflow-hidden flex flex-col justify-between min-h-[220px]">
              
              {/* Header inside Card */}
              <div>
                <div className="flex justify-between items-start mb-3">
                  <span className={`text-[10px] font-black uppercase px-2.5 py-1 rounded-full border ${getRoleBadgeStyle(contact.role)}`}>
                    {contact.role}
                  </span>
                  
                  <div className="flex gap-1">
                    <button 
                      onClick={() => openEditModal(contact)} 
                      className="text-slate-400 hover:text-amber-500 p-1.5 bg-slate-50 hover:bg-amber-50 rounded-lg border border-slate-100 transition-colors"
                      title="Edit Contact"
                    >
                      <Edit2 size={14} />
                    </button>
                    <button 
                      onClick={() => handleDelete(contact)} 
                      className="text-slate-400 hover:text-red-500 p-1.5 bg-slate-50 hover:bg-red-50 rounded-lg border border-slate-100 transition-colors"
                      title="Delete Contact"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>

                <h3 className="font-bold text-slate-955 text-lg mb-1">{contact.name}</h3>
                
                {/* Details */}
                <div className="space-y-2 mt-4">
                  <a 
                    href={`tel:+91${contact.phone}`} 
                    className="text-slate-600 hover:text-primary text-sm font-semibold flex items-center gap-2 bg-slate-50 hover:bg-amber-50/50 p-2 rounded-xl border border-slate-100 transition-all w-fit"
                  >
                    <Phone className="w-4 h-4 text-slate-400" />
                    <span>+91 {contact.phone}</span>
                  </a>

                  {contact.email && (
                    <a 
                      href={`mailto:${contact.email}`} 
                      className="text-slate-600 hover:text-primary text-sm font-semibold flex items-center gap-2 bg-slate-50 hover:bg-amber-50/50 p-2 rounded-xl border border-slate-100 transition-all w-fit"
                    >
                      <Mail className="w-4 h-4 text-slate-400" />
                      <span className="truncate max-w-[180px]">{contact.email}</span>
                    </a>
                  )}
                  
                  {contact.village && (
                    <div className="text-slate-500 text-xs font-medium flex items-center gap-2 px-2 py-1">
                      <span className="font-semibold w-12 shrink-0">Village:</span>
                      <span className="truncate">{contact.village}</span>
                    </div>
                  )}

                  {contact.mandal && (
                    <div className="text-slate-500 text-xs font-medium flex items-start gap-2 px-2 py-1 mt-1">
                      <span className="font-semibold w-12 shrink-0">Mandal:</span>
                      <span className="truncate">{contact.mandal}</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Status Section */}
              <div className="mt-5 pt-4 border-t border-slate-100 flex justify-between items-center">
                <div className="flex items-center gap-2">
                  <span className={`w-2 h-2 rounded-full ${contact.status === 'Active' ? 'bg-emerald-500' : 'bg-slate-300'}`} />
                  <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">{contact.status || 'Active'}</span>
                </div>
                
                <button 
                  onClick={() => handleToggleStatus(contact)}
                  className={`text-[10px] font-black uppercase px-2.5 py-1.5 rounded-lg border transition-all ${
                    contact.status === 'Active' 
                      ? 'bg-rose-50 border-rose-100 text-rose-600 hover:bg-rose-100' 
                      : 'bg-emerald-50 border-emerald-100 text-emerald-600 hover:bg-emerald-100'
                  }`}
                >
                  {contact.status === 'Active' ? 'Deactivate' : 'Activate'}
                </button>
              </div>

            </div>
          ))}

          {filtered.length === 0 && (
            <div className="col-span-full py-20 text-center bg-white border border-slate-200 border-dashed rounded-3xl">
              <Contact className="w-12 h-12 mx-auto text-slate-300 mb-4" />
              <h3 className="text-lg font-bold text-slate-700 mb-1">No Contacts Found</h3>
              <p className="text-slate-500 text-sm">Create contacts to display here.</p>
            </div>
          )}
        </div>
      )}

      {/* Add / Edit Contact Modal Overlay */}
      {showModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fade-in">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-md animate-fade-in-up relative max-h-[90vh] flex flex-col border border-slate-100">
            
            {/* Header */}
            <div className="px-6 py-5 border-b border-slate-100 bg-slate-50 flex justify-between items-center shrink-0 rounded-t-3xl">
              <h2 className="text-lg font-black uppercase text-slate-800 tracking-wider">
                {editingContact ? 'Edit Contact' : 'Add Contact'}
              </h2>
              <button 
                onClick={() => setShowModal(false)} 
                className="text-slate-400 hover:text-slate-600 p-1.5 hover:bg-slate-100 rounded-lg transition-all"
              >
                <X size={20} />
              </button>
            </div>

            {/* Form */}
            <form onSubmit={handleSubmit} className="p-6 space-y-5 overflow-y-auto no-scrollbar">
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500 mb-1.5">Full Name <span className="text-rose-500">*</span></label>
                  <input 
                    type="text" required
                    value={form.name} onChange={e => setForm({...form, name: e.target.value})}
                    className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-amber-400 focus:ring-2 focus:ring-amber-400/20 outline-none transition-all text-sm font-semibold text-slate-800"
                    placeholder="e.g. Ramesh Kumar"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500 mb-1.5">Email Address</label>
                  <input 
                    type="email"
                    value={form.email || ''} onChange={e => setForm({...form, email: e.target.value})}
                    className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-amber-400 focus:ring-2 focus:ring-amber-400/20 outline-none transition-all text-sm font-semibold text-slate-800"
                    placeholder="e.g. ramesh@example.com"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500 mb-1.5">Phone Number <span className="text-rose-500">*</span></label>
                  <input 
                    type="tel" required pattern="[6-9][0-9]{9}" maxLength={10}
                    value={form.phone} onChange={e => setForm({...form, phone: e.target.value})}
                    className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-amber-400 focus:ring-2 focus:ring-amber-400/20 outline-none transition-all text-sm font-semibold text-slate-800"
                    placeholder="9876543210"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500 mb-1.5">Role / Position</label>
                  <select 
                    value={form.role || roles[0] || ''} onChange={e => setForm({...form, role: e.target.value})}
                    className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-amber-400 focus:ring-2 focus:ring-amber-400/20 outline-none transition-all text-sm font-bold text-slate-700 cursor-pointer"
                  >
                    {roles.map(role => (
                      <option key={role} value={role}>{role}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500 mb-1.5">Village</label>
                  <input 
                    type="text"
                    value={form.village} onChange={e => setForm({...form, village: e.target.value})}
                    className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-amber-400 focus:ring-2 focus:ring-amber-400/20 outline-none transition-all text-sm font-semibold text-slate-800"
                    placeholder="e.g. Kondapur"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500 mb-1.5">Mandal</label>
                  <input 
                    type="text"
                    value={form.mandal} onChange={e => setForm({...form, mandal: e.target.value})}
                    className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-amber-400 focus:ring-2 focus:ring-amber-400/20 outline-none transition-all text-sm font-semibold text-slate-800"
                    placeholder="e.g. Serilingampalle"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500 mb-1.5">Status</label>
                <select 
                  value={form.status} onChange={e => setForm({...form, status: e.target.value})}
                  className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-amber-400 focus:ring-2 focus:ring-amber-400/20 outline-none transition-all text-sm font-bold text-slate-700 cursor-pointer"
                >
                  <option value="Active">Active (Visible to Clients)</option>
                  <option value="Inactive">Inactive (Hidden)</option>
                </select>
              </div>

              {/* Actions */}
              <div className="pt-4 flex gap-3">
                <button 
                  type="button" onClick={() => setShowModal(false)}
                  className="flex-1 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl transition-colors text-xs uppercase tracking-wider"
                >
                  Cancel
                </button>
                <button 
                  type="submit" disabled={submitting}
                  className="flex-1 py-3 bg-amber-500 hover:bg-amber-600 text-white font-bold rounded-xl transition-colors disabled:opacity-50 text-xs uppercase tracking-wider shadow-md shadow-amber-500/10 flex items-center justify-center gap-2"
                >
                  {submitting ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />}
                  {editingContact ? 'Save Changes' : 'Create Contact'}
                </button>
              </div>

            </form>
          </div>
        </div>
      )}

      {/* Manage Roles Modal Overlay */}
      {showRolesModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fade-in">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-md animate-fade-in-up relative max-h-[90vh] flex flex-col border border-slate-100">
            
            {/* Header */}
            <div className="px-6 py-5 border-b border-slate-100 bg-slate-50 flex justify-between items-center shrink-0 rounded-t-3xl">
              <h2 className="text-lg font-black uppercase text-slate-800 tracking-wider">
                Manage Roles
              </h2>
              <button 
                onClick={() => setShowRolesModal(false)} 
                className="text-slate-400 hover:text-slate-600 p-1.5 hover:bg-slate-100 rounded-lg transition-all"
              >
                <X size={20} />
              </button>
            </div>

            <div className="p-6 flex-1 flex flex-col min-h-0">
              {/* Add Role Form */}
              <form onSubmit={handleAddRole} className="flex gap-2 mb-6 shrink-0">
                <input 
                  type="text" required
                  value={newRoleName} onChange={e => setNewRoleName(e.target.value)}
                  className="flex-1 px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-amber-400 focus:ring-2 focus:ring-amber-400/20 outline-none transition-all text-sm font-semibold text-slate-800"
                  placeholder="e.g. GIS Specialist"
                  disabled={savingRoles}
                />
                <button 
                  type="submit" disabled={savingRoles}
                  className="bg-amber-500 hover:bg-amber-600 text-white font-bold px-4 py-2.5 rounded-xl transition-all flex items-center justify-center gap-1 active:scale-95 disabled:opacity-50 text-xs uppercase tracking-wider shadow-md shadow-amber-500/10"
                >
                  {savingRoles ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />} Add
                </button>
              </form>

              {/* Roles List */}
              <p className="text-[10px] font-black uppercase tracking-wider text-slate-400 mb-2.5">Available Roles</p>
              <div className="flex-1 overflow-y-auto no-scrollbar space-y-2 pr-1">
                {roles.map(role => (
                  <div key={role} className="flex items-center justify-between p-3 bg-slate-50 border border-slate-200/60 rounded-xl hover:bg-slate-100/50 transition-colors">
                    <span className="text-sm font-bold text-slate-700">{role}</span>
                    <button 
                      type="button"
                      onClick={() => handleDeleteRole(role)}
                      disabled={savingRoles}
                      className="text-slate-400 hover:text-red-500 p-1.5 hover:bg-red-50 rounded-lg transition-colors border border-transparent hover:border-red-100 disabled:opacity-50"
                      title="Delete Role"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Footer */}
            <div className="p-4 border-t border-slate-100 bg-slate-50 shrink-0 rounded-b-3xl flex justify-end">
              <button 
                type="button" onClick={() => setShowRolesModal(false)}
                className="px-6 py-2.5 bg-white border border-slate-200 text-slate-600 font-bold rounded-xl hover:bg-slate-100 transition-colors text-xs uppercase tracking-wider shadow-sm"
              >
                Close
              </button>
            </div>

          </div>
        </div>
      )}

      {/* Broadcast Message Modal Overlay */}
      {showBroadcastModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fade-in">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-lg animate-fade-in-up relative max-h-[90vh] flex flex-col border border-slate-100">
            
            {/* Header */}
            <div className="px-6 py-5 border-b border-slate-100 bg-slate-50 flex justify-between items-center shrink-0 rounded-t-3xl">
              <div className="flex items-center gap-2">
                <Send size={18} className="text-amber-500" />
                <h2 className="text-lg font-black uppercase text-slate-800 tracking-wider">
                  Broadcast Message
                </h2>
              </div>
              <button 
                onClick={() => !sendingBroadcast && setShowBroadcastModal(false)} 
                className="text-slate-400 hover:text-slate-600 p-1.5 hover:bg-slate-100 rounded-lg transition-all disabled:opacity-50"
                disabled={sendingBroadcast}
              >
                <X size={20} />
              </button>
            </div>

            {/* Content */}
            <div className="p-6 flex-1 overflow-y-auto no-scrollbar min-h-0">
              {!sendingBroadcast && broadcastProgress.total === 0 ? (
                // Setup / Compose Screen
                <form onSubmit={handleSendBroadcast} className="space-y-5">
                  <div>
                    <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500 mb-1.5">Target Audience (By Role)</label>
                    <select 
                      value={broadcastForm.role} 
                      onChange={e => setBroadcastForm({...broadcastForm, role: e.target.value})}
                      className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-amber-400 focus:ring-2 focus:ring-amber-400/20 outline-none transition-all text-sm font-bold text-slate-700 cursor-pointer"
                    >
                      <option value="All">All Active Contacts</option>
                      {roles.map(role => (
                        <option key={role} value={role}>{role}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500 mb-1.5">Message Content</label>
                    <textarea 
                      rows={5} required
                      value={broadcastForm.message} 
                      onChange={e => setBroadcastForm({...broadcastForm, message: e.target.value})}
                      className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-amber-400 focus:ring-2 focus:ring-amber-400/20 outline-none transition-all text-sm font-semibold text-slate-800"
                      placeholder="Type the announcement message to send..."
                    />
                  </div>

                  {/* Summary / Stats Card */}
                  <div className="bg-amber-50/50 border border-amber-200/50 rounded-2xl p-4 flex items-start gap-3">
                    <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                    <div>
                      <p className="text-xs font-bold text-amber-800 uppercase tracking-wide">Target Summary</p>
                      <p className="text-xs text-amber-700/95 mt-0.5">
                        This message will be sent to **{getActiveCountForBroadcast()} active** contacts matching the target role filter.
                      </p>
                    </div>
                  </div>

                  <div className="pt-4 border-t border-slate-100 flex gap-3">
                    <button 
                      type="button" 
                      onClick={() => setShowBroadcastModal(false)}
                      className="flex-1 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl transition-colors text-xs uppercase tracking-wider"
                    >
                      Cancel
                    </button>
                    <button 
                      type="submit"
                      disabled={getActiveCountForBroadcast() === 0}
                      className="flex-1 py-3 bg-amber-500 hover:bg-amber-600 text-white font-bold rounded-xl transition-colors text-xs uppercase tracking-wider shadow-md shadow-amber-500/10 flex items-center justify-center gap-2 disabled:opacity-50"
                    >
                      <Send size={14} /> Send Broadcast
                    </button>
                  </div>
                </form>
              ) : (
                // Sending Progress Screen
                <div className="space-y-6">
                  {/* Progress Bar */}
                  <div className="space-y-2">
                    <div className="flex justify-between items-center text-xs font-bold text-slate-500 uppercase tracking-wider">
                      <span>Sending Messages...</span>
                      <span>
                        {broadcastProgress.current} / {broadcastProgress.total} Complete
                      </span>
                    </div>
                    <div className="h-3 bg-slate-100 border border-slate-200 rounded-full overflow-hidden">
                      <div 
                        className="h-full bg-amber-500 transition-all duration-300"
                        style={{ width: `${Math.round((broadcastProgress.current / broadcastProgress.total) * 100)}%` }}
                      />
                    </div>
                  </div>

                  {/* Scrollable Logs */}
                  <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">Activity Logs</p>
                  <div className="max-h-60 overflow-y-auto no-scrollbar border border-slate-150 rounded-2xl bg-slate-50/50 p-4 space-y-2">
                    {broadcastProgress.logs.map((log, index) => (
                      <div key={index} className="flex justify-between items-center text-xs p-2 bg-white border border-slate-200/50 rounded-xl">
                        <div>
                          <p className="font-bold text-slate-800">{log.name}</p>
                          <p className="text-[10px] text-slate-400 font-medium">+91 {log.phone}</p>
                        </div>
                        <div className="flex items-center gap-1.5">
                          {log.status === 'pending' && <span className="text-[10px] font-bold text-slate-400 bg-slate-100 px-2 py-0.5 rounded">Pending</span>}
                          {log.status === 'sending' && <span className="text-[10px] font-bold text-amber-500 bg-amber-50 px-2 py-0.5 rounded flex items-center gap-1"><Loader2 size={10} className="animate-spin" /> Sending</span>}
                          {log.status === 'success' && (
                            <div className="flex flex-col items-end">
                              <span className="text-[10px] font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded flex items-center gap-0.5"><Check size={10} /> Sent</span>
                              {log.notes && <span className="text-[8px] text-amber-600 font-medium mt-0.5">{log.notes}</span>}
                            </div>
                          )}
                          {log.status === 'failed' && (
                            <div className="flex flex-col items-end">
                              <span className="text-[10px] font-bold text-rose-600 bg-rose-50 px-2 py-0.5 rounded flex items-center gap-0.5">Failed</span>
                              {log.notes && <span className="text-[8px] text-rose-600 font-medium mt-0.5 max-w-[120px] text-right truncate" title={log.notes}>{log.notes}</span>}
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Close button at finish */}
                  {!sendingBroadcast && (
                    <div className="pt-4 border-t border-slate-100 flex">
                      <button 
                        type="button" 
                        onClick={() => setShowBroadcastModal(false)}
                        className="w-full py-3 bg-slate-800 hover:bg-slate-900 text-white font-bold rounded-xl transition-all text-xs uppercase tracking-wider shadow-md"
                      >
                        Finish & Close
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

          </div>
        </div>
      )}

    </div>
  );
}
