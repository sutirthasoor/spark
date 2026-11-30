import React, { useEffect, useState } from 'react';
import { collection, onSnapshot, doc, setDoc, deleteDoc, query, orderBy, limit } from 'firebase/firestore';
import { db } from '../firebase';
import { Plus } from 'lucide-react';
import { PageHeader, Card, Table, Badge, statusTone, Modal, Field, fmt } from '../ui';
import { audit } from './Regions';

const ENT = ['expanded_likes', 'advanced_filters', 'likes_you', 'rewind', 'boosts', 'super_likes', 'ad_free'];
const blank = { id: '', name: '', price: 0, currency: 'INR', region: 'IN', rcProduct: '', entitlements: ['ad_free'], active: true };

export default function Subscriptions({ role }) {
  const [plans, setPlans] = useState([]), 
        [subs, setSubs] = useState([]), 
        [edit, setEdit] = useState(null); 
  const ro = role !== 'admin';

  useEffect(() => 
    onSnapshot(collection(db, 'plans'), (s) => setPlans(s.docs.map((d) => ({ id: d.id, ...d.data() })))), 
  []);

  useEffect(() => 
    onSnapshot(query(collection(db, 'subscriptions'), limit(100)), (s) => setSubs(s.docs.map((d) => ({ id: d.id, ...d.data() })))), 
  []);

  const save = async () => { 
    const id = edit.id || edit.name.toLowerCase().replace(/\W+/g, '-'); 
    await setDoc(doc(db, 'plans', id), { ...edit, id, price: Number(edit.price) }); 
    await audit('plan_saved', id); 
    setEdit(null); 
  };

  return (
    <>
      <PageHeader 
        title="Subscriptions" 
        sub="Plans & entitlements by region. Purchases are processed by Apple/Google via RevenueCat and written by webhook – never by clients."
      >
        {!ro && (
          <button className="btn-primary" onClick={() => setEdit({ ...blank })}>
            <Plus size={16} /> New plan
          </button>
        )}
      </PageHeader>

      <Card title="Regional catalogue">
        <Table 
          head={['Plan', 'Region', 'Price', 'RevenueCat product', 'Entitlements', 'Status', '']} 
          empty={plans.length ? null : 'No plans yet'}
        >
          {plans.map((p) => (
            <tr key={p.id}>
              <td className="td font-medium text-slate-800">{p.name}</td>
              <td className="td text-slate-600">{p.region}</td>
              <td className="td text-slate-600">{p.currency} {p.price}</td>
              <td className="td text-xs text-slate-500">{p.rcProduct || '—'}</td>
              <td className="td">
                <div className="flex flex-wrap gap-1">
                  {(p.entitlements || []).map((e) => (
                    <Badge key={e} tone="green">{e}</Badge>
                  ))}
                </div>
              </td>
              <td className="td">
                <Badge tone={p.active ? 'green' : 'gray'}>
                  {p.active ? 'Active' : 'Hidden'}
                </Badge>
              </td>
              <td className="td">
                {!ro && (
                  <>
                    <button className="btn-ghost" onClick={() => setEdit(p)}>
                      Edit
                    </button>{' '}
                    <button 
                      className="btn-ghost hover:text-red-600" 
                      onClick={async () => { 
                        if (confirm('Delete plan?')) { 
                          await deleteDoc(doc(db, 'plans', p.id)); 
                          await audit('plan_deleted', p.id); 
                        } 
                      }}
                    >
                      Delete
                    </button>
                  </>
                )}
              </td>
            </tr>
          ))}
        </Table>
      </Card>

      <Card title="Transactions (latest)" className="mt-6">
        <Table 
          head={['User', 'Event', 'Product', 'Store', 'Valid until', 'Updated']} 
          empty={subs.length ? null : 'No transactions yet'}
        >
          {subs.map((s) => (
            <tr key={s.id}>
              <td className="td text-xs text-slate-600">{s.uid?.slice(0, 12)}…</td>
              <td className="td">
                <Badge tone={statusTone(['EXPIRATION', 'REFUND'].includes(s.status) ? 'rejected' : 'approved')}>
                  {s.status}
                </Badge>
              </td>
              <td className="td text-slate-600">{s.product}</td>
              <td className="td text-slate-600">{s.store}</td>
              <td className="td text-slate-600">{fmt(s.until)}</td>
              <td className="td text-slate-600">{fmt(s.at)}</td>
            </tr>
          ))}
        </Table>
      </Card>

      {edit && (
        <Modal title={edit.id ? 'Edit plan' : 'New plan'} onClose={() => setEdit(null)}>
          <Field label="Name">
            <input 
              className="input" 
              value={edit.name} 
              onChange={(e) => setEdit({ ...edit, name: e.target.value })} 
            />
          </Field>

          <div className="grid grid-cols-3 gap-3">
            <Field label="Region">
              <input 
                className="input" 
                value={edit.region} 
                onChange={(e) => setEdit({ ...edit, region: e.target.value })} 
              />
            </Field>
            <Field label="Currency">
              <input 
                className="input" 
                value={edit.currency} 
                onChange={(e) => setEdit({ ...edit, currency: e.target.value })} 
              />
            </Field>
            <Field label="Price">
              <input 
                type="number" 
                className="input" 
                value={edit.price} 
                onChange={(e) => setEdit({ ...edit, price: e.target.value })} 
              />
            </Field>
          </div>

          <Field label="Store / RevenueCat product ID">
            <input 
              className="input" 
              value={edit.rcProduct} 
              onChange={(e) => setEdit({ ...edit, rcProduct: e.target.value })} 
            />
          </Field>

          <p className="mb-1 text-sm font-medium text-slate-600">
            Entitlements <span className="font-normal text-slate-400">(standard Snaps are always free)</span>
          </p>
          <div className="mb-3 flex flex-wrap gap-2">
            {ENT.map((e) => (
              <label key={e} className="flex items-center gap-1 text-sm text-slate-600">
                <input 
                  type="checkbox" 
                  checked={edit.entitlements.includes(e)} 
                  onChange={(ev) => setEdit({ 
                    ...edit, 
                    entitlements: ev.target.checked 
                      ? [...edit.entitlements, e] 
                      : edit.entitlements.filter((x) => x !== e) 
                  })} 
                  className="accent-[#84cc16]"
                />
                {e}
              </label>
            ))}
          </div>

          <label className="mb-4 flex items-center gap-2 text-sm text-slate-600">
            <input 
              type="checkbox" 
              checked={edit.active} 
              onChange={(e) => setEdit({ ...edit, active: e.target.checked })} 
              className="accent-[#84cc16]"
            />
            Active
          </label>

          <button className="btn-primary" onClick={save}>
            Save plan
          </button>
        </Modal>
      )}
    </>
  );
}