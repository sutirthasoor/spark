import React, { useEffect, useState } from 'react';
import { collection, query, where, onSnapshot, limit } from 'firebase/firestore';
import { db, adminAction } from '../firebase';
import { PageHeader, Card, Table, Badge, statusTone, Modal, Field, fmt } from '../ui';

export default function Verification() {
  const [rows, setRows] = useState([]), 
        [tab, setTab] = useState('pending'), 
        [sel, setSel] = useState(null), 
        [img, setImg] = useState(null), 
        [prof, setProf] = useState(null), 
        [pref, setPref] = useState(''), 
        [vt, setVt] = useState('photo');

  useEffect(() => 
    onSnapshot(
      query(collection(db, 'verifications'), where('status', '==', tab), limit(100)), 
      (s) => setRows(s.docs.map((d) => d.data()))
    ), 
  [tab]);

  const open = async (v) => { 
    setSel(v); 
    setImg(null); 
    setProf(null); 
    setVt(v.type || 'photo');
    try { 
      setImg((await adminAction({ type: 'verificationImage', uid: v.uid })).url); 
    } catch {}
    const { getDoc, doc } = await import('firebase/firestore'); 
    setProf((await getDoc(doc(db, 'profiles', v.uid))).data()); 
  };

  const decide = async (approved) => { 
    try { 
      await adminAction({ type: 'reviewVerification', uid: sel.uid, approved, verType: vt, providerRef: pref }); 
      setSel(null); 
    } catch (e) { alert(e.message); } 
  };

  return (
    <>
      <PageHeader 
        title="Verification" 
        sub="Photo-verified and ID-verified badges. Retain status and provider reference only – never store ID images." 
      />

      {/* Filter tabs */}
      <div className="mb-4 flex flex-wrap gap-2">
        {['pending', 'approved', 'rejected'].map((t) => (
          <button 
            key={t} 
            className={`rounded-full px-4 py-1.5 text-sm font-medium capitalize transition ${
              tab === t 
                ? 'bg-[#84cc16] text-white shadow-sm' 
                : 'bg-white text-slate-500 border border-slate-200 hover:bg-slate-50 hover:text-slate-800'
            }`}
            onClick={() => setTab(t)}
          >
            {t}
          </button>
        ))}
      </div>

      <Card>
        <Table 
          head={['User', 'Type', 'Status', 'Provider ref', 'Submitted', '']} 
          empty={rows.length ? null : 'Nothing here'}
        >
          {rows.map((v) => (
            <tr key={v.uid}>
              <td className="td text-xs text-slate-600">{v.uid.slice(0, 12)}…</td>
              <td className="td capitalize text-slate-600">{v.type}</td>
              <td className="td">
                <Badge tone={statusTone(v.status)}>{v.status}</Badge>
              </td>
              <td className="td text-slate-500">{v.providerRef || '—'}</td>
              <td className="td text-slate-600">{fmt(v.at)}</td>
              <td className="td">
                <button 
                  className="rounded-lg px-3 py-1.5 text-sm font-medium text-slate-500 transition hover:bg-slate-100 hover:text-slate-800" 
                  onClick={() => open(v)}
                >
                  Review
                </button>
              </td>
            </tr>
          ))}
        </Table>
      </Card>

      {sel && (
        <Modal title="Review verification" onClose={() => setSel(null)}>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <p className="mb-1 text-xs font-semibold text-slate-500">SELFIE</p>
              {img 
                ? <img src={img} className="rounded-xl" /> 
                : <p className="text-sm text-slate-400">No selfie</p>}
            </div>
            <div>
              <p className="mb-1 text-xs font-semibold text-slate-500">PROFILE PHOTO</p>
              <img src={prof?.photos?.[0]} className="rounded-xl" />
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3">
            <Field label="Badge">
              <select 
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none transition focus:border-[#84cc16] focus:ring-2 focus:ring-[#84cc16]/20" 
                value={vt} 
                onChange={(e) => setVt(e.target.value)}
              >
                <option value="photo">Photo verified</option>
                <option value="id">ID verified (provider)</option>
              </select>
            </Field>
            <Field label="Provider reference">
              <input 
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none transition focus:border-[#84cc16] focus:ring-2 focus:ring-[#84cc16]/20" 
                value={pref} 
                onChange={(e) => setPref(e.target.value)} 
                placeholder="e.g. persona_inq_123" 
              />
            </Field>
          </div>

          <div className="flex gap-2">
            <button 
              className="rounded-lg bg-[#84cc16] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#65a30d]" 
              onClick={() => decide(true)}
            >
              Approve
            </button>
            <button 
              className="rounded-lg bg-red-50 px-3 py-1.5 text-sm font-medium text-red-600 transition hover:bg-red-100" 
              onClick={() => decide(false)}
            >
              Reject
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}