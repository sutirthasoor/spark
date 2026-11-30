import React from 'react';
import { X } from 'lucide-react';

export const PageHeader = ({ title, sub, children }) => (
  <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
    <div>
      <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
      {sub && <p className="mt-1 text-sm text-slate-500">{sub}</p>}
    </div>
    <div className="flex gap-2">{children}</div>
  </div>
);

export const Card = ({ children, className = '', title, action }) => (
  <div className={`rounded-xl border border-slate-200 bg-white shadow-sm ${className}`}>
    {title && (
      <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
        <h3 className="font-semibold">{title}</h3>
        {action}
      </div>
    )}
    {children}
  </div>
);

export const Stat = ({ icon: Icon, label, value, tone = 'brand' }) => (
  <Card className="p-5">
    <div className="flex items-center justify-between">
      <div>
        <p className="text-sm text-slate-500">{label}</p>
        <p className="mt-1 text-3xl font-bold">{value ?? '—'}</p>
      </div>
      {Icon && (
        <div className={`rounded-xl p-3 ${
          tone === 'brand' ? 'bg-brand-50 text-brand-600'
          : tone === 'green' ? 'bg-emerald-50 text-emerald-600'
          : tone === 'amber' ? 'bg-amber-50 text-amber-600'
          : 'bg-sky-50 text-sky-600'
        }`}>
          <Icon size={22} />
        </div>
      )}
    </div>
  </Card>
);

// ✅ ADDED — Badge (used by every page)
const badgeTones = {
  slate: 'bg-slate-100 text-slate-600',
  gray:  'bg-slate-100 text-slate-500',
  green: 'bg-[#ecfccb] text-[#4d7c0f]',
  lime:  'bg-[#f7fee7] text-[#65a30d]',
  red:   'bg-red-50 text-red-600',
  blue:  'bg-sky-50 text-sky-700',
  amber: 'bg-amber-50 text-amber-700',
};
export const Badge = ({ children, tone = 'gray' }) => (
  <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${badgeTones[tone] || badgeTones.gray}`}>
    {children}
  </span>
);

// ✅ ADDED — statusTone helper (used by Users, Moderation, Subscriptions, Verification)
export const statusTone = (s) => ({
  active: 'green', open: 'red', in_review: 'amber', resolved: 'green',
  escalated: 'red', restricted: 'amber', suspended: 'red', banned: 'red',
  pending: 'amber', approved: 'green', rejected: 'red', high: 'red',
  normal: 'gray', deletion_requested: 'amber'
}[s] || 'gray');

// ✅ ADDED — Table (used by every page)
export const Table = ({ head, children, empty }) => (
  <div className="overflow-x-auto">
    <table className="w-full text-sm">
      <thead className="border-b border-slate-100 bg-slate-50/60">
        <tr>
          {head.map((h) => (
            <th key={h} className="px-4 py-2.5 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-100">{children}</tbody>
    </table>
    {empty && <p className="p-8 text-center text-sm text-slate-400">{empty}</p>}
  </div>
);

export const Modal = ({ title, onClose, children, wide }) => (
  <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4" onClick={onClose}>
    <div className={`max-h-[90vh] w-full overflow-y-auto rounded-2xl bg-white shadow-xl ${wide ? 'max-w-3xl' : 'max-w-lg'}`} onClick={(e) => e.stopPropagation()}>
      <div className="flex items-center justify-between border-b px-5 py-4">
        <h3 className="text-lg font-semibold">{title}</h3>
        <button onClick={onClose}><X size={18} /></button>
      </div>
      <div className="p-5">{children}</div>
    </div>
  </div>
);

export const Field = ({ label, children }) => (
  <label className="mb-3 block text-sm">
    <span className="mb-1 block font-medium text-slate-600">{label}</span>
    {children}
  </label>
);

export const fmt = (t) => (t?.toDate ? t.toDate() : t ? new Date(t) : null)?.toLocaleString() || '—';