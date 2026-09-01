import React, { useState, useEffect } from 'react';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { db } from '../../services/firebase';
import JSZip from 'jszip';
import { saveAs } from 'file-saver';
import { Download, Loader2, HardDrive, AlertTriangle, Calendar, FileText, Users } from 'lucide-react';
import Button from '../../components/common/Button';
import { resolveTimestamp } from '../../utils/helpers';

const MONTHS = [
  { value: 'all', label: 'All Months' },
  { value: '0', label: 'January' },
  { value: '1', label: 'February' },
  { value: '2', label: 'March' },
  { value: '3', label: 'April' },
  { value: '4', label: 'May' },
  { value: '5', label: 'June' },
  { value: '6', label: 'July' },
  { value: '7', label: 'August' },
  { value: '8', label: 'September' },
  { value: '9', label: 'October' },
  { value: '10', label: 'November' },
  { value: '11', label: 'December' }
];

const currentYear = new Date().getFullYear();
const YEARS = [
  { value: 'all', label: 'All Years' },
  ...Array.from({length: 10}, (_, i) => ({ value: String(currentYear - i), label: String(currentYear - i) }))
];

export default function AdminBackup() {
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [statusText, setStatusText] = useState('');
  
  const [dataLoaded, setDataLoaded] = useState(false);
  const [allData, setAllData] = useState({ users: {}, requests: {}, files: [], subscriptions: {}, subFiles: [], invoices: [] });
  const [filteredStats, setFilteredStats] = useState({ users: 0, requests: 0, normalFiles: 0, subFiles: 0, subscriptions: 0 });

  const [selectedMonth, setSelectedMonth] = useState('all');
  const [selectedYear, setSelectedYear] = useState('all');

  useEffect(() => {
    const fetchEverything = async () => {
      try {
        const [uSnap, rSnap, fSnap, sSnap, iSnap] = await Promise.all([
          getDocs(query(collection(db, 'users'), where('role', '==', 'client'))),
          getDocs(collection(db, 'service_requests')),
          getDocs(collection(db, 'files')),
          getDocs(collection(db, 'subscriptions')),
          getDocs(collection(db, 'invoices'))
        ]);
        
        const users = {}; uSnap.forEach(d => users[d.id] = d.data());
        const requests = {}; rSnap.forEach(d => requests[d.id] = d.data());
        const files = []; fSnap.forEach(d => files.push({ id: d.id, ...d.data() }));
        const subscriptions = {}; sSnap.forEach(d => subscriptions[d.id] = { id: d.id, ...d.data() });
        const invoices = []; iSnap.forEach(d => invoices.push({ id: d.id, ...d.data() }));

        const subFiles = [];
        const subIds = Object.keys(subscriptions);
        for (let i = 0; i < subIds.length; i += 10) {
           const batch = subIds.slice(i, i + 10);
           await Promise.all(batch.map(async (subId) => {
              const mSnap = await getDocs(collection(db, 'subscriptions', subId, 'messages'));
              mSnap.forEach(m => {
                 const d = m.data();
                 if (d.fileUrl) {
                    subFiles.push({ id: m.id, _sub: subscriptions[subId], ...d });
                 }
              });
           }));
        }

        setAllData({ users, requests, files, subscriptions, subFiles, invoices });
        setDataLoaded(true);
      } catch (err) {
        console.error("Failed to load initial data", err);
      }
    };
    fetchEverything();
  }, []);

  useEffect(() => {
    if (!dataLoaded) return;

    let normalFilesCount = 0;
    let subFilesCount = 0;

    const { users, requests, files, subscriptions, subFiles } = allData;

    files.forEach(f => {
       const req = requests[f.request_id] || {};
       const user = users[f.client_id] || {};
       let date = new Date();
       if (f.timestamp) date = new Date(resolveTimestamp(f));
       else if (req.created_at) date = new Date(resolveTimestamp(req));
       else if (user.created_at) date = new Date(resolveTimestamp(user));

       const fileYear = date.getFullYear().toString();
       const fileMonth = date.getMonth().toString();

       if ((selectedYear === 'all' || fileYear === selectedYear) &&
           (selectedMonth === 'all' || fileMonth === selectedMonth)) {
           normalFilesCount++;
       }
    });

    subFiles.forEach(sf => {
       const sub = sf._sub || {};
       let date = sub.created_at ? new Date(resolveTimestamp(sub)) : new Date();
       const fileYear = date.getFullYear().toString();
       const fileMonth = date.getMonth().toString();

       if ((selectedYear === 'all' || fileYear === selectedYear) &&
           (selectedMonth === 'all' || fileMonth === selectedMonth)) {
           subFilesCount++;
       }
    });

    setFilteredStats({
      users: Object.keys(users).length,
      requests: Object.keys(requests).length,
      subscriptions: Object.keys(subscriptions).length,
      normalFiles: normalFilesCount,
      subFiles: subFilesCount
    });

  }, [allData, dataLoaded, selectedMonth, selectedYear]);

  const safeName = (name) => {
    if (!name) return 'Unknown';
    return name.toString().replace(/[\\/:*?"<>|]/g, '-').trim() || 'Unknown';
  };

  const getVal = (obj, keywords) => {
    if (!obj) return null;
    for (const [k, v] of Object.entries(obj)) {
      if (keywords.some(kw => k.toLowerCase().includes(kw)) && v) return String(v).trim();
    }
    return null;
  };

  const handleGenerateBackup = async (backupType) => {
    const isNormal = backupType === 'normal';
    const isSub = backupType === 'subscriptions';

    let dateMsg = "All Time";
    if (selectedYear !== 'all') {
      dateMsg = selectedYear;
      if (selectedMonth !== 'all') {
        dateMsg = MONTHS.find(m => m.value === selectedMonth)?.label + ' ' + dateMsg;
      }
    }

    if (!window.confirm(`Generating a ${isSub ? 'Subscriptions' : 'Normal Services'} backup for ${dateMsg} may take several minutes. Continue?`)) {
      return;
    }
    
    setLoading(true);
    setProgress(0);
    setStatusText('Preparing files...');
    
    try {
      const { users, requests, files, subscriptions, subFiles, invoices } = allData;
      
      const backupFiles = [];
      const paidInvoices = [];

      if (isNormal) {
          files.forEach(d => {
             const fileData = { ...d, _type: 'regular' };
             const req = requests[fileData.request_id] || {};
             const user = users[fileData.client_id] || {};
             
             let date = new Date();
             if (fileData.timestamp) date = new Date(resolveTimestamp(fileData));
             else if (req.created_at) date = new Date(resolveTimestamp(req));
             else if (user.created_at) date = new Date(resolveTimestamp(user));
             
             const fileYear = date.getFullYear().toString();
             const fileMonth = date.getMonth().toString();

             if ((selectedYear === 'all' || fileYear === selectedYear) &&
                 (selectedMonth === 'all' || fileMonth === selectedMonth)) {
                 backupFiles.push(fileData);
             }
          });

          invoices.forEach(inv => {
             const isPaid = inv.status === 'paid' || (inv.advance_paid || 0) > 0 || (inv.paid_amount || 0) > 0;
             if (isPaid && !inv.subscription_id) {
                 const date = inv.created_at ? new Date(resolveTimestamp(inv)) : new Date();
                 const fileYear = date.getFullYear().toString();
                 const fileMonth = date.getMonth().toString();
                 if ((selectedYear === 'all' || fileYear === selectedYear) &&
                     (selectedMonth === 'all' || fileMonth === selectedMonth)) {
                     paidInvoices.push(inv);
                 }
             }
          });
      }

      if (isSub) {
          subFiles.forEach(d => {
             const sub = d._sub;
             let date = sub.created_at ? new Date(resolveTimestamp(sub)) : new Date();
             
             const fileYear = date.getFullYear().toString();
             const fileMonth = date.getMonth().toString();

             if ((selectedYear === 'all' || fileYear === selectedYear) &&
                 (selectedMonth === 'all' || fileMonth === selectedMonth)) {
                 
                 backupFiles.push({
                    id: d.id,
                    url: d.fileUrl,
                    file_name: d.fileName,
                    _type: 'subscription_chat',
                    _sub: sub,
                    senderRole: d.senderRole
                 });
             }
          });

          invoices.forEach(inv => {
             const isPaid = inv.status === 'paid' || (inv.advance_paid || 0) > 0 || (inv.paid_amount || 0) > 0;
             if (isPaid && inv.subscription_id) {
                 const date = inv.created_at ? new Date(resolveTimestamp(inv)) : new Date();
                 const fileYear = date.getFullYear().toString();
                 const fileMonth = date.getMonth().toString();
                 if ((selectedYear === 'all' || fileYear === selectedYear) &&
                     (selectedMonth === 'all' || fileMonth === selectedMonth)) {
                     paidInvoices.push(inv);
                 }
             }
          });
      }

      if (backupFiles.length === 0 && paidInvoices.length === 0) {
          alert('No files or invoices found for the selected filters.');
          setStatusText('');
          setLoading(false);
          return;
      }
      
      const zip = new JSZip();
      let processed = 0;
      const totalFiles = backupFiles.length;
      
      setStatusText(`Downloading ${totalFiles} files...`);

      const concurrency = 5;
      let i = 0;
      
      const downloadFile = async (fileDoc) => {
        try {
          let folderPath = '';
          let filename = safeName(fileDoc.file_name || `file_${fileDoc.id}`);

          let req = {};
          let user = {};
          let date = new Date();
          let subFolder = '';
          let baseCategory = isSub ? 'Subscriptions' : 'Normal Service Requests';
          let serviceNameStr = '';

          if (fileDoc._type === 'subscription_chat') {
             const sub = fileDoc._sub;
             user = users[sub.client_id] || {};
             date = sub.created_at ? new Date(resolveTimestamp(sub)) : new Date();
             subFolder = fileDoc.senderRole === 'admin' ? 'Files Uploaded by Admin' : 'Files Uploaded by Client';
             serviceNameStr = ` - ${safeName(sub.service_name)}`;
          } else {
             req = requests[fileDoc.request_id] || {};
             user = users[fileDoc.client_id] || {};
             
             if (fileDoc.timestamp) date = new Date(resolveTimestamp(fileDoc));
             else if (req.created_at) date = new Date(resolveTimestamp(req));
             else if (user.created_at) date = new Date(resolveTimestamp(user));
             
             const uploader = fileDoc.uploaded_by || fileDoc.uploadedBy || 'client';
             subFolder = uploader === 'client' ? 'Files Uploaded by Client' : 'Files Uploaded by Survey Team';
          }
          
          const year = date.getFullYear().toString();
          const month = String(date.getMonth() + 1).padStart(2, '0');
          
          const getState = (r, u) => getVal(r?.locationDetails, ['state']) || getVal(u?.locationDetails, ['state']) || getVal(r?.applicationDetails, ['state']) || getVal(u?.applicationDetails, ['state']) || getVal(r, ['state']) || getVal(u, ['state']) || 'Unknown State';
          const getDist = (r, u) => getVal(r?.locationDetails, ['district', 'dist']) || getVal(u?.locationDetails, ['district', 'dist']) || getVal(r?.applicationDetails, ['district', 'dist']) || getVal(u?.applicationDetails, ['district', 'dist']) || getVal(r, ['district', 'dist']) || getVal(u, ['district', 'dist']) || 'Unknown District';
          const getMandal = (r, u) => getVal(r?.locationDetails, ['mandal', 'tehsil']) || getVal(u?.locationDetails, ['mandal', 'tehsil']) || getVal(r?.applicationDetails, ['mandal', 'tehsil']) || getVal(u?.applicationDetails, ['mandal', 'tehsil']) || getVal(r, ['mandal', 'tehsil']) || getVal(u, ['mandal', 'tehsil']) || 'Unknown Mandal';
          const getVillage = (r, u) => getVal(r?.locationDetails, ['village', 'city', 'town']) || getVal(u?.locationDetails, ['village', 'city', 'town']) || getVal(r?.applicationDetails, ['village', 'city', 'town']) || getVal(u?.applicationDetails, ['village', 'city', 'town']) || getVal(r, ['village', 'city', 'town']) || getVal(u, ['village', 'city', 'town']) || 'Unknown Village';

          const state = getState(req, user);
          const district = getDist(req, user);
          const mandal = getMandal(req, user);
          const village = getVillage(req, user);
          
          const surveyNoRaw = getVal(req.applicationDetails, ['survey', 'sy.no', 'sy_no', 'sy no']) || getVal(user.applicationDetails, ['survey', 'sy.no', 'sy_no', 'sy no']);
          const clientName = user.name || user.fullName || user.displayName || 'Unknown Client';
          
          let surveyAndClientStr = '';
          if (surveyNoRaw) {
             surveyAndClientStr = `${clientName} - ${surveyNoRaw}${serviceNameStr}`;
          } else {
             surveyAndClientStr = `${clientName}${serviceNameStr}`;
          }
          
          folderPath = `${safeName(state)}/${safeName(district)}/${safeName(mandal)}/${safeName(village)}/${safeName(surveyAndClientStr)}/${subFolder}`;
          
          const url = fileDoc.url;
          if (url) {
            const res = await fetch(url);
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const blob = await res.blob();
            zip.folder(folderPath).file(filename, blob);
          }
        } catch (err) {
          console.error(`Failed to download file ${fileDoc.id}:`, err);
        } finally {
          processed++;
          setProgress(Math.round((processed / totalFiles) * 100));
        }
      };

      while (i < backupFiles.length) {
        const batch = backupFiles.slice(i, i + concurrency);
        await Promise.all(batch.map(f => downloadFile(f)));
        i += concurrency;
      }
      
      setStatusText('Generating invoice PDFs...');
      // Dynamic import of html2pdf so it doesn't block initial load if not needed
      const html2pdf = (await import('html2pdf.js')).default;

      for (let invIndex = 0; invIndex < paidInvoices.length; invIndex++) {
          const inv = paidInvoices[invIndex];
          setStatusText(`Generating invoice PDF ${invIndex + 1} of ${paidInvoices.length}...`);
          let folderPath = '';
          let req = {};
          let user = {};
          let baseCategory = isSub ? 'Subscriptions' : 'Normal Service Requests';
          let serviceNameStr = '';
          
          if (inv.subscription_id) {
             const sub = subscriptions[inv.subscription_id];
             if (sub) {
                 user = users[sub.client_id] || {};
                 serviceNameStr = ` - ${safeName(sub.service_name)}`;
             } else {
                 user = users[inv.client_id] || {};
             }
          } else {
             req = requests[inv.request_id] || Object.values(requests).find(r => r.client_id === inv.client_id) || {};
             user = users[inv.client_id] || {};
          }
          
          const date = inv.created_at ? new Date(resolveTimestamp(inv)) : new Date();
          const year = date.getFullYear().toString();
          const month = String(date.getMonth() + 1).padStart(2, '0');
          
          const getState = (r, u) => getVal(r?.locationDetails, ['state']) || getVal(u?.locationDetails, ['state']) || getVal(r?.applicationDetails, ['state']) || getVal(u?.applicationDetails, ['state']) || getVal(r, ['state']) || getVal(u, ['state']) || 'Unknown State';
          const getDist = (r, u) => getVal(r?.locationDetails, ['district', 'dist']) || getVal(u?.locationDetails, ['district', 'dist']) || getVal(r?.applicationDetails, ['district', 'dist']) || getVal(u?.applicationDetails, ['district', 'dist']) || getVal(r, ['district', 'dist']) || getVal(u, ['district', 'dist']) || 'Unknown District';
          const getMandal = (r, u) => getVal(r?.locationDetails, ['mandal', 'tehsil']) || getVal(u?.locationDetails, ['mandal', 'tehsil']) || getVal(r?.applicationDetails, ['mandal', 'tehsil']) || getVal(u?.applicationDetails, ['mandal', 'tehsil']) || getVal(r, ['mandal', 'tehsil']) || getVal(u, ['mandal', 'tehsil']) || 'Unknown Mandal';
          const getVillage = (r, u) => getVal(r?.locationDetails, ['village', 'city', 'town']) || getVal(u?.locationDetails, ['village', 'city', 'town']) || getVal(r?.applicationDetails, ['village', 'city', 'town']) || getVal(u?.applicationDetails, ['village', 'city', 'town']) || getVal(r, ['village', 'city', 'town']) || getVal(u, ['village', 'city', 'town']) || 'Unknown Village';

          const state = getState(req, user);
          const district = getDist(req, user);
          const mandal = getMandal(req, user);
          const village = getVillage(req, user);
          
          const surveyNoRaw = getVal(req.applicationDetails, ['survey', 'sy.no', 'sy_no', 'sy no']) || getVal(user.applicationDetails, ['survey', 'sy.no', 'sy_no', 'sy no']);
          const clientName = user.name || user.fullName || user.displayName || safeName(inv.client_name || 'Unknown Client');
          
          let surveyAndClientStr = '';
          if (surveyNoRaw) {
             surveyAndClientStr = `${clientName} - ${surveyNoRaw}${serviceNameStr}`;
          } else {
             surveyAndClientStr = `${clientName}${serviceNameStr}`;
          }
          
          folderPath = `${safeName(state)}/${safeName(district)}/${safeName(mandal)}/${safeName(village)}/${safeName(surveyAndClientStr)}/Invoices`;
          
          const invoiceHtml = `
            <div style="font-family: Arial, sans-serif; max-width: 800px; margin: 0 auto; padding: 20px; color: #333;">
               <div style="border-bottom: 2px solid #2563eb; padding-bottom: 10px; margin-bottom: 20px;">
                 <h1 style="color: #1e3a8a; margin: 0;">BHARAT LAND SURVEYORS</h1>
                 <p style="margin: 5px 0 0 0; font-size: 14px;">TAX INVOICE / RECEIPT</p>
               </div>
               
               <table style="width: 100%; margin-bottom: 30px;">
                 <tr>
                   <td style="vertical-align: top; width: 50%;">
                     <p><strong>Invoice ID:</strong> ${inv.invoice_id || inv.id}</p>
                     <p><strong>Date:</strong> ${date.toLocaleString()}</p>
                     <p><strong>Status:</strong> <span style="color: green; text-transform: uppercase;">${inv.status || 'Paid'}</span></p>
                   </td>
                   <td style="vertical-align: top; width: 50%; text-align: right;">
                     <p><strong>Billed To:</strong></p>
                     <p>${inv.client_name || clientName}</p>
                   </td>
                 </tr>
               </table>

               <table style="width: 100%; border-collapse: collapse; margin-bottom: 30px;">
                 <thead>
                   <tr style="background-color: #f3f4f6;">
                     <th style="padding: 10px; border: 1px solid #d1d5db; text-align: left;">Description</th>
                     <th style="padding: 10px; border: 1px solid #d1d5db; text-align: right;">Qty</th>
                     <th style="padding: 10px; border: 1px solid #d1d5db; text-align: right;">Rate (Rs)</th>
                     <th style="padding: 10px; border: 1px solid #d1d5db; text-align: right;">Amount (Rs)</th>
                   </tr>
                 </thead>
                 <tbody>
                   ${(inv.items || [{ description: inv.description || 'Land Survey Services', qty: 1, rate: inv.total_amount || 0 }]).map(item => `
                     <tr>
                       <td style="padding: 10px; border: 1px solid #d1d5db;">${item.description}</td>
                       <td style="padding: 10px; border: 1px solid #d1d5db; text-align: right;">${item.qty}</td>
                       <td style="padding: 10px; border: 1px solid #d1d5db; text-align: right;">${item.rate}</td>
                       <td style="padding: 10px; border: 1px solid #d1d5db; text-align: right;">${Number(item.qty) * Number(item.rate)}</td>
                     </tr>
                   `).join('')}
                 </tbody>
               </table>

               <div style="float: right; width: 300px;">
                 <table style="width: 100%;">
                   <tr>
                     <td style="padding: 5px; font-weight: bold;">Total Amount:</td>
                     <td style="padding: 5px; text-align: right;">Rs ${inv.total_amount || 0}</td>
                   </tr>
                   <tr>
                     <td style="padding: 5px; font-weight: bold; color: green;">Amount Paid:</td>
                     <td style="padding: 5px; text-align: right; color: green;">Rs ${inv.paid_amount || inv.advance_paid || 0}</td>
                   </tr>
                   <tr>
                     <td style="padding: 5px; font-weight: bold; border-top: 1px solid #000;">Balance Due:</td>
                     <td style="padding: 5px; text-align: right; border-top: 1px solid #000;">Rs ${inv.balance_due || 0}</td>
                   </tr>
                 </table>
               </div>
               <div style="clear: both;"></div>
            </div>
          `;
          
          try {
             const opt = {
               margin: 10,
               filename: `Invoice_${inv.invoice_id || inv.id}.pdf`,
               image: { type: 'jpeg', quality: 0.98 },
               html2canvas: { scale: 1.5, useCORS: true },
               jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' }
             };
             const pdfDataUri = await html2pdf().set(opt).from(invoiceHtml).outputPdf('datauristring');
             const base64Data = pdfDataUri.split(',')[1];
             zip.folder(folderPath).file(`Invoice_${inv.invoice_id || inv.id}.pdf`, base64Data, { base64: true });
          } catch (e) {
             console.error("PDF generation failed for", inv.id, e);
          }
      }
      
      setStatusText('Zipping files... This may take a moment.');
      const zipContent = await zip.generateAsync({ type: 'blob' }, (metadata) => {
        setStatusText(`Zipping... ${Math.round(metadata.percent)}%`);
      });
      
      const typeStr = isSub ? 'Subscriptions' : 'Normal';
      const safeDateMsg = dateMsg.replace(/ /g, '_');
      setStatusText('Saving file...');
      saveAs(zipContent, `SurveyVault_${typeStr}_Backup_${safeDateMsg}.zip`);
      setStatusText('Backup completed successfully!');
      setTimeout(() => setStatusText(''), 3000);
      
    } catch (err) {
      console.error(err);
      alert('An error occurred during backup: ' + err.message);
      setStatusText('Backup failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="p-4 lg:p-8 max-w-4xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-black text-slate-900 tracking-tight">System Backup</h1>
        <p className="text-slate-500 text-sm font-bold uppercase tracking-widest mt-1">Download Client Files & Invoices</p>
      </div>

      <div className="bg-white border border-slate-200 rounded-3xl p-6 shadow-sm">
        <div className="flex items-start gap-4 mb-6">
          <div className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
            <HardDrive size={24} />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-900">Custom Files Backup</h2>
            <p className="text-slate-500 text-sm mt-1">
              Select a specific month and year to download files and invoices. 
              You can choose to download files for Normal Services or Subscription Chats independently.
            </p>
          </div>
        </div>

        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 mb-6 flex gap-3 text-amber-800">
          <AlertTriangle className="shrink-0" size={20} />
          <div className="text-sm">
            <strong>Important Note:</strong> This backup runs in your browser and may consume significant memory. 
            Keep this tab open until the download completes.
          </div>
        </div>

        {!dataLoaded ? (
            <div className="flex flex-col items-center justify-center p-10 bg-slate-50 rounded-2xl border border-slate-200 mb-6">
               <Loader2 className="animate-spin text-amber-500 mb-2" size={24} />
               <p className="text-sm font-bold text-slate-600">Loading Database Statistics...</p>
            </div>
        ) : (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
              <div className="bg-slate-50 border border-slate-100 rounded-2xl p-4 text-center">
                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Total Clients</p>
                <p className="text-2xl font-black text-slate-900 mt-1">{filteredStats.users}</p>
              </div>
              <div className="bg-slate-50 border border-slate-100 rounded-2xl p-4 text-center">
                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Subscribers</p>
                <p className="text-2xl font-black text-slate-900 mt-1">{filteredStats.subscriptions}</p>
              </div>
              <div className="bg-slate-50 border border-slate-100 rounded-2xl p-4 text-center">
                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Normal Files</p>
                <p className="text-2xl font-black text-slate-900 mt-1">{filteredStats.normalFiles}</p>
              </div>
              <div className="bg-slate-50 border border-slate-100 rounded-2xl p-4 text-center">
                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Sub Files</p>
                <p className="text-2xl font-black text-slate-900 mt-1">{filteredStats.subFiles}</p>
              </div>
            </div>
        )}

        <div className="bg-slate-50 border border-slate-200 rounded-2xl p-5 mb-8 space-y-4">
          <h3 className="font-bold text-slate-800 flex items-center gap-2 mb-2"><Calendar size={18} /> Date Filter</h3>
          <div className="flex flex-col sm:flex-row gap-4">
            <select
              value={selectedMonth}
              onChange={e => setSelectedMonth(e.target.value)}
              className="flex-1 px-4 py-3 bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-amber-500 outline-none text-sm font-medium"
            >
              {MONTHS.map(m => <option key={m.value} value={m.value}>{m.label}</option>)}
            </select>
            <select
              value={selectedYear}
              onChange={e => setSelectedYear(e.target.value)}
              className="flex-1 px-4 py-3 bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-amber-500 outline-none text-sm font-medium"
            >
              {YEARS.map(y => <option key={y.value} value={y.value}>{y.label}</option>)}
            </select>
          </div>
        </div>

        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Button 
              onClick={() => handleGenerateBackup('normal')} 
              disabled={loading || !dataLoaded || filteredStats.normalFiles === 0} 
              className="w-full bg-slate-900 text-white font-black py-4 rounded-2xl shadow-lg shadow-slate-900/10"
            >
              <span className="flex items-center justify-center gap-2 uppercase tracking-widest text-xs">
                <FileText size={18} /> Download Normal Services Backup
              </span>
            </Button>
            
            <Button 
              onClick={() => handleGenerateBackup('subscriptions')} 
              disabled={loading || !dataLoaded || filteredStats.subFiles === 0} 
              className="w-full bg-purple-600 hover:bg-purple-700 text-white font-black py-4 rounded-2xl shadow-lg shadow-purple-900/10"
            >
              <span className="flex items-center justify-center gap-2 uppercase tracking-widest text-xs">
                <Download size={18} /> Download Subscriptions Backup
              </span>
            </Button>
          </div>
          
          {loading && (
            <div className="flex items-center justify-center gap-2 p-4 bg-slate-50 rounded-xl border border-slate-200">
                <Loader2 className="animate-spin text-slate-500" size={20} />
                <span className="font-bold text-slate-700">{progress > 0 ? `Processing... ${progress}%` : statusText}</span>
            </div>
          )}

          {statusText && !loading && (
            <p className="text-center text-sm font-bold text-emerald-600">
              {statusText}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

