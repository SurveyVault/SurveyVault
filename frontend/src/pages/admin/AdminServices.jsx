// import React, { useState, useEffect } from 'react';
// import { collection, query, onSnapshot, doc, deleteDoc, setDoc, addDoc, serverTimestamp } from 'firebase/firestore';
// import { db } from '../../services/firebase';
// import { Plus, Edit2, Trash2, Save, X, Server, ArrowLeft } from 'lucide-react';
// import Button from '../../components/common/Button';
// import { SERVICES } from '../../utils/constants';
// import { useNavigate } from 'react-router-dom';
// import { motion, AnimatePresence } from 'framer-motion';

// const DETAILS = {
//   topographical_survey: { 
//     desc: 'Detailed mapping of terrain and existing features.',
//     features: ['Contour generation', '3D terrain model', 'Spot levels', 'Drainage pattern analysis', 'CAD output'], duration: '5–12 days', price: 'Starting ₹10,000', image: '/images/services/Topologicalsurvey.jpg' 
//   },
//   building_survey: { 
//     desc: 'Comprehensive survey for building construction and layout.',
//     features: ['Site planning', 'Foundation layout', 'Structural supervision', 'Progress reporting', 'Completion certificate'], duration: 'Project-based', price: 'Custom quote', image: '/images/services/Building Survey.jpg' 
//   },
//   boundary: { 
//     desc: 'Accurate marking of property boundaries and legal limits.',
//     features: ['Physical stone marking', 'Coordinate recording', 'Legal boundary report', 'Neighbour coordination', 'Photographic evidence'], duration: '1–3 days', price: 'Starting ₹3,000', image: '/images/services/Boundary.jpg' 
//   },
//   road_survey: { 
//     desc: 'Specialized survey for road alignment and gradient.',
//     features: ['Centerline alignment', 'Cross-section levels', 'Gradient calculation', 'L-section profile', 'AutoCAD drawings'], duration: '5–10 days', price: 'Starting ₹8,000', image: '/images/services/Road Survey.jpg' 
//   },
//   layout_marking: { 
//     desc: 'Marking of plots and roads for new layouts.',
//     features: ['Plot division', 'Road network marking', 'Park & amenities marking', 'Pegging', 'Approval drawings'], duration: '3-7 days', price: 'Starting ₹6,000', image: '/images/services/Layout Marking (NHSH).jpg' 
//   },
//   canal_survey: { 
//     desc: 'Surveying for canal alignment and water flow.',
//     features: ['Catchment area mapping', 'Flow analysis', 'Alignment mapping', 'Cross drainage works', 'L-section levels'], duration: '4–8 days', price: 'Starting ₹6,000', image: '/images/services/Canal Survey.jpg' 
//   },
//   levelling: { 
//     desc: 'Determination of elevation differences across a site.',
//     features: ['Grid levelling', 'Earthwork volume', 'Cut & fill calculation', 'Platform levelling', 'Contour generation'], duration: '2-5 days', price: 'Starting ₹4,000', image: '/images/services/Levelling.jpg' 
//   },
//   contour_survey: { 
//     desc: 'Detailed mapping of land surface elevations.',
//     features: ['Contour mapping', 'Slope analysis', 'Drainage planning', 'Digital Elevation Model', 'CAD drawings'], duration: '3-6 days', price: 'Starting ₹5,000', image: '/images/services/Contour Survey.jpg' 
//   },
//   setting_out_work: { 
//     desc: 'Transferring design plans to the actual ground.',
//     features: ['Column marking', 'Trench layout', 'Pile coordinate setting', 'Grid line establishment', 'Verification'], duration: '1-4 days', price: 'Starting ₹3,000', image: '/images/services/Setting Out Work.jpg' 
//   },
//   railway_survey: { 
//     desc: 'Specialized surveying for railway track alignment.',
//     features: ['Route alignment', 'Curve setting', 'Gradient analysis', 'Bridge/culvert mapping', 'Track levelling'], duration: '10-30 days', price: 'Custom quote', image: '/images/services/Railway Survey.jpg' 
//   },
//   mining_survey: { 
//     desc: 'Survey operations for surface and underground mining.',
//     features: ['Stockpile volume', 'Pit boundary marking', 'Bench profiling', 'Lease boundary', 'Topographical update'], duration: '7-15 days', price: 'Custom quote', image: '/images/services/Mining Survey.jpg' 
//   },
//   column_marking: { 
//     desc: 'Precise marking of building columns on site.',
//     features: ['Total station marking', 'Center line establishment', 'Grid pegging', 'Diagonal check', 'Handover report'], duration: '1-2 days', price: 'Starting ₹2,500', image: '/images/services/Column Marking.jpg' 
//   }
// };

// export default function AdminServices() {
//   const [services, setServices] = useState([]);
//   const [loading, setLoading] = useState(true);
//   const navigate = useNavigate();

//   const [isEditing, setIsEditing] = useState(false);
//   const [currentSvc, setCurrentSvc] = useState(null);
  
//   const [saving, setSaving] = useState(false);

//   const [categories, setCategories] = useState(["General Services", "Premium & Support"]);
//   const [activeCategory, setActiveCategory] = useState('All');
//   const [showCatModal, setShowCatModal] = useState(false);
//   const [showDefaultModal, setShowDefaultModal] = useState(false);
//   const [newCatName, setNewCatName] = useState('');
//   const [savingCat, setSavingCat] = useState(false);

//   useEffect(() => {
//     const unsub = onSnapshot(doc(db, 'settings', 'service_categories'), async (docSnap) => {
//       if (docSnap.exists() && docSnap.data().categories) {
//         setCategories(docSnap.data().categories);
//       } else {
//         try {
//           await setDoc(doc(db, 'settings', 'service_categories'), {
//             categories: ["General Services", "Premium & Support"]
//           });
//         } catch (err) {
//           console.error("Failed to initialize categories:", err);
//         }
//       }
//     });
//     return () => unsub();
//   }, []);

//   useEffect(() => {
//     const q = query(collection(db, 'services'));
//     const unsub = onSnapshot(q, (snap) => {
//       const data = snap.docs.map(d => ({ id: d.id, ...d.data() }));
//       data.sort((a, b) => {
//         if (a.order !== undefined && b.order !== undefined) return a.order - b.order;
//         return (a.label || '').localeCompare(b.label || '');
//       });
//       setServices(data);
//       setLoading(false);
//     }, (error) => {
//       console.error("Error fetching admin services:", error);
//       setLoading(false);
//     });
//     return () => unsub();
//   }, []);

//   const handleEdit = (svc = null) => {
//     if (svc) {
//       setCurrentSvc({ 
//         ...svc, 
//         features: svc.features?.join(', ') || '',
//         subservices: svc.subservices?.join(', ') || ''
//       });
//     } else {
//       setCurrentSvc({
//         label: '', label_te: '', desc: '', desc_te: '', price: '', category: '',
//         duration: '', features: '', subservices: '', icon: '🌟', image: '', order: services.length, enabled: true
//       });
//     }
//     setIsEditing(true);
//   };

//   const handleSave = async (e) => {
//     e.preventDefault();
//     setSaving(true);
//     try {
//       const dataToSave = {
//         ...currentSvc,
//         features: currentSvc.features ? currentSvc.features.split(',').map(f => f.trim()).filter(Boolean) : [],
//         subservices: currentSvc.subservices ? currentSvc.subservices.split(',').map(f => f.trim()).filter(Boolean) : [],
//         updatedAt: serverTimestamp()
//       };
      
//       if (currentSvc.id) {
//         const { id, ...rest } = dataToSave;
//         await setDoc(doc(db, 'services', id), rest, { merge: true });
//       } else {
//         await addDoc(collection(db, 'services'), { ...dataToSave, createdAt: serverTimestamp() });
//       }
//       setIsEditing(false);
//       setCurrentSvc(null);
//     } catch (err) {
//       console.error(err);
//       alert('Failed to save service.');
//     } finally {
//       setSaving(false);
//     }
//   };

//   const handleDelete = async (id) => {
//     if (!window.confirm('Are you sure you want to delete this service?')) return;
//     try {
//       await deleteDoc(doc(db, 'services', id));
//     } catch (err) {
//       console.error(err);
//       alert('Failed to delete service.');
//     }
//   };

//   const handleSeedDefaults = async () => {
//     try {
//       const defaultData = SERVICES.map((svc, index) => ({
//         id: svc.id,
//         label: svc.label,
//         label_te: svc.label_te,
//         order: index,
//         ...DETAILS[svc.id]
//       }));

//       for (const svc of defaultData) {
//         const { id, ...rest } = svc;
//         await setDoc(doc(db, 'services', id), { ...rest, createdAt: serverTimestamp() }, { merge: true });
//       }
//       alert('Default services seeded successfully!');
//     } catch (err) {
//       console.error(err);
//       alert('Failed to seed services.');
//     }
//   };

//   const handleAddCategory = async (e) => {
//     e.preventDefault();
//     const catToAdd = newCatName.trim();
//     if (!catToAdd) return;
//     if (categories.includes(catToAdd)) {
//        alert('Category already exists!');
//        return;
//     }
//     setSavingCat(true);
//     try {
//       const updatedCats = [...categories, catToAdd];
//       await setDoc(doc(db, 'settings', 'service_categories'), { categories: updatedCats });
//       setNewCatName('');
//     } catch (err) {
//       alert('Failed to add category');
//     } finally {
//       setSavingCat(false);
//     }
//   };

//   const handleDeleteCategory = async (catToDelete) => {
//     if (categories.length <= 1) {
//        alert('You must keep at least one category.');
//        return;
//     }
//     if (!window.confirm(`Are you sure you want to delete the category "${catToDelete}"? Services with this category will keep it until edited.`)) return;
//     setSavingCat(true);
//     try {
//       const updatedCats = categories.filter(c => c !== catToDelete);
//       await setDoc(doc(db, 'settings', 'service_categories'), { categories: updatedCats });
//     } catch (err) {
//       alert('Failed to delete category');
//     } finally {
//       setSavingCat(false);
//     }
//   };

//   if (loading) return <div className="p-20 text-center font-bold text-slate-400">Loading Services...</div>;

//   return (
//     <div className="p-4 md:p-8 space-y-6 max-w-6xl mx-auto pb-24">
//       {/* Header */}
//       <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
//         <div className="flex items-center gap-3">
//            <button onClick={() => navigate(-1)} className="p-2 bg-slate-100 hover:bg-slate-200 rounded-xl transition-all"><ArrowLeft size={20}/></button>
//            <div>
//               <h1 className="text-2xl font-black text-slate-900 tracking-tight">Survey <span className="text-amber-500">Services</span></h1>
//               <p className="text-slate-500 text-xs font-bold uppercase tracking-widest mt-0.5">Platform Catalog</p>
//            </div>
//         </div>
//         <div className="flex gap-2">
//           <Button onClick={() => setShowCatModal(true)} className="bg-slate-100 hover:bg-slate-200 text-slate-700 h-10 px-4 rounded-xl hidden sm:flex items-center">
//              Manage Categories
//           </Button>
//           <Button onClick={() => setShowDefaultModal(true)} className="bg-slate-100 hover:bg-slate-200 text-slate-700 h-10 px-4 rounded-xl">
//              <Server size={16} className="sm:mr-2" /> <span className="hidden sm:inline">Default</span>
//           </Button>
//           <Button onClick={() => handleEdit()} className="bg-amber-500 hover:bg-amber-600 text-white h-10 px-4 rounded-xl">
//             <Plus size={16} className="sm:mr-2" /> <span className="hidden sm:inline">Add</span>
//           </Button>
//         </div>
//       </div>

//       {/* Filter Tabs */}
//       <div className="flex gap-2 overflow-x-auto pb-4 no-scrollbar mb-2">
//         {[...categories, 'All'].map((cat) => (
//           <button key={cat} onClick={() => setActiveCategory(cat)}
//             className={`px-5 py-2.5 rounded-xl text-sm font-bold whitespace-nowrap transition-all border shadow-sm shrink-0 ${
//               activeCategory === cat 
//                 ? 'bg-slate-900 text-white border-slate-900' 
//                 : 'bg-white border-slate-200 text-slate-500 hover:text-slate-900 hover:bg-slate-50'
//             }`}>
//             {cat}
//           </button>
//         ))}
//       </div>

//       <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
//         {services
//           .filter(svc => activeCategory === 'All' || (svc.category || 'General Services') === activeCategory)
//           .map(svc => (
//           <div key={svc.id} className="group bg-white rounded-3xl border border-slate-200 overflow-hidden shadow-sm hover:shadow-xl transition-all relative p-6">
//              <div className="flex items-start justify-between mb-4">
//                 <div className="w-14 h-14 rounded-2xl bg-amber-50 flex items-center justify-center text-2xl group-hover:scale-110 group-hover:rotate-6 transition-transform">{svc.icon || '🌟'}</div>
//                 <div className="flex gap-1">
//                    <button onClick={() => handleEdit(svc)} className="p-2 text-slate-400 hover:text-amber-600 hover:bg-slate-50 rounded-lg"><Edit2 size={16}/></button>
//                    <button onClick={() => handleDelete(svc.id)} className="p-2 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg"><Trash2 size={16}/></button>
//                 </div>
//              </div>
//              <h3 className="font-extrabold text-slate-900 group-hover:text-amber-600 transition-colors">{svc.label}</h3>
//              <span className="inline-block mt-1 bg-slate-100 text-slate-600 text-[9px] font-bold uppercase tracking-widest px-2 py-0.5 rounded border border-slate-200">
//                {svc.category || 'General'}
//              </span>
//              <p className="text-slate-500 text-xs line-clamp-2 mt-2">{svc.desc}</p>
//              <div className="mt-4 pt-4 border-t border-slate-100 flex justify-between items-center">
//                 <span className="text-xs font-bold text-slate-900">{svc.price || '—'}</span>
//                 <span className={`text-[9px] font-black uppercase px-2 py-0.5 rounded border ${svc.enabled !== false ? 'bg-emerald-50 text-emerald-600 border-emerald-100' : 'bg-red-50 text-red-600 border-red-100'}`}>{svc.enabled !== false ? 'Active' : 'Disabled'}</span>
//              </div>
//           </div>
//         ))}
//       </div>

//       <AnimatePresence>
//         {isEditing && currentSvc && (
//           <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm overflow-y-auto">
//              <div className="bg-white rounded-3xl shadow-2xl w-full max-w-2xl my-auto relative overflow-hidden animate-slide-up">
//                 <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-slate-50">
//                    <h3 className="font-bold text-slate-800 uppercase tracking-wider text-sm">{currentSvc.id ? 'Edit' : 'New'} Service</h3>
//                    <button onClick={() => setIsEditing(false)} className="text-slate-400"><X size={20}/></button>
//                 </div>
//                 <form onSubmit={handleSave} autoComplete="off" className="p-6 space-y-6 max-h-[75vh] overflow-y-auto no-scrollbar">
//                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
//                       <div>
//                         <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5">Service Name</label>
//                         <input required value={currentSvc.label} onChange={e => setCurrentSvc({...currentSvc, label: e.target.value})} className="w-full p-3 border border-slate-200 rounded-xl bg-slate-50 focus:bg-white outline-none" />
//                       </div>
//                       <div>
//                         <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5">Telugu Label</label>
//                         <input value={currentSvc.label_te || ''} onChange={e => setCurrentSvc({...currentSvc, label_te: e.target.value})} className="w-full p-3 border border-slate-200 rounded-xl bg-slate-50 focus:bg-white outline-none" />
//                       </div>
//                       <div>
//                         <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5">Category</label>
//                         <select required value={currentSvc.category || ''} onChange={e => setCurrentSvc({...currentSvc, category: e.target.value})} className="w-full p-3 border border-slate-200 rounded-xl bg-slate-50 focus:bg-white outline-none cursor-pointer">
//                            <option value="" disabled>Select a Category</option>
//                            {categories.map(cat => (
//                              <option key={cat} value={cat}>{cat}</option>
//                            ))}
//                         </select>
//                       </div>
//                       <div className="md:col-span-1">
//                         <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5">Description</label>
//                         <textarea value={currentSvc.desc || ''} onChange={e => setCurrentSvc({...currentSvc, desc: e.target.value})} className="w-full p-3 border border-slate-200 rounded-xl bg-slate-50 focus:bg-white outline-none resize-none" rows="2" />
//                       </div>
//                       <div>
//                         <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5">Price / Fee</label>
//                         <input value={currentSvc.price} onChange={e => setCurrentSvc({...currentSvc, price: e.target.value})} className="w-full p-3 border border-slate-200 rounded-xl bg-slate-50 focus:bg-white outline-none" />
//                       </div>
//                       <div>
//                         <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5">Token Deposit (₹)</label>
//                         <input type="number" value={currentSvc.tokenAmount || ''} onChange={e => setCurrentSvc({...currentSvc, tokenAmount: Number(e.target.value)})} className="w-full p-3 border border-slate-200 rounded-xl bg-slate-50 focus:bg-white outline-none" />
//                       </div>
//                       <div className="md:col-span-2">
//                         <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5">Subservices (Comma Separated)</label>
//                         <textarea value={currentSvc.subservices || ''} onChange={e => setCurrentSvc({...currentSvc, subservices: e.target.value})} placeholder="e.g. Property Marking, Boundary Verification, Fencing" className="w-full p-3 border border-slate-200 rounded-xl bg-slate-50 focus:bg-white outline-none resize-none" rows="2" />
//                       </div>
//                    </div>
//                    <div className="pt-4 border-t border-slate-100 flex gap-3">
//                       <Button type="button" onClick={() => setIsEditing(false)} className="flex-1 bg-slate-100 text-slate-700 font-bold py-3.5 rounded-xl">Cancel</Button>
//                       <Button type="submit" loading={saving} className="flex-1 bg-slate-900 text-white font-bold py-3.5 rounded-xl shadow-lg">Save Service</Button>
//                    </div>
//                 </form>
//              </div>
//           </div>
//         )}
//       </AnimatePresence>

//       <AnimatePresence>
//         {showCatModal && (
//           <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm overflow-y-auto">
//              <div className="bg-white rounded-3xl shadow-2xl w-full max-w-md my-auto relative overflow-hidden animate-slide-up flex flex-col max-h-[90vh]">
//                 <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-slate-50 shrink-0">
//                    <h3 className="font-bold text-slate-800 uppercase tracking-wider text-sm">Manage Categories</h3>
//                    <button onClick={() => setShowCatModal(false)} className="text-slate-400 hover:text-slate-600"><X size={20}/></button>
//                 </div>
                
//                 <div className="p-6 flex-1 flex flex-col min-h-0">
//                   <form onSubmit={handleAddCategory} autoComplete="off" className="flex gap-2 mb-6 shrink-0">
//                     <input 
//                       required value={newCatName} onChange={e => setNewCatName(e.target.value)}
//                       className="flex-1 p-3 border border-slate-200 rounded-xl bg-slate-50 focus:bg-white outline-none"
//                       placeholder="e.g. New Category" disabled={savingCat}
//                     />
//                     <Button type="submit" loading={savingCat} className="bg-amber-500 text-white px-4 rounded-xl font-bold">
//                       Add
//                     </Button>
//                   </form>
                  
//                   <p className="text-[10px] font-black uppercase tracking-wider text-slate-400 mb-2.5">Available Categories</p>
//                   <div className="flex-1 overflow-y-auto no-scrollbar space-y-2 pr-1">
//                     {categories.map(cat => (
//                       <div key={cat} className="flex items-center justify-between p-3 bg-slate-50 border border-slate-200/60 rounded-xl">
//                         <span className="text-sm font-bold text-slate-700">{cat}</span>
//                         <button onClick={() => handleDeleteCategory(cat)} disabled={savingCat} className="text-slate-400 hover:text-red-500 p-1.5"><Trash2 size={14} /></button>
//                       </div>
//                     ))}
//                   </div>
//                 </div>

//                 <div className="p-4 border-t border-slate-100 bg-slate-50 shrink-0 flex justify-end">
//                   <Button onClick={() => setShowCatModal(false)} className="px-6 bg-white border border-slate-200 text-slate-600 font-bold py-2.5 rounded-xl">Close</Button>
//                 </div>
//              </div>
//           </div>
//         )}
//       </AnimatePresence>

//       <AnimatePresence>
//         {showDefaultModal && (
//           <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm overflow-y-auto">
//              <div className="bg-white rounded-3xl shadow-2xl w-full max-w-md my-auto relative overflow-hidden animate-slide-up flex flex-col">
//                 <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-amber-50 shrink-0">
//                    <h3 className="font-bold text-amber-800 uppercase tracking-wider text-sm flex items-center gap-2">
//                      <Server size={16} className="text-amber-600"/>
//                      Load Default Services
//                    </h3>
//                    <button onClick={() => setShowDefaultModal(false)} className="text-amber-600/50 hover:text-amber-600"><X size={20}/></button>
//                 </div>
                
//                 <div className="p-6 flex-1 flex flex-col min-h-0 space-y-4">
//                   <p className="text-sm text-slate-600 leading-relaxed font-medium">
//                     Are you sure you want to load the default service templates?
//                   </p>
//                   <div className="bg-slate-50 p-4 rounded-xl border border-slate-100 text-xs text-slate-500 leading-relaxed">
//                     This action will seed the database with pre-configured survey services (e.g., Topographical Survey, Boundary Survey). This is useful if you are setting up the platform for the first time or want to restore missing standard services.
//                     <br/><br/>
//                     <strong className="text-amber-600">Note:</strong> Existing services will not be deleted, but any default service that you previously modified might be overwritten with its original template.
//                   </div>
//                 </div>

//                 <div className="p-4 border-t border-slate-100 bg-slate-50 shrink-0 flex justify-end gap-3">
//                   <Button onClick={() => setShowDefaultModal(false)} className="px-5 bg-white border border-slate-200 text-slate-600 font-bold py-2.5 rounded-xl">Cancel</Button>
//                   <Button onClick={() => { setShowDefaultModal(false); handleSeedDefaults(); }} className="px-5 bg-amber-500 hover:bg-amber-600 text-white font-bold py-2.5 rounded-xl shadow-md">Confirm</Button>
//                 </div>
//              </div>
//           </div>
//         )}
//       </AnimatePresence>
//     </div>
//   );
// }











import React, { useState, useEffect } from 'react';
import { collection, query, onSnapshot, doc, deleteDoc, setDoc, addDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../../services/firebase';
import useAuth from '../../hooks/useAuth';
import { isMasterAdmin } from '../../utils/masterAccess';
import { Plus, Edit2, Trash2, Save, X, Server, ArrowLeft, Lock } from 'lucide-react';
import Button from '../../components/common/Button';
import { SERVICES } from '../../utils/constants';
import { LEGACY_SERVICES } from '../../components/client/ServiceCard';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence } from 'framer-motion';

const DETAILS = {
  topographical_survey: {
    desc: 'Detailed mapping of terrain and existing features.',
    features: ['Contour generation', '3D terrain model', 'Spot levels', 'Drainage pattern analysis', 'CAD output'], duration: '5–12 days', price: 'Starting ₹10,000', amount: 10000, image: '/images/services/Topologicalsurvey.jpg'
  },
  building_survey: {
    desc: 'Comprehensive survey for building construction and layout.',
    features: ['Site planning', 'Foundation layout', 'Structural supervision', 'Progress reporting', 'Completion certificate'], duration: 'Project-based', price: 'Custom quote', amount: 0, image: '/images/services/Building Survey.jpg'
  },
  boundary: {
    desc: 'Accurate marking of property boundaries and legal limits.',
    features: ['Physical stone marking', 'Coordinate recording', 'Legal boundary report', 'Neighbour coordination', 'Photographic evidence'], duration: '1–3 days', price: 'Starting ₹3,000', amount: 3000, image: '/images/services/Boundary.jpg'
  },
  road_survey: {
    desc: 'Specialized survey for road alignment and gradient.',
    features: ['Centerline alignment', 'Cross-section levels', 'Gradient calculation', 'L-section profile', 'AutoCAD drawings'], duration: '5–10 days', price: 'Starting ₹8,000', amount: 8000, image: '/images/services/Road Survey.jpg'
  },
  layout_marking: {
    desc: 'Marking of plots and roads for new layouts.',
    features: ['Plot division', 'Road network marking', 'Park & amenities marking', 'Pegging', 'Approval drawings'], duration: '3-7 days', price: 'Starting ₹6,000', amount: 6000, image: '/images/services/Layout Marking (NHSH).jpg'
  },
  canal_survey: {
    desc: 'Surveying for canal alignment and water flow.',
    features: ['Catchment area mapping', 'Flow analysis', 'Alignment mapping', 'Cross drainage works', 'L-section levels'], duration: '4–8 days', price: 'Starting ₹6,000', amount: 6000, image: '/images/services/Canal Survey.jpg'
  },
  levelling: {
    desc: 'Determination of elevation differences across a site.',
    features: ['Grid levelling', 'Earthwork volume', 'Cut & fill calculation', 'Platform levelling', 'Contour generation'], duration: '2-5 days', price: 'Starting ₹4,000', amount: 4000, image: '/images/services/Levelling.jpg'
  },
  contour_survey: {
    desc: 'Detailed mapping of land surface elevations.',
    features: ['Contour mapping', 'Slope analysis', 'Drainage planning', 'Digital Elevation Model', 'CAD drawings'], duration: '3-6 days', price: 'Starting ₹5,000', amount: 5000, image: '/images/services/Contour Survey.jpg'
  },
  setting_out_work: {
    desc: 'Transferring design plans to the actual ground.',
    features: ['Column marking', 'Trench layout', 'Pile coordinate setting', 'Grid line establishment', 'Verification'], duration: '1-4 days', price: 'Starting ₹3,000', amount: 3000, image: '/images/services/Setting Out Work.jpg'
  },
  railway_survey: {
    desc: 'Specialized surveying for railway track alignment.',
    features: ['Route alignment', 'Curve setting', 'Gradient analysis', 'Bridge/culvert mapping', 'Track levelling'], duration: '10-30 days', price: 'Custom quote', amount: 0, image: '/images/services/Railway Survey.jpg'
  },
  mining_survey: {
    desc: 'Survey operations for surface and underground mining.',
    features: ['Stockpile volume', 'Pit boundary marking', 'Bench profiling', 'Lease boundary', 'Topographical update'], duration: '7-15 days', price: 'Custom quote', amount: 0, image: '/images/services/Mining Survey.jpg'
  },
  column_marking: {
    desc: 'Precise marking of building columns on site.',
    features: ['Total station marking', 'Center line establishment', 'Grid pegging', 'Diagonal check', 'Handover report'], duration: '1-2 days', price: 'Starting ₹2,500', amount: 2500, image: '/images/services/Column Marking.jpg'
  }
};

const EMPTY_SERVICE = {
  label: '', label_te: '', desc: '', desc_te: '', price: '', amount: 0,
  cgstPercent: 9, sgstPercent: 9, category: '', duration: '', features: '',
  subservices: '', icon: '🌟', image: '', order: 0, enabled: true
};

function moneyPreview(amount, cgstPercent, sgstPercent) {
  const base = Number(amount) || 0;
  const cgst = base * (Number(cgstPercent) || 0) / 100;
  const sgst = base * (Number(sgstPercent) || 0) / 100;
  return { base, cgst, sgst, total: base + cgst + sgst };
}

export default function AdminServices() {
  const { user } = useAuth();
  const canEdit = isMasterAdmin(user);
  const [services, setServices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const navigate = useNavigate();
  const [isEditing, setIsEditing] = useState(false);
  const [currentSvc, setCurrentSvc] = useState(null);
  const [saving, setSaving] = useState(false);
  const [categories, setCategories] = useState(['General Services', 'Premium & Support']);
  const [activeCategory, setActiveCategory] = useState('All');
  const [showCatModal, setShowCatModal] = useState(false);
  const [showDefaultModal, setShowDefaultModal] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [savingCat, setSavingCat] = useState(false);

  useEffect(() => {
    const unsub = onSnapshot(doc(db, 'settings', 'service_categories'), async (docSnap) => {
      if (docSnap.exists() && docSnap.data().categories) {
        setCategories(docSnap.data().categories);
      } else if (canEdit) {
        try {
          await setDoc(doc(db, 'settings', 'service_categories'), {
            categories: ['General Services', 'Premium & Support', 'Real Estate']
          });
        } catch (err) {
          console.error('Failed to initialize categories:', err);
        }
      }
    });
    return () => unsub();
  }, [canEdit]);

  useEffect(() => {
    const q = query(collection(db, 'services'));
    const unsub = onSnapshot(q, (snap) => {
      const data = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      data.sort((a, b) => {
        if (a.order !== undefined && b.order !== undefined) return a.order - b.order;
        return (a.label || '').localeCompare(b.label || '');
      });
      setServices(data);
      setLoadError('');
      setLoading(false);
    }, (error) => {
      console.error('Error fetching admin services:', error);
      setLoadError(error.code || error.message || 'Could not load services');
      setLoading(false);
    });
    return () => unsub();
  }, []);

  const handleEdit = (svc = null) => {
    if (!canEdit) return;
    if (svc) {
      setCurrentSvc({
        ...EMPTY_SERVICE,
        ...svc,
        amount: Number(svc.amount) || 0,
        cgstPercent: svc.cgstPercent ?? 9,
        sgstPercent: svc.sgstPercent ?? 9,
        enabled: svc.enabled !== false,
        features: Array.isArray(svc.features) ? svc.features.join(', ') : (svc.features || ''),
        subservices: Array.isArray(svc.subservices) ? svc.subservices.join(', ') : (svc.subservices || '')
      });
    } else {
      setCurrentSvc({ ...EMPTY_SERVICE, order: services.length, category: categories[0] || '' });
    }
    setIsEditing(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!canEdit) return;
    setSaving(true);
    try {
      const preview = moneyPreview(currentSvc.amount, currentSvc.cgstPercent, currentSvc.sgstPercent);
      const dataToSave = {
        label: (currentSvc.label || '').trim(),
        label_te: currentSvc.label_te || '',
        desc: currentSvc.desc || '',
        desc_te: currentSvc.desc_te || '',
        category: currentSvc.category || 'General Services',
        price: currentSvc.price || (preview.base ? `₹${preview.total.toLocaleString('en-IN')} incl. tax` : ''),
        amount: preview.base,
        cgstPercent: Number(currentSvc.cgstPercent) || 0,
        sgstPercent: Number(currentSvc.sgstPercent) || 0,
        tokenAmount: Number(currentSvc.tokenAmount) || 0,
        duration: currentSvc.duration || '',
        icon: currentSvc.icon || '🌟',
        image: currentSvc.image || '',
        order: Number(currentSvc.order) || 0,
        enabled: currentSvc.enabled !== false,
        features: currentSvc.features ? String(currentSvc.features).split(',').map(f => f.trim()).filter(Boolean) : [],
        subservices: currentSvc.subservices ? String(currentSvc.subservices).split(',').map(f => f.trim()).filter(Boolean) : [],
        updatedAt: serverTimestamp()
      };
      if (currentSvc.id) {
        await setDoc(doc(db, 'services', currentSvc.id), dataToSave, { merge: true });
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
    if (!canEdit) return;
    if (!window.confirm('Are you sure you want to delete this service?')) return;
    try {
      await deleteDoc(doc(db, 'services', id));
    } catch (err) {
      console.error(err);
      alert('Failed to delete service.');
    }
  };

  const handleSeedDefaults = async () => {
    if (!canEdit) return;
    try {
      const surveyDefaults = SERVICES.map((svc, index) => ({
        id: svc.id,
        label: svc.label,
        label_te: svc.label_te,
        order: index,
        category: 'General Services',
        enabled: true,
        cgstPercent: 9,
        sgstPercent: 9,
        icon: '🌟',
        ...(DETAILS[svc.id] || {})
      }));
      const legacyDefaults = LEGACY_SERVICES.map((svc, index) => ({
        id: svc.id,
        label: svc.title,
        label_te: svc.titleTelugu,
        desc: svc.description,
        desc_te: svc.descriptionTelugu,
        icon: svc.icon,
        gradient: svc.gradient,
        tag: svc.tag || '',
        tagColor: svc.tagColor || '',
        category: 'General Services',
        enabled: true,
        amount: 0,
        cgstPercent: 9,
        sgstPercent: 9,
        price: '',
        order: 100 + index
      }));
      for (const svc of [...surveyDefaults, ...legacyDefaults]) {
        const { id, ...rest } = svc;
        await setDoc(doc(db, 'services', id), { ...rest, createdAt: serverTimestamp() }, { merge: true });
      }
      alert('Defaults merged. Re-check prices on any service you had already customised.');
    } catch (err) {
      console.error(err);
      alert('Failed to seed services.');
    }
  };

  const handleAddCategory = async (e) => {
    e.preventDefault();
    if (!canEdit) return;
    const catToAdd = newCatName.trim();
    if (!catToAdd) return;
    if (categories.includes(catToAdd)) {
      alert('Category already exists!');
      return;
    }
    setSavingCat(true);
    try {
      await setDoc(doc(db, 'settings', 'service_categories'), { categories: [...categories, catToAdd] });
      setNewCatName('');
    } catch (err) {
      alert('Failed to add category');
    } finally {
      setSavingCat(false);
    }
  };

  const handleDeleteCategory = async (catToDelete) => {
    if (!canEdit) return;
    if (categories.length <= 1) {
      alert('You must keep at least one category.');
      return;
    }
    if (!window.confirm(`Delete the category "${catToDelete}"? Services keep their category text until you edit them.`)) return;
    setSavingCat(true);
    try {
      await setDoc(doc(db, 'settings', 'service_categories'), { categories: categories.filter(c => c !== catToDelete) });
    } catch (err) {
      alert('Failed to delete category');
    } finally {
      setSavingCat(false);
    }
  };

  const visible = services.filter(svc => {
    if (activeCategory === 'All') return true;
    if (activeCategory === 'Uncategorised') return !svc.category;
    return (svc.category || '') === activeCategory;
  });

  if (loading) return <div className="p-20 text-center font-bold text-slate-400">Loading Services...</div>;

  const preview = currentSvc ? moneyPreview(currentSvc.amount, currentSvc.cgstPercent, currentSvc.sgstPercent) : null;

  return (
    <div className="p-4 md:p-8 space-y-6 max-w-6xl mx-auto pb-24">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button onClick={() => navigate(-1)} className="p-2 bg-slate-100 hover:bg-slate-200 rounded-xl transition-all"><ArrowLeft size={20}/></button>
          <div>
            <h1 className="text-2xl font-black text-slate-900 tracking-tight">Survey <span className="text-amber-500">Services</span></h1>
            <p className="text-slate-500 text-xs font-bold uppercase tracking-widest mt-0.5">
              {services.length} in database · same list the client sees
            </p>
          </div>
        </div>
        {canEdit ? (
          <div className="flex gap-2">
            <Button onClick={() => setShowCatModal(true)} className="bg-slate-100 hover:bg-slate-200 text-slate-700 h-10 px-4 rounded-xl hidden sm:flex items-center">
              Manage Categories
            </Button>
            <Button onClick={() => setShowDefaultModal(true)} className="bg-slate-100 hover:bg-slate-200 text-slate-700 h-10 px-4 rounded-xl">
              <Server size={16} className="sm:mr-2" /> <span className="hidden sm:inline">Default</span>
            </Button>
            <Button onClick={() => handleEdit()} className="bg-amber-500 hover:bg-amber-600 text-white h-10 px-4 rounded-xl">
              <Plus size={16} className="sm:mr-2" /> <span className="hidden sm:inline">Add</span>
            </Button>
          </div>
        ) : (
          <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500 bg-slate-100 px-3 py-2 rounded-xl">
            <Lock size={14} /> View only · Master Admin can edit
          </div>
        )}
      </div>

      {loadError && (
        <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          Services did not load ({loadError}). Check Firestore rules for services: read allowed, write only for admin.
        </div>
      )}

      <div className="flex gap-2 overflow-x-auto pb-4 no-scrollbar mb-2">
        {['All', 'Uncategorised', ...categories].map((cat) => (
          <button key={cat} onClick={() => setActiveCategory(cat)}
            className={`px-5 py-2.5 rounded-xl text-sm font-bold whitespace-nowrap transition-all border shadow-sm shrink-0 ${
              activeCategory === cat
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white border-slate-200 text-slate-500 hover:text-slate-900 hover:bg-slate-50'
            }`}>
            {cat}
          </button>
        ))}
      </div>

      {visible.length === 0 && (
        <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <p className="font-bold text-slate-800">No services in this view.</p>
          <p className="text-sm text-slate-500 mt-1">Choose All, or load defaults.</p>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {visible.map(svc => {
          const tax = moneyPreview(svc.amount, svc.cgstPercent ?? 9, svc.sgstPercent ?? 9);
          return (
            <div key={svc.id} className="group bg-white rounded-3xl border border-slate-200 overflow-hidden shadow-sm hover:shadow-xl transition-all relative p-6">
              <div className="flex items-start justify-between mb-4">
                <div className="w-14 h-14 rounded-2xl bg-amber-50 flex items-center justify-center text-2xl">{svc.icon || '🌟'}</div>
                {canEdit && (
                  <div className="flex gap-1">
                    <button type="button" onClick={() => handleEdit(svc)} className="p-2 text-slate-400 hover:text-amber-600 hover:bg-slate-50 rounded-lg"><Edit2 size={16}/></button>
                    <button type="button" onClick={() => handleDelete(svc.id)} className="p-2 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg"><Trash2 size={16}/></button>
                  </div>
                )}
              </div>
              <h3 className="font-extrabold text-slate-900">{svc.label}</h3>
              <span className="inline-block mt-1 bg-slate-100 text-slate-600 text-[9px] font-bold uppercase tracking-widest px-2 py-0.5 rounded border border-slate-200">
                {svc.category || 'Uncategorised'}
              </span>
              <p className="text-slate-500 text-xs line-clamp-2 mt-2">{svc.desc}</p>
              <div className="mt-4 pt-4 border-t border-slate-100 flex justify-between items-center gap-2">
                <div>
                  <span className="text-xs font-bold text-slate-900">{svc.price || (tax.base ? `₹${tax.total.toLocaleString('en-IN')}` : '—')}</span>
                  {tax.base > 0 && (
                    <p className="text-[10px] text-slate-400 mt-0.5">Base ₹{tax.base.toLocaleString('en-IN')} + CGST {svc.cgstPercent ?? 9}% + SGST {svc.sgstPercent ?? 9}%</p>
                  )}
                </div>
                <span className={`text-[9px] font-black uppercase px-2 py-0.5 rounded border ${svc.enabled !== false ? 'bg-emerald-50 text-emerald-600 border-emerald-100' : 'bg-red-50 text-red-600 border-red-100'}`}>{svc.enabled !== false ? 'Active' : 'Disabled'}</span>
              </div>
            </div>
          );
        })}
      </div>

      <AnimatePresence>
        {isEditing && currentSvc && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm overflow-y-auto">
            <div className="bg-white rounded-3xl shadow-2xl w-full max-w-2xl my-auto relative overflow-hidden">
              <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-slate-50">
                <h3 className="font-bold text-slate-800 uppercase tracking-wider text-sm">{currentSvc.id ? 'Edit' : 'New'} Service</h3>
                <button type="button" onClick={() => setIsEditing(false)} className="text-slate-400"><X size={20}/></button>
              </div>
              <form onSubmit={handleSave} autoComplete="off" className="p-6 space-y-6 max-h-[75vh] overflow-y-auto">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  <div>
                    <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5">Service Name</label>
                    <input required value={currentSvc.label} onChange={e => setCurrentSvc({...currentSvc, label: e.target.value})} className="w-full p-3 border border-slate-200 rounded-xl bg-slate-50 focus:bg-white outline-none" />
                  </div>
                  <div>
                    <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5">Telugu Label</label>
                    <input value={currentSvc.label_te || ''} onChange={e => setCurrentSvc({...currentSvc, label_te: e.target.value})} className="w-full p-3 border border-slate-200 rounded-xl bg-slate-50 focus:bg-white outline-none" />
                  </div>
                  <div>
                    <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5">Category</label>
                    <select required value={currentSvc.category || ''} onChange={e => setCurrentSvc({...currentSvc, category: e.target.value})} className="w-full p-3 border border-slate-200 rounded-xl bg-slate-50 focus:bg-white outline-none cursor-pointer">
                      <option value="" disabled>Select a Category</option>
                      {categories.map(cat => <option key={cat} value={cat}>{cat}</option>)}
                    </select>
                  </div>
                  <div className="flex items-end">
                    <label className="flex items-center gap-2 text-sm font-bold text-slate-700">
                      <input type="checkbox" checked={currentSvc.enabled !== false} onChange={e => setCurrentSvc({...currentSvc, enabled: e.target.checked})} />
                      Visible to clients
                    </label>
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5">Description</label>
                    <textarea value={currentSvc.desc || ''} onChange={e => setCurrentSvc({...currentSvc, desc: e.target.value})} className="w-full p-3 border border-slate-200 rounded-xl bg-slate-50 focus:bg-white outline-none resize-none" rows="2" />
                  </div>
                  <div>
                    <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5">Base amount (₹, before tax)</label>
                    <input type="number" min="0" value={currentSvc.amount} onChange={e => setCurrentSvc({...currentSvc, amount: Number(e.target.value)})} className="w-full p-3 border border-slate-200 rounded-xl bg-slate-50 focus:bg-white outline-none" />
                  </div>
                  <div>
                    <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5">Display price text</label>
                    <input value={currentSvc.price || ''} onChange={e => setCurrentSvc({...currentSvc, price: e.target.value})} placeholder="Starting ₹10,000" className="w-full p-3 border border-slate-200 rounded-xl bg-slate-50 focus:bg-white outline-none" />
                  </div>
                  <div>
                    <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5">CGST %</label>
                    <input type="number" min="0" step="0.01" value={currentSvc.cgstPercent} onChange={e => setCurrentSvc({...currentSvc, cgstPercent: Number(e.target.value)})} className="w-full p-3 border border-slate-200 rounded-xl bg-slate-50 focus:bg-white outline-none" />
                  </div>
                  <div>
                    <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5">SGST %</label>
                    <input type="number" min="0" step="0.01" value={currentSvc.sgstPercent} onChange={e => setCurrentSvc({...currentSvc, sgstPercent: Number(e.target.value)})} className="w-full p-3 border border-slate-200 rounded-xl bg-slate-50 focus:bg-white outline-none" />
                  </div>
                  <div className="md:col-span-2 rounded-xl bg-amber-50 border border-amber-100 px-4 py-3 text-sm text-amber-900">
                    Base ₹{preview.base.toLocaleString('en-IN')} · CGST ₹{preview.cgst.toLocaleString('en-IN')} · SGST ₹{preview.sgst.toLocaleString('en-IN')} · Total ₹{preview.total.toLocaleString('en-IN')}
                  </div>
                  <div>
                    <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5">Token deposit (₹)</label>
                    <input type="number" min="0" value={currentSvc.tokenAmount || ''} onChange={e => setCurrentSvc({...currentSvc, tokenAmount: Number(e.target.value)})} className="w-full p-3 border border-slate-200 rounded-xl bg-slate-50 focus:bg-white outline-none" />
                  </div>
                  <div>
                    <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5">Duration</label>
                    <input value={currentSvc.duration || ''} onChange={e => setCurrentSvc({...currentSvc, duration: e.target.value})} className="w-full p-3 border border-slate-200 rounded-xl bg-slate-50 focus:bg-white outline-none" />
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5">Subservices (comma separated)</label>
                    <textarea value={currentSvc.subservices || ''} onChange={e => setCurrentSvc({...currentSvc, subservices: e.target.value})} className="w-full p-3 border border-slate-200 rounded-xl bg-slate-50 focus:bg-white outline-none resize-none" rows="2" />
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5">Features (comma separated)</label>
                    <textarea value={currentSvc.features || ''} onChange={e => setCurrentSvc({...currentSvc, features: e.target.value})} className="w-full p-3 border border-slate-200 rounded-xl bg-slate-50 focus:bg-white outline-none resize-none" rows="2" />
                  </div>
                </div>
                <div className="pt-4 border-t border-slate-100 flex gap-3">
                  <Button type="button" onClick={() => setIsEditing(false)} className="flex-1 bg-slate-100 text-slate-700 font-bold py-3.5 rounded-xl">Cancel</Button>
                  {canEdit && (
                    <Button type="submit" loading={saving} className="flex-1 bg-slate-900 text-white font-bold py-3.5 rounded-xl shadow-lg">
                      <Save size={16} className="mr-2" /> Save Service
                    </Button>
                  )}
                </div>
              </form>
            </div>
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showCatModal && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
            <div className="bg-white rounded-3xl shadow-2xl w-full max-w-md overflow-hidden flex flex-col max-h-[90vh]">
              <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-slate-50">
                <h3 className="font-bold text-slate-800 uppercase tracking-wider text-sm">Manage Categories</h3>
                <button type="button" onClick={() => setShowCatModal(false)} className="text-slate-400"><X size={20}/></button>
              </div>
              <div className="p-6 flex-1 flex flex-col min-h-0">
                <form onSubmit={handleAddCategory} className="flex gap-2 mb-6">
                  <input required value={newCatName} onChange={e => setNewCatName(e.target.value)} className="flex-1 p-3 border border-slate-200 rounded-xl bg-slate-50 outline-none" placeholder="e.g. Real Estate" disabled={savingCat} />
                  <Button type="submit" loading={savingCat} className="bg-amber-500 text-white px-4 rounded-xl font-bold">Add</Button>
                </form>
                <div className="flex-1 overflow-y-auto space-y-2">
                  {categories.map(cat => (
                    <div key={cat} className="flex items-center justify-between p-3 bg-slate-50 border border-slate-200/60 rounded-xl">
                      <span className="text-sm font-bold text-slate-700">{cat}</span>
                      {canEdit && (
                        <button type="button" onClick={() => handleDeleteCategory(cat)} className="text-slate-400 hover:text-red-500 p-1.5"><Trash2 size={14} /></button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showDefaultModal && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
            <div className="bg-white rounded-3xl shadow-2xl w-full max-w-md overflow-hidden">
              <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-amber-50">
                <h3 className="font-bold text-amber-800 uppercase tracking-wider text-sm flex items-center gap-2"><Server size={16}/> Load Default Services</h3>
                <button type="button" onClick={() => setShowDefaultModal(false)} className="text-amber-600"><X size={20}/></button>
              </div>
              <div className="p-6 text-sm text-slate-600 space-y-3">
                <p>Merges the survey catalog and the six client cards into Firestore. Nothing is deleted.</p>
                <p className="text-amber-700 font-medium">Same document id is overwritten for template fields (name, price, tax). Run this on a fresh project, or re-check prices after.</p>
              </div>
              <div className="p-4 border-t bg-slate-50 flex justify-end gap-3">
                <Button onClick={() => setShowDefaultModal(false)} className="px-5 bg-white border border-slate-200 text-slate-600 font-bold py-2.5 rounded-xl">Cancel</Button>
                {canEdit && (
                  <Button onClick={() => { setShowDefaultModal(false); handleSeedDefaults(); }} className="px-5 bg-amber-500 text-white font-bold py-2.5 rounded-xl">Confirm</Button>
                )}
              </div>
            </div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}