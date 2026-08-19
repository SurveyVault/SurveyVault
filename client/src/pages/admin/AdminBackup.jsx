import React, { useState, useEffect } from 'react';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { db } from '../../services/firebase';
import JSZip from 'jszip';
import { saveAs } from 'file-saver';
import { Download, Loader2, HardDrive, AlertTriangle } from 'lucide-react';
import Button from '../../components/common/Button';
import { resolveTimestamp } from '../../utils/helpers';

export default function AdminBackup() {
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [statusText, setStatusText] = useState('');
  const [stats, setStats] = useState({ users: 0, requests: 0, files: 0 });

  useEffect(() => {
    // Quick fetch for stats
    const fetchStats = async () => {
      try {
        const uSnap = await getDocs(query(collection(db, 'users'), where('role', '==', 'client')));
        const rSnap = await getDocs(collection(db, 'service_requests'));
        const fSnap = await getDocs(collection(db, 'files'));
        setStats({ users: uSnap.size, requests: rSnap.size, files: fSnap.size });
      } catch (err) {
        console.error(err);
      }
    };
    fetchStats();
  }, []);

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

  const handleGenerateBackup = async () => {
    if (!window.confirm("Generating a full backup may take several minutes and consume significant memory/bandwidth depending on the number of files. Continue?")) {
      return;
    }
    
    setLoading(true);
    setProgress(0);
    setStatusText('Fetching database records...');
    
    try {
      // 1. Fetch Users
      const uSnap = await getDocs(query(collection(db, 'users'), where('role', '==', 'client')));
      const usersMap = {};
      uSnap.forEach(d => { usersMap[d.id] = d.data(); });
      
      // 2. Fetch Requests
      const rSnap = await getDocs(collection(db, 'service_requests'));
      const requestsMap = {};
      rSnap.forEach(d => { requestsMap[d.id] = { id: d.id, ...d.data() }; });
      
      // 3. Fetch Files
      const fSnap = await getDocs(collection(db, 'files'));
      const files = [];
      fSnap.forEach(d => files.push({ id: d.id, ...d.data(), _type: 'regular' }));
      
      // 4. Fetch Subscriptions and Chats
      const subsSnap = await getDocs(collection(db, 'subscriptions'));
      const subscriptionsMap = {};
      subsSnap.forEach(d => { subscriptionsMap[d.id] = { id: d.id, ...d.data() }; });
      
      for (const subId of Object.keys(subscriptionsMap)) {
         const msgSnap = await getDocs(collection(db, 'subscriptions', subId, 'messages'));
         msgSnap.forEach(m => {
            const mData = m.data();
            if (mData.fileUrl) {
               files.push({
                  id: m.id,
                  url: mData.fileUrl,
                  file_name: mData.fileName,
                  _type: 'subscription_chat',
                  _sub: subscriptionsMap[subId],
                  senderRole: mData.senderRole
               });
            }
         });
      }
      
      // 5. Fetch Invoices (Paid only)
      const invSnap = await getDocs(collection(db, 'invoices'));
      const paidInvoices = [];
      invSnap.forEach(d => {
         const inv = { id: d.id, ...d.data() };
         const isPaid = inv.status === 'paid' || (inv.advance_paid || 0) > 0 || (inv.paid_amount || 0) > 0;
         if (isPaid) paidInvoices.push(inv);
      });
      
      const zip = new JSZip();
      
      let processed = 0;
      const totalFiles = files.length;
      
      setStatusText(`Downloading ${totalFiles} files...`);

      // Using a concurrency limit to avoid overwhelming the browser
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
          let baseCategory = 'Normal Service Requests';
          let serviceNameStr = '';

          if (fileDoc._type === 'subscription_chat') {
             const sub = fileDoc._sub;
             user = usersMap[sub.client_id] || {};
             date = sub.created_at ? new Date(resolveTimestamp(sub)) : new Date();
             subFolder = fileDoc.senderRole === 'admin' ? 'Files Uploaded by Admin' : 'Files Uploaded by Client';
             baseCategory = 'Subscriptions';
             serviceNameStr = ` - ${safeName(sub.service_name)}`;
          } else {
             req = requestsMap[fileDoc.request_id] || {};
             user = usersMap[fileDoc.client_id] || {};
             
             if (fileDoc.timestamp) date = new Date(resolveTimestamp(fileDoc));
             else if (req.created_at) date = new Date(resolveTimestamp(req));
             else if (user.created_at) date = new Date(resolveTimestamp(user));
             
             const uploader = fileDoc.uploaded_by || fileDoc.uploadedBy || 'client';
             subFolder = uploader === 'client' ? 'Files Uploaded by Client' : 'Files Uploaded by Survey Team';
          }
          
          const year = date.getFullYear().toString();
          
          const district = getVal(req.locationDetails, ['district']) || getVal(user.locationDetails, ['district']) || getVal(req.applicationDetails, ['district']) || getVal(user.applicationDetails, ['district']) || 'Unknown District';
          const mandal = getVal(req.locationDetails, ['mandal']) || getVal(user.locationDetails, ['mandal']) || getVal(req.applicationDetails, ['mandal']) || getVal(user.applicationDetails, ['mandal']) || 'Unknown Mandal';
          const village = getVal(req.locationDetails, ['village']) || getVal(user.locationDetails, ['village']) || getVal(req.applicationDetails, ['village']) || getVal(user.applicationDetails, ['village']) || 'Unknown Village';
          
          const surveyNoRaw = getVal(req.applicationDetails, ['survey', 'sy.no', 'sy_no', 'sy no']) || getVal(user.applicationDetails, ['survey', 'sy.no', 'sy_no', 'sy no']);
          const clientName = user.name || user.fullName || user.displayName || 'Unknown Client';
          
          let surveyAndClientStr = '';
          if (surveyNoRaw) {
             surveyAndClientStr = `${surveyNoRaw} & ${clientName}${serviceNameStr}`;
          } else {
             const userId = user.client_id || user.id || user.uid || 'UnknownUser';
             surveyAndClientStr = `${userId} & ${clientName}${serviceNameStr}`;
          }
          
          folderPath = `${year}/${baseCategory}/${safeName(district)}/${safeName(mandal)}/${safeName(village)}/${safeName(surveyAndClientStr)}/${subFolder}`;
          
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

      // Process in batches
      while (i < files.length) {
        const batch = files.slice(i, i + concurrency);
        await Promise.all(batch.map(f => downloadFile(f)));
        i += concurrency;
      }
      
      // Generate Invoices Text Files
      setStatusText('Generating invoice files...');
      paidInvoices.forEach(inv => {
          let folderPath = '';
          let req = {};
          let user = {};
          let baseCategory = 'Normal Service Requests';
          let serviceNameStr = '';
          
          if (inv.subscription_id) {
             const sub = subscriptionsMap[inv.subscription_id];
             if (sub) {
                 user = usersMap[sub.client_id] || {};
                 baseCategory = 'Subscriptions';
                 serviceNameStr = ` - ${safeName(sub.service_name)}`;
             } else {
                 user = usersMap[inv.client_id] || {};
             }
          } else {
             req = requestsMap[inv.request_id] || Object.values(requestsMap).find(r => r.client_id === inv.client_id) || {};
             user = usersMap[inv.client_id] || {};
          }
          
          const date = inv.created_at ? new Date(resolveTimestamp(inv)) : new Date();
          const year = date.getFullYear().toString();
          
          const district = getVal(req.locationDetails, ['district']) || getVal(user.locationDetails, ['district']) || getVal(req.applicationDetails, ['district']) || getVal(user.applicationDetails, ['district']) || 'Unknown District';
          const mandal = getVal(req.locationDetails, ['mandal']) || getVal(user.locationDetails, ['mandal']) || getVal(req.applicationDetails, ['mandal']) || getVal(user.applicationDetails, ['mandal']) || 'Unknown Mandal';
          const village = getVal(req.locationDetails, ['village']) || getVal(user.locationDetails, ['village']) || getVal(req.applicationDetails, ['village']) || getVal(user.applicationDetails, ['village']) || 'Unknown Village';
          
          const surveyNoRaw = getVal(req.applicationDetails, ['survey', 'sy.no', 'sy_no', 'sy no']) || getVal(user.applicationDetails, ['survey', 'sy.no', 'sy_no', 'sy no']);
          const clientName = user.name || user.fullName || user.displayName || safeName(inv.client_name || 'Unknown Client');
          
          let surveyAndClientStr = '';
          if (surveyNoRaw) {
             surveyAndClientStr = `${surveyNoRaw} & ${clientName}${serviceNameStr}`;
          } else {
             const userId = user.client_id || user.id || inv.client_id || 'UnknownUser';
             surveyAndClientStr = `${userId} & ${clientName}${serviceNameStr}`;
          }
          
          folderPath = `${year}/${baseCategory}/${safeName(district)}/${safeName(mandal)}/${safeName(village)}/${safeName(surveyAndClientStr)}/Paid Invoices`;
          
          const invoiceText = `INVOICE / RECEIPT\n` +
            `=================\n` +
            `Invoice ID: ${inv.id}\n` +
            `Client: ${inv.client_name}\n` +
            `Total Amount: Rs ${inv.total_amount || 0}\n` +
            `Amount Paid: Rs ${inv.paid_amount || inv.advance_paid || 0}\n` +
            `Balance Due: Rs ${inv.balance_due || 0}\n` +
            `Status: ${inv.status || 'Paid'}\n` +
            `Date: ${inv.created_at ? new Date(resolveTimestamp(inv)).toLocaleString() : 'N/A'}\n\n` +
            `Items:\n` +
            (inv.items || []).map(item => `- ${item.description} | Qty: ${item.qty} | Rate: ${item.rate}`).join('\n') +
            `\n`;
            
          zip.folder(folderPath).file(`Invoice_${inv.invoice_id || inv.id}.txt`, invoiceText);
      });
      
      setStatusText('Zipping files... This may take a moment.');
      const zipContent = await zip.generateAsync({ type: 'blob' }, (metadata) => {
        setStatusText(`Zipping... ${Math.round(metadata.percent)}%`);
      });
      
      setStatusText('Saving file...');
      saveAs(zipContent, `SurveyVault_Backup_${new Date().toISOString().split('T')[0]}.zip`);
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
        <p className="text-slate-500 text-sm font-bold uppercase tracking-widest mt-1">Download All Client Files</p>
      </div>

      <div className="bg-white border border-slate-200 rounded-3xl p-6 shadow-sm">
        <div className="flex items-start gap-4 mb-6">
          <div className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
            <HardDrive size={24} />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-900">Full Files Backup</h2>
            <p className="text-slate-500 text-sm mt-1">
              This tool will download all client files across the entire database and organize them into folders by <strong>Year &gt; District &gt; Mandal &gt; Village &gt; Survey Number &amp; Client Name</strong>. 
              Each survey folder will contain subfolders for "Files Uploaded by Client" and "Files Uploaded by Survey Team".
            </p>
          </div>
        </div>

        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 mb-8 flex gap-3 text-amber-800">
          <AlertTriangle className="shrink-0" size={20} />
          <div className="text-sm">
            <strong>Important Note:</strong> Because this backup runs in your browser, it may consume a lot of memory. 
            If you have thousands of files, we recommend keeping this tab open and active until the download completes.
          </div>
        </div>

        <div className="grid grid-cols-3 gap-4 mb-8">
          <div className="bg-slate-50 border border-slate-100 rounded-2xl p-4 text-center">
            <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Total Clients</p>
            <p className="text-2xl font-black text-slate-900 mt-1">{stats.users}</p>
          </div>
          <div className="bg-slate-50 border border-slate-100 rounded-2xl p-4 text-center">
            <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Service Requests</p>
            <p className="text-2xl font-black text-slate-900 mt-1">{stats.requests}</p>
          </div>
          <div className="bg-slate-50 border border-slate-100 rounded-2xl p-4 text-center">
            <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Total Files</p>
            <p className="text-2xl font-black text-slate-900 mt-1">{stats.files}</p>
          </div>
        </div>

        <div className="space-y-4">
          <Button 
            onClick={handleGenerateBackup} 
            disabled={loading || stats.files === 0} 
            className="w-full bg-slate-900 text-white font-black py-4 rounded-2xl shadow-lg shadow-slate-900/10"
          >
            {loading ? (
              <span className="flex items-center justify-center gap-2">
                <Loader2 className="animate-spin" size={20} />
                {progress > 0 ? `Processing... ${progress}%` : 'Starting Backup...'}
              </span>
            ) : (
              <span className="flex items-center justify-center gap-2 uppercase tracking-widest">
                <Download size={20} /> Generate & Download Backup ZIP
              </span>
            )}
          </Button>

          {statusText && (
            <p className="text-center text-sm font-bold text-slate-600 animate-pulse">
              {statusText}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
