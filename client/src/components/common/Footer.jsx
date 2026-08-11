import React from 'react';
import { Link } from 'react-router-dom';
import { Map as MapIcon, MapPin, Phone, Mail } from 'lucide-react';

export default function Footer() {
  return (
    <footer className="bg-[#0B1120] border-t border-slate-800/60 pt-20 pb-10 px-4 sm:px-6 relative overflow-hidden">
      {/* Background Glow */}
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[800px] h-[400px] bg-blue-500/5 blur-[120px] rounded-full pointer-events-none -z-10" />
      
      <div className="max-w-7xl mx-auto relative z-10">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-10 lg:gap-8 xl:gap-12 mb-16">
          <div className="lg:col-span-4 xl:col-span-4 md:pr-8">
            <div className="flex items-center gap-3.5 mb-6">
              <div className="w-10 h-10 rounded-xl flex items-center justify-center shadow-lg">
                <img src="/logo.png" alt="Logo" className="w-full h-full object-contain drop-shadow-md rounded-xl" />
              </div>
              <div className="flex flex-col">
                <span className="text-[15px] font-bold text-white font-sora leading-tight tracking-wide">BHARAT LAND</span>
                <span className="text-[10px] font-semibold text-slate-400 uppercase leading-none tracking-[0.25em] mt-0.5">SURVEYORS</span>
              </div>
            </div>
            <p className="text-slate-400 text-[14px] max-w-sm leading-relaxed mb-8 font-medium">
              Your trusted partner for highly accurate land surveying. Access digital files and manage projects through our enterprise portal.
            </p>
          </div>

          <div className="lg:col-span-2 xl:col-span-2">
            <h4 className="text-white font-bold mb-6 text-sm font-sora tracking-wider uppercase">Platform</h4>
            <ul className="space-y-4 text-[14px] font-medium">
              <li>
                <Link to="/login" className="text-slate-400 hover:text-amber-400 transition-colors duration-300">
                  Client Login
                </Link>
              </li>
              <li>
                <Link to="/signup" className="text-slate-400 hover:text-amber-400 transition-colors duration-300">
                  Create Account
                </Link>
              </li>
              <li>
                <a href="/#services" className="text-slate-400 hover:text-amber-400 transition-colors duration-300">
                  Our Services
                </a>
              </li>
            </ul>
          </div>

          <div className="lg:col-span-4 xl:col-span-4">
            <h4 className="text-white font-bold mb-6 text-sm font-sora tracking-wider uppercase">Contact</h4>
            <ul className="space-y-5 text-[14px] font-medium">
              <li className="flex items-start gap-3.5 group">
                <div className="p-2 rounded-lg bg-slate-800/50 border border-slate-700/50 group-hover:border-amber-500/30 group-hover:bg-amber-500/10 transition-all duration-300 shrink-0">
                  <MapPin className="w-4 h-4 text-amber-500" />
                </div>
                <span className="text-slate-400 leading-relaxed mt-1 group-hover:text-slate-300 transition-colors duration-300">
                  4-3-60/1, Ramannapeta,<br/>Koritepadu main road, Guntur.
                </span>
              </li>
              <li className="flex items-center gap-3.5 group">
                <div className="p-2 rounded-lg bg-slate-800/50 border border-slate-700/50 group-hover:border-amber-500/30 group-hover:bg-amber-500/10 transition-all duration-300 shrink-0">
                  <Phone className="w-4 h-4 text-amber-500" />
                </div>
                <span className="text-slate-400 group-hover:text-slate-300 transition-colors duration-300">+91 9494466849</span>
              </li>
              <li className="flex items-center gap-3.5 group">
                <div className="p-2 rounded-lg bg-slate-800/50 border border-slate-700/50 group-hover:border-amber-500/30 group-hover:bg-amber-500/10 transition-all duration-300 shrink-0">
                  <Mail className="w-4 h-4 text-amber-500" />
                </div>
                <a href="mailto:gademahendrababu@gmail.com" className="text-slate-400 hover:text-amber-400 transition-colors duration-300 truncate block">
                  gademahendrababu@gmail.com
                </a>
              </li>
            </ul>
          </div>

          <div className="lg:col-span-2 xl:col-span-2">
            <h4 className="text-white font-bold mb-6 text-sm font-sora tracking-wider uppercase">Legal</h4>
            <ul className="space-y-4 text-[14px] font-medium">
              <li><Link to="/contact-us" className="text-slate-400 hover:text-amber-400 transition-colors duration-300">Contact Us</Link></li>
              <li><Link to="/privacy-policy" className="text-slate-400 hover:text-amber-400 transition-colors duration-300">Privacy Policy</Link></li>
              <li><Link to="/terms" className="text-slate-400 hover:text-amber-400 transition-colors duration-300">Terms & Conditions</Link></li>
              <li><Link to="/refund-policy" className="text-slate-400 hover:text-amber-400 transition-colors duration-300">Refund Policy</Link></li>
              <li><Link to="/delete-account" className="text-slate-400 hover:text-amber-400 transition-colors duration-300">Delete Account</Link></li>
            </ul>
          </div>
        </div>

        <div className="pt-8 border-t border-slate-800/60 flex flex-col md:flex-row items-center justify-between gap-4 text-[13px] font-medium text-slate-500">
          <div className="flex flex-col gap-2">
            <p>© {new Date().getFullYear()} BHARAT LAND SURVEYORS. All rights reserved.</p>
            <p className="text-[11px] text-slate-600 max-w-xl">
              This site is protected by reCAPTCHA and the Google <a href="https://policies.google.com/privacy" target="_blank" rel="noreferrer" className="hover:text-slate-400 transition-colors">Privacy Policy</a> and <a href="https://policies.google.com/terms" target="_blank" rel="noreferrer" className="hover:text-slate-400 transition-colors">Terms of Service</a> apply.
            </p>
          </div>
          <div className="flex gap-6">
            <Link to="/privacy-policy" className="hover:text-slate-300 transition-colors duration-300">Privacy</Link>
            <Link to="/terms" className="hover:text-slate-300 transition-colors duration-300">Terms</Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
