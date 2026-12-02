import { useState, useEffect } from 'react';
import {
  collection, query, where, onSnapshot, orderBy,
} from 'firebase/firestore';
import { db } from '../services/firebase';

/**
 * useInvoices – Real-time listener for a client's invoices.
 */
export default function useInvoices(clientId) {
  const [invoices, setInvoices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!clientId) {
      setInvoices([]);
      setLoading(false);
      return;
    }

    setLoading(true);

    const q = query(
      collection(db, 'invoices'),
      where('client_id', '==', clientId),
      orderBy('created_at', 'desc')
    );

    const unsub = onSnapshot(
      q,
      (snap) => {
        const data = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        setInvoices(data);
        setLoading(false);
      },
      (err) => {
        console.error('useInvoices error:', err);
        setError(err.message);
        setLoading(false);
      }
    );

    return () => unsub();
  }, [clientId]);

  // Latest invoice for quick access
  const latestInvoice = invoices.length > 0 ? invoices[0] : null;

  // Computed totals across all invoices
  const totals = invoices.reduce(
    (acc, inv) => ({
      totalAmount: acc.totalAmount + (inv.total_amount || 0),
      totalPaid: acc.totalPaid + (inv.advance_paid || 0),
      totalDue: acc.totalDue + (inv.balance_due || 0),
    }),
    { totalAmount: 0, totalPaid: 0, totalDue: 0 }
  );

  return { invoices, loading, error, latestInvoice, totals };
}
