import React, { useState, useEffect } from 'react';
import { collection, query, onSnapshot, doc, deleteDoc, setDoc, addDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../../services/firebase';
import { Plus, Edit2, Trash2, Save, X, Server, ArrowLeft } from 'lucide-react';
import Button from '../../components/common/Button';
import { SERVICES } from '../../utils/constants';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';

const DETAILS = {
  topographical_survey: { 
    desc: 'Detailed mapping of terrain and existing features.',
    features: ['Contour generation', '3D terrain model', 'Spot levels', 'Drainage pattern analysis', 'CAD output'], duration: '5–12 days', price: 'Starting ₹10,000', image: 'https://images.unsplash.com/photo-1524661135-423995f22d0b?auto=format&fit=crop&w=800&q=80' 
  },
  building_survey: { 
    desc: 'Comprehensive survey for building construction and layout.',
    features: ['Site planning', 'Foundation layout', 'Structural supervision', 'Progress reporting', 'Completion certificate'], duration: 'Project-based', price: 'Custom quote', image: 'https://images.unsplash.com/photo-1541888081622-5a24cb4af262?auto=format&fit=crop&w=800&q=80' 
  },
  boundary: { 
    desc: 'Accurate marking of property boundaries and legal limits.',
    features: ['Physical stone marking', 'Coordinate recording', 'Legal boundary report', 'Neighbour coordination', 'Photographic evidence'], duration: '1–3 days', price: 'Starting ₹3,000', image: 'https://images.unsplash.com/photo-1516156008625-3a9d6067faa5?auto=format&fit=crop&w=800&q=80' 
  },
  road_survey: { 
    desc: 'Specialized survey for road alignment and gradient.',
    features: ['Centerline alignment', 'Cross-section levels', 'Gradient calculation', 'L-section profile', 'AutoCAD drawings'], duration: '5–10 days', price: 'Starting ₹8,000', image: 'https://images.unsplash.com/photo-1518314916381-77a37c2a49ae?auto=format&fit=crop&w=800&q=80' 
  },
  layout_marking: { 
    desc: 'Marking of plots and roads for new layouts.',
    features: ['Plot division', 'Road network marking', 'Park & amenities marking', 'Pegging', 'Approval drawings'], duration: '3-7 days', price: 'Starting ₹6,000', image: 'https://images.unsplash.com/photo-1590486803833-1c5dc8ddd4c8?auto=format&fit=crop&w=800&q=80' 
  },
  canal_survey: { 
    desc: 'Surveying for canal alignment and water flow.',
    features: ['Catchment area mapping', 'Flow analysis', 'Alignment mapping', 'Cross drainage works', 'L-section levels'], duration: '4–8 days', price: 'Starting ₹6,000', image: 'https://images.unsplash.com/photo-1468421870903-4df1664ac249?auto=format&fit=crop&w=800&q=80' 
  },
  levelling: { 
    desc: 'Determination of elevation differences across a site.',
    features: ['Grid levelling', 'Earthwork volume', 'Cut & fill calculation', 'Platform levelling', 'Contour generation'], duration: '2-5 days', price: 'Starting ₹4,000', image: 'https://images.unsplash.com/photo-1503387762-592deb58ef4e?auto=format&fit=crop&w=800&q=80' 
  },
  contour_survey: { 
    desc: 'Detailed mapping of land surface elevations.',
    features: ['Contour mapping', 'Slope analysis', 'Drainage planning', 'Digital Elevation Model', 'CAD drawings'], duration: '3-6 days', price: 'Starting ₹5,000', image: 'https://images.unsplash.com/photo-1621245084967-427f2c253b4c?auto=format&fit=crop&w=800&q=80' 
  },
  setting_out_work: { 
    desc: 'Transferring design plans to the actual ground.',
    features: ['Column marking', 'Trench layout', 'Pile coordinate setting', 'Grid line establishment', 'Verification'], duration: '1-4 days', price: 'Starting ₹3,000', image: 'https://images.unsplash.com/photo-1504307651254-35680f356dfd?auto=format&fit=crop&w=800&q=80' 
  },
  railway_survey: { 
    desc: 'Specialized surveying for railway track alignment.',
    features: ['Route alignment', 'Curve setting', 'Gradient analysis', 'Bridge/culvert mapping', 'Track levelling'], duration: '10-30 days', price: 'Custom quote', image: 'https://images.unsplash.com/photo-1474487548417-781cb71495f3?auto=format&fit=crop&w=800&q=80' 
  },
  mining_survey: { 
    desc: 'Survey operations for surface and underground mining.',
    features: ['Stockpile volume', 'Pit boundary marking', 'Bench profiling', 'Lease boundary', 'Topographical update'], duration: '7-15 days', price: 'Custom quote', image: 'https://images.unsplash.com/photo-1578328819058-b69f3a3b0f6b?auto=format&fit=crop&w=800&q=80' 
  },
  column_marking: { 
    desc: 'Precise marking of building columns on site.',
    features: ['Total station marking', 'Center line establishment', 'Grid pegging', 'Diagonal check', 'Handover report'], duration: '1-2 days', price: 'Starting ₹2,500', image: 'https://images.unsplash.com/photo-1503387762-592deb58ef4e?auto=format&fit=crop&w=800&q=80' 
  }
};

export default function AdminServices() {
  const [services, setServices] = useState([]);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  const [isEditing, setIsEditing] = useState(false);
  const [currentSvc, setCurrentSvc] = useState(null);
  
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const q = query(collection(db, 'services'));
    const unsub = onSnapshot(q, (snap) => {
      const data = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      data.sort((a, b) => {
        if (a.order !== undefined && b.order !== undefined) return a.order - b.order;
        return (a.label || '').localeCompare(b.label || '');
      });
      setServices(data);
      setLoading(false);
    }, (error) => {
      console.error("Error fetching admin services:", error);
      setLoading(false);
    });
    return () => unsub();
  }, []);

  const handleEdit = (svc = null) => {
    if (svc) {
      setCurrentSvc({ ...svc, features: svc.features?.join(', ') || '' });
    } else {
      setCurrentSvc({
        label: '', label_te: '', desc: '', desc_te: '', price: '', 
        duration: '', features: '', icon: '🌟', image: '', order: services.length, enabled: true
      });
    }
    setIsEditing(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const dataToSave = {
        ...currentSvc,
        features: currentSvc.features.split(',').map(f => f.trim()).filter(Boolean),
        updatedAt: serverTimestamp()
      };
      
      if (currentSvc.id) {
        const { id, ...rest } = dataToSave;
        await setDoc(doc(db, 'services', id), rest, { merge: true });
      } else {
        await addDoc(collection(db, 'services'), { ...dataToSave, createdAt: serverTimestamp() });
      }
      setIsEditing(false);
      setCurrentSvc(null);
    } catch (err) {
      console.error(err);
      alert('Failed to save service.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Are you sure you want to delete this service?')) return;
    try {
      await deleteDoc(doc(db, 'services', id));
    } catch (err) {
      console.error(err);
      alert('Failed to delete service.');
    }
  };

  const handleSeedDefaults = async () => {
    if (!window.confirm('This will seed the database with default services. Continue?')) return;
    try {
      const defaultData = SERVICES.map((svc, index) => ({
        id: svc.id,
        label: svc.label,
        label_te: svc.label_te,
        order: index,
        ...DETAILS[svc.id]
      }));

      for (const svc of defaultData) {
        const { id, ...rest } = svc;
        await setDoc(doc(db, 'services', id), { ...rest, createdAt: serverTimestamp() }, { merge: true });
      }
      alert('Default services seeded successfully!');
    } catch (err) {
      console.error(err);
      alert('Failed to seed services.');
    }
  };

  if (loading) return <div className="p-20 text-center font-bold text-slate-400">Loading Services...</div>;

  return (
    <div className="p-4 md:p-8 space-y-6 max-w-6xl mx-auto pb-24">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
           <button onClick={() => navigate(-1)} className="p-2 bg-slate-100 hover:bg-slate-200 rounded-xl transition-all"><ArrowLeft size={20}/></button>
           <div>
              <h1 className="text-2xl font-black text-slate-900 tracking-tight">Survey <span className="text-amber-500">Services</span></h1>
              <p className="text-slate-500 text-xs font-bold uppercase tracking-widest mt-0.5">Platform Catalog</p>
           </div>
        </div>
        <div className="flex gap-2">
          <Button onClick={handleSeedDefaults} className="bg-slate-100 hover:bg-slate-200 text-slate-700 h-10 px-4 rounded-xl">
             <Server size={16} className="mr-2" /> Sync
          </Button>
          <Button onClick={() => handleEdit()} className="bg-amber-500 hover:bg-amber-600 text-white h-10 px-4 rounded-xl">
            <Plus size={16} className="mr-2" /> Add
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {services.map(svc => (
          <div key={svc.id} className="group bg-white rounded-3xl border border-slate-200 overflow-hidden shadow-sm hover:shadow-xl transition-all relative p-6">
             <div className="flex items-start justify-between mb-4">
                <div className="w-14 h-14 rounded-2xl bg-amber-50 flex items-center justify-center text-2xl group-hover:scale-110 group-hover:rotate-6 transition-transform">{svc.icon || '🌟'}</div>
                <div className="flex gap-1">
                   <button onClick={() => handleEdit(svc)} className="p-2 text-slate-400 hover:text-amber-600 hover:bg-slate-50 rounded-lg"><Edit2 size={16}/></button>
                   <button onClick={() => handleDelete(svc.id)} className="p-2 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg"><Trash2 size={16}/></button>
                </div>
             </div>
             <h3 className="font-extrabold text-slate-900 group-hover:text-amber-600 transition-colors">{svc.label}</h3>
             <p className="text-slate-500 text-xs line-clamp-2 mt-2">{svc.desc}</p>
             <div className="mt-4 pt-4 border-t border-slate-100 flex justify-between items-center">
                <span className="text-xs font-bold text-slate-900">{svc.price || '—'}</span>
                <span className={`text-[9px] font-black uppercase px-2 py-0.5 rounded border ${svc.enabled !== false ? 'bg-emerald-50 text-emerald-600 border-emerald-100' : 'bg-red-50 text-red-600 border-red-100'}`}>{svc.enabled !== false ? 'Active' : 'Disabled'}</span>
             </div>
          </div>
        ))}
      </div>

      <AnimatePresence>
        {isEditing && currentSvc && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm overflow-y-auto">
             <div className="bg-white rounded-3xl shadow-2xl w-full max-w-2xl my-auto relative overflow-hidden animate-slide-up">
                <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-slate-50">
                   <h3 className="font-bold text-slate-800 uppercase tracking-wider text-sm">{currentSvc.id ? 'Edit' : 'New'} Service</h3>
                   <button onClick={() => setIsEditing(false)} className="text-slate-400"><X size={20}/></button>
                </div>
                <form onSubmit={handleSave} className="p-6 space-y-6 max-h-[75vh] overflow-y-auto no-scrollbar">
                   <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                      <div>
                        <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5">Service Name</label>
                        <input required value={currentSvc.label} onChange={e => setCurrentSvc({...currentSvc, label: e.target.value})} className="w-full p-3 border border-slate-200 rounded-xl bg-slate-50 focus:bg-white outline-none" />
                      </div>
                      <div>
                        <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5">Telugu Label</label>
                        <input value={currentSvc.label_te || ''} onChange={e => setCurrentSvc({...currentSvc, label_te: e.target.value})} className="w-full p-3 border border-slate-200 rounded-xl bg-slate-50 focus:bg-white outline-none" />
                      </div>
                      <div className="md:col-span-2">
                        <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5">Description</label>
                        <textarea required value={currentSvc.desc} onChange={e => setCurrentSvc({...currentSvc, desc: e.target.value})} className="w-full p-3 border border-slate-200 rounded-xl bg-slate-50 focus:bg-white outline-none resize-none" rows="2" />
                      </div>
                      <div>
                        <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5">Price / Fee</label>
                        <input value={currentSvc.price} onChange={e => setCurrentSvc({...currentSvc, price: e.target.value})} className="w-full p-3 border border-slate-200 rounded-xl bg-slate-50 focus:bg-white outline-none" />
                      </div>
                      <div>
                        <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5">Token Deposit (₹)</label>
                        <input type="number" value={currentSvc.tokenAmount || ''} onChange={e => setCurrentSvc({...currentSvc, tokenAmount: Number(e.target.value)})} className="w-full p-3 border border-slate-200 rounded-xl bg-slate-50 focus:bg-white outline-none" />
                      </div>
                   </div>
                   <div className="pt-4 border-t border-slate-100 flex gap-3">
                      <Button type="button" onClick={() => setIsEditing(false)} className="flex-1 bg-slate-100 text-slate-700 font-bold py-3.5 rounded-xl">Cancel</Button>
                      <Button type="submit" loading={saving} className="flex-1 bg-slate-900 text-white font-bold py-3.5 rounded-xl shadow-lg">Save Service</Button>
                   </div>
                </form>
             </div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
