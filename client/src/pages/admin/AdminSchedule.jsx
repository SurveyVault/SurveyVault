import React, { useState, useEffect } from 'react';
import { db } from '../../services/firebase';
import { doc, getDoc, setDoc, collection, getDocs, query, where } from 'firebase/firestore';
import { ChevronLeft, ChevronRight, Save, ArrowLeft, Calendar as CalendarIcon, X, Plus, Trash2, Clock, MapPin, User, CheckCircle2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';

export default function AdminSchedule() {
  const navigate = useNavigate();
  const [unavailableDates, setUnavailableDates] = useState([]);
  const [personalEvents, setPersonalEvents] = useState([]);
  const [serviceRequests, setServiceRequests] = useState([]);
  const [subscriptionsList, setSubscriptionsList] = useState([]);
  
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [currentDate, setCurrentDate] = useState(new Date());

  // Modal State
  const [selectedDay, setSelectedDay] = useState(null); // String YYYY-MM-DD
  const [isModalOpen, setIsModalOpen] = useState(false);
  
  // New Event Form State
  const [newEventTitle, setNewEventTitle] = useState('');
  const [newEventDesc, setNewEventDesc] = useState('');
  const [isAddingEvent, setIsAddingEvent] = useState(false);

  useEffect(() => {
    const fetchData = async () => {
      setLoading(true);
      try {
        // Fetch Admin Schedule (available dates & personal events)
        const scheduleDoc = await getDoc(doc(db, 'settings', 'admin_schedule'));
        if (scheduleDoc.exists()) {
          const data = scheduleDoc.data();
          setUnavailableDates(data.unavailable_dates || []);
          setPersonalEvents(data.personal_events || []);
        }

        // Fetch Service Requests with expected completion date
        // Since we can't easily query where != null without an index, we fetch active requests or all 
        // For efficiency, we will fetch all requests that have expected_completion_date. 
        // Using getDocs with a query for expected_completion_date > ''
        const reqQuery = query(collection(db, 'service_requests'), where('expected_completion_date', '!=', ''));
        const reqSnap = await getDocs(reqQuery);
        const reqs = [];
        reqSnap.forEach(doc => {
          const data = doc.data();
          if (data.expected_completion_date) {
            reqs.push({ id: doc.id, ...data });
          }
        });
        setServiceRequests(reqs);

        // Fetch active subscriptions
        const subQuery = query(collection(db, 'subscriptions'), where('status', '==', 'active'));
        const subSnap = await getDocs(subQuery);
        const subs = [];
        subSnap.forEach(doc => {
          const data = doc.data();
          if (data.visit_day) {
            subs.push({ id: doc.id, ...data });
          }
        });
        setSubscriptionsList(subs);

      } catch (err) {
        console.error("Error fetching schedule data:", err);
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, []);

  const handleSave = async () => {
    setSaving(true);
    try {
      await setDoc(doc(db, 'settings', 'admin_schedule'), {
        unavailable_dates: unavailableDates.sort(),
        personal_events: personalEvents,
        updated_at: new Date()
      }, { merge: true });
      alert('Schedule saved successfully!');
    } catch (err) {
      console.error("Error saving schedule:", err);
      alert('Failed to save schedule.');
    } finally {
      setSaving(false);
    }
  };

  const getDaysInMonth = (year, month) => new Date(year, month + 1, 0).getDate();
  const getFirstDayOfMonth = (year, month) => new Date(year, month, 1).getDay();

  const handlePrevMonth = () => {
    setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() - 1, 1));
  };

  const handleNextMonth = () => {
    setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 1));
  };

  const openDayModal = (dateString) => {
    setSelectedDay(dateString);
    setIsModalOpen(true);
    setIsAddingEvent(false);
    setNewEventTitle('');
    setNewEventDesc('');
  };

  const toggleAvailability = (dateString) => {
    if (unavailableDates.includes(dateString)) {
      setUnavailableDates(prev => prev.filter(d => d !== dateString));
    } else {
      setUnavailableDates(prev => [...prev, dateString]);
    }
  };

  const handleAddPersonalEvent = () => {
    if (!newEventTitle.trim()) return;
    const newEvent = {
      id: Date.now().toString(),
      date: selectedDay,
      title: newEventTitle,
      description: newEventDesc,
      type: 'personal'
    };
    setPersonalEvents(prev => [...prev, newEvent]);
    setNewEventTitle('');
    setNewEventDesc('');
    setIsAddingEvent(false);
  };

  const handleDeletePersonalEvent = (eventId) => {
    setPersonalEvents(prev => prev.filter(e => e.id !== eventId));
  };

  const renderCalendar = () => {
    const year = currentDate.getFullYear();
    const month = currentDate.getMonth();
    const daysInMonth = getDaysInMonth(year, month);
    const firstDay = getFirstDayOfMonth(year, month);
    const todayStr = new Date().toLocaleDateString('en-CA'); 

    const days = [];
    const weekDays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

    for (let i = 0; i < firstDay; i++) {
      days.push(<div key={`empty-${i}`} className="h-32 md:h-40 border border-slate-100 bg-slate-50/50"></div>);
    }

    for (let i = 1; i <= daysInMonth; i++) {
      const dateObj = new Date(year, month, i);
      const y = dateObj.getFullYear();
      const m = String(dateObj.getMonth() + 1).padStart(2, '0');
      const d = String(dateObj.getDate()).padStart(2, '0');
      const dateString = `${y}-${m}-${d}`;
      
      const isPast = dateObj < new Date(new Date().setHours(0,0,0,0));
      const isAvailable = !unavailableDates.includes(dateString);
      const isToday = dateString === todayStr;

      // Get events for this day
      const dayReqs = serviceRequests.filter(req => req.expected_completion_date === dateString);
      const dayPersonal = personalEvents.filter(ev => ev.date === dateString);
      const daySubs = subscriptionsList.filter(sub => sub.visit_day === Number(d));
      const hasEvents = dayReqs.length > 0 || dayPersonal.length > 0 || daySubs.length > 0;

      days.push(
        <div 
          key={dateString}
          onClick={() => openDayModal(dateString)}
          className={`h-32 md:h-40 border relative p-2 transition-all flex flex-col group ${
            isPast ? 'bg-slate-50/80 border-slate-100 cursor-not-allowed opacity-60' : 
            !isAvailable ? 'bg-slate-100/50 border-slate-200 cursor-pointer shadow-[inset_0_0_0_2px_rgba(203,213,225,0.5)]' : 
            'bg-white border-slate-100 hover:border-primary/30 hover:bg-slate-50 cursor-pointer shadow-sm hover:shadow-md'
          }`}
        >
          <div className="flex justify-between items-start mb-1">
            <span className={`w-7 h-7 flex items-center justify-center rounded-full text-sm font-bold ${
              isToday ? 'bg-primary text-white shadow-sm' :
              hasEvents ? 'bg-slate-800 text-white' :
              isPast ? 'text-slate-400' : 'text-slate-700'
            }`}>
              {i}
            </span>
            {isAvailable && !isPast && (
              <span className="text-[9px] font-black uppercase text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-100">
                Available
              </span>
            )}
            {!isAvailable && !isPast && (
              <span className="text-[9px] font-black uppercase text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded border border-slate-200">
                Unavailable
              </span>
            )}
          </div>
          
          <div className="flex-1 overflow-y-auto custom-scrollbar space-y-1 pr-1">
            {dayReqs.map(req => (
              <div key={req.id} className="text-[10px] font-bold bg-blue-50 text-blue-700 px-1.5 py-1 rounded border border-blue-100 truncate shadow-sm">
                <span className="opacity-70 mr-1">REQ:</span>{req.clientName || req.client_name || 'Client'}
              </div>
            ))}
            {daySubs.map(sub => (
              <div key={sub.id} className="text-[10px] font-bold bg-emerald-50 text-emerald-700 px-1.5 py-1 rounded border border-emerald-100 truncate shadow-sm">
                <span className="opacity-70 mr-1">SUB:</span>{sub.client_name || 'Client'}
              </div>
            ))}
            {dayPersonal.map(ev => (
              <div key={ev.id} className="text-[10px] font-bold bg-purple-50 text-purple-700 px-1.5 py-1 rounded border border-purple-100 truncate shadow-sm">
                {ev.title}
              </div>
            ))}
          </div>
        </div>
      );
    }

    return (
      <div className="w-full">
        {/* Calendar Header */}
        <div className="flex items-center justify-between mb-6 bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
          <h2 className="text-xl font-bold text-slate-800 font-sora flex items-center gap-2">
            <CalendarIcon className="text-primary w-5 h-5" />
            {currentDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
          </h2>
          <div className="flex items-center gap-2">
            <button onClick={handlePrevMonth} className="p-2 border border-slate-200 rounded-xl hover:bg-slate-100 transition-colors text-slate-600">
              <ChevronLeft size={20} />
            </button>
            <button onClick={() => setCurrentDate(new Date())} className="px-4 py-2 text-sm font-bold border border-slate-200 rounded-xl hover:bg-slate-100 transition-colors text-slate-700">
              Today
            </button>
            <button onClick={handleNextMonth} className="p-2 border border-slate-200 rounded-xl hover:bg-slate-100 transition-colors text-slate-600">
              <ChevronRight size={20} />
            </button>
          </div>
        </div>

        {/* Calendar Grid */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="grid grid-cols-7 bg-slate-50 border-b border-slate-200">
            {weekDays.map(day => (
              <div key={day} className="py-3 text-center text-xs font-black text-slate-500 uppercase tracking-widest">
                {day}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7 bg-slate-100 gap-[1px]">
            {days}
          </div>
        </div>
      </div>
    );
  };

  const dayReqs = selectedDay ? serviceRequests.filter(req => req.expected_completion_date === selectedDay) : [];
  const dayPersonal = selectedDay ? personalEvents.filter(ev => ev.date === selectedDay) : [];
  const daySubs = selectedDay ? subscriptionsList.filter(sub => {
    const d = new Date(selectedDay).getDate();
    return sub.visit_day === d;
  }) : [];
  const isSelectedAvailable = selectedDay && !unavailableDates.includes(selectedDay);

  return (
    <div className="p-4 lg:p-8 max-w-7xl mx-auto space-y-6 pb-24">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
           <button onClick={() => navigate(-1)} className="p-2 bg-slate-100 hover:bg-slate-200 rounded-xl transition-all shadow-sm">
             <ArrowLeft size={20}/>
           </button>
           <div>
              <h1 className="text-3xl font-bold text-slate-900 tracking-tight font-sora">Admin Calendar</h1>
              <p className="text-slate-500 text-sm font-medium mt-0.5">Manage schedules, track surveys, and set availability.</p>
           </div>
        </div>
        <button 
          onClick={handleSave} 
          disabled={saving || loading}
          className="bg-primary hover:bg-primary/90 text-primary-foreground px-6 py-3 rounded-xl font-bold flex items-center justify-center gap-2 transition-all shadow-md w-full sm:w-auto"
        >
          {saving ? <span className="animate-spin text-xl">↻</span> : <Save size={18} />}
          Save All Changes
        </button>
      </div>

      {loading ? (
        <div className="flex flex-col items-center justify-center h-64 text-slate-400 gap-3">
          <div className="w-10 h-10 border-4 border-slate-200 border-t-primary rounded-full animate-spin"></div>
          <p className="font-bold">Loading schedule...</p>
        </div>
      ) : (
        renderCalendar()
      )}

      {/* Day Details Modal */}
      <AnimatePresence>
        {isModalOpen && selectedDay && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
             <motion.div 
               initial={{ opacity: 0, scale: 0.95 }}
               animate={{ opacity: 1, scale: 1 }}
               exit={{ opacity: 0, scale: 0.95 }}
               className="bg-white rounded-3xl shadow-2xl w-full max-w-2xl relative flex flex-col max-h-[90vh] overflow-hidden"
             >
                <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-slate-50 shrink-0">
                   <div>
                     <h3 className="font-bold text-slate-800 text-lg flex items-center gap-2">
                       <CalendarIcon className="w-5 h-5 text-primary" />
                       {new Date(selectedDay).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}
                     </h3>
                     <p className="text-xs font-bold text-slate-500 mt-1 uppercase tracking-wider">Day Details</p>
                   </div>
                   <button onClick={() => setIsModalOpen(false)} className="p-2 bg-slate-200/50 hover:bg-slate-200 rounded-full text-slate-500 transition-colors">
                     <X size={20}/>
                   </button>
                </div>
                
                <div className="p-6 overflow-y-auto space-y-8 bg-slate-50/50">
                   
                   {/* Availability Toggle */}
                   <div className="bg-white p-5 rounded-2xl border border-slate-200 flex items-center justify-between shadow-sm">
                      <div>
                        <h4 className="font-bold text-slate-800">Mark as {isSelectedAvailable ? 'Unavailable' : 'Available'}</h4>
                        <p className="text-xs text-slate-500 font-medium mt-0.5">
                          {isSelectedAvailable ? 'Block this day for consultations.' : 'Allow clients to book you on this day.'}
                        </p>
                      </div>
                      <button 
                        onClick={() => toggleAvailability(selectedDay)}
                        className={`relative w-14 h-8 rounded-full transition-colors duration-300 ${isSelectedAvailable ? 'bg-emerald-500' : 'bg-slate-300'}`}
                      >
                        <span className={`absolute top-1 bottom-1 w-6 bg-white rounded-full transition-all duration-300 shadow-sm ${isSelectedAvailable ? 'left-7' : 'left-1'}`}></span>
                      </button>
                   </div>

                   {/* Scheduled Service Requests */}
                   <div>
                      <h4 className="text-[11px] font-black text-slate-400 uppercase tracking-widest mb-3 flex items-center gap-2">
                        <MapPin className="w-4 h-4 text-blue-500" /> Scheduled Surveys / Requests
                      </h4>
                      {dayReqs.length === 0 ? (
                        <div className="bg-white p-6 rounded-2xl border border-slate-200 text-center shadow-sm">
                          <p className="text-sm font-bold text-slate-400">No requests scheduled for this day.</p>
                        </div>
                      ) : (
                        <div className="space-y-3">
                          {dayReqs.map(req => (
                            <div key={req.id} className="bg-white p-4 rounded-2xl border border-blue-100 shadow-sm flex items-start justify-between group hover:border-blue-300 transition-colors">
                               <div>
                                 <div className="flex items-center gap-2 mb-1">
                                    <span className="text-[10px] font-black uppercase text-blue-600 bg-blue-50 px-2 py-0.5 rounded border border-blue-100">{req.status || 'Pending'}</span>
                                    <span className="text-xs font-mono text-slate-400">#{req.id.slice(-6).toUpperCase()}</span>
                                 </div>
                                 <h5 className="font-bold text-slate-800">{req.clientName || req.client_name || 'Client'}</h5>
                                 <p className="text-xs text-slate-500 font-medium mt-0.5">{req.service_type || req.serviceType}</p>
                               </div>
                               <button 
                                 onClick={() => { setIsModalOpen(false); navigate('/admin/requests'); }}
                                 className="text-xs font-bold text-blue-600 bg-blue-50 hover:bg-blue-100 px-3 py-1.5 rounded-lg transition-colors"
                               >
                                 View Request
                               </button>
                            </div>
                          ))}
                        </div>
                      )}
                   </div>

                    {/* Scheduled Subscriptions */}
                   {daySubs.length > 0 && (
                     <div className="mt-6 mb-6">
                        <h4 className="text-[11px] font-black text-slate-400 uppercase tracking-widest mb-3 flex items-center gap-2">
                          <CheckCircle2 className="w-4 h-4 text-emerald-500" /> Scheduled Subscription Visits
                        </h4>
                        <div className="space-y-3">
                          {daySubs.map(sub => (
                            <div key={sub.id} className="bg-white p-4 rounded-2xl border border-emerald-100 shadow-sm flex items-start justify-between group hover:border-emerald-300 transition-colors">
                               <div>
                                 <div className="flex items-center gap-2 mb-1">
                                    <span className="text-[10px] font-black uppercase text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-100">Subscription</span>
                                    <span className="text-xs font-mono text-slate-400">#{sub.id.slice(-6).toUpperCase()}</span>
                                 </div>
                                 <h5 className="font-bold text-slate-800">{sub.client_name || 'Client'}</h5>
                                 <p className="text-xs text-slate-500 font-medium mt-0.5">{sub.service_name}</p>
                                 {sub.land_details && <p className="text-[10px] text-slate-500 mt-2 bg-slate-50 p-2 rounded truncate max-w-[200px] sm:max-w-xs">{sub.land_details}</p>}
                               </div>
                               <button 
                                 onClick={() => { setIsModalOpen(false); navigate('/admin/subscriptions'); }}
                                 className="text-xs font-bold text-emerald-600 bg-emerald-50 hover:bg-emerald-100 px-3 py-1.5 rounded-lg transition-colors shrink-0"
                               >
                                 View Sub
                               </button>
                            </div>
                          ))}
                        </div>
                     </div>
                   )}

                   {/* Personal Schedules */}
                   <div>
                      <div className="flex items-center justify-between mb-3">
                        <h4 className="text-[11px] font-black text-slate-400 uppercase tracking-widest flex items-center gap-2">
                          <User className="w-4 h-4 text-purple-500" /> Personal Schedules
                        </h4>
                        {!isAddingEvent && (
                          <button onClick={() => setIsAddingEvent(true)} className="text-xs font-bold text-primary hover:text-primary/80 flex items-center gap-1">
                            <Plus size={14} /> Add Event
                          </button>
                        )}
                      </div>

                      {isAddingEvent && (
                        <div className="bg-white p-4 rounded-2xl border border-primary/30 shadow-[0_4px_20px_-10px_rgba(245,158,11,0.2)] mb-4 animate-fade-in-up">
                           <input 
                             type="text" 
                             placeholder="Event Title (e.g., Doctor Appointment)"
                             value={newEventTitle}
                             onChange={e => setNewEventTitle(e.target.value)}
                             className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-sm font-bold text-slate-800 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary mb-3"
                             autoFocus
                           />
                           <textarea 
                             placeholder="Description (Optional)"
                             value={newEventDesc}
                             onChange={e => setNewEventDesc(e.target.value)}
                             className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-sm font-medium text-slate-700 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary resize-none h-20 mb-3"
                           />
                           <div className="flex items-center gap-2 justify-end">
                              <button onClick={() => setIsAddingEvent(false)} className="px-4 py-2 text-xs font-bold text-slate-500 hover:bg-slate-100 rounded-lg transition-colors">Cancel</button>
                              <button onClick={handleAddPersonalEvent} disabled={!newEventTitle.trim()} className="px-4 py-2 text-xs font-bold bg-primary text-white rounded-lg hover:bg-primary/90 transition-colors disabled:opacity-50">Save Event</button>
                           </div>
                        </div>
                      )}

                      {dayPersonal.length === 0 && !isAddingEvent ? (
                        <div className="bg-white p-6 rounded-2xl border border-slate-200 text-center shadow-sm">
                          <p className="text-sm font-bold text-slate-400">No personal events scheduled.</p>
                        </div>
                      ) : (
                        <div className="space-y-3">
                          {dayPersonal.map(ev => (
                            <div key={ev.id} className="bg-white p-4 rounded-2xl border border-purple-100 shadow-sm flex items-start justify-between group hover:border-purple-300 transition-colors">
                               <div>
                                 <h5 className="font-bold text-slate-800">{ev.title}</h5>
                                 {ev.description && <p className="text-xs text-slate-500 font-medium mt-1">{ev.description}</p>}
                               </div>
                               <button 
                                 onClick={() => handleDeletePersonalEvent(ev.id)}
                                 className="text-red-400 hover:text-red-600 hover:bg-red-50 p-2 rounded-lg transition-colors opacity-0 group-hover:opacity-100 focus:opacity-100"
                                 title="Delete Event"
                               >
                                 <Trash2 size={16} />
                               </button>
                            </div>
                          ))}
                        </div>
                      )}
                   </div>

                </div>
                <div className="p-5 border-t border-slate-100 bg-white flex justify-end gap-3 shrink-0">
                   <button onClick={() => setIsModalOpen(false)} className="px-6 py-2.5 bg-slate-100 hover:bg-slate-200 font-bold rounded-xl text-sm transition-colors text-slate-700">Close</button>
                </div>
             </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
