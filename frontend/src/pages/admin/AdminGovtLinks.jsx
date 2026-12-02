import { useState, useEffect, useRef } from 'react';
import { collection, query, orderBy, onSnapshot, addDoc, deleteDoc, doc, updateDoc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { ref, uploadBytesResumable, getDownloadURL } from 'firebase/storage';
import { db, storage } from '../../services/firebase';
import { Trash2, ExternalLink, Plus, Globe, UploadCloud, Edit3, Check, X, AlertCircle, ArrowLeft } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';

const DEFAULT_LINKS = [
  {
    title: 'Mee Bhoomi Portal',
    description: 'Access Andhra Pradesh land records, Adangal, 1-B records, and ownership details.',
    url: 'https://meebhoomi.ap.gov.in/',
    display_order: 1
  },
  {
    title: 'AP CRDA Approved Layouts',
    description: 'Verify approved layouts and planning permissions under Andhra Pradesh CRDA.',
    url: 'https://crda.ap.gov.in/apcrdav2/views/ApprovedLayouts.aspx',
    display_order: 2
  },
  {
    title: 'IGRS Andhra Pradesh',
    description: 'Access registration services, encumbrance certificates, market values and registration details.',
    url: 'https://registration.ap.gov.in/igrs',
    display_order: 3
  },
  {
    title: 'ISRO Bhuvan Maps',
    description: 'Satellite imagery, GIS mapping and spatial analysis tools.',
    url: 'https://bhuvan-app1.nrsc.gov.in/bhuvan2d/bhuvan/bhuvan2d.php',
    display_order: 4
  },
  {
    title: 'Engineering Unit Converter',
    description: 'Convert area, distance, surveying and engineering units.',
    url: 'https://www.unitconverters.net/',
    display_order: 5
  }
];

export default function AdminGovtLinks() {
  const [links, setLinks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [hasAutoSeeded, setHasAutoSeeded] = useState(false);
  const navigate = useNavigate();

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Form State
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [description, setDescription] = useState('');
  const [displayOrder, setDisplayOrder] = useState('1');
  const [isActive, setIsActive] = useState(true);
  const [iconFile, setIconFile] = useState(null);
  const fileInputRef = useRef(null);

  useEffect(() => {
    const q = query(collection(db, 'government_resources'), orderBy('display_order', 'asc'));
    const unsub = onSnapshot(q, (snap) => {
      const data = snap.docs.map(doc => ({ resource_id: doc.id, ...doc.data() }));
      setLinks(data);
      setLoading(false);
      setError(null);
    }, (error) => {
      console.error("Error fetching admin govt links:", error);
      setError("Unable to load resources. Please try again later.");
      setLoading(false);
    });
    return () => unsub();
  }, []);

  const handleSeedDefaults = async () => {
    try {
      const batch = writeBatch(db);
      DEFAULT_LINKS.forEach(link => {
        const newRef = doc(collection(db, 'government_resources'));
        batch.set(newRef, {
          ...link,
          icon: '',
          is_active: true,
          created_at: serverTimestamp()
        });
      });
      await batch.commit();
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    if (!loading && links.length === 0 && !error && !hasAutoSeeded) {
      setHasAutoSeeded(true);
      handleSeedDefaults();
    }
  }, [loading, links.length, error, hasAutoSeeded]);

  const resetForm = () => {
    setTitle('');
    setUrl('');
    setDescription('');
    setDisplayOrder('1');
    setIsActive(true);
    setIconFile(null);
    setEditingId(null);
    setShowForm(false);
  };

  const handleEdit = (link) => {
    setTitle(link.title);
    setUrl(link.url);
    setDescription(link.description || '');
    setDisplayOrder(String(link.display_order));
    setIsActive(link.is_active);
    setEditingId(link.resource_id);
    setShowForm(true);
  };

  const toggleActive = async (id, current) => {
    try {
      await updateDoc(doc(db, 'government_resources', id), { is_active: !current });
    } catch (err) {
      console.error(err);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm("Are you sure you want to delete this resource?")) return;
    try {
      await deleteDoc(doc(db, 'government_resources', id));
    } catch (err) {
      console.error(err);
      alert("Failed to delete resource.");
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsSubmitting(true);

    try {
      let iconUrl = '';
      if (iconFile) {
        const storageRef = ref(storage, `govt_icons/${Date.now()}_${iconFile.name}`);
        
        let uploadData = iconFile;
        try {
          if (iconFile.arrayBuffer) {
            uploadData = await iconFile.arrayBuffer();
          } else {
            uploadData = new Blob([iconFile], { type: iconFile.type || 'application/octet-stream' });
          }
        } catch (e) {
          console.warn('Fallback file conversion failed', e);
        }

        const uploadTask = await uploadBytesResumable(storageRef, uploadData, { contentType: iconFile.type || 'application/octet-stream' });
        iconUrl = await getDownloadURL(uploadTask.ref);
      }

      const payload = {
        title,
        url,
        description,
        display_order: Number(displayOrder),
        is_active: isActive,
        updated_at: serverTimestamp()
      };

      if (iconUrl) payload.icon = iconUrl;

      if (editingId) {
        await updateDoc(doc(db, 'government_resources', editingId), payload);
      } else {
        payload.created_at = serverTimestamp();
        await addDoc(collection(db, 'government_resources'), payload);
      }

      resetForm();
    } catch (err) {
      console.error(err);
      alert("Failed to save resource.");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (loading) return <div className="p-20 text-center font-bold text-slate-400">Loading Portals...</div>;

  return (
    <div className="p-4 lg:p-8 max-w-5xl mx-auto space-y-6 pb-24">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
           <button onClick={() => navigate(-1)} className="p-2 bg-slate-100 hover:bg-slate-200 rounded-xl transition-all"><ArrowLeft size={20}/></button>
           <div>
              <h1 className="text-2xl font-black text-slate-900 tracking-tight">Government <span className="text-blue-600">Portals</span></h1>
              <p className="text-slate-500 text-xs font-bold uppercase tracking-widest mt-0.5">Official Land Resources</p>
           </div>
        </div>
        <button
          onClick={() => setShowForm(true)}
          className="bg-blue-600 hover:bg-blue-700 text-white px-6 py-3 rounded-2xl font-bold flex items-center justify-center gap-2 transition-all shadow-lg shadow-blue-600/20"
        >
          <Plus size={18} /> Add Portal
        </button>
      </div>

      {/* Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
         {links.map(link => (
           <div key={link.resource_id} className={`bg-white border rounded-3xl p-5 shadow-sm flex flex-col justify-between group transition-all ${link.is_active ? 'border-slate-200 hover:border-blue-300' : 'border-slate-200 opacity-60 bg-slate-50'}`}>
              <div>
                <div className="flex items-start justify-between mb-4">
                   <div className="w-12 h-12 rounded-2xl bg-blue-50 flex items-center justify-center text-blue-600 shrink-0">
                      {link.icon ? <img src={link.icon} className="w-8 h-8 object-contain" /> : <Globe size={24}/>}
                   </div>
                   <div className="flex gap-1.5 opacity-0 group-hover:opacity-100 transition-opacity">
                      <button onClick={() => handleEdit(link)} className="p-2 bg-slate-50 text-slate-400 hover:text-blue-600 rounded-lg"><Edit3 size={16}/></button>
                      <button onClick={() => handleDelete(link.resource_id)} className="p-2 bg-slate-50 text-slate-400 hover:text-red-500 rounded-lg"><Trash2 size={16}/></button>
                   </div>
                </div>
                <h3 className="font-bold text-slate-900 mb-1">{link.title}</h3>
                <p className="text-xs text-slate-500 line-clamp-2 leading-relaxed">{link.description}</p>
              </div>
              <div className="flex items-center justify-between mt-4 pt-4 border-t border-slate-50">
                 <span className="text-[10px] font-black text-slate-300 uppercase tracking-widest">Order: {link.display_order}</span>
                 <a href={link.url} target="_blank" rel="noreferrer" className="text-xs font-black text-blue-600 uppercase tracking-widest flex items-center gap-1.5">Launch <ExternalLink size={12}/></a>
              </div>
           </div>
         ))}
      </div>

      {/* Modal - Centered */}
      <AnimatePresence>
        {showForm && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm overflow-y-auto">
             <div className="bg-white rounded-3xl shadow-2xl w-full max-w-lg my-auto relative overflow-hidden animate-slide-up">
                <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-slate-50">
                   <h3 className="font-bold text-slate-800 uppercase tracking-wider text-sm">{editingId ? 'Edit Portal' : 'New Portal'}</h3>
                   <button onClick={resetForm} className="text-slate-400"><X size={20}/></button>
                </div>
                <form onSubmit={handleSubmit} className="p-6 space-y-5">
                   <div className="space-y-4">
                      <div>
                        <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5">Portal Title</label>
                        <input required value={title} onChange={e => setTitle(e.target.value)} className="w-full p-3 border border-slate-200 rounded-xl bg-slate-50 focus:bg-white outline-none" placeholder="e.g. Mee Bhoomi" />
                      </div>
                      <div>
                        <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5">Full URL</label>
                        <input required type="url" value={url} onChange={e => setUrl(e.target.value)} className="w-full p-3 border border-slate-200 rounded-xl bg-slate-50 focus:bg-white outline-none" placeholder="https://..." />
                      </div>
                      <div>
                        <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5">Description</label>
                        <textarea value={description} onChange={e => setDescription(e.target.value)} className="w-full p-3 border border-slate-200 rounded-xl bg-slate-50 focus:bg-white outline-none resize-none" rows="2" placeholder="What is this service for?" />
                      </div>
                      <div className="grid grid-cols-2 gap-4">
                         <div>
                            <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5">Display Order</label>
                            <input type="number" value={displayOrder} onChange={e => setDisplayOrder(e.target.value)} className="w-full p-3 border border-slate-200 rounded-xl bg-slate-50 outline-none" />
                         </div>
                         <div className="flex items-center pt-5">
                            <label className="flex items-center gap-3 font-bold text-xs text-slate-700 cursor-pointer">
                               <input type="checkbox" checked={isActive} onChange={e => setIsActive(e.target.checked)} className="w-5 h-5 rounded text-blue-600" /> Active
                            </label>
                         </div>
                      </div>
                   </div>
                   <button type="submit" disabled={isSubmitting} className="w-full bg-slate-900 text-white font-black py-4 rounded-2xl shadow-lg shadow-slate-900/10 uppercase tracking-widest disabled:opacity-50">
                      {isSubmitting ? 'Saving...' : 'Confirm Portal Settings'}
                   </button>
                </form>
             </div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
