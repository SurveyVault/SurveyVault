import { Link } from 'react-router-dom';
import { ArrowRight, FileText, Map as MapIcon, Shield, Zap, CheckCircle2, Navigation, Mail, Phone, MapPin, BarChart3, Lock, Eye, MonitorPlay, Award, Users } from 'lucide-react';
import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import useAuth from '../../hooks/useAuth';
import AdminProfileModal from '../../components/common/AdminProfileModal';
import Footer from '../../components/common/Footer';

export default function Landing() {
  const [showAdminModal, setShowAdminModal] = useState(false);
  const { isAuthenticated, role, loading } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (!loading && isAuthenticated) {
      if (role === 'admin') navigate('/admin/dashboard', { replace: true });
      else if (role === 'subadmin') navigate('/subadmin/dashboard', { replace: true });
      else navigate('/client/dashboard', { replace: true });
    }
  }, [isAuthenticated, role, loading, navigate]);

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
            <img src="/logo.png" alt="SurveyVault Logo" className="w-8 h-8 sm:w-11 sm:h-11 object-contain shrink-0 drop-shadow-sm" />
            <div className="flex flex-col min-w-0 overflow-hidden justify-center">
              <span className="text-[11px] sm:text-base font-extrabold text-primary font-sora leading-tight truncate tracking-tight">SurveyVault</span>
              <span className="text-[7px] sm:text-[9.5px] font-semibold text-slate-500 tracking-widest leading-none truncate mt-0.5">POWERED BY BHARAT LAND SURVEYORS</span>
            </div>
          </div>
          <div className="flex items-center gap-1 sm:gap-4 shrink-0">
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
      <section className="pt-24 sm:pt-44 pb-12 px-4 sm:px-6 relative flex flex-col items-center text-center">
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
            Precision Surveying for <span className="text-blue-500">Infrastructure.</span>
          </motion.h1>
          
          <motion.p variants={fadeInUp} className="text-[14px] sm:text-lg text-slate-600 max-w-2xl mx-auto mb-10 leading-relaxed font-medium px-4">
            State-of-the-art topographical, boundary, and layout mapping. Manage requests, track progress, and access accurate AutoCAD deliverables securely.
          </motion.p>
          
          {/* Admin Highlight Card */}
          <motion.div variants={fadeInUp} className="mb-12 cursor-pointer group" onClick={() => setShowAdminModal(true)}>
            <div className="bg-white/80 backdrop-blur-xl border border-slate-200/60 p-3 rounded-2xl shadow-subtle flex items-center gap-4 hover:shadow-card hover:border-slate-300/60 transition-all pr-6">
              <img 
                src="https://ui-avatars.com/api/?name=Gade+Mahendra+Babu&background=0f172a&color=fff&size=128" 
                alt="Gade Mahendra Babu" 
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
            <a href="#platform" className="w-full sm:w-auto px-8 py-4 bg-white text-primary font-bold rounded-full border border-slate-200 shadow-sm hover:bg-slate-50 transition-all text-[15px] text-center active:scale-95">
              Explore Services
            </a>
          </motion.div>
          
          {/* Subadmin link removed as requested */}
        </motion.div>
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
            <h2 className="text-3xl md:text-4xl font-extrabold text-primary mb-4 font-sora tracking-tight">Enterprise Survey Platform</h2>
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
              <h2 className="text-3xl font-extrabold text-primary mb-4 font-sora tracking-tight">Field Services</h2>
              <p className="text-slate-500 font-medium">Comprehensive mapping and land assessment executed with millimeter-level precision using advanced ETS/DGPS technology.</p>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {[
              { title: "Topographical Survey", desc: "Detailed topographical mapping for project planning.", icon: Navigation },
              { title: "Building Survey", desc: "Accurate building and structure measurements.", icon: Eye },
              { title: "Boundary Demarcation", desc: "Precise boundary demarcation and legal marking.", icon: CheckCircle2 },
              { title: "Road Alignment", desc: "Survey and alignment planning for road projects.", icon: MapPin },
              { title: "Layout Marking", desc: "Layout marking for National and State Highways.", icon: MapIcon },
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
              <Link to="/signup" className="inline-flex items-center text-sm font-bold text-white hover:text-amber-400 transition-colors relative z-10 w-fit">
                Contact our team <ArrowRight className="w-4 h-4 ml-1.5" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <Footer />

      {/* Footer Branding */}
      <div className="fixed bottom-2 left-2 text-[10px] sm:text-xs text-slate-500 z-50 opacity-80 hover:opacity-100 transition-opacity bg-white/70 p-1.5 rounded backdrop-blur-sm pointer-events-auto border border-slate-200/50 shadow-sm">
        Designed & developed by <a href="https://virtechnologies.in" target="_blank" rel="noopener noreferrer" className="font-semibold text-slate-700 hover:text-amber-500 transition-colors">VIR Technologies</a>
      </div>

      {/* Admin Profile Modal */}
      {showAdminModal && (
        <AdminProfileModal onClose={() => setShowAdminModal(false)} />
      )}
    </div>
  );
}
