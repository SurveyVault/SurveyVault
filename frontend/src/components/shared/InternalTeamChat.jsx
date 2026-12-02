import React, { useState, useEffect, useRef } from 'react';
import { db, storage } from '../../services/firebase';
import { collection, query, orderBy, onSnapshot, addDoc, serverTimestamp, getDocs, getDoc, where, limit, deleteDoc, doc } from 'firebase/firestore';
import { ref, uploadBytesResumable, getDownloadURL, deleteObject } from 'firebase/storage';
import { Send, Paperclip, Loader2, File, Image as ImageIcon, Trash2 } from 'lucide-react';
import useAuth from '../../hooks/useAuth';
import { createNotification } from '../../services/notificationService';
import { fileMetadata } from '../../services/storageMetadata';

export default function InternalTeamChat({ requestId, requestStatus, isAdmin }) {
  const { user } = useAuth();
  const [messages, setMessages] = useState([]);
  const [newMessage, setNewMessage] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const chatContainerRef = useRef(null);
  const fileInputRef = useRef(null);

  useEffect(() => {
    if (!requestId) return;

    const messagesRef = collection(db, 'service_requests', requestId, 'internal_messages');
    const q = query(messagesRef, orderBy('timestamp', 'asc'));

    const unsubscribe = onSnapshot(q, (snapshot) => {
      setMessages(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
      // Scroll only the chat container to the bottom
      setTimeout(() => {
        if (chatContainerRef.current) {
          chatContainerRef.current.scrollTop = chatContainerRef.current.scrollHeight;
        }
      }, 100);
    });

    return () => unsubscribe();
  }, [requestId]);

  const handleSendMessage = async (e) => {
    e?.preventDefault();
    if (!newMessage.trim() && !uploading) return;

    const messageText = newMessage.trim();
    setNewMessage('');

    try {
      await addDoc(collection(db, 'service_requests', requestId, 'internal_messages'), {
        text: messageText,
        senderId: user.uid,
        senderName: user.name || (isAdmin ? 'Admin' : 'Subadmin'),
        senderRole: isAdmin ? 'admin' : 'subadmin',
        timestamp: serverTimestamp(),
      });
      
      // Notify the other party
      const notifTargetRole = isAdmin ? 'subadmin' : 'admin';
      
      if (isAdmin) {
         // Notify assigned subadmin
         const reqSnap = await getDoc(doc(db, 'service_requests', requestId));
         if (reqSnap.exists() && reqSnap.data().assigned_subadmin_id) {
            await createNotification({
              userId: reqSnap.data().assigned_subadmin_id,
              title: 'New Internal Message',
              message: `Admin left a message on request #${requestId.slice(-6).toUpperCase()}`,
              type: 'internal_message',
            });
         }
      } else {
         // Subadmin notifying admin
         const adminSnap = await getDocs(query(collection(db, 'users'), where('role', '==', 'admin'), limit(1)));
         if (!adminSnap.empty) {
            await createNotification({
              userId: adminSnap.docs[0].id,
              title: 'New Internal Message',
              message: `Subadmin left a message on request #${requestId.slice(-6).toUpperCase()}`,
              type: 'internal_message',
            });
         }
      }
      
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
      const storagePath = `internal_chats/${requestId}/${Date.now()}_${file.name}`;
      const storageRef = ref(storage, storagePath);
      const task = uploadBytesResumable(storageRef, file, fileMetadata(requestId, isAdmin ? 'admin' : 'subadmin', user?.uid));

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
          await addDoc(collection(db, 'service_requests', requestId, 'internal_messages'), {
            text: '',
            fileUrl: url,
            fileName: file.name,
            fileType: file.type,
            storagePath: storagePath,
            senderId: user.uid,
            senderName: user.name || (isAdmin ? 'Admin' : 'Subadmin'),
            senderRole: isAdmin ? 'admin' : 'subadmin',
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
      await deleteDoc(doc(db, 'service_requests', requestId, 'internal_messages', msgId));
    } catch (err) {
      console.error(err);
      alert('Failed to delete message');
    }
  };

  const formatTime = (timestamp) => {
    if (!timestamp?.toDate) return '';
    return timestamp.toDate().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  return (
    <div className="flex flex-col h-[400px] bg-slate-50 border border-slate-200 rounded-2xl overflow-hidden">
      {/* Header */}
      <div className="bg-white border-b border-slate-200 px-4 py-3 flex items-center justify-between">
        <div>
          <h3 className="font-bold text-slate-800 text-sm">Internal Team Chat</h3>
          <p className="text-[10px] text-slate-500 uppercase tracking-wider font-semibold">Hidden from client</p>
        </div>
      </div>

      {/* Messages Area */}
      <div ref={chatContainerRef} className="flex-1 overflow-y-auto p-4 space-y-4 scroll-smooth">
        {messages.length === 0 ? (
          <div className="flex items-center justify-center h-full text-center text-slate-400 text-sm italic">
            No messages yet. Start the internal discussion here.
          </div>
        ) : (
          messages.map(msg => {
            const isMe = msg.senderId === user.uid;
            
            return (
              <div key={msg.id} className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}>
                <div className="flex items-center gap-2 mb-1">
                  {!isMe && <span className="text-[10px] font-bold text-slate-500 uppercase">{msg.senderName} ({msg.senderRole})</span>}
                  {(isMe || isAdmin) && (
                    <button 
                      onClick={() => handleDeleteMessage(msg.id, msg.storagePath)} 
                      className="text-slate-300 hover:text-red-500 transition-colors p-1" 
                      title="Delete message"
                    >
                      <Trash2 size={12} />
                    </button>
                  )}
                </div>
                <div className={`max-w-[85%] rounded-2xl px-4 py-2.5 shadow-sm ${isMe ? 'bg-indigo-600 text-white rounded-br-none' : 'bg-white border border-slate-200 text-slate-800 rounded-bl-none'}`}>
                  {msg.text && <p className="text-sm">{msg.text}</p>}
                  
                  {msg.fileUrl && (
                    <a 
                      href={msg.fileUrl} 
                      target="_blank" 
                      rel="noopener noreferrer"
                      className={`flex items-center gap-2 p-2 rounded-xl mt-1 ${isMe ? 'bg-indigo-700/50 hover:bg-indigo-700' : 'bg-slate-50 border border-slate-100 hover:bg-slate-100'} transition-colors`}
                    >
                      {msg.fileType?.includes('image') ? <ImageIcon size={16} /> : <File size={16} />}
                      <span className="text-xs font-semibold truncate max-w-[150px]">{msg.fileName}</span>
                    </a>
                  )}
                  
                  <span className={`text-[9px] mt-1 block ${isMe ? 'text-indigo-200' : 'text-slate-400'}`}>
                    {formatTime(msg.timestamp)}
                  </span>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Input Area */}
      <div className="p-3 bg-white border-t border-slate-200">
        {uploading && (
          <div className="flex items-center gap-2 px-3 py-1 mb-2 bg-indigo-50 text-indigo-600 rounded-lg text-xs font-semibold">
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
            className="p-2.5 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-xl transition-colors shrink-0"
            title="Attach file"
          >
            <Paperclip size={20} />
          </button>
          
          <input
            type="text"
            value={newMessage}
            onChange={(e) => setNewMessage(e.target.value)}
            placeholder="Type an internal message..."
            className="flex-1 bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
            disabled={uploading}
          />
          
          <button 
            type="submit"
            disabled={!newMessage.trim() || uploading}
            className="p-2.5 bg-indigo-600 text-white rounded-xl hover:bg-indigo-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed shrink-0 shadow-sm"
          >
            <Send size={18} className={newMessage.trim() ? "translate-x-0.5" : ""} />
          </button>
        </form>
      </div>
    </div>
  );
}
