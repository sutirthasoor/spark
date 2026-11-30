import React, { useEffect, useState } from 'react';
import { collection, onSnapshot, doc, setDoc, deleteDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../firebase';
import { Plus } from 'lucide-react';
import { PageHeader, Card, Table, Badge, Modal, Field, fmt } from '../ui';
import { audit } from './Regions';

const TYPES = ['help', 'faq', 'policy', 'announcement'];

export default function Cms({ role }) {
  const [rows, setRows] = useState([]), [edit, setEdit] = useState(null), [f, setF] = useState('all'); 
  const ro = role !== 'admin';
  
  useEffect(() => 
    onSnapshot(collection(db, 'cms'), (s) => setRows(s.docs.map((d) => ({ id: d.id, ...d.data() })))), 
  []);
  
  const save = async () => { 
    const id = edit.id || `${edit.type}-${Date.now()}`; 
    await setDoc(doc(db, 'cms', id), { 
      type: edit.type, 
      title: edit.title, 
      body: edit.body, 
      published: !!edit.published, 
      updatedAt: serverTimestamp() 
    }); 
    await audit('cms_saved', id); 
    setEdit(null); 
  };
  
  const list = rows.filter((r) => f === 'all' || r.type === f);

  return (
    <>
      <PageHeader 
        title="Content & notifications" 
        sub="Help articles, FAQs, policies and service announcements (shown as a banner in the app)."
      >
        {!ro && (
          <button 
            className="btn-primary" 
            onClick={() => setEdit({ type: 'faq', title: '', body: '', published: false })}
          >
            <Plus size={16} /> New entry
          </button>
        )}
      </PageHeader>

      {/* Filter pills */}
      <div className="mb-4 flex flex-wrap gap-2">
        {['all', ...TYPES].map((t) => (
          <button 
            key={t} 
            className={`rounded-full px-4 py-1.5 text-sm font-medium capitalize transition ${
              f === t 
                ? 'bg-[#84cc16] text-white shadow-sm' 
                : 'bg-white text-slate-500 border border-slate-200 hover:bg-slate-50 hover:text-slate-800'
            }`} 
            onClick={() => setF(t)}
          >
            {t}
          </button>
        ))}
      </div>

      <Card>
        <Table 
          head={['Title', 'Type', 'Status', 'Updated', '']} 
          empty={list.length ? null : 'No content yet'}
        >
          {list.map((r) => (
            <tr key={r.id}>
              <td className="td font-medium text-slate-800">{r.title}</td>
              <td className="td capitalize text-slate-600">{r.type}</td>
              <td className="td">
                <Badge tone={r.published ? 'green' : 'gray'}>
                  {r.published ? 'Published' : 'Draft'}
                </Badge>
              </td>
              <td className="td text-slate-600">{fmt(r.updatedAt)}</td>
              <td className="td">
                {!ro && (
                  <div className="flex gap-2">
                    <button className="btn-ghost" onClick={() => setEdit(r)}>
                      Edit
                    </button>
                    <button 
                      className="btn-ghost hover:text-red-600" 
                      onClick={async () => { 
                        if (confirm('Delete?')) { 
                          await deleteDoc(doc(db, 'cms', r.id)); 
                          await audit('cms_deleted', r.id); 
                        } 
                      }}
                    >
                      Delete
                    </button>
                  </div>
                )}
              </td>
            </tr>
          ))}
        </Table>
      </Card>

      {edit && (
        <Modal wide title="Content entry" onClose={() => setEdit(null)}>
          <div className="grid grid-cols-3 gap-3">
            <Field label="Type">
              <select 
                className="input" 
                value={edit.type} 
                onChange={(e) => setEdit({ ...edit, type: e.target.value })}
              >
                {TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </Field>
            <div className="col-span-2">
              <Field label="Title">
                <input 
                  className="input" 
                  value={edit.title} 
                  onChange={(e) => setEdit({ ...edit, title: e.target.value })} 
                />
              </Field>
            </div>
          </div>
          
          <Field label="Body">
            <textarea 
              rows={8} 
              className="input" 
              value={edit.body} 
              onChange={(e) => setEdit({ ...edit, body: e.target.value })} 
            />
          </Field>
          
          <label className="mb-4 flex items-center gap-2 text-sm text-slate-600">
            <input 
              type="checkbox" 
              checked={!!edit.published} 
              onChange={(e) => setEdit({ ...edit, published: e.target.checked })} 
              className="accent-[#84cc16]"
            />
            Published
            {edit.type === 'announcement' && ' (appears as in-app banner)'}
          </label>
          
          <button className="btn-primary" onClick={save}>
            Save
          </button>
        </Modal>
      )}
    </>
  );
}