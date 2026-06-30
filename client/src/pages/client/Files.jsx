import React from 'react';
import { useOutletContext, useNavigate } from 'react-router-dom';
import RequestDocumentManager from '../../components/shared/RequestDocumentManager';
import PendingApprovalState from '../../components/shared/PendingApprovalState';

export default function Files() {
  const { user } = useOutletContext();
  const navigate = useNavigate();

  if (user?.status === 'new') {
    return <PendingApprovalState />;
  }

  return (
    <div className="px-4 lg:px-8 py-6 max-w-6xl mx-auto pb-24">
      {/* Header */}
      <button onClick={() => navigate(-1)}
        className="flex items-center gap-2 text-slate-500 hover:text-slate-900 text-sm mb-6 transition-colors font-semibold">
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
        </svg>
        Back
      </button>

      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 mb-1" style={{ fontFamily: "'Sora', sans-serif" }}>
            Project Documents
          </h1>
          <p className="text-slate-500 text-sm font-medium">సర్వే పత్రాలు · Structured Document Workflow</p>
        </div>
      </div>

      <RequestDocumentManager clientId={user.uid} userStatus={user.status} />

    </div>
  );
}
