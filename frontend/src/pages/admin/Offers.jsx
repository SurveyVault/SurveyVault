// // import { useState, useEffect } from 'react';
// // import { db, storage } from '../../services/firebase';
// // import {
// //   collection, query, onSnapshot, addDoc, deleteDoc,
// //   doc, serverTimestamp, updateDoc, orderBy,
// // } from 'firebase/firestore';
// // import { ref, uploadBytesResumable, getDownloadURL, deleteObject } from 'firebase/storage';

// // // Transforms image to exactly 3:2 aspect ratio (1200x800).
// // // Creates a premium blurred background and draws the full image centered.
// // const downscaleImage = (file) => {
// //   return new Promise((resolve, reject) => {
// //     const img = new Image();
// //     img.src = URL.createObjectURL(file);
// //     img.onload = () => {
// //       const { width, height } = img;
      
// //       const targetW = 1200;
// //       const targetH = 800; // 3:2 ratio

// //       const canvas = document.createElement('canvas');
// //       canvas.width = targetW;
// //       canvas.height = targetH;
// //       const ctx = canvas.getContext('2d');

// //       // 1. Draw blurred background to fill the 3:2 space
// //       ctx.filter = 'blur(40px)';
// //       // Stretch image to fill canvas
// //       ctx.drawImage(img, -40, -40, targetW + 80, targetH + 80);
// //       ctx.filter = 'none';

// //       // Add a slight dark overlay to make the main image pop
// //       ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
// //       ctx.fillRect(0, 0, targetW, targetH);

// //       // 2. Draw main image contained (no cropping)
// //       const ratio = Math.min(targetW / width, targetH / height);
// //       const drawW = Math.round(width * ratio);
// //       const drawH = Math.round(height * ratio);
// //       const x = (targetW - drawW) / 2;
// //       const y = (targetH - drawH) / 2;

// //       ctx.drawImage(img, x, y, drawW, drawH);

// //       canvas.toBlob((blob) => {
// //         URL.revokeObjectURL(img.src);
// //         if (blob) {
// //           const newFile = new File(
// //             [blob],
// //             file.name.replace(/\.[^/.]+$/, "") + "_3x2.jpeg",
// //             { type: "image/jpeg" }
// //           );
// //           resolve(newFile);
// //         } else {
// //           reject(new Error("Canvas to Blob failed"));
// //         }
// //       }, 'image/jpeg', 0.9);
// //     };
// //     img.onerror = (err) => reject(err);
// //   });
// // };

// // export default function AdminOffers() {
// //   const [offers, setOffers] = useState([]);
// //   const [loading, setLoading] = useState(true);
// //   const [uploading, setUploading] = useState(false);
// //   const [uploadProgress, setUploadProgress] = useState(0);
// //   const [form, setForm] = useState({ title: '', description: '' });
// //   const [imageFile, setImageFile] = useState(null);
// //   const [preview, setPreview] = useState(null);
// //   const [showForm, setShowForm] = useState(false);
// //   const [error, setError] = useState('');

// //   useEffect(() => {
// //     const q = query(collection(db, 'offers'), orderBy('created_at', 'desc'));
// //     const unsub = onSnapshot(q, (snap) => {
// //       setOffers(snap.docs.map(d => ({ id: d.id, ...d.data() })));
// //       setLoading(false);
// //     });
// //     return () => unsub();
// //   }, []);

// //   const handleImageChange = async (e) => {
// //     const file = e.target.files[0];
// //     if (!file) return;
// //     if (file.size > 10 * 1024 * 1024) { setError('Image must be under 10 MB.'); return; }

// //     try {
// //       const resizedFile = await downscaleImage(file);
// //       setImageFile(resizedFile);
// //       setPreview(URL.createObjectURL(resizedFile));
// //       setError('');
// //     } catch (err) {
// //       console.error("Failed to process image:", err);
// //       setImageFile(file);
// //       setPreview(URL.createObjectURL(file));
// //       setError('');
// //     }
// //   };

// //   const handleSubmit = async (e) => {
// //     e.preventDefault();
// //     if (!imageFile) { setError('Please select a banner image.'); return; }
// //     setUploading(true);
// //     setError('');

// //     try {
// //       const safeName = `${Date.now()}_${imageFile.name}`;
// //       const storageRef = ref(storage, `offers/${safeName}`);

// //       let uploadData = imageFile;
// //       try {
// //         if (imageFile.arrayBuffer) {
// //           uploadData = await imageFile.arrayBuffer();
// //         } else {
// //           uploadData = new Blob([imageFile], { type: imageFile.type || 'application/octet-stream' });
// //         }
// //       } catch (e) {
// //         console.warn('Fallback file conversion failed', e);
// //       }

// //       const task = uploadBytesResumable(storageRef, uploadData, { contentType: imageFile.type || 'application/octet-stream' });

// //       await new Promise((resolve, reject) => {
// //         task.on('state_changed',
// //           (snap) => setUploadProgress(Math.round((snap.bytesTransferred / snap.totalBytes) * 100)),
// //           reject,
// //           resolve
// //         );
// //       });

// //       const imageUrl = await getDownloadURL(task.snapshot.ref);

// //       await addDoc(collection(db, 'offers'), {
// //         title: form.title.trim(),
// //         description: form.description.trim(),
// //         image_url: imageUrl,
// //         storage_path: task.snapshot.ref.fullPath,
// //         is_active: true,
// //         created_at: serverTimestamp(),
// //       });

// //       setForm({ title: '', description: '' });
// //       setImageFile(null);
// //       setPreview(null);
// //       setUploadProgress(0);
// //       setShowForm(false);
// //     } catch (err) {
// //       setError('Failed to upload offer. Please try again.');
// //       console.error(err);
// //     } finally {
// //       setUploading(false);
// //     }
// //   };

// //   const toggleActive = async (id, current) => {
// //     await updateDoc(doc(db, 'offers', id), { is_active: !current });
// //   };

// //   const handleDelete = async (offer) => {
// //     if (!window.confirm('Delete this offer banner?')) return;
// //     try {
// //       await deleteDoc(doc(db, 'offers', offer.id));
// //       const path = offer.storage_path || offer.image_url;
// //       if (path) {
// //         const storageRef = offer.storage_path
// //           ? ref(storage, offer.storage_path)
// //           : ref(storage, offer.image_url);
// //         await deleteObject(storageRef).catch(() => { });
// //       }
// //     } catch (e) {
// //       console.error(e);
// //       alert('Could not delete offer.');
// //     }
// //   };

// //   const isActive = (offer) => offer.is_active ?? offer.active ?? false;

// //   return (
// //     <div className="px-4 lg:px-8 py-8 max-w-5xl mx-auto">
// //       <div className="flex items-center justify-between mb-6">
// //         <div>
// //           <h1 className="text-2xl font-bold text-slate-900" style={{ fontFamily: "'Sora', sans-serif" }}>
// //             Offer Banners
// //           </h1>
// //           <p className="text-slate-500 text-sm mt-0.5">Manage promotional banners displayed to clients</p>
// //         </div>
// //         <button
// //           onClick={() => setShowForm(!showForm)}
// //           className="flex items-center gap-2 px-4 py-2.5 bg-gradient-to-r from-amber-400 to-amber-500 text-slate-900 font-semibold rounded-xl text-sm hover:from-amber-300 hover:to-amber-400 transition-all shadow-sm shadow-amber-500/20">
// //           <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
// //             <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
// //           </svg>
// //           Add Offer
// //         </button>
// //       </div>

// //       {/* Add form */}
// //       {showForm && (
// //         <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm overflow-y-auto">
// //           <form onSubmit={handleSubmit} autoComplete="off" className="bg-white rounded-3xl shadow-2xl w-full max-w-md my-auto p-6 space-y-5 animate-slide-up relative">
// //             <div className="flex justify-between items-center border-b border-slate-100 pb-3">
// //               <h2 className="font-bold text-slate-900 text-lg">New Offer Banner</h2>
// //               <button type="button" onClick={() => setShowForm(false)} className="text-slate-400 hover:text-slate-600 transition-colors">
// //                 <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
// //               </button>
// //             </div>

// //             {/* Title */}
// //             <div>
// //               <label className="block text-sm font-medium text-slate-700 mb-1.5">
// //                 Title <span className="text-slate-400 font-normal">(optional)</span>
// //               </label>
// //               <input
// //                 type="text"
// //                 value={form.title}
// //                 onChange={(e) => setForm({ ...form, title: e.target.value })}
// //                 placeholder="e.g. Survey Services Now Available in Vijayawada"
// //                 className="w-full px-4 py-2.5 text-sm border border-slate-200 rounded-xl bg-slate-50 text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-400/50 focus:border-amber-400/50 transition-all"
// //               />
// //             </div>

// //             {/* Description */}
// //             <div>
// //               <label className="block text-sm font-medium text-slate-700 mb-1.5">
// //                 Description <span className="text-slate-400 font-normal">(optional)</span>
// //               </label>
// //               <textarea
// //                 rows={3}
// //                 value={form.description}
// //                 onChange={(e) => setForm({ ...form, description: e.target.value })}
// //                 placeholder="Add details about this offer or announcement..."
// //                 className="w-full px-4 py-2.5 text-sm border border-slate-200 rounded-xl bg-slate-50 text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-400/50 focus:border-amber-400/50 transition-all resize-none"
// //               />
// //             </div>

// //             {/* Image upload */}
// //             <div>
// //               <label className="block text-sm font-medium text-slate-700 mb-1.5">
// //                 Banner Image <span className="text-red-500">*</span>
// //               </label>
// //               {preview ? (
// //                 <div className="relative">
// //                   {/* aspect-[3/2] matches the grid card below, so what you see here
// //                       is exactly what you'll get on the live site */}
// //                   <img src={preview} alt="Preview" className="w-full aspect-[3/2] object-cover rounded-xl border border-slate-200" />
// //                   <button
// //                     type="button"
// //                     onClick={() => { setPreview(null); setImageFile(null); }}
// //                     className="absolute top-2 right-2 w-8 h-8 bg-white border border-slate-200 rounded-xl flex items-center justify-center text-slate-500 hover:text-red-500 shadow-sm transition-all">
// //                     <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
// //                       <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
// //                     </svg>
// //                   </button>
// //                   {uploading && (
// //                     <div className="absolute inset-0 bg-black/40 rounded-xl flex flex-col items-center justify-center">
// //                       <div className="w-12 h-12 rounded-full border-4 border-white/20 border-t-white animate-spin mb-2" />
// //                       <span className="text-white text-sm font-bold">{uploadProgress}%</span>
// //                     </div>
// //                   )}
// //                 </div>
// //               ) : (
// //                 <label className="flex flex-col items-center justify-center h-36 border-2 border-dashed border-slate-300 rounded-xl cursor-pointer hover:border-amber-400 hover:bg-amber-50/50 transition-all">
// //                   <svg className="w-9 h-9 text-slate-400 mb-2" fill="none" viewBox="0 0 24 24" stroke="currentColor">
// //                     <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
// //                   </svg>
// //                   <span className="text-sm text-slate-600 font-medium">Click to upload banner image</span>
// //                   <span className="text-xs text-slate-400 mt-1">JPG, PNG, WebP — max 10 MB</span>
// //                   <span className="text-[10px] font-bold text-amber-600 bg-amber-50 border border-amber-100 px-2 py-1 rounded-md mt-2 uppercase tracking-wide">
// //                     Best results: landscape images (3:2 ratio)
// //                   </span>
// //                   <input type="file" accept="image/*" onChange={handleImageChange} className="hidden" />
// //                 </label>
// //               )}
// //             </div>

// //             {error && (
// //               <p className="text-sm text-red-500 flex items-center gap-1.5">
// //                 <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
// //                   <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
// //                 </svg>
// //                 {error}
// //               </p>
// //             )}

// //             <div className="flex gap-3">
// //               <button
// //                 type="button"
// //                 onClick={() => { setShowForm(false); setPreview(null); setImageFile(null); setError(''); }}
// //                 className="flex-1 py-2.5 bg-white border border-slate-200 text-slate-700 rounded-xl text-sm font-medium hover:bg-slate-50 transition-all">
// //                 Cancel
// //               </button>
// //               <button
// //                 type="submit"
// //                 disabled={uploading || !imageFile}
// //                 className="flex-1 py-2.5 bg-gradient-to-r from-amber-400 to-amber-500 text-slate-900 font-semibold rounded-xl text-sm disabled:opacity-50 flex items-center justify-center gap-2 transition-all">
// //                 {uploading ? (
// //                   <>
// //                     <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
// //                       <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
// //                       <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
// //                     </svg>
// //                     Uploading {uploadProgress}%…
// //                   </>
// //                 ) : 'Publish Offer'}
// //               </button>
// //             </div>
// //           </form>
// //         </div>
// //       )}

// //       {/* Offers grid */}
// //       {loading ? (
// //         <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
// //           {[...Array(4)].map((_, i) => <div key={i} className="aspect-[3/2] bg-slate-100 rounded-2xl animate-pulse" />)}
// //         </div>
// //       ) : offers.length === 0 ? (
// //         <div className="flex flex-col items-center py-16 text-center bg-white border border-slate-200 rounded-2xl">
// //           <div className="text-5xl mb-3">🏷️</div>
// //           <p className="text-slate-700 font-semibold text-lg">No offers yet</p>
// //           <p className="text-slate-500 text-sm mt-1">Add your first promotional banner above</p>
// //         </div>
// //       ) : (
// //         <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
// //           {offers.map(offer => (
// //             <div key={offer.id} className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm hover:shadow-md transition-shadow">
// //               {/* Image — fixed aspect ratio box, object-cover fills it perfectly every time */}
// //               <div className="relative w-full aspect-[3/2]">
// //                 <img
// //                   src={offer.image_url}
// //                   alt={offer.title || 'Offer'}
// //                   className="w-full h-full object-cover"
// //                   loading="lazy"
// //                   onError={(e) => {
// //                     e.target.style.display = 'none';
// //                     e.target.nextSibling.style.display = 'flex';
// //                   }}
// //                 />
// //                 {/* Fallback */}
// //                 <div className="absolute inset-0 bg-gradient-to-br from-blue-800 to-indigo-900 items-center justify-center hidden">
// //                   <div className="text-center text-white">
// //                     <div className="text-4xl mb-2">🏗️</div>
// //                     <p className="font-bold">BHARAT LAND SURVEYORS</p>
// //                   </div>
// //                 </div>
// //                 <div className="absolute inset-0 bg-gradient-to-t from-black/30 to-transparent" />
// //                 {/* Active badge */}
// //                 <div className={`absolute top-3 left-3 px-2 py-1 rounded-full text-[10px] font-bold border ${isActive(offer)
// //                     ? 'bg-emerald-100 text-emerald-700 border-emerald-200'
// //                     : 'bg-slate-100 text-slate-500 border-slate-200'
// //                   }`}>
// //                   {isActive(offer) ? '● LIVE' : '○ INACTIVE'}
// //                 </div>
// //               </div>

// //               {/* Info */}
// //               <div className="p-4">
// //                 {offer.title && (
// //                   <h3 className="font-semibold text-slate-900 text-sm mb-1 line-clamp-1">{offer.title}</h3>
// //                 )}
// //                 {offer.description && (
// //                   <p className="text-slate-500 text-xs line-clamp-2 mb-3">{offer.description}</p>
// //                 )}
// //                 {!offer.title && !offer.description && (
// //                   <p className="text-slate-400 text-xs italic mb-3">No title or description</p>
// //                 )}

// //                 {/* Actions */}
// //                 <div className="flex items-center justify-between">
// //                   <button
// //                     onClick={() => toggleActive(offer.id, isActive(offer))}
// //                     className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${isActive(offer)
// //                         ? 'bg-slate-100 text-slate-600 hover:bg-red-50 hover:text-red-600'
// //                         : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
// //                       }`}>
// //                     <span className={`w-2 h-2 rounded-full ${isActive(offer) ? 'bg-emerald-400' : 'bg-slate-400'}`} />
// //                     {isActive(offer) ? 'Deactivate' : 'Activate'}
// //                   </button>
// //                   <button
// //                     onClick={() => handleDelete(offer)}
// //                     className="w-8 h-8 flex items-center justify-center text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-all"
// //                     title="Delete">
// //                     <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
// //                       <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
// //                     </svg>
// //                   </button>
// //                 </div>
// //               </div>
// //             </div>
// //           ))}
// //         </div>
// //       )}
// //     </div>
// //   );
// // }











// import { useEffect, useState } from 'react';
// import { db, storage } from '../../services/firebase';
// import {
//   collection, query, onSnapshot, addDoc, deleteDoc,
//   doc, serverTimestamp, updateDoc, orderBy,
// } from 'firebase/firestore';
// import useAuth from '../../hooks/useAuth';
// import { isMasterAdmin } from '../../utils/masterAccess';
// import { ref, uploadBytesResumable, getDownloadURL, deleteObject } from 'firebase/storage';

// const downscaleImage = (file) => {
//   return new Promise((resolve, reject) => {
//     const img = new Image();
//     img.src = URL.createObjectURL(file);
//     img.onload = () => {
//       const { width, height } = img;
//       const targetW = 1200;
//       const targetH = 800;
//       const canvas = document.createElement('canvas');
//       canvas.width = targetW;
//       canvas.height = targetH;
//       const ctx = canvas.getContext('2d');
//       ctx.fillStyle = '#0f172a';
//       ctx.fillRect(0, 0, targetW, targetH);
//       const ratio = Math.min(targetW / width, targetH / height);
//       const drawW = Math.round(width * ratio);
//       const drawH = Math.round(height * ratio);
//       const x = (targetW - drawW) / 2;
//       const y = (targetH - drawH) / 2;
//       ctx.drawImage(img, x, y, drawW, drawH);
//       canvas.toBlob((blob) => {
//         URL.revokeObjectURL(img.src);
//         if (!blob) {
//           reject(new Error('Canvas to Blob failed'));
//           return;
//         }
//         resolve(new File(
//           [blob],
//           file.name.replace(/\.[^/.]+$/, '') + '_3x2.jpeg',
//           { type: 'image/jpeg' }
//         ));
//       }, 'image/jpeg', 0.82);
//     };
//     img.onerror = (err) => reject(err);
//   });
// };

// const EMPTY_FORM = { title: '', description: '', show_popup: false };

// export default function AdminOffers() {
//   const [offers, setOffers] = useState([]);
//   const [loading, setLoading] = useState(true);
//   const [uploading, setUploading] = useState(false);
//   const [uploadProgress, setUploadProgress] = useState(0);
//   const [form, setForm] = useState(EMPTY_FORM);
//   const [imageFile, setImageFile] = useState(null);
//   const [preview, setPreview] = useState(null);
//   const [showForm, setShowForm] = useState(false);
//   const [editingId, setEditingId] = useState(null);
//   const [showPopup, setShowPopup] = useState(false);
//   const [error, setError] = useState('');
//   const { user } = useAuth();
//   const canEdit = isMasterAdmin(user);

//   useEffect(() => {
//     const q = query(collection(db, 'offers'), orderBy('created_at', 'desc'));
//     const unsub = onSnapshot(q, (snap) => {
//       setOffers(snap.docs.map(d => ({ id: d.id, ...d.data() })));
//       setLoading(false);
//     }, () => setLoading(false));
//     return () => unsub();
//   }, []);

//   const closeForm = () => {
//     setShowForm(false);
//     setEditingId(null);
//     setShowPopup(false);
//     setForm(EMPTY_FORM);
//     setImageFile(null);
//     setPreview(null);
//     setUploadProgress(0);
//     setError('');
//   };

//   const openCreate = () => {
//     if (!canEdit) return;
//     setEditingId(null);
//     setShowPopup(false);
//     setForm(EMPTY_FORM);
//     setImageFile(null);
//     setPreview(null);
//     setError('');
//     setShowForm(true);
//   };

//   const openEdit = (offer) => {
//     if (!canEdit) return;
//     setEditingId(offer.id);
//     setForm({ title: offer.title || '', description: offer.description || '' });
//     setShowPopup(offer.show_popup === true);
//     setPreview(offer.image_url || null);
//     setImageFile(null);
//     setError('');
//     setShowForm(true);
//   };

//   const handleImageChange = async (e) => {
//     const file = e.target.files && e.target.files[0];
//     if (!file) return;
//     if (file.size > 10 * 1024 * 1024) {
//       setError('Image must be under 10 MB.');
//       return;
//     }
//     try {
//       const resizedFile = await downscaleImage(file);
//       setImageFile(resizedFile);
//       setPreview(URL.createObjectURL(resizedFile));
//       setError('');
//     } catch (err) {
//       console.error('Failed to process image:', err);
//       setImageFile(file);
//       setPreview(URL.createObjectURL(file));
//       setError('');
//     }
//   };

//   const uploadImage = async (file) => {
//     const safeName = `${Date.now()}_${file.name.replace(/[^\w.-]+/g, '_')}`;
//     const storageRef = ref(storage, `offers/${safeName}`);
//     const task = uploadBytesResumable(storageRef, file, { contentType: file.type || 'image/jpeg' });
//     await new Promise((resolve, reject) => {
//       task.on(
//         'state_changed',
//         (snap) => setUploadProgress(Math.round((snap.bytesTransferred / snap.totalBytes) * 100)),
//         reject,
//         resolve
//       );
//     });
//     const imageUrl = await getDownloadURL(task.snapshot.ref);
//     return { imageUrl, storagePath: task.snapshot.ref.fullPath };
//   };

//   const handleSubmit = async (e) => {
//     e.preventDefault();
//     if (!canEdit) return;
//     if (!editingId && !imageFile) { setError('Please select a banner image.'); return; }
//     setUploading(true);
//     setError('');
//     try {
//       let imageUrl = null;
//       let storagePath = null;
//       if (imageFile) {
//         const uploaded = await uploadImage(imageFile);
//         imageUrl = uploaded.imageUrl;
//         storagePath = uploaded.storagePath;
//       }
//       const payload = {
//         title: form.title.trim(),
//         description: form.description.trim(),
//         show_popup: showPopup,
//         is_active: true,
//       };
//       if (imageUrl) {
//         payload.image_url = imageUrl;
//         payload.storage_path = storagePath;
//       }
//       if (editingId) {
//         await updateDoc(doc(db, 'offers', editingId), payload);
//       } else {
//         payload.created_at = serverTimestamp();
//         await addDoc(collection(db, 'offers'), payload);
//       }
//       setForm({ title: '', description: '' });
//       setImageFile(null);
//       setPreview(null);
//       setShowPopup(false);
//       setEditingId(null);
//       setUploadProgress(0);
//       setShowForm(false);
//     } catch (err) {
//       setError('Failed to save offer. Please try again.');
//       console.error(err);
//     } finally {
//       setUploading(false);
//     }
//   };

//   const toggleActive = async (id, current) => {
//     if (!canEdit) return;
//     await updateDoc(doc(db, 'offers', id), { is_active: !current });
//   };

//   const togglePopup = async (offer) => {
//     if (!canEdit) return;
//     await updateDoc(doc(db, 'offers', offer.id), { show_popup: offer.show_popup !== true });
//   };

//   const handleDelete = async (offer) => {
//     if (!canEdit) return;
//     if (!window.confirm('Delete this offer banner?')) return;
//     try {
//       await deleteDoc(doc(db, 'offers', offer.id));
//       if (offer.storage_path) {
//         await deleteObject(ref(storage, offer.storage_path)).catch(() => {});
//       }
//     } catch (err) {
//       console.error(err);
//       alert('Could not delete offer.');
//     }
//   };

//   const isActive = (offer) => offer.is_active ?? offer.active ?? false;
//   const existingOffer = editingId ? offers.find((o) => o.id === editingId) : null;

//   return (
//     <div className="px-4 lg:px-8 py-8 max-w-5xl mx-auto">
//       <div className="flex items-center justify-between mb-6">
//         <div>
//           <h1 className="text-2xl font-bold text-slate-900" style={{ fontFamily: "'Sora', sans-serif" }}>
//             Offer Banners
//           </h1>
//           <p className="text-slate-500 text-sm mt-0.5">Upload, replace the image, and choose which offers pop up for clients</p>
//         </div>
//         {canEdit ? (
//           <button
//             onClick={openCreate}
//             className="flex items-center gap-2 px-4 py-2.5 bg-gradient-to-r from-amber-400 to-amber-500 text-slate-900 font-semibold rounded-xl text-sm hover:from-amber-300 hover:to-amber-400 transition-all shadow-sm shadow-amber-500/20">
//             Add Offer
//           </button>
//         ) : (
//           <span className="text-xs font-bold uppercase tracking-wider text-slate-500 bg-slate-100 px-3 py-2 rounded-xl">
//             View only
//           </span>
//         )}
//       </div>

//       {showForm && (
//         <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm overflow-y-auto">
//           <form onSubmit={handleSubmit} autoComplete="off" className="bg-white rounded-3xl shadow-2xl w-full max-w-md my-auto p-6 space-y-5 relative">
//             <div className="flex justify-between items-center border-b border-slate-100 pb-3">
//               <h2 className="font-bold text-slate-900 text-lg">{editingId ? 'Edit Offer' : 'New Offer Banner'}</h2>
//               <button type="button" onClick={closeForm} className="text-slate-400 hover:text-slate-600">Close</button>
//             </div>
//             <div>
//               <label className="block text-sm font-medium text-slate-700 mb-1.5">Title (optional)</label>
//               <input
//                 type="text"
//                 value={form.title}
//                 onChange={(e) => setForm({ ...form, title: e.target.value })}
//                 placeholder="Survey services now available in Vijayawada"
//                 className="w-full px-4 py-2.5 text-sm border border-slate-200 rounded-xl bg-slate-50 text-slate-900 outline-none"
//               />
//             </div>
//             <div>
//               <label className="block text-sm font-medium text-slate-700 mb-1.5">Description (optional)</label>
//               <textarea
//                 rows={3}
//                 value={form.description}
//                 onChange={(e) => setForm({ ...form, description: e.target.value })}
//                 className="w-full px-4 py-2.5 text-sm border border-slate-200 rounded-xl bg-slate-50 text-slate-900 outline-none resize-none"
//               />
//             </div>
//             <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
//               <input type="checkbox" checked={showPopup} onChange={(e) => setShowPopup(e.target.checked)} />
//               Show this offer as a pop-up for clients
//             </label>
//             <div>
//               <label className="block text-sm font-medium text-slate-700 mb-1.5">
//                 Banner image {editingId ? '(leave blank to keep the current image)' : ''}
//               </label>
//               {preview ? (
//                 <div className="relative">
//                   <img src={preview} alt="Preview" className="w-full aspect-[3/2] object-cover rounded-xl border border-slate-200" />
//                   <button
//                     type="button"
//                     onClick={() => { setPreview(existingOffer ? existingOffer.image_url : null); setImageFile(null); }}
//                     className="absolute top-2 right-2 px-2 py-1 bg-white border border-slate-200 rounded-lg text-xs">
//                     Clear new image
//                   </button>
//                   {uploading && (
//                     <div className="absolute inset-0 bg-black/40 rounded-xl flex items-center justify-center text-white font-bold">
//                       {uploadProgress}%
//                     </div>
//                   )}
//                 </div>
//               ) : null}
//               <label className="mt-2 flex flex-col items-center justify-center h-28 border-2 border-dashed border-slate-300 rounded-xl cursor-pointer hover:border-amber-400">
//                 <span className="text-sm text-slate-600 font-medium">{editingId ? 'Replace image' : 'Click to upload'}</span>
//                 <span className="text-xs text-slate-400 mt-1">JPG, PNG, WebP. Max 10 MB. Saved as 1200x800 JPEG.</span>
//                 <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={handleImageChange} />
//               </label>
//             </div>
//             {error && <p className="text-sm text-red-600">{error}</p>}
//             <div className="flex gap-2">
//               <button type="button" onClick={closeForm} className="flex-1 py-2.5 rounded-xl bg-slate-100 font-bold text-slate-700">Cancel</button>
//               {canEdit && (
//                 <button type="submit" disabled={uploading} className="flex-1 py-2.5 rounded-xl bg-slate-900 text-white font-bold disabled:opacity-60">
//                   {uploading ? 'Saving...' : 'Save'}
//                 </button>
//               )}
//             </div>
//           </form>
//         </div>
//       )}

//       {loading ? (
//         <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
//           {[0, 1, 2, 3].map((i) => <div key={i} className="aspect-[3/2] bg-slate-100 rounded-2xl animate-pulse" />)}
//         </div>
//       ) : offers.length === 0 ? (
//         <div className="flex flex-col items-center py-16 text-center bg-white border border-slate-200 rounded-2xl">
//           <p className="text-slate-700 font-semibold text-lg">No offers yet</p>
//           <p className="text-slate-500 text-sm mt-1">Add the first banner above</p>
//         </div>
//       ) : (
//         <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
//           {offers.map(offer => (
//             <div key={offer.id} className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
//               <div className="relative w-full aspect-[3/2] bg-slate-100">
//                 <img
//                   src={offer.image_url}
//                   alt={offer.title || 'Offer'}
//                   width="1200"
//                   height="800"
//                   loading="lazy"
//                   decoding="async"
//                   className="w-full h-full object-cover"
//                 />
//                 <div className={`absolute top-3 left-3 px-2 py-1 rounded-full text-[10px] font-bold border ${isActive(offer) ? 'bg-emerald-100 text-emerald-700 border-emerald-200' : 'bg-slate-100 text-slate-500 border-slate-200'}`}>
//                   {isActive(offer) ? 'LIVE' : 'INACTIVE'}
//                 </div>
//                 {offer.show_popup && (
//                   <div className="absolute top-3 right-3 px-2 py-1 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
//                     POP-UP
//                   </div>
//                 )}
//               </div>
//               <div className="p-4">
//                 {offer.title && <h3 className="font-semibold text-slate-900 text-sm mb-1 line-clamp-1">{offer.title}</h3>}
//                 {offer.description && <p className="text-slate-500 text-xs line-clamp-2 mb-3">{offer.description}</p>}
//                 <div className="flex items-center justify-between gap-2 flex-wrap">
//                   {canEdit && (
//                     <button
//                       onClick={() => toggleActive(offer.id, isActive(offer))}
//                       className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 text-slate-700">
//                       {isActive(offer) ? 'Deactivate' : 'Activate'}
//                     </button>
//                   )}
//                   {canEdit && (
//                     <button
//                       onClick={() => togglePopup(offer)}
//                       className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-50 text-amber-800">
//                       {offer.show_popup ? 'Pop-up off' : 'Pop-up on'}
//                     </button>
//                   )}
//                   {canEdit && (
//                     <button type="button" onClick={() => openEdit(offer)} className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-slate-100 text-slate-700">
//                       Edit image
//                     </button>
//                   )}
//                   {canEdit && (
//                     <button onClick={() => handleDelete(offer)} className="px-3 py-1.5 rounded-lg text-xs font-semibold text-red-600 bg-red-50">
//                       Delete
//                     </button>
//                   )}
//                 </div>
//               </div>
//             </div>
//           ))}
//         </div>
//       )}
//     </div>
//   );
// }













import { useState, useEffect } from 'react';
import { db, storage } from '../../services/firebase';
import {
  collection, query, onSnapshot, addDoc, deleteDoc,
  doc, serverTimestamp, updateDoc, orderBy,
} from 'firebase/firestore';
import { ref, uploadBytesResumable, getDownloadURL, deleteObject } from 'firebase/storage';
import useAuth from '../../hooks/useAuth';
import { isMasterAdmin } from '../../utils/masterAccess';

const downscaleImage = (file) => {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.src = URL.createObjectURL(file);
    img.onload = () => {
      const { width, height } = img;
      const targetW = 1200;
      const targetH = 800;
      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      ctx.filter = 'blur(40px)';
      ctx.drawImage(img, -40, -40, targetW + 80, targetH + 80);
      ctx.filter = 'none';
      ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
      ctx.fillRect(0, 0, targetW, targetH);
      const ratio = Math.min(targetW / width, targetH / height);
      const drawW = Math.round(width * ratio);
      const drawH = Math.round(height * ratio);
      const x = (targetW - drawW) / 2;
      const y = (targetH - drawH) / 2;
      ctx.drawImage(img, x, y, drawW, drawH);
      canvas.toBlob((blob) => {
        URL.revokeObjectURL(img.src);
        if (blob) {
          const newFile = new File(
            [blob],
            file.name.replace(/\.[^/.]+$/, "") + "_3x2.jpeg",
            { type: "image/jpeg" }
          );
          resolve(newFile);
        } else {
          reject(new Error("Canvas to Blob failed"));
        }
      }, 'image/jpeg', 0.9);
    };
    img.onerror = (err) => reject(err);
  });
};

export default function AdminOffers() {
  const { user } = useAuth();
  const canEdit = isMasterAdmin(user);
  const [offers, setOffers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [form, setForm] = useState({ title: '', description: '' });
  const [imageFile, setImageFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [showPopup, setShowPopup] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const q = query(collection(db, 'offers'), orderBy('created_at', 'desc'));
    const unsub = onSnapshot(q, (snap) => {
      setOffers(snap.docs.map(d => ({ id: d.id, ...d.data() })));
      setLoading(false);
    });
    return () => unsub();
  }, []);

  const resetForm = () => {
    setForm({ title: '', description: '' });
    setImageFile(null);
    setPreview(null);
    setShowPopup(false);
    setEditingId(null);
    setUploadProgress(0);
    setShowForm(false);
    setError('');
  };

  const handleImageChange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) { setError('Image must be under 10 MB.'); return; }
    try {
      const resizedFile = await downscaleImage(file);
      setImageFile(resizedFile);
      setPreview(URL.createObjectURL(resizedFile));
      setError('');
    } catch (err) {
      console.error("Failed to process image:", err);
      setImageFile(file);
      setPreview(URL.createObjectURL(file));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!canEdit) return;
    if (!editingId && !imageFile) { setError('Please select a banner image.'); return; }
    setUploading(true);
    setError('');
    try {
      const payload = {
        title: form.title.trim(),
        description: form.description.trim(),
        show_popup: showPopup,
        is_active: true,
      };
      if (imageFile) {
        const safeName = `${Date.now()}_${imageFile.name}`;
        const storageRef = ref(storage, `offers/${safeName}`);
        const task = uploadBytesResumable(storageRef, imageFile, { contentType: imageFile.type || 'image/jpeg' });
        await new Promise((resolve, reject) => {
          task.on('state_changed',
            (snap) => setUploadProgress(Math.round((snap.bytesTransferred / snap.totalBytes) * 100)),
            reject,
            resolve
          );
        });
        payload.image_url = await getDownloadURL(task.snapshot.ref);
        payload.storage_path = task.snapshot.ref.fullPath;
      }
      if (editingId) {
        await updateDoc(doc(db, 'offers', editingId), payload);
      } else {
        payload.created_at = serverTimestamp();
        await addDoc(collection(db, 'offers'), payload);
      }
      resetForm();
    } catch (err) {
      setError('Failed to save offer. Please try again.');
      console.error(err);
    } finally {
      setUploading(false);
    }
  };

  const openEdit = (offer) => {
    if (!canEdit) return;
    setEditingId(offer.id);
    setForm({ title: offer.title || '', description: offer.description || '' });
    setShowPopup(offer.show_popup === true);
    setPreview(offer.image_url || null);
    setImageFile(null);
    setShowForm(true);
  };

  const toggleActive = async (id, current) => {
    if (!canEdit) return;
    await updateDoc(doc(db, 'offers', id), { is_active: !current });
  };

  const handleDelete = async (offer) => {
    if (!canEdit) return;
    if (!window.confirm('Delete this offer banner?')) return;
    try {
      await deleteDoc(doc(db, 'offers', offer.id));
      if (offer.storage_path) {
        await deleteObject(ref(storage, offer.storage_path)).catch(() => {});
      }
    } catch (e) {
      console.error(e);
      alert('Could not delete offer.');
    }
  };

  const isActive = (offer) => offer.is_active ?? offer.active ?? false;

  return (
    <div className="px-4 lg:px-8 py-8 max-w-5xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900" style={{ fontFamily: "'Sora', sans-serif" }}>
            Offer Banners
          </h1>
          <p className="text-slate-500 text-sm mt-0.5">Manage promotional banners displayed to clients</p>
        </div>
        {canEdit && (
          <button
            onClick={() => { if (showForm) resetForm(); else setShowForm(true); }}
            className="flex items-center gap-2 px-4 py-2.5 bg-gradient-to-r from-amber-400 to-amber-500 text-slate-900 font-semibold rounded-xl text-sm hover:from-amber-300 hover:to-amber-400 transition-all shadow-sm shadow-amber-500/20">
            {showForm ? 'Close' : 'Add Offer'}
          </button>
        )}
      </div>
      {showForm && canEdit && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm overflow-y-auto">
          <form onSubmit={handleSubmit} autoComplete="off" className="bg-white rounded-3xl shadow-2xl w-full max-w-md my-auto p-6 space-y-5 relative">
            <div className="flex justify-between items-center border-b border-slate-100 pb-3">
              <h2 className="font-bold text-slate-900 text-lg">{editingId ? 'Edit Offer' : 'New Offer Banner'}</h2>
              <button type="button" onClick={resetForm} className="text-slate-400 hover:text-slate-600">Close</button>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">Title</label>
              <input
                type="text"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="e.g. Survey Services Now Available in Vijayawada"
                className="w-full px-4 py-2.5 text-sm border border-slate-200 rounded-xl bg-slate-50 text-slate-900 outline-none"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">Description</label>
              <textarea
                rows={3}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="Add details about this offer"
                className="w-full px-4 py-2.5 text-sm border border-slate-200 rounded-xl bg-slate-50 text-slate-900 outline-none resize-none"
              />
            </div>
            <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
              <input type="checkbox" checked={showPopup} onChange={(e) => setShowPopup(e.target.checked)} />
              Show this offer as a pop-up for clients
            </label>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Banner Image {editingId ? '(leave empty to keep the current image)' : ''}
              </label>
              {preview ? (
                <div className="relative">
                  <img src={preview} alt="Preview" className="w-full aspect-[3/2] object-cover rounded-xl border border-slate-200" />
                  <button
                    type="button"
                    onClick={() => { setPreview(null); setImageFile(null); }}
                    className="absolute top-2 right-2 px-2 py-1 bg-white border border-slate-200 rounded-lg text-xs"
                  >
                    Remove
                  </button>
                  {uploading && <p className="text-xs font-bold mt-2">{uploadProgress}%</p>}
                </div>
              ) : (
                <input type="file" accept="image/*" onChange={handleImageChange} />
              )}
            </div>
            {error && <p className="text-sm text-red-600">{error}</p>}
            <button type="submit" disabled={uploading} className="w-full py-3 rounded-xl bg-amber-500 text-slate-900 font-bold disabled:opacity-60">
              {uploading ? 'Saving...' : (editingId ? 'Save changes' : 'Publish offer')}
            </button>
          </form>
        </div>
      )}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[...Array(4)].map((_, i) => <div key={i} className="aspect-[3/2] bg-slate-100 rounded-2xl animate-pulse" />)}
        </div>
      ) : offers.length === 0 ? (
        <div className="flex flex-col items-center py-16 text-center bg-white border border-slate-200 rounded-2xl">
          <p className="text-slate-700 font-semibold text-lg">No offers yet</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {offers.map(offer => (
            <div key={offer.id} className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
              <div className="relative w-full aspect-[3/2]">
                <img src={offer.image_url} alt={offer.title || 'Offer'} className="w-full h-full object-cover" loading="lazy" />
                <div className={`absolute top-3 left-3 px-2 py-1 rounded-full text-[10px] font-bold border ${isActive(offer) ? 'bg-emerald-100 text-emerald-700 border-emerald-200' : 'bg-slate-100 text-slate-500 border-slate-200'}`}>
                  {isActive(offer) ? 'LIVE' : 'INACTIVE'}{offer.show_popup ? ' · POPUP' : ''}
                </div>
              </div>
              <div className="p-4">
                {offer.title && <h3 className="font-semibold text-slate-900 text-sm mb-1 line-clamp-1">{offer.title}</h3>}
                {offer.description && <p className="text-slate-500 text-xs line-clamp-2 mb-3">{offer.description}</p>}
                {canEdit && (
                  <div className="flex items-center justify-between gap-2">
                    <button
                      onClick={() => toggleActive(offer.id, isActive(offer))}
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 text-slate-700"
                    >
                      {isActive(offer) ? 'Deactivate' : 'Activate'}
                    </button>
                    <button type="button" onClick={() => openEdit(offer)} className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-slate-100 text-slate-700">
                      Edit
                    </button>
                    <button onClick={() => handleDelete(offer)} className="px-3 py-1.5 text-xs font-semibold rounded-lg text-red-600 bg-red-50">
                      Delete
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}