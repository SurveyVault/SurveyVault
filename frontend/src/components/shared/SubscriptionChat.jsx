import React, { useState, useEffect, useRef } from 'react';
import { db, storage } from '../../services/firebase';
import { collection, query, orderBy, onSnapshot, addDoc, serverTimestamp, getDocs, where, limit, deleteDoc, doc } from 'firebase/firestore';
import { ref, uploadBytesResumable, getDownloadURL, deleteObject } from 'firebase/storage';
import { Send, Paperclip, Loader2, File, Image as ImageIcon, Trash2, CheckCircle } from 'lucide-react';
import { fileMetadata } from '../../services/storageMetadata';

export default function SubscriptionChat({ subscriptionId, isAdmin, isSubAdmin, user }) {
  const [messages, setMessages] = useState([]);
  const [newMessage, setNewMessage] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const messagesEndRef = useRef(null);
  const fileInputRef = useRef(null);

  useEffect(() => {
    if (!subscriptionId) return;

    const messagesRef = collection(db, 'subscriptions', subscriptionId, 'messages');
    const q = query(messagesRef, orderBy('timestamp', 'asc'));

    const unsubscribe = onSnapshot(q, (snapshot) => {
      setMessages(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
      setTimeout(() => messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 100);
    });

    return () => unsubscribe();
  }, [subscriptionId]);

  const handleSendMessage = async (e) => {
    e?.preventDefault();
    if (!newMessage.trim() && !uploading) return;

    const messageText = newMessage.trim();
    setNewMessage('');

    try {
      await addDoc(collection(db, 'subscriptions', subscriptionId, 'messages'), {
        text: messageText,
        senderId: user.uid,
        senderName: isAdmin ? 'Admin' : (isSubAdmin ? 'Sub-Admin' : (user.name || 'Client')),
        senderRole: isAdmin ? 'admin' : (isSubAdmin ? 'subadmin' : 'client'),
        status: isSubAdmin ? 'pending_approval' : 'approved',
        timestamp: serverTimestamp(),
      });
      
    } catch (err) {
      console.error('Failed to send message:', err);
      alert('Failed to send message.');
    }
  };

  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    
    setUploading(true);
    setUploadProgress(0);

    try {
      const storagePath = `subscription_chats/${subscriptionId}/${Date.now()}_${file.name}`;
      const storageRef = ref(storage, storagePath);
      const task = uploadBytesResumable(
        storageRef,
        file,
        fileMetadata(subscriptionId, isAdmin ? 'admin' : (isSubAdmin ? 'subadmin' : 'client'), user?.uid)
      );

      task.on('state_changed', 
        (snap) => {
          setUploadProgress(Math.round((snap.bytesTransferred / snap.totalBytes) * 100));
        },
        (error) => {
          console.error(error);
          setUploading(false);
          alert('Upload failed: ' + error.message);
        },
        async () => {
          const url = await getDownloadURL(task.snapshot.ref);
          await addDoc(collection(db, 'subscriptions', subscriptionId, 'messages'), {
            text: '',
            fileUrl: url,
            fileName: file.name,
            fileType: file.type,
            storagePath: storagePath,
            senderId: user.uid,
            senderName: isAdmin ? 'Admin' : (isSubAdmin ? 'Sub-Admin' : (user.name || 'Client')),
            senderRole: isAdmin ? 'admin' : (isSubAdmin ? 'subadmin' : 'client'),
            status: isSubAdmin ? 'pending_approval' : 'approved',
            timestamp: serverTimestamp(),
          });
          setUploading(false);
        }
      );
    } catch (err) {
      console.error(err);
      setUploading(false);
      alert('Upload failed.');
    }
  };

  const handleDeleteMessage = async (msgId, storagePath) => {
    if (!window.confirm("Are you sure you want to delete this message?")) return;
    try {
      if (storagePath) {
        await deleteObject(ref(storage, storagePath)).catch(e => console.log('Storage delete failed', e));
      }
      await deleteDoc(doc(db, 'subscriptions', subscriptionId, 'messages', msgId));
    } catch (err) {
      console.error(err);
      alert('Failed to delete message');
    }
  };

  const handleApproveMessage = async (msgId) => {
    try {
      import('firebase/firestore').then(({ updateDoc }) => {
        updateDoc(doc(db, 'subscriptions', subscriptionId, 'messages', msgId), {
          status: 'approved'
        });
      });
    } catch (err) {
      console.error(err);
      alert('Failed to approve message');
    }
  };

  const formatTime = (timestamp) => {
    if (!timestamp?.toDate) return '';
    return timestamp.toDate().toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
  };

  return (
    <div className="flex flex-col h-[400px] bg-slate-50 border border-slate-200 rounded-2xl overflow-hidden mt-4">
      {/* Header */}
      <div className="bg-white border-b border-slate-200 px-4 py-3 flex items-center justify-between">
        <h3 className="font-bold text-slate-800 text-sm">Subscription Chat</h3>
      </div>

      {/* Messages Area */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {messages.length === 0 ? (
          <div className="flex items-center justify-center h-full text-center text-slate-400 text-sm italic">
            No messages yet. Send a message to get started.
          </div>
        ) : (
          messages.filter(msg => {
            // Clients should only see approved messages
            if (!isAdmin && !isSubAdmin) return msg.status !== 'pending_approval';
            return true;
          }).map(msg => {
            const isMe = msg.senderId === user.uid;
            const isPending = msg.status === 'pending_approval';
            
            return (
              <div key={msg.id} className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}>
                <div className="flex items-center gap-2 mb-1">
                  {!isMe && <span className="text-[10px] font-bold text-slate-500 uppercase">{msg.senderName}</span>}
                  {isAdmin && (
                    <button 
                      onClick={() => handleDeleteMessage(msg.id, msg.storagePath)} 
                      className="text-slate-300 hover:text-red-500 transition-colors p-1" 
                      title="Delete message"
                    >
                      <Trash2 size={12} />
                    </button>
                  )}
                  {isAdmin && isPending && (
                    <button 
                      onClick={() => handleApproveMessage(msg.id)} 
                      className="text-amber-500 hover:text-emerald-600 transition-colors p-1 flex items-center gap-1" 
                      title="Approve message"
                    >
                      <CheckCircle size={12} /> <span className="text-[10px] font-bold">Approve</span>
                    </button>
                  )}
                </div>
                <div className={`max-w-[85%] rounded-2xl px-4 py-2.5 shadow-sm ${isMe ? 'bg-blue-600 text-white rounded-br-none' : (isPending ? 'bg-amber-50 border border-amber-200 text-amber-900 rounded-bl-none' : 'bg-white border border-slate-200 text-slate-800 rounded-bl-none')}`}>
                  {isPending && (
                    <div className="text-[10px] uppercase font-bold text-amber-600 mb-1 flex items-center gap-1">
                      <Loader2 size={10} className="animate-spin" /> Pending Approval
                    </div>
                  )}
                  {msg.text && <p className="text-sm">{msg.text}</p>}
                  
                  {msg.fileUrl && (
                    <a 
                      href={msg.fileUrl} 
                      target="_blank" 
                      rel="noopener noreferrer"
                      className={`flex items-center gap-2 p-2 rounded-xl mt-1 ${isMe ? 'bg-blue-700/50 hover:bg-blue-700' : 'bg-slate-50 border border-slate-100 hover:bg-slate-100'} transition-colors`}
                    >
                      {msg.fileType?.includes('image') ? <ImageIcon size={16} /> : <File size={16} />}
                      <span className="text-xs font-semibold truncate max-w-[150px]">{msg.fileName}</span>
                    </a>
                  )}
                  
                  <span className={`text-[9px] mt-1 block ${isMe ? 'text-blue-200' : (isPending ? 'text-amber-500' : 'text-slate-400')}`}>
                    {formatTime(msg.timestamp)}
                  </span>
                </div>
              </div>
            );
          })
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Input Area */}
      <div className="p-3 bg-white border-t border-slate-200">
        {uploading && (
          <div className="flex items-center gap-2 px-3 py-1 mb-2 bg-blue-50 text-blue-600 rounded-lg text-xs font-semibold">
            <Loader2 size={12} className="animate-spin" />
            Uploading attachment... {uploadProgress}%
          </div>
        )}
        <form onSubmit={handleSendMessage} className="flex items-end gap-2">
          <input 
            type="file" 
            ref={fileInputRef} 
            onChange={handleFileUpload} 
            className="hidden" 
          />
          <button 
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
            className="p-2.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-xl transition-colors shrink-0"
            title="Attach file"
          >
            <Paperclip size={20} />
          </button>
          
          <input
            type="text"
            value={newMessage}
            onChange={(e) => setNewMessage(e.target.value)}
            placeholder="Type a message..."
            className="flex-1 bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
            disabled={uploading}
          />
          
          <button 
            type="submit"
            disabled={!newMessage.trim() || uploading}
            className="p-2.5 bg-blue-600 text-white rounded-xl hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed shrink-0 shadow-sm"
          >
            <Send size={18} className={newMessage.trim() ? "translate-x-0.5" : ""} />
          </button>
        </form>
      </div>
    </div>
  );
}
