import { useState, useEffect, useRef } from 'react';
import { db, functions } from '../../services/firebase';
import { collection, query, onSnapshot, doc, updateDoc, deleteDoc } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { getAuth } from 'firebase/auth';
import { Users, Plus, Shield, Search, Trash2, Edit2, Upload, Loader2, AlertTriangle, X } from 'lucide-react';
import { adminCreateSubAdmin } from '../../services/authService';
import { bulkCreateSubAdminsViaExcel } from '../../services/adminService';
import * as XLSX from 'xlsx';

export default function ManageRoles() {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const currentUser = getAuth().currentUser;

  // Modal State
  const [showModal, setShowModal] = useState(false);
  const [creating, setCreating] = useState(false);
  const [newSubAdmin, setNewSubAdmin] = useState({ name: '', phone: '' });

  // Delete Modal State
  const [userToDelete, setUserToDelete] = useState(null);
  const [deletingUser, setDeletingUser] = useState(false);

  // Excel Upload
  const fileInputRef = useRef(null);
  const [uploading, setUploading] = useState(false);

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

      const payload = rows.map(row => ({
        name: row.Name || row.name || '',
        phone: String(row.Phone || row.phone || ''),
        pin: String(row.PIN || row.pin || row.Password || row.password || '')
      }));

      if (payload.length === 0) {
        throw new Error('No data found in the Excel sheet.');
      }

      const result = await bulkCreateSubAdminsViaExcel(payload);
      
      let msg = `Successfully created ${result.success} sub-admins.`;
      if (result.errors && result.errors.length > 0) {
        msg += `\nErrors:\n${result.errors.join('\n')}`;
      }
      alert(msg);

    } catch (err) {
      console.error('Excel upload error:', err);
      alert('Failed to process Excel file: ' + err.message);
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  useEffect(() => {
    const q = query(collection(db, 'users'));
    const unsub = onSnapshot(q, (snap) => {
      const data = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      setUsers(data);
      setLoading(false);
    });
    return () => unsub();
  }, []);

  const handleCreateSubAdmin = async (e) => {
    e.preventDefault();
    if (!newSubAdmin.name || !newSubAdmin.phone) return;
    setCreating(true);
    try {
      await adminCreateSubAdmin(newSubAdmin.name, newSubAdmin.phone);
      setShowModal(false);
      setNewSubAdmin({ name: '', phone: '' });
      alert('Sub-Admin created! They can now log in using this phone number.');
    } catch (err) {
      alert(err.message || 'Failed to create Sub-Admin');
    } finally {
      setCreating(false);
    }
  };

  const handleToggleStatus = async (user) => {
    const newStatus = user.status === 'active' ? 'blocked' : 'active';
    if (!window.confirm(`Are you sure you want to ${newStatus} this sub-admin?`)) return;
    try {
      await updateDoc(doc(db, 'users', user.id), { status: newStatus });
    } catch (err) {
      alert('Failed to update status');
    }
  };

  const handleDelete = async (deleteProfile) => {
    if (!userToDelete) return;
    setDeletingUser(true);
    try {
      const deleteUserFn = httpsCallable(functions, 'deleteUserData');
      await deleteUserFn({ uid: userToDelete.id, deleteProfile });
      alert(deleteProfile ? 'Profile completely deleted.' : 'User data wiped successfully.');
    } catch (err) {
      alert('Failed to delete: ' + err.message);
    } finally {
      setDeletingUser(false);
      setUserToDelete(null);
    }
  };

  const handleChangeRole = async (user, newRole) => {
    if (!window.confirm(`Change ${user.name}'s role to ${newRole.toUpperCase()}?`)) return;
    try {
      await updateDoc(doc(db, 'users', user.id), { role: newRole });
      if (user.phone) {
        await updateDoc(doc(db, 'auth_users', user.phone), { role: newRole });
      }
    } catch (err) {
      alert('Failed to update role');
    }
  };

  const filtered = users.filter(u => 
    u.name?.toLowerCase().includes(searchTerm.toLowerCase()) || 
    u.phone?.includes(searchTerm)
  );

  return (
    <div className="p-4 md:p-8 max-w-6xl mx-auto space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
            <Shield className="w-8 h-8 text-amber-500" />
            Manage <span className="text-amber-500">Roles</span>
          </h1>
          <p className="text-slate-500 text-sm mt-1.5 font-medium">Assign Admin or Sub-Admin roles to users.</p>
        </div>
        <div className="flex items-center gap-3">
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
            onClick={() => setShowModal(true)}
            className="flex items-center gap-2 bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-500 hover:to-amber-600 text-white px-5 py-2.5 rounded-xl font-bold transition-all shadow-lg shadow-amber-500/20"
          >
            <Plus size={20} />
            Add Sub-Admin
          </button>
        </div>
      </div>

      {/* Search */}
      <div className="relative">
        <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 w-5 h-5" />
        <input 
          type="text"
          placeholder="Search team by name or phone..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="w-full pl-12 pr-4 py-3 bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 outline-none transition-all shadow-sm"
        />
      </div>

      {/* List */}
      {loading ? (
        <div className="text-center py-20 text-slate-500">Loading users...</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filtered.map(u => (
            <div key={u.id} className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm hover:shadow-md transition-all relative overflow-hidden group">
              {u.status === 'blocked' && (
                <div className="absolute inset-0 bg-slate-50/80 backdrop-blur-[1px] z-10 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                  <span className="bg-red-100 text-red-600 px-3 py-1 rounded-full text-xs font-bold">BLOCKED</span>
                </div>
              )}
              
              <div className="flex justify-between items-start mb-4">
                <div className={`w-12 h-12 rounded-full flex items-center justify-center font-bold text-xl ${
                  u.role === 'admin' ? 'bg-indigo-100 text-indigo-600' :
                  u.role === 'subadmin' ? 'bg-amber-100 text-amber-600' : 'bg-blue-100 text-blue-600'
                }`}>
                  {u.name?.charAt(0)?.toUpperCase() || 'U'}
                </div>
                <div className="flex gap-2 relative z-20 items-center">
                  {u.id === currentUser?.uid || u.client_id === 'MASTER-ADMIN' || u.phone === '9494466849' || u.name === 'Master Admin' ? (
                    <span className="text-[10px] px-2 py-1.5 rounded-md border border-amber-200 bg-amber-50 text-amber-700 font-bold uppercase tracking-widest h-fit">
                      Master Admin
                    </span>
                  ) : (
                    <>
                      <select 
                        value={u.role || 'client'} 
                        onChange={(e) => handleChangeRole(u, e.target.value)}
                        className="text-xs px-2 py-1 rounded-md border border-slate-200 bg-white font-bold outline-none cursor-pointer hover:border-amber-400 focus:border-amber-500 transition-colors"
                      >
                        <option value="client">Client</option>
                        <option value="subadmin">Sub-Admin</option>
                        <option value="admin">Admin</option>
                      </select>
                      <button onClick={() => setUserToDelete(u)} className="text-slate-400 hover:text-red-500 p-1 bg-white rounded-md border border-slate-200 shadow-sm transition-colors hover:border-red-200 hover:bg-red-50">
                        <Trash2 size={16} />
                      </button>
                    </>
                  )}
                </div>
              </div>
              
              <h3 className="font-bold text-slate-900 text-lg mb-1">{u.name}</h3>
              <p className="text-slate-500 text-sm font-medium flex items-center gap-2">
                {u.phone}
              </p>
              <div className="mt-4 pt-4 border-t border-slate-100 flex justify-between items-center text-xs font-semibold text-slate-400">
                <span>ID: {u.client_id || 'N/A'}</span>
                <span>{u.created_at?.toDate ? u.created_at.toDate().toLocaleDateString() : 'Recent'}</span>
              </div>
            </div>
          ))}
          {filtered.length === 0 && (
            <div className="col-span-full py-20 text-center bg-white border border-slate-200 border-dashed rounded-3xl">
              <Users className="w-12 h-12 mx-auto text-slate-300 mb-4" />
              <h3 className="text-lg font-bold text-slate-700 mb-1">No Users Found</h3>
              <p className="text-slate-500 text-sm">No users match your search.</p>
            </div>
          )}
        </div>
      )}

      {/* Create Modal */}
      {showModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fade-in">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md animate-fade-in-up relative max-h-[90vh] flex flex-col">
            <div className="px-6 py-5 border-b border-slate-100 bg-slate-50 flex justify-between items-center shrink-0">
              <h2 className="text-xl font-bold text-slate-800">Add Sub-Admin</h2>
              <button onClick={() => setShowModal(false)} className="text-slate-400 hover:text-slate-600 transition-colors">
                <X size={20} />
              </button>
            </div>
            <form onSubmit={handleCreateSubAdmin} className="p-6 space-y-5 overflow-y-auto">
              <div>
                <label className="block text-sm font-bold text-slate-700 mb-1">Full Name</label>
                <input 
                  type="text" required
                  value={newSubAdmin.name} onChange={e => setNewSubAdmin({...newSubAdmin, name: e.target.value})}
                  className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-amber-400 focus:ring-2 focus:ring-amber-400/20 outline-none transition-all"
                  placeholder="e.g. Ramesh Kumar"
                />
              </div>
              <div>
                <label className="block text-sm font-bold text-slate-700 mb-1">Phone Number (10 digits)</label>
                <input 
                  type="tel" required pattern="[6-9][0-9]{9}" maxLength={10}
                  value={newSubAdmin.phone} onChange={e => setNewSubAdmin({...newSubAdmin, phone: e.target.value})}
                  className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-amber-400 focus:ring-2 focus:ring-amber-400/20 outline-none transition-all"
                  placeholder="9876543210"
                />
              </div>
              <div className="pt-4 flex gap-3">
                <button 
                  type="button" onClick={() => setShowModal(false)}
                  className="flex-1 py-2.5 bg-slate-100 text-slate-700 font-bold rounded-xl hover:bg-slate-200 transition-colors"
                >
                  Cancel
                </button>
                <button 
                  type="submit" disabled={creating}
                  className="flex-1 py-2.5 bg-amber-500 text-white font-bold rounded-xl hover:bg-amber-600 transition-colors disabled:opacity-50"
                >
                  {creating ? 'Creating...' : 'Create Account'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete User Modal */}
      {userToDelete && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fade-in">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md flex flex-col overflow-hidden">
            <div className="p-5 border-b border-red-100 bg-red-50 flex justify-between items-center">
              <h3 className="font-bold text-red-900 flex items-center gap-2"><Trash2 size={18} /> Danger Zone</h3>
              <button onClick={() => !deletingUser && setUserToDelete(null)} className="text-red-400 hover:text-red-600">
                <X size={20} />
              </button>
            </div>
            <div className="p-6">
              <p className="text-sm font-semibold text-slate-800 mb-2">How would you like to delete <strong>{userToDelete.name}</strong>?</p>
              <p className="text-xs text-slate-500 mb-6">Wiping data removes their history but keeps the account. Deleting the entire profile permanently removes everything, including their ability to log in.</p>
              
              <div className="flex flex-col gap-3">
                <button 
                  onClick={() => handleDelete(false)}
                  disabled={deletingUser}
                  className="w-full py-2.5 bg-white border border-red-200 text-red-700 font-bold rounded-xl hover:bg-red-50 transition-colors disabled:opacity-50"
                >
                  {deletingUser ? 'Processing...' : 'Wipe Data Only'}
                </button>
                <button 
                  onClick={() => handleDelete(true)}
                  disabled={deletingUser}
                  className="w-full py-2.5 bg-red-600 text-white font-bold rounded-xl hover:bg-red-700 transition-colors disabled:opacity-50"
                >
                  {deletingUser ? 'Processing...' : 'Delete Entire Profile'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
