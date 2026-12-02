import { Link } from 'react-router-dom';
import { AlertTriangle } from 'lucide-react';

export default function WAMockBanner() {
  return (
    <div className="flex items-start gap-3 bg-amber-50 border border-amber-200 rounded-xl px-4 py-3">
      <AlertTriangle size={16} className="text-amber-500 flex-shrink-0 mt-0.5" />
      <p className="text-sm text-amber-800">
        <strong>Mock mode active</strong> — no real messages will be sent.{' '}
        <Link
          to="/admin/whatsapp/settings"
          className="underline font-semibold hover:text-amber-900 transition-colors"
        >
          Configure credentials in WA Settings
        </Link>
        .
      </p>
    </div>
  );
}
