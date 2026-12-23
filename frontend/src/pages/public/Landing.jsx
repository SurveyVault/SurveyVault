// import { Link } from 'react-router-dom';
// import { ArrowRight, FileText, Map as MapIcon, Shield, Zap, CheckCircle2, Navigation, Mail, Phone, MapPin, BarChart3, Lock, Eye, MonitorPlay, Award, Users } from 'lucide-react';
// import { useState, useEffect } from 'react';
// import { motion } from 'framer-motion';
// import { useNavigate } from 'react-router-dom';
// import { doc, getDoc } from 'firebase/firestore';
// import { db } from '../../services/firebase';
// import useAuth from '../../hooks/useAuth';
// import AdminProfileModal from '../../components/common/AdminProfileModal';
// import Footer from '../../components/common/Footer';
// import BrandLogo from '../../components/common/BrandLogo';
// import SEOHead from '../../components/common/SEOHead';

// export default function Landing() {
//   const [showAdminModal, setShowAdminModal] = useState(false);
//   const [subscriptionPackages, setSubscriptionPackages] = useState([]);
//   const { isAuthenticated, role, loading } = useAuth();
//   const navigate = useNavigate();

//   useEffect(() => {
//     if (!loading && isAuthenticated) {
//       const plan = new URLSearchParams(window.location.search).get('plan');
//       const suffix = plan ? `?plan=${encodeURIComponent(plan)}` : '';
//       if (role === 'admin') navigate('/admin/dashboard', { replace: true });
//       else if (role === 'subadmin') navigate('/subadmin/dashboard', { replace: true });
//       else navigate(`/client/dashboard${suffix}`, { replace: true });
//     }
//   }, [isAuthenticated, role, loading, navigate]);

//   useEffect(() => {
//     getDoc(doc(db, 'settings', 'subscriptions')).then(snap => {
//       if (snap.exists() && snap.data().packages) {
//         setSubscriptionPackages(snap.data().packages);
//       }
//     }).catch(err => console.error("Failed to load subscription plans", err));
//   }, []);

//   const stagger = {
//     animate: { transition: { staggerChildren: 0.1 } }
//   };

//   const fadeInUp = {
//     initial: { opacity: 0, y: 15 },
//     animate: { opacity: 1, y: 0 },
//     transition: { duration: 0.5, ease: 'easeOut' }
//   };

//   if (loading || isAuthenticated) return null;

//   return (
//     <div className="relative w-full max-w-[100vw] min-h-screen bg-background text-primary font-sans overflow-x-hidden isolate">
//       <SEOHead
//         title="The Survey Vault | Professional Land Survey Services"
//         description="The Survey Vault provides professional land surveying services including topographical surveys, boundary demarcation, building surveys, road alignment, and layout marking. Powered by Bharat Land Surveyors."
//         canonical="/"
//       />
      
//       {/* Topographic Background */}
//       <div className="absolute inset-x-0 top-0 h-[900px] pointer-events-none -z-10">
//         <img src="/images/login_natural_bg.png" alt="" className="w-full h-full object-cover opacity-[0.35]" />
//         <div className="absolute inset-0 bg-gradient-to-b from-transparent via-background/80 to-background" />
//       </div>
      
//       {/* Soft Glows */}
//       <div className="absolute top-0 right-[-50px] -z-10 w-[300px] h-[300px] bg-blue-500/5 rounded-full blur-[100px] -translate-y-1/4" />
//       <div className="absolute top-1/4 left-[-50px] -z-10 w-[200px] h-[200px] bg-amber-500/5 rounded-full blur-[80px]" />

//       {/* Navbar */}
//       <nav 
//         className="fixed top-0 left-0 right-0 z-50 bg-background/80 backdrop-blur-xl border-b border-border/50 transition-all"
//         style={{ paddingTop: 'max(env(safe-area-inset-top), 0.5rem)' }}
//       >
//         <div className="w-full px-4 sm:px-8 lg:px-12 xl:px-16 min-h-[3.5rem] flex items-center justify-between py-2 gap-0">
//           <div className="flex items-center gap-2 sm:gap-3 min-w-0">
//             <BrandLogo />
//           </div>
//           <div className="flex items-center gap-1 sm:gap-4 shrink-0">
//             <Link to="/contact-us" className="text-[10px] sm:text-sm font-semibold text-slate-600 hover:text-primary hover:bg-slate-100 px-1 sm:px-1.5 py-1.5 rounded-lg transition-all whitespace-nowrap">
//               Contact
//             </Link>
//             <Link to="/login" className="text-[10px] sm:text-sm font-semibold text-slate-600 hover:text-primary hover:bg-slate-100 px-1 sm:px-1.5 py-1.5 rounded-lg transition-all whitespace-nowrap">
//               Login
//             </Link>
//             <Link to="/signup" className="text-[10px] sm:text-sm font-semibold bg-primary text-white px-2 sm:px-2.5 py-1.5 rounded-full shadow-md active:scale-95 transition-all whitespace-nowrap">
//               Sign Up
//             </Link>
//           </div>
//         </div>
//       </nav>

//       {/* Hero Section */}
//       <header className="pt-24 sm:pt-44 pb-12 px-4 sm:px-6 relative flex flex-col items-center text-center">
//         <motion.div 
//           className="max-w-4xl mx-auto z-10 flex flex-col items-center w-full"
//           initial="initial"
//           animate="animate"
//           variants={stagger}
//         >
//           {/* DGPS Badge */}
//           <motion.div variants={fadeInUp} className="mb-10 bg-gradient-to-r from-amber-50 to-amber-100/50 border border-amber-200/50 p-1.5 pr-2 rounded-full flex items-center gap-4 shadow-sm relative overflow-hidden group hover:shadow-md transition-all cursor-default">
//             <div className="bg-amber-100 w-12 h-12 rounded-full flex items-center justify-center shrink-0 border border-amber-200/50">
//               <div className="relative">
//                 <Navigation className="w-6 h-6 text-amber-500" />
//                 <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-amber-500 animate-pulse border border-white" />
//               </div>
//             </div>
//             <div className="flex flex-col text-left py-1 pr-2">
//               <span className="text-[10px] font-bold text-amber-600 uppercase tracking-wider flex items-center gap-1.5">
//                 <span className="w-1.5 h-1.5 rounded-full bg-amber-500" /> AVAILABLE
//               </span>
//               <span className="text-sm font-bold text-slate-900 leading-tight">DGPS & ETS MACHINES<br/>FOR RENT</span>
//             </div>
//             <div className="w-8 h-8 rounded-full border border-amber-300 flex items-center justify-center text-amber-500 ml-2 group-hover:bg-amber-500 group-hover:text-white transition-colors">
//               <ArrowRight className="w-4 h-4" />
//             </div>
//           </motion.div>
          
//           <motion.h1 variants={fadeInUp} className="text-3xl sm:text-5xl md:text-6xl font-extrabold tracking-tight text-primary mb-6 font-sora px-2 max-w-3xl">
//             Professional Land Survey <span className="text-blue-500">Services</span>
//           </motion.h1>
          
//           <motion.p variants={fadeInUp} className="text-[14px] sm:text-lg text-slate-600 max-w-2xl mx-auto mb-10 leading-relaxed font-medium px-4">
//             The Survey Vault delivers precision topographical, boundary, and layout surveys using advanced DGPS and ETS technology. Manage requests, track progress, and access accurate AutoCAD deliverables securely through our enterprise platform.
//           </motion.p>
          
//           {/* Admin Highlight Card */}
//           <motion.div variants={fadeInUp} className="mb-12 cursor-pointer group" onClick={() => setShowAdminModal(true)}>
//             <div className="bg-white/80 backdrop-blur-xl border border-slate-200/60 p-3 rounded-2xl shadow-subtle flex items-center gap-4 hover:shadow-card hover:border-slate-300/60 transition-all pr-6">
//               <img 
//                 src="https://ui-avatars.com/api/?name=Gade+Mahendra+Babu&background=0f172a&color=fff&size=128" 
//                 alt="Gade Mahendra Babu — Founder, The Survey Vault" 
//                 className="w-14 h-14 rounded-xl object-cover shadow-sm"
//               />
//               <div className="text-left flex-1 min-w-[180px]">
//                 <p className="text-[11px] font-bold text-slate-500 uppercase tracking-widest mb-0.5">Led by</p>
//                 <p className="text-base font-bold text-primary leading-tight font-sora">Gade Mahendra Babu</p>
//                 <p className="text-[12px] text-slate-500 mt-0.5 font-medium">Founder & Chief Survey Strategist</p>
//               </div>
//               <div className="w-10 h-10 rounded-full bg-amber-50 flex items-center justify-center border border-amber-100 group-hover:scale-110 transition-transform">
//                 <Award className="w-5 h-5 text-amber-500" />
//               </div>
//             </div>
//           </motion.div>

//           <motion.div variants={fadeInUp} className="flex flex-col sm:flex-row items-center justify-center gap-4 w-full sm:w-auto px-4 max-w-md mx-auto">
//             <Link to="/signup" className="w-full sm:w-auto px-8 py-4 bg-primary text-white font-bold rounded-full shadow-[0_8px_20px_rgba(15,23,42,0.15)] hover:shadow-[0_10px_25px_rgba(15,23,42,0.2)] hover:-translate-y-0.5 transition-all flex items-center justify-center gap-2 text-[15px]">
//               Start New Project <ArrowRight className="w-4.5 h-4.5" />
//             </Link>
//             <a href="#services" className="w-full sm:w-auto px-8 py-4 bg-white text-primary font-bold rounded-full border border-slate-200 shadow-sm hover:bg-slate-50 transition-all text-[15px] text-center active:scale-95">
//               Explore Services
//             </a>
//           </motion.div>
          
//           {/* Subadmin link removed as requested */}
//         </motion.div>
//       </header>

//       {/* About / What We Do Section */}
//       <section className="pb-16 px-4 sm:px-6 relative z-10">
//         <div className="max-w-3xl mx-auto text-center">
//           <h2 className="text-2xl md:text-3xl font-extrabold text-primary mb-4 font-sora tracking-tight">What is The Survey Vault?</h2>
//           <p className="text-slate-600 text-sm sm:text-base font-medium leading-relaxed max-w-2xl mx-auto">
//             The Survey Vault is the digital platform of Bharat Land Surveyors — a professional land surveying firm with over 15 years of experience. We provide high-precision topographical surveys, boundary demarcation, building surveys, road alignment surveys, and layout marking for infrastructure, residential, and commercial projects. Our clients can track project progress, access deliverables, and manage service requests through a secure enterprise portal.
//           </p>
//         </div>
//       </section>

//       {/* Stats Grid */}
//       <section className="pb-24 px-4 sm:px-6 relative z-10">
//         <div className="max-w-3xl mx-auto">
//           <div className="grid grid-cols-2 gap-4 sm:gap-6">
//             {[
//               { icon: CheckCircle2, label: "Projects Completed", value: "500+" },
//               { icon: Users, label: "Active Survey Teams", value: "12" },
//               { icon: Shield, label: "Client Satisfaction", value: "99%" },
//               { icon: Users, label: "Years Experience", value: "15+" }
//             ].map((stat, idx) => (
//               <div key={idx} className="bg-white/70 backdrop-blur-xl p-5 rounded-[24px] border border-slate-100 shadow-subtle flex items-center gap-4 hover:bg-white hover:shadow-card transition-all group">
//                 <div className="w-12 h-12 rounded-full bg-amber-50 flex items-center justify-center shrink-0 border border-amber-100/50 group-hover:scale-110 transition-transform">
//                   <stat.icon className="w-5 h-5 text-amber-500" />
//                 </div>
//                 <div className="flex flex-col">
//                   <span className="text-xl sm:text-2xl font-extrabold text-primary font-sora">{stat.value}</span>
//                   <span className="text-[10px] sm:text-[11px] font-semibold text-slate-500">{stat.label}</span>
//                 </div>
//               </div>
//             ))}
//           </div>
//         </div>
//       </section>

//       {/* Product Highlights / Trust */}
//       <section id="platform" className="py-24 bg-slate-50/50 border-y border-border/50 relative overflow-hidden">
//         <div className="max-w-6xl mx-auto px-4 sm:px-6 relative z-10">
//           <div className="text-center max-w-2xl mx-auto mb-16">
//             <h2 className="text-3xl md:text-4xl font-extrabold text-primary mb-4 font-sora tracking-tight">Why Choose The Survey Vault</h2>
//             <p className="text-slate-500 text-sm sm:text-base font-medium">A secure digital environment to manage your land data, track live progress, and collaborate seamlessly.</p>
//           </div>
          
//           <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
//             {[
//               { icon: MonitorPlay, title: "Live Project Monitoring", desc: "Track field teams and project milestones in real-time." },
//               { icon: FileText, title: "AutoCAD Deliverables", desc: "Download high-precision DWG files directly from the portal." },
//               { icon: Lock, title: "Secure Client Vault", desc: "Bank-grade security for your sensitive land records and data." },
//               { icon: BarChart3, title: "Transparent Tracking", desc: "End-to-end visibility on billing, invoices, and field updates." }
//             ].map((feat, idx) => (
//               <div key={idx} className="p-7 rounded-[28px] border border-slate-100 bg-white shadow-subtle hover:shadow-card hover:-translate-y-1 transition-all duration-300 group">
//                 <div className="w-14 h-14 rounded-2xl bg-slate-50 border border-slate-100 flex items-center justify-center mb-6 group-hover:scale-110 group-hover:bg-blue-50 group-hover:border-blue-100 transition-all">
//                   <feat.icon className="w-6 h-6 text-primary group-hover:text-blue-500 transition-colors" />
//                 </div>
//                 <h3 className="text-base font-bold text-primary mb-2 font-sora">{feat.title}</h3>
//                 <p className="text-slate-500 text-sm leading-relaxed font-medium">{feat.desc}</p>
//               </div>
//             ))}
//           </div>
//         </div>
//       </section>

//       {/* Core Services Grid */}
//       <section id="services" className="py-24 bg-background relative">
//         <div className="max-w-6xl mx-auto px-4 sm:px-6">
//           <div className="flex flex-col md:flex-row justify-between items-end mb-12 gap-6">
//             <div className="max-w-2xl">
//               <h2 className="text-3xl font-extrabold text-primary mb-4 font-sora tracking-tight">Our Survey Services</h2>
//               <p className="text-slate-500 font-medium">Comprehensive mapping and land assessment executed with millimeter-level precision using advanced ETS and DGPS technology.</p>
//             </div>
//           </div>

//           <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
//             {[
//               { title: "Topographical Survey", desc: "Detailed topographical mapping for project planning and design.", icon: Navigation },
//               { title: "Building Survey", desc: "Accurate building and structure measurements for construction projects.", icon: Eye },
//               { title: "Boundary Demarcation", desc: "Precise boundary demarcation and legal marking for property clarity.", icon: CheckCircle2 },
//               { title: "Road Alignment Survey", desc: "Survey and alignment planning for road and highway infrastructure.", icon: MapPin },
//               { title: "Layout Marking", desc: "Layout marking for National and State Highway projects.", icon: MapIcon },
//             ].map((service, idx) => (
//               <div key={idx} className="bg-white p-6 rounded-[24px] border border-slate-100 shadow-subtle hover:shadow-card transition-all flex items-start gap-5 group">
//                 <div className="w-12 h-12 rounded-xl bg-slate-50 border border-slate-100 flex shrink-0 items-center justify-center group-hover:bg-amber-50 group-hover:border-amber-100 transition-colors">
//                   <service.icon className="w-5 h-5 text-slate-500 group-hover:text-amber-500 transition-colors" />
//                 </div>
//                 <div>
//                   <h3 className="text-sm font-bold text-primary mb-1.5 font-sora">{service.title}</h3>
//                   <p className="text-slate-500 text-xs leading-relaxed font-medium">{service.desc}</p>
//                 </div>
//               </div>
//             ))}

//             {/* CTA Card in Grid */}
//             <div className="bg-primary p-6 rounded-[24px] shadow-card flex flex-col justify-center relative overflow-hidden group">
//               <div className="absolute inset-0 bg-gradient-to-br from-white/10 to-transparent pointer-events-none" />
//               <h3 className="text-lg font-bold text-white mb-2 relative z-10 font-sora">Need a custom survey?</h3>
//               <p className="text-slate-300 text-xs mb-6 relative z-10 font-medium leading-relaxed">We handle complex requirements for large scale commercial projects.</p>
//               <Link to="/contact-us" className="inline-flex items-center text-sm font-bold text-white hover:text-amber-400 transition-colors relative z-10 w-fit">
//                 Contact our team <ArrowRight className="w-4 h-4 ml-1.5" />
//               </Link>
//             </div>
//           </div>
//         </div>
//       </section>

//       {/* Subscription Plans */}
//       {subscriptionPackages.length > 0 && (
//         <section id="subscriptions" className="py-24 bg-white relative">
//           <div className="max-w-6xl mx-auto px-4 sm:px-6">
//             <div className="text-center mb-16">
//               <h2 className="text-3xl md:text-4xl font-extrabold text-primary mb-4 font-sora tracking-tight">Monthly Subscription Plans</h2>
//               <p className="text-slate-500 text-sm sm:text-base font-medium max-w-2xl mx-auto">Get continuous land monitoring and regular surveying with our hassle-free monthly subscriptions.</p>
//             </div>
//             <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
//               {subscriptionPackages.map((pkg, idx) => (
//                 <div key={pkg.id || idx} className="bg-slate-50 rounded-[28px] p-8 border border-slate-100 shadow-sm hover:shadow-card hover:border-slate-200 transition-all flex flex-col relative overflow-hidden">
//                   {idx === 1 && (
//                     <div className="absolute top-0 right-0 bg-amber-500 text-white text-[10px] font-bold uppercase tracking-wider px-4 py-1.5 rounded-bl-xl shadow-sm">
//                       Most Popular
//                     </div>
//                   )}
//                   <h3 className="text-xl font-bold text-primary mb-2 font-sora">{pkg.title}</h3>
//                   <div className="mb-6">
//                     <span className="text-3xl font-extrabold text-slate-900">₹{pkg.amount}</span>
//                     <span className="text-slate-500 text-sm font-medium">/month</span>
//                   </div>
//                   <ul className="space-y-3 flex-1 mb-8">
//                     {pkg.features && pkg.features.map((feature, i) => (
//                       <li key={i} className="flex items-start gap-2.5">
//                         <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
//                         <span className="text-slate-600 text-sm">{feature}</span>
//                       </li>
//                     ))}
//                     {!pkg.features?.length && (
//                       <li className="flex items-start gap-2.5">
//                         <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
//                         <span className="text-slate-600 text-sm">Monthly Land Monitoring</span>
//                       </li>
//                     )}
//                   </ul>
//                   <Link to={`/signup?plan=${pkg.title}`} className="w-full text-center bg-white border border-slate-200 text-primary font-bold py-3.5 rounded-xl hover:bg-slate-50 hover:border-slate-300 transition-all shadow-sm">
//                     Subscribe Now
//                   </Link>
//                 </div>
//               ))}
//             </div>
//           </div>
//         </section>
//       )}

//       {/* How It Works Section */}
//       <section className="py-24 bg-slate-50/50 border-y border-border/50">
//         <div className="max-w-4xl mx-auto px-4 sm:px-6">
//           <div className="text-center mb-16">
//             <h2 className="text-3xl md:text-4xl font-extrabold text-primary mb-4 font-sora tracking-tight">How It Works</h2>
//             <p className="text-slate-500 text-sm sm:text-base font-medium">From initial request to final deliverables — a streamlined process for professional land surveys.</p>
//           </div>
//           <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
//             {[
//               { step: "1", title: "Create Account", desc: "Sign up and submit your survey requirements through our secure platform." },
//               { step: "2", title: "Get Assigned", desc: "A qualified survey team is assigned to your project based on your location and requirements." },
//               { step: "3", title: "Survey Execution", desc: "Our team conducts the survey using precision DGPS and ETS instruments on site." },
//               { step: "4", title: "Receive Deliverables", desc: "Access your AutoCAD drawings, reports, and documentation securely through the portal." },
//             ].map((item, idx) => (
//               <div key={idx} className="text-center p-6">
//                 <div className="w-12 h-12 rounded-full bg-primary text-white font-bold text-lg flex items-center justify-center mx-auto mb-4 font-sora">{item.step}</div>
//                 <h3 className="text-sm font-bold text-primary mb-2 font-sora">{item.title}</h3>
//                 <p className="text-slate-500 text-xs leading-relaxed font-medium">{item.desc}</p>
//               </div>
//             ))}
//           </div>
//         </div>
//       </section>

//       {/* Footer */}
//       <Footer />

//       {/* Footer Branding */}
//       <div className="fixed bottom-2 left-2 text-[10px] sm:text-xs text-slate-500 z-50 opacity-80 hover:opacity-100 transition-opacity bg-white/70 p-1.5 rounded backdrop-blur-sm pointer-events-auto border border-slate-200/50 shadow-sm">
//         Designed & developed by <a href="https://virtechnologies.in" target="_blank" rel="noopener noreferrer" className="font-semibold text-slate-700 hover:text-amber-500 transition-colors">VIR Technologies</a>
//       </div>

//       {/* Admin Profile Modal */}
//       {showAdminModal && (
//         <AdminProfileModal onClose={() => setShowAdminModal(false)} />
//       )}
//     </div>
//   );
// }
















import { Link } from 'react-router-dom';
import { ArrowRight, FileText, Map as MapIcon, Shield, CheckCircle2, Navigation, MapPin, BarChart3, Lock, Eye, MonitorPlay, Award, Users } from 'lucide-react';
import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../../services/firebase';
import useAuth from '../../hooks/useAuth';
import AdminProfileModal from '../../components/common/AdminProfileModal';
import Footer from '../../components/common/Footer';
import BrandLogo from '../../components/common/BrandLogo';
import SEOHead from '../../components/common/SEOHead';

export default function Landing() {
  const [showAdminModal, setShowAdminModal] = useState(false);
  const [subscriptionPackages, setSubscriptionPackages] = useState([]);
  const { isAuthenticated, role, loading } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (!loading && isAuthenticated) {
      const plan = new URLSearchParams(window.location.search).get('plan');
      const suffix = plan ? `?plan=${encodeURIComponent(plan)}` : '';
      if (role === 'admin') navigate('/admin/dashboard', { replace: true });
      else if (role === 'subadmin') navigate('/subadmin/dashboard', { replace: true });
      else navigate(`/client/dashboard${suffix}`, { replace: true });
    }
  }, [isAuthenticated, role, loading, navigate]);

  useEffect(() => {
    getDoc(doc(db, 'settings', 'subscriptions')).then(snap => {
      if (snap.exists() && snap.data().packages) {
        setSubscriptionPackages(snap.data().packages);
      }
    }).catch(err => console.error("Failed to load subscription plans", err));
  }, []);

  const stagger = {
    animate: { transition: { staggerChildren: 0.1 } }
  };

  const fadeInUp = {
    initial: { opacity: 0, y: 15 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: 0.5, ease: 'easeOut' }
  };

  if (loading || isAuthenticated) return null;

  return (
    <div className="relative w-full max-w-[100vw] min-h-screen bg-background text-primary font-sans overflow-x-hidden isolate">
      <SEOHead
        title="The Survey Vault | Professional Land Survey Services"
        description="The Survey Vault provides professional land surveying services including topographical surveys, boundary demarcation, building surveys, road alignment, and layout marking. Powered by Bharat Land Surveyors."
        canonical="/"
      />
      
      {/* Topographic Background */}
      <div className="absolute inset-x-0 top-0 h-[900px] pointer-events-none -z-10">
        <img src="/images/login_natural_bg.png" alt="" className="w-full h-full object-cover opacity-[0.35]" />
        <div className="absolute inset-0 bg-gradient-to-b from-transparent via-background/80 to-background" />
      </div>
      
      {/* Soft Glows */}
      <div className="absolute top-0 right-[-50px] -z-10 w-[300px] h-[300px] bg-blue-500/5 rounded-full blur-[100px] -translate-y-1/4" />
      <div className="absolute top-1/4 left-[-50px] -z-10 w-[200px] h-[200px] bg-amber-500/5 rounded-full blur-[80px]" />

      {/* Navbar */}
      <nav 
        className="fixed top-0 left-0 right-0 z-50 bg-background/80 backdrop-blur-xl border-b border-border/50 transition-all"
        style={{ paddingTop: 'max(env(safe-area-inset-top), 0.5rem)' }}
      >
        <div className="w-full px-4 sm:px-8 lg:px-12 xl:px-16 min-h-[3.5rem] flex items-center justify-between py-2 gap-0">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <BrandLogo />
          </div>
          <div className="flex items-center gap-1 sm:gap-4 shrink-0">
            <Link to="/contact-us" className="text-[10px] sm:text-sm font-semibold text-slate-600 hover:text-primary hover:bg-slate-100 px-1 sm:px-1.5 py-1.5 rounded-lg transition-all whitespace-nowrap">
              Contact
            </Link>
            <Link to="/login" className="text-[10px] sm:text-sm font-semibold text-slate-600 hover:text-primary hover:bg-slate-100 px-1 sm:px-1.5 py-1.5 rounded-lg transition-all whitespace-nowrap">
              Login
            </Link>
            <Link to="/signup" className="text-[10px] sm:text-sm font-semibold bg-primary text-white px-2 sm:px-2.5 py-1.5 rounded-full shadow-md active:scale-95 transition-all whitespace-nowrap">
              Sign Up
            </Link>
          </div>
        </div>
      </nav>

      {/* Hero Section */}
      <header className="pt-24 sm:pt-44 pb-12 px-4 sm:px-6 relative flex flex-col items-center text-center">
        <motion.div 
          className="max-w-4xl mx-auto z-10 flex flex-col items-center w-full"
          initial="initial"
          animate="animate"
          variants={stagger}
        >
          {/* DGPS Badge */}
          <motion.div variants={fadeInUp} className="mb-10 bg-gradient-to-r from-amber-50 to-amber-100/50 border border-amber-200/50 p-1.5 pr-2 rounded-full flex items-center gap-4 shadow-sm relative overflow-hidden group hover:shadow-md transition-all cursor-default">
            <div className="bg-amber-100 w-12 h-12 rounded-full flex items-center justify-center shrink-0 border border-amber-200/50">
              <div className="relative">
                <Navigation className="w-6 h-6 text-amber-500" />
                <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-amber-500 animate-pulse border border-white" />
              </div>
            </div>
            <div className="flex flex-col text-left py-1 pr-2">
              <span className="text-[10px] font-bold text-amber-600 uppercase tracking-wider flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-500" /> AVAILABLE
              </span>
              <span className="text-sm font-bold text-slate-900 leading-tight">DGPS & ETS MACHINES<br/>FOR RENT</span>
            </div>
            <div className="w-8 h-8 rounded-full border border-amber-300 flex items-center justify-center text-amber-500 ml-2 group-hover:bg-amber-500 group-hover:text-white transition-colors">
              <ArrowRight className="w-4 h-4" />
            </div>
          </motion.div>
          
          <motion.h1 variants={fadeInUp} className="text-3xl sm:text-5xl md:text-6xl font-extrabold tracking-tight text-primary mb-6 font-sora px-2 max-w-3xl">
            Professional Land Survey <span className="text-blue-500">Services</span>
          </motion.h1>
          
          <motion.p variants={fadeInUp} className="text-[14px] sm:text-lg text-slate-600 max-w-2xl mx-auto mb-10 leading-relaxed font-medium px-4">
            The Survey Vault delivers precision topographical, boundary, and layout surveys using advanced DGPS and ETS technology. Manage requests, track progress, and access accurate AutoCAD deliverables securely through our enterprise platform.
          </motion.p>
          
          {/* Admin Highlight Card */}
          <motion.div variants={fadeInUp} className="mb-12 cursor-pointer group" onClick={() => setShowAdminModal(true)}>
            <div className="bg-white/80 backdrop-blur-xl border border-slate-200/60 p-3 rounded-2xl shadow-subtle flex items-center gap-4 hover:shadow-card hover:border-slate-300/60 transition-all pr-6">
              <img 
                src="https://ui-avatars.com/api/?name=Gade+Mahendra+Babu&background=0f172a&color=fff&size=128" 
                alt="Gade Mahendra Babu — Founder, The Survey Vault" 
                className="w-14 h-14 rounded-xl object-cover shadow-sm"
              />
              <div className="text-left flex-1 min-w-[180px]">
                <p className="text-[11px] font-bold text-slate-500 uppercase tracking-widest mb-0.5">Led by</p>
                <p className="text-base font-bold text-primary leading-tight font-sora">Gade Mahendra Babu</p>
                <p className="text-[12px] text-slate-500 mt-0.5 font-medium">Founder & Chief Survey Strategist</p>
              </div>
              <div className="w-10 h-10 rounded-full bg-amber-50 flex items-center justify-center border border-amber-100 group-hover:scale-110 transition-transform">
                <Award className="w-5 h-5 text-amber-500" />
              </div>
            </div>
          </motion.div>

          <motion.div variants={fadeInUp} className="flex flex-col sm:flex-row items-center justify-center gap-4 w-full sm:w-auto px-4 max-w-md mx-auto">
            <Link to="/signup" className="w-full sm:w-auto px-8 py-4 bg-primary text-white font-bold rounded-full shadow-[0_8px_20px_rgba(15,23,42,0.15)] hover:shadow-[0_10px_25px_rgba(15,23,42,0.2)] hover:-translate-y-0.5 transition-all flex items-center justify-center gap-2 text-[15px]">
              Start New Project <ArrowRight className="w-4.5 h-4.5" />
            </Link>
          </motion.div>
          
          {/* Subadmin link removed as requested */}
        </motion.div>
      </header>

      {/* About / What We Do Section */}
      <section className="pb-16 px-4 sm:px-6 relative z-10">
        <div className="max-w-3xl mx-auto text-center">
          <h2 className="text-2xl md:text-3xl font-extrabold text-primary mb-4 font-sora tracking-tight">What is The Survey Vault?</h2>
          <p className="text-slate-600 text-sm sm:text-base font-medium leading-relaxed max-w-2xl mx-auto">
            The Survey Vault is the digital platform of Bharat Land Surveyors — a professional land surveying firm with over 15 years of experience. We provide high-precision topographical surveys, boundary demarcation, building surveys, road alignment surveys, and layout marking for infrastructure, residential, and commercial projects. Our clients can track project progress, access deliverables, and manage service requests through a secure enterprise portal.
          </p>
        </div>
      </section>

      {/* Stats Grid */}
      <section className="pb-24 px-4 sm:px-6 relative z-10">
        <div className="max-w-3xl mx-auto">
          <div className="grid grid-cols-2 gap-4 sm:gap-6">
            {[
              { icon: CheckCircle2, label: "Projects Completed", value: "500+" },
              { icon: Users, label: "Active Survey Teams", value: "12" },
              { icon: Shield, label: "Client Satisfaction", value: "99%" },
              { icon: Users, label: "Years Experience", value: "15+" }
            ].map((stat, idx) => (
              <div key={idx} className="bg-white/70 backdrop-blur-xl p-5 rounded-[24px] border border-slate-100 shadow-subtle flex items-center gap-4 hover:bg-white hover:shadow-card transition-all group">
                <div className="w-12 h-12 rounded-full bg-amber-50 flex items-center justify-center shrink-0 border border-amber-100/50 group-hover:scale-110 transition-transform">
                  <stat.icon className="w-5 h-5 text-amber-500" />
                </div>
                <div className="flex flex-col">
                  <span className="text-xl sm:text-2xl font-extrabold text-primary font-sora">{stat.value}</span>
                  <span className="text-[10px] sm:text-[11px] font-semibold text-slate-500">{stat.label}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Product Highlights / Trust */}
      <section id="platform" className="py-24 bg-slate-50/50 border-y border-border/50 relative overflow-hidden">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 relative z-10">
          <div className="text-center max-w-2xl mx-auto mb-16">
            <h2 className="text-3xl md:text-4xl font-extrabold text-primary mb-4 font-sora tracking-tight">Why Choose The Survey Vault</h2>
            <p className="text-slate-500 text-sm sm:text-base font-medium">A secure digital environment to manage your land data, track live progress, and collaborate seamlessly.</p>
          </div>
          
          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
            {[
              { icon: MonitorPlay, title: "Live Project Monitoring", desc: "Track field teams and project milestones in real-time." },
              { icon: FileText, title: "AutoCAD Deliverables", desc: "Download high-precision DWG files directly from the portal." },
              { icon: Lock, title: "Secure Client Vault", desc: "Bank-grade security for your sensitive land records and data." },
              { icon: BarChart3, title: "Transparent Tracking", desc: "End-to-end visibility on billing, invoices, and field updates." }
            ].map((feat, idx) => (
              <div key={idx} className="p-7 rounded-[28px] border border-slate-100 bg-white shadow-subtle hover:shadow-card hover:-translate-y-1 transition-all duration-300 group">
                <div className="w-14 h-14 rounded-2xl bg-slate-50 border border-slate-100 flex items-center justify-center mb-6 group-hover:scale-110 group-hover:bg-blue-50 group-hover:border-blue-100 transition-all">
                  <feat.icon className="w-6 h-6 text-primary group-hover:text-blue-500 transition-colors" />
                </div>
                <h3 className="text-base font-bold text-primary mb-2 font-sora">{feat.title}</h3>
                <p className="text-slate-500 text-sm leading-relaxed font-medium">{feat.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Core Services Grid */}
      <section id="services" className="py-24 bg-background relative">
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          <div className="flex flex-col md:flex-row justify-between items-end mb-12 gap-6">
            <div className="max-w-2xl">
              <h2 className="text-3xl font-extrabold text-primary mb-4 font-sora tracking-tight">Our Survey Services</h2>
              <p className="text-slate-500 font-medium">Comprehensive mapping and land assessment executed with millimeter-level precision using advanced ETS and DGPS technology.</p>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {[
              { title: "Topographical Survey", desc: "Detailed topographical mapping for project planning and design.", icon: Navigation },
              { title: "Building Survey", desc: "Accurate building and structure measurements for construction projects.", icon: Eye },
              { title: "Boundary Demarcation", desc: "Precise boundary demarcation and legal marking for property clarity.", icon: CheckCircle2 },
              { title: "Road Alignment Survey", desc: "Survey and alignment planning for road and highway infrastructure.", icon: MapPin },
              { title: "Layout Marking", desc: "Layout marking for National and State Highway projects.", icon: MapIcon },
            ].map((service, idx) => (
              <div key={idx} className="bg-white p-6 rounded-[24px] border border-slate-100 shadow-subtle hover:shadow-card transition-all flex items-start gap-5 group">
                <div className="w-12 h-12 rounded-xl bg-slate-50 border border-slate-100 flex shrink-0 items-center justify-center group-hover:bg-amber-50 group-hover:border-amber-100 transition-colors">
                  <service.icon className="w-5 h-5 text-slate-500 group-hover:text-amber-500 transition-colors" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-primary mb-1.5 font-sora">{service.title}</h3>
                  <p className="text-slate-500 text-xs leading-relaxed font-medium">{service.desc}</p>
                </div>
              </div>
            ))}

            {/* CTA Card in Grid */}
            <div className="bg-primary p-6 rounded-[24px] shadow-card flex flex-col justify-center relative overflow-hidden group">
              <div className="absolute inset-0 bg-gradient-to-br from-white/10 to-transparent pointer-events-none" />
              <h3 className="text-lg font-bold text-white mb-2 relative z-10 font-sora">Need a custom survey?</h3>
              <p className="text-slate-300 text-xs mb-6 relative z-10 font-medium leading-relaxed">We handle complex requirements for large scale commercial projects.</p>
              <Link to="/contact-us" className="inline-flex items-center text-sm font-bold text-white hover:text-amber-400 transition-colors relative z-10 w-fit">
                Contact our team <ArrowRight className="w-4 h-4 ml-1.5" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Subscription Plans */}
      {subscriptionPackages.length > 0 && (
        <section id="subscriptions" className="py-24 bg-white relative">
          <div className="max-w-6xl mx-auto px-4 sm:px-6">
            <div className="text-center mb-16">
              <h2 className="text-3xl md:text-4xl font-extrabold text-primary mb-4 font-sora tracking-tight">Monthly Subscription Plans</h2>
              <p className="text-slate-500 text-sm sm:text-base font-medium max-w-2xl mx-auto">Get continuous land monitoring and regular surveying with our hassle-free monthly subscriptions.</p>
            </div>
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
              {subscriptionPackages.map((pkg, idx) => (
                <div key={pkg.id || idx} className="bg-slate-50 rounded-[28px] p-8 border border-slate-100 shadow-sm hover:shadow-card hover:border-slate-200 transition-all flex flex-col relative overflow-hidden">
                  {idx === 1 && (
                    <div className="absolute top-0 right-0 bg-amber-500 text-white text-[10px] font-bold uppercase tracking-wider px-4 py-1.5 rounded-bl-xl shadow-sm">
                      Most Popular
                    </div>
                  )}
                  <h3 className="text-xl font-bold text-primary mb-2 font-sora">{pkg.title}</h3>
                  <div className="mb-6">
                    <span className="text-3xl font-extrabold text-slate-900">₹{pkg.amount}</span>
                    <span className="text-slate-500 text-sm font-medium">/month</span>
                  </div>
                  <ul className="space-y-3 flex-1 mb-8">
                    {pkg.features && pkg.features.map((feature, i) => (
                      <li key={i} className="flex items-start gap-2.5">
                        <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                        <span className="text-slate-600 text-sm">{feature}</span>
                      </li>
                    ))}
                    {!pkg.features?.length && (
                      <li className="flex items-start gap-2.5">
                        <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                        <span className="text-slate-600 text-sm">Monthly Land Monitoring</span>
                      </li>
                    )}
                  </ul>
                  <Link to={`/signup?plan=${pkg.title}`} className="w-full text-center bg-white border border-slate-200 text-primary font-bold py-3.5 rounded-xl hover:bg-slate-50 hover:border-slate-300 transition-all shadow-sm">
                    Subscribe Now
                  </Link>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* How It Works Section */}
      <section className="py-24 bg-slate-50/50 border-y border-border/50">
        <div className="max-w-4xl mx-auto px-4 sm:px-6">
          <div className="text-center mb-16">
            <h2 className="text-3xl md:text-4xl font-extrabold text-primary mb-4 font-sora tracking-tight">How It Works</h2>
            <p className="text-slate-500 text-sm sm:text-base font-medium">From initial request to final deliverables — a streamlined process for professional land surveys.</p>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {[
              { step: "1", title: "Create Account", desc: "Sign up and submit your survey requirements through our secure platform." },
              { step: "2", title: "Get Assigned", desc: "A qualified survey team is assigned to your project based on your location and requirements." },
              { step: "3", title: "Survey Execution", desc: "Our team conducts the survey using precision DGPS and ETS instruments on site." },
              { step: "4", title: "Receive Deliverables", desc: "Access your AutoCAD drawings, reports, and documentation securely through the portal." },
            ].map((item, idx) => (
              <div key={idx} className="text-center p-6">
                <div className="w-12 h-12 rounded-full bg-primary text-white font-bold text-lg flex items-center justify-center mx-auto mb-4 font-sora">{item.step}</div>
                <h3 className="text-sm font-bold text-primary mb-2 font-sora">{item.title}</h3>
                <p className="text-slate-500 text-xs leading-relaxed font-medium">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Footer */}
      <Footer />

      {/* Admin Profile Modal */}
      {showAdminModal && (
        <AdminProfileModal onClose={() => setShowAdminModal(false)} />
      )}
    </div>
  );
}
