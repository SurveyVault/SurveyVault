import React from 'react';
import { useOutletContext, useNavigate } from 'react-router-dom';
import RequestDocumentManager from '../../components/shared/RequestDocumentManager';
import PendingApprovalState from '../../components/shared/PendingApprovalState';

export default function ClientVersions() {
  const { user } = useOutletContext();
  const navigate = useNavigate();

  if (user?.status === 'new') {
    return <PendingApprovalState />;
  }

  return (
    <div className="px-4 lg:px-8 py-6 max-w-4xl mx-auto">
      <button onClick={() => navigate(-1)} className="flex items-center gap-2 text-slate-500 hover:text-slate-900 text-sm mb-6 transition-colors">
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" /></svg>
        Back
      </button>
      
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-slate-900 mb-1" style={{ fontFamily: "'Sora', sans-serif" }}>Documents & Requests</h1>
        <p className="text-slate-500 text-sm">Track all documents exchanged for each of your service requests</p>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden mb-8">
        <div className="p-6 border-b border-slate-100 bg-slate-50">
          <h2 className="text-lg font-bold text-slate-800">Request Document Manager</h2>
          <p className="text-xs text-slate-500 mt-1">Manage documents grouped by your service requests</p>
        </div>
        <div className="p-6">
          <RequestDocumentManager clientId={user?.uid || user?.id} readOnly={false} currentUserId={user?.uid} />
        </div>
      </div>
    </div>
  );
}
