import React, { useEffect, useState } from 'react';
import { collection, query, orderBy, limit, onSnapshot, where, doc, getDoc } from 'firebase/firestore';
import { db, auth, adminAction } from '../firebase';
import { PageHeader, Card, Table, Badge, statusTone, Modal, Field, fmt } from '../ui';

const ACTIONS = [
  ['warning', 'Warning'], 
  ['content_removal', 'Content removal'], 
  ['temporary_restriction', 'Temporary restriction'], 
  ['chat_snap_restriction', 'Chat/Snap restriction'], 
  ['suspension', 'Suspension'], 
  ['permanent_ban', 'Permanent ban'], 
  ['escalation', 'Escalate'], 
  ['dismiss', 'Dismiss (no violation)']
];

export default function Moderation() {
  const [tab, setTab] = useState('open'), 
        [reports, setReports] = useState([]), 
        [appeals, setAppeals] = useState([]), 
        [sel, setSel] = useState(null), 
        [action, setAction] = useState('warning'), 
        [note, setNote] = useState(''), 
        [target, setTarget] = useState(null), 
        [ev, setEv] = useState(null), 
        [busy, setBusy] = useState(false);

  useEffect(() => onSnapshot(
    query(
      collection(db, 'reports'), 
      where('status', 'in', tab === 'resolved' ? ['resolved', 'escalated'] : tab === 'open' ? ['open'] : ['in_review']), 
      limit(100)
    ), 
    (s) => {
      const order = { high: 0, normal: 1 }; 
      setReports(s.docs.map((d) => ({ id: d.id, ...d.data() }))
        .sort((a, b) => 
          (order[a.priority] ?? 1) - (order[b.priority] ?? 1) || 
          (b.at?.seconds || 0) - (a.at?.seconds || 0)
        )); 
    }), [tab]);

  useEffect(() => onSnapshot(
    query(collection(db, 'appeals'), where('status', '==', 'open'), limit(50)), 
    (s) => setAppeals(s.docs.map((d) => ({ id: d.id, ...d.data() })))
  ), []);

  const open = async (r) => { 
    setSel(r); 
    setEv(null); 
    setNote(''); 
    setAction('warning'); 
    const t = await getDoc(doc(db, 'profiles', r.target)); 
    setTarget(t.data() || null); 
  };

  const run = async (fn) => { 
    setBusy(true); 
    try { await fn(); } catch (e) { alert(e.message); } 
    setBusy(false); 
  };

  const assign = () => run(async () => { 
    await adminAction({ type: 'assignReport', reportId: sel.id }); 
    setSel({ ...sel, assignee: auth.currentUser.uid, status: 'in_review' }); 
  });

  const resolve = () => run(async () => { 
    await adminAction({ type: 'resolveReport', reportId: sel.id, action, note }); 
    setSel(null); 
  });

  const evidence = () => run(async () => { 
    setEv(await adminAction({ type: 'snapEvidence', snapId: sel.evidenceRef, reason: `Case ${sel.id}` })); 
  });

  const decide = (a, ok) => run(() => 
    adminAction({ type: 'decideAppeal', appealId: a.id, uid: a.uid, approved: ok, note: 'Reviewed by moderator' })
  );

  return (
    <>
      <PageHeader 
        title="Moderation queue" 
        sub="Reports are sorted by priority. Evidence access is logged." 
      />

      {/* Filter tabs */}
      <div className="mb-4 flex flex-wrap gap-2">
        {[
          ['open', 'Open'], 
          ['review', 'In review'], 
          ['resolved', 'Resolved']
        ].map(([k, l]) => (
          <button 
            key={k} 
            onClick={() => setTab(k)} 
            className={`rounded-full px-4 py-1.5 text-sm font-medium transition ${
              tab === k 
                ? 'bg-[#84cc16] text-white shadow-sm' 
                : 'bg-white text-slate-500 border border-slate-200 hover:bg-slate-50 hover:text-slate-800'
            }`}
          >
            {l}
          </button>
        ))}
      </div>

      <Card>
        <Table 
          head={['Priority', 'Type', 'Category', 'Reporter', 'Reported user', 'Reported', 'Assignee', '']} 
          empty={reports.length ? null : 'Queue is clear'}
        >
          {reports.map((r) => (
            <tr key={r.id} className="hover:bg-slate-50">
              <td className="td">
                <Badge tone={statusTone(r.priority)}>{r.priority || 'normal'}</Badge>
              </td>
              <td className="td capitalize">{r.contentType}</td>
              <td className="td">{r.category}</td>
              <td className="td text-xs">
                {r.reporter === 'system' 
                  ? <Badge tone="green">Auto-scan</Badge> 
                  : r.reporter?.slice(0, 8) + '…'}
              </td>
              <td className="td text-xs">{r.target?.slice(0, 8)}…</td>
              <td className="td">{fmt(r.at)}</td>
              <td className="td text-xs">{r.assignee ? r.assignee.slice(0, 8) + '…' : '—'}</td>
              <td className="td">
                <button 
                  className="rounded-lg px-3 py-1.5 text-sm font-medium text-slate-500 transition hover:bg-slate-100 hover:text-slate-800" 
                  onClick={() => open(r)}
                >
                  Review
                </button>
              </td>
            </tr>
          ))}
        </Table>
      </Card>

      <Card title={`Appeals (${appeals.length})`} className="mt-6">
        <Table 
          head={['User', 'Message', 'Submitted', '']} 
          empty={appeals.length ? null : 'No open appeals'}
        >
          {appeals.map((a) => (
            <tr key={a.id}>
              <td className="td text-xs">{a.uid.slice(0, 10)}…</td>
              <td className="td max-w-md">{a.text}</td>
              <td className="td">{fmt(a.at)}</td>
              <td className="td">
                <div className="flex gap-2">
                  <button 
                    className="rounded-lg bg-[#ecfccb] px-3 py-1.5 text-sm font-medium text-[#4d7c0f] transition hover:bg-[#d9f99d]" 
                    disabled={busy} 
                    onClick={() => decide(a, true)}
                  >
                    Approve
                  </button>
                  <button 
                    className="rounded-lg bg-red-50 px-3 py-1.5 text-sm font-medium text-red-600 transition hover:bg-red-100" 
                    disabled={busy} 
                    onClick={() => decide(a, false)}
                  >
                    Reject
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </Table>
      </Card>

      {sel && (
        <Modal wide title={`Case ${sel.id.slice(0, 8)}`} onClose={() => setSel(null)}>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1 text-sm">
              <p>
                <Badge tone={statusTone(sel.priority)}>{sel.priority}</Badge>{' '}
                <Badge>{sel.contentType}</Badge>{' '}
                <Badge tone="amber">{sel.category}</Badge>
              </p>
              <p className="text-slate-500">Reported {fmt(sel.at)}</p>
              {sel.note && <p className="rounded bg-slate-50 p-2">{sel.note}</p>}
              <p className="text-slate-500">Evidence ref: {sel.evidenceRef || '—'}</p>
              {sel.contentType === 'snap' && sel.evidenceRef && (
                <button 
                  className="rounded-lg bg-[#ecfccb] px-3 py-1.5 text-sm font-medium text-[#4d7c0f] transition hover:bg-[#d9f99d]" 
                  disabled={busy} 
                  onClick={evidence}
                >
                  View Snap evidence (logged)
                </button>
              )}
              {ev && (
                ev.mediaType === 'video' 
                  ? <video src={ev.url} controls className="mt-2 max-h-64 rounded" /> 
                  : <img src={ev.url} className="mt-2 max-h-64 rounded" />
              )}
            </div>

            <div className="rounded-xl border p-3 text-sm">
              <p className="mb-2 font-semibold">Reported user</p>
              {target ? (
                <div className="flex gap-3">
                  <img src={target.photos?.[0]} className="h-16 w-16 rounded-lg object-cover" />
                  <div>
                    <p>{target.name}, {target.age}</p>
                    <Badge tone={statusTone(target.status)}>{target.status}</Badge>
                    <p className="mt-1 text-xs text-slate-500">{target.bio}</p>
                  </div>
                </div>
              ) : 'Profile not found'}
            </div>
          </div>

          <div className="mt-4 border-t pt-4">
            <p className="mb-2 text-xs font-semibold uppercase text-slate-500">History</p>
            <ul className="mb-4 space-y-1 text-xs text-slate-600">
              {(sel.history || []).map((h, i) => (
                <li key={i}>• {h.act} by {h.by?.slice(0, 8)} {h.note && `– ${h.note}`}</li>
              ))}
              {!sel.history?.length && <li>No actions yet</li>}
            </ul>

            {sel.status === 'open' && (
              <button 
                className="mb-3 rounded-lg bg-slate-100 px-3 py-1.5 text-sm font-medium text-slate-700 transition hover:bg-slate-200" 
                disabled={busy} 
                onClick={assign}
              >
                Assign to me
              </button>
            )}

            {sel.status !== 'resolved' && (
              <>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Enforcement action">
                    <select 
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none transition focus:border-[#84cc16] focus:ring-2 focus:ring-[#84cc16]/20" 
                      value={action} 
                      onChange={(e) => setAction(e.target.value)}
                    >
                      {ACTIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                    </select>
                  </Field>
                  <Field label="Decision note (audited)">
                    <input 
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none transition focus:border-[#84cc16] focus:ring-2 focus:ring-[#84cc16]/20" 
                      value={note} 
                      onChange={(e) => setNote(e.target.value)} 
                    />
                  </Field>
                </div>
                <p className="mb-3 text-xs text-slate-500">
                  Automated flags are advisory – a human decision is required for high-impact actions.
                </p>
                <button 
                  className="rounded-lg bg-[#84cc16] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#65a30d] disabled:opacity-50" 
                  disabled={busy || !note.trim()} 
                  onClick={resolve}
                >
                  Apply decision
                </button>
              </>
            )}
          </div>
        </Modal>
      )}
    </>
  );
}