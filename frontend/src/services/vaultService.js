import { doc, collection, runTransaction, query, where, orderBy, getDocs, serverTimestamp, getDoc } from 'firebase/firestore';
import { db } from './firebase';

/**
 * Perform a secure transaction to modify a client's vault balance.
 * @param {string} clientId - The ID of the client.
 * @param {string} adminId - The ID of the admin performing the action.
 * @param {number} amount - The amount to add (positive) or deduct (positive).
 * @param {string} type - 'credit' or 'debit'.
 * @param {string} description - Reason for the transaction.
 * @param {string} referenceId - Optional reference ID (e.g. UPI transaction ID, Invoice ID).
 */
export async function processVaultTransaction(clientId, adminId, amount, type, description, referenceId = '') {
  if (amount <= 0) throw new Error('Amount must be greater than zero.');
  if (type !== 'credit' && type !== 'debit') throw new Error('Invalid transaction type.');

  const clientRef = doc(db, 'users', clientId);
  const newTxRef = doc(collection(db, 'wallet_transactions'));

  try {
    await runTransaction(db, async (transaction) => {
      const clientSnap = await transaction.get(clientRef);
      if (!clientSnap.exists()) {
        throw new Error('Client not found.');
      }

      const currentBalance = clientSnap.data().vault_balance || 0;
      let newBalance = currentBalance;

      if (type === 'credit') {
        newBalance += amount;
      } else if (type === 'debit') {
        if (currentBalance < amount) {
          throw new Error('Insufficient vault balance.');
        }
        newBalance -= amount;
      }

      // Update client balance
      transaction.update(clientRef, { vault_balance: newBalance });

      // Create transaction ledger entry
      transaction.set(newTxRef, {
        transaction_id: newTxRef.id,
        user_id: clientId,
        invoice_id: referenceId || null,
        transaction_type: type === 'credit' ? 'Wallet Credit' : 'Wallet Debit',
        original_amount: amount,
        discount_percentage_used: 0,
        discount_amount: 0,
        final_amount: amount,
        balance_before: currentBalance,
        balance_after: newBalance,
        status: 'completed',
        created_at: serverTimestamp()
      });
    });
    return { success: true };
  } catch (error) {
    console.error('Vault transaction failed:', error);
    throw error;
  }
}

/**
 * Fetch transaction history for a specific client.
 */
export async function getClientVaultHistory(clientId) {
  const q = query(
    collection(db, 'wallet_transactions'),
    where('user_id', '==', clientId),
    orderBy('created_at', 'desc')
  );
  const snap = await getDocs(q);
  return snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
}
