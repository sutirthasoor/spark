import React, { useEffect, useState } from 'react';
import { collection, query, orderBy, limit, getDocs, where, doc, getDoc } from 'firebase/firestore';
import { db, adminAction } from '../firebase';
import { Search } from 'lucide-react';
import { PageHeader, Card, Table, Badge, statusTone, Modal, Field, fmt } from '../ui';

export default function UsersPage({ role }) {
  const [rows, setRows] = useState([]), 
        [q, setQ] = useState(''), 
        [filter, setFilter] = useState('all'), 
        [sel, setSel] = useState(null), 
        [reason, setReason] = useState(''), 
        [busy, setBusy] = useState(false), 
        [days, setDays] = useState(30);

  const load = async () => {
    let snap;
    if (q.trim().length > 20) { 
      const d = await getDoc(doc(db, 'profiles', q.trim())); 
      setRows(d.exists() ? [d.data()] : []); 
      return; 
    }
    if (q.trim()) {
      snap = await getDocs(query(
        collection(db, 'profiles'), 
        where('name', '>=', q.trim()), 
        where('name', '<=', q.trim() + '\uf8ff'), 
        limit(50)
      ));
    } else if (filter !== 'all') {
      snap = await getDocs(query(
        collection(db, 'profiles'), 
        where('status', '==', filter), 
        limit(50)
      ));
    } else {
      snap = await getDocs(query(
        collection(db, 'profiles'), 
        orderBy('createdAt', 'desc'), 
        limit(50)
      ));
    }
    setRows(snap.docs.map((d) => d.data()));
  };

  useEffect(() => { load(); }, [filter]);

  const act = async (status) => { 
    if (!reason.trim()) return alert('A reason is required (recorded in the audit log).'); 
    setBusy(true);
    try { 
      await adminAction({ type: 'setUserStatus', uid: sel.uid, status, reason }); 
      setSel(null); 
      setReason(''); 
      await load(); 
    } catch (e) { alert(e.message); } 
    setBusy(false); 
  };

  const premium = async () => { 
    try { 
      await adminAction({ type: 'grantPremium', uid: sel.uid, days: Number(days) }); 
      alert('Premium granted'); 
    } catch (e) { alert(e.message); } 
  };

  return (
    <>
      <PageHeader 
        title="User management" 
        sub="Search accounts and apply enforcement. Every action is audited." 
      />

      <Card>
        {/* Search & filter bar */}
        <div className="flex flex-wrap gap-3 border-b border-slate-100 p-4">
          <div className="relative min-w-[240px] flex-1">
            <Search size={16} className="absolute left-3 top-3 text-slate-400" />
            <input 
              className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-4 text-sm outline-none transition focus:border-[#84cc16] focus:ring-2 focus:ring-[#84cc16]/20" 
              placeholder="Search by name (prefix) or paste a user ID" 
              value={q} 
              onChange={(e) => setQ(e.target.value)} 
              onKeyDown={(e) => e.key === 'Enter' && load()} 
            />
          </div>
          <select 
            className="w-48 rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none transition focus:border-[#84cc16] focus:ring-2 focus:ring-[#84cc16]/20" 
            value={filter} 
            onChange={(e) => setFilter(e.target.value)}
          >
            {['all', 'active', 'restricted', 'suspended', 'banned', 'deletion_requested'].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
          <button className="rounded-lg bg-[#84cc16] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#65a30d]" onClick={load}>
            Search
          </button>
        </div>

        <Table 
          head={['User', 'Age / Gender', 'Region', 'Status', 'Verified', 'Joined', '']} 
          empty={rows.length ? null : 'No users found'}
        >
          {rows.map((u) => (
            <tr key={u.uid} className="hover:bg-slate-50">
              <td className="td">
                <div className="flex items-center gap-3">
                  <img 
                    src={u.photos?.[0]} 
                    className="h-9 w-9 rounded-full bg-slate-200 object-cover" 
                  />
                  <div>
                    <p className="font-medium text-slate-800">{u.name}</p>
                    <p className="text-xs text-slate-400">{u.uid.slice(0, 10)}…</p>
                  </div>
                </div>
              </td>
              <td className="td text-slate-600">{u.age} · {u.gender}</td>
              <td className="td text-slate-600">{u.discoveryRegion?.city}, {u.discoveryRegion?.country}</td>
              <td className="td">
                <Badge tone={statusTone(u.status)}>{u.status}</Badge>
              </td>
              <td className="td">
                {u.verifiedPhoto && <Badge tone="green">Photo</Badge>}{' '}
                {u.verifiedId && <Badge tone="green">ID</Badge>}
              </td>
              <td className="td text-slate-600">{fmt(u.createdAt)}</td>
              <td className="td">
                <button 
                  className="rounded-lg px-3 py-1.5 text-sm font-medium text-slate-500 transition hover:bg-slate-100 hover:text-slate-800" 
                  onClick={() => setSel(u)}
                >
                  Manage
                </button>
              </td>
            </tr>
          ))}
        </Table>
      </Card>

      {sel && (
        <Modal title={`Manage ${sel.name}`} onClose={() => setSel(null)}>
          <div className="mb-4 flex gap-4">
            <img 
              src={sel.photos?.[0]} 
              className="h-24 w-24 rounded-xl object-cover" 
            />
            <div className="text-sm">
              <p><b>{sel.name}</b>, {sel.age}</p>
              <p className="text-slate-500">{sel.gender} → {sel.interestedIn}</p>
              <p className="text-slate-500">{sel.discoveryRegion?.city}, {sel.discoveryRegion?.state}, {sel.discoveryRegion?.country}</p>
              <p className="text-slate-500">Source: {sel.locationSource}</p>
              <Badge tone={statusTone(sel.status)}>{sel.status}</Badge>
            </div>
          </div>

          <p className="mb-3 rounded-lg bg-slate-50 p-3 text-sm text-slate-600">
            {sel.bio || 'No bio'}
          </p>

          <Field label="Reason (audited)">
            <textarea 
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none transition focus:border-[#84cc16] focus:ring-2 focus:ring-[#84cc16]/20" 
              rows={2} 
              value={reason} 
              onChange={(e) => setReason(e.target.value)} 
            />
          </Field>

          <div className="flex flex-wrap gap-2">
            <button 
              disabled={busy} 
              className="rounded-lg bg-[#ecfccb] px-3 py-1.5 text-sm font-medium text-[#4d7c0f] transition hover:bg-[#d9f99d] disabled:opacity-50" 
              onClick={() => act('active')}
            >
              Restore
            </button>
            <button 
              disabled={busy} 
              className="rounded-lg bg-amber-50 px-3 py-1.5 text-sm font-medium text-amber-700 transition hover:bg-amber-100 disabled:opacity-50" 
              onClick={() => act('restricted')}
            >
              Restrict
            </button>
            <button 
              disabled={busy} 
              className="rounded-lg bg-red-50 px-3 py-1.5 text-sm font-medium text-red-600 transition hover:bg-red-100 disabled:opacity-50" 
              onClick={() => act('suspended')}
            >
              Suspend
            </button>
            <button 
              disabled={busy} 
              className="rounded-lg bg-red-50 px-3 py-1.5 text-sm font-medium text-red-600 transition hover:bg-red-100 disabled:opacity-50" 
              onClick={() => act('banned')}
            >
              Permanent ban
            </button>
          </div>

          {sel.status === 'deletion_requested' && (
            <p className="mt-3 rounded-lg bg-amber-50 p-2 text-sm text-amber-700">
              Deletion request pending – processed automatically by the nightly worker.
            </p>
          )}

          {role === 'admin' && (
            <div className="mt-5 flex items-end gap-2 border-t border-slate-100 pt-4">
              <Field label="Grant Premium (days)">
                <input 
                  type="number" 
                  className="w-28 rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none transition focus:border-[#84cc16] focus:ring-2 focus:ring-[#84cc16]/20" 
                  value={days} 
                  onChange={(e) => setDays(e.target.value)} 
                />
              </Field>
              <button 
                className="mb-3 rounded-lg bg-slate-100 px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-200" 
                onClick={premium}
              >
                Grant
              </button>
            </div>
          )}
        </Modal>
      )}
    </>
  );
}