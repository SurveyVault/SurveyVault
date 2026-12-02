import { useState, useEffect } from 'react';
import { collection, query, orderBy, onSnapshot, doc, updateDoc, runTransaction, increment } from 'firebase/firestore';
import { db } from '../../services/firebase';
import { Gift, Check, X, Clock } from 'lucide-react';
import { resolveTimestamp } from '../../utils/helpers';

export default function GiftRequests() {
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const q = query(collection(db, 'gift_requests'), orderBy('createdAt', 'desc'));
    const unsub = onSnapshot(q, (snap) => {
      setRequests(snap.docs.map(d => ({ id: d.id, ...d.data() })));
      setLoading(false);
    });
    return () => unsub();
  }, []);

  const handleStatusUpdate = async (reqId, newStatus, pointsUsed, userId) => {
    if (!window.confirm(`Are you sure you want to mark this request as ${newStatus}?`)) return;

    try {
      if (newStatus === 'rejected') {
        // Refund points
        await runTransaction(db, async (t) => {
          const reqRef = doc(db, 'gift_requests', reqId);
          const userRef = doc(db, 'users', userId);

          t.update(reqRef, { status: newStatus });
          t.update(userRef, { totalPointsBalance: increment(pointsUsed) });
          
          const ptTxRef = doc(collection(db, 'point_transactions'));
          t.set(ptTxRef, {
            userId,
            type: 'earned',
            amount: pointsUsed,
            createdAt: new Date(),
            description: `Refund for rejected gift request`
          });
        });
      } else {
        await updateDoc(doc(db, 'gift_requests', reqId), { status: newStatus });
      }
    } catch (err) {
      console.error(err);
      alert('Failed to update request.');
    }
  };

  if (loading) return <div className="p-10 text-center text-slate-500">Loading requests...</div>;

  return (
    <div className="space-y-6 pb-20 p-4 lg:p-8 max-w-7xl mx-auto">
      <div className="flex items-center gap-3 mb-6">
        <div className="w-12 h-12 rounded-xl bg-amber-50 text-amber-500 flex items-center justify-center">
          <Gift size={24} />
        </div>
        <div>
          <h1 className="text-2xl font-bold font-sora text-slate-900">Gift Requests</h1>
          <p className="text-sm text-slate-500">Manage user point redemptions for gifts</p>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-3xl overflow-hidden shadow-sm">
        {requests.length === 0 ? (
          <div className="p-12 text-center text-slate-400">
            <Gift size={48} className="mx-auto mb-4 opacity-20" />
            <p>No gift requests found.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-500 uppercase tracking-wider">
                <tr>
                  <th className="p-4">User</th>
                  <th className="p-4">Gift Requested</th>
                  <th className="p-4">Points</th>
                  <th className="p-4">Date</th>
                  <th className="p-4">Status</th>
                  <th className="p-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {requests.map(req => (
                  <tr key={req.id} className="hover:bg-slate-50/50 transition-colors">
                    <td className="p-4">
                      <p className="font-bold text-slate-900">{req.userName}</p>
                      <p className="text-xs text-slate-500">{req.userPhone}</p>
                    </td>
                    <td className="p-4">
                      <span className="font-bold text-slate-800">{req.giftName}</span>
                    </td>
                    <td className="p-4">
                      <span className="px-2 py-1 bg-amber-100 text-amber-700 font-bold text-xs rounded border border-amber-200">
                        {req.pointsUsed}
                      </span>
                    </td>
                    <td className="p-4 text-sm text-slate-500">
                      {new Date(resolveTimestamp(req)).toLocaleDateString()}
                    </td>
                    <td className="p-4">
                      {req.status === 'pending' && <span className="flex items-center gap-1 text-amber-600 font-bold text-xs uppercase"><Clock size={12}/> Pending</span>}
                      {req.status === 'fulfilled' && <span className="flex items-center gap-1 text-emerald-600 font-bold text-xs uppercase"><Check size={12}/> Fulfilled</span>}
                      {req.status === 'rejected' && <span className="flex items-center gap-1 text-rose-600 font-bold text-xs uppercase"><X size={12}/> Rejected</span>}
                    </td>
                    <td className="p-4 text-right flex justify-end gap-2">
                      {req.status === 'pending' && (
                        <>
                          <button onClick={() => handleStatusUpdate(req.id, 'fulfilled', req.pointsUsed, req.userId)} className="p-2 text-emerald-600 bg-emerald-50 hover:bg-emerald-100 rounded-lg transition-colors border border-emerald-200" title="Mark Fulfilled">
                            <Check size={16} />
                          </button>
                          <button onClick={() => handleStatusUpdate(req.id, 'rejected', req.pointsUsed, req.userId)} className="p-2 text-rose-600 bg-rose-50 hover:bg-rose-100 rounded-lg transition-colors border border-rose-200" title="Reject & Refund">
                            <X size={16} />
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
