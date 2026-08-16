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
      fSnap.forEach(d => files.push({ id: d.id, ...d.data() }));
      
      const zip = new JSZip();
      
      let processed = 0;
      const totalFiles = files.length;
      
      setStatusText(`Downloading ${totalFiles} files...`);

      // Using a concurrency limit to avoid overwhelming the browser
      const concurrency = 5;
      let i = 0;
      
      const downloadFile = async (fileDoc) => {
        try {
          const req = requestsMap[fileDoc.request_id] || {};
          const user = usersMap[fileDoc.client_id] || {};
          
          // Determine Year
          let date = null;
          if (fileDoc.timestamp) date = new Date(resolveTimestamp(fileDoc));
          else if (req.created_at) date = new Date(resolveTimestamp(req));
          else if (user.created_at) date = new Date(resolveTimestamp(user));
          else date = new Date();
          
          const year = date.getFullYear().toString();
          
          // Determine District
          const district = getVal(req.locationDetails, ['district']) || getVal(user.locationDetails, ['district']) || getVal(req.applicationDetails, ['district']) || getVal(user.applicationDetails, ['district']) || 'Unknown District';
          
          // Determine Survey Number
          const surveyNo = getVal(req.applicationDetails, ['survey', 'sy.no', 'sy_no', 'sy no']) || getVal(user.applicationDetails, ['survey', 'sy.no', 'sy_no', 'sy no']) || req.id || 'Unknown Survey No';
          
          // Determine Folder (Client vs Survey Team)
          const uploader = fileDoc.uploaded_by || fileDoc.uploadedBy || 'client';
          const subFolder = uploader === 'client' ? 'Files Uploaded by Client' : 'Files Uploaded by Survey Team';
          
          // Fetch the actual file blob
          const url = fileDoc.url;
          if (url) {
            const res = await fetch(url);
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const blob = await res.blob();
            
            const filename = safeName(fileDoc.file_name || `file_${fileDoc.id}`);
            const folderPath = `${year}/${safeName(district)}/${safeName(surveyNo)}/${subFolder}`;
            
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
              This tool will download all client files across the entire database and organize them into folders by <strong>Year &gt; District &gt; Survey Number</strong>. 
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
