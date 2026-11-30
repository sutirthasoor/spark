import React, { useEffect, useState } from 'react';
import { collection, onSnapshot, query, orderBy, limit } from 'firebase/firestore';
import { db, adminAction } from '../firebase';
import { PageHeader, Card, Table, Badge, Field, fmt } from '../ui';

export default function Access({ role }) {
  const [admins, setAdmins] = useState([]), [logs, setLogs] = useState([]), [uid, setUid] = useState(''), [email, setEmail] = useState(''), [r, setR] = useState('moderator');
  
  useEffect(() => onSnapshot(collection(db, 'admin_users'), (s) => setAdmins(s.docs.map((d) => d.data()))), []);
  
  useEffect(() => { 
    if (role !== 'admin') return; 
    return onSnapshot(query(collection(db, 'audit_logs'), orderBy('at', 'desc'), limit(100)), (s) => setLogs(s.docs.map((d) => ({ id: d.id, ...d.data() })))); 
  }, [role]);
  
  const set = async (u, rr, e = '') => { 
    try { 
      await adminAction({ type: 'setRole', uid: u, role: rr, email: e }); 
      setUid(''); setEmail(''); 
    } catch (x) { 
      alert(x.message); 
    } 
  };

  return (
    <>
      <PageHeader 
        title="Roles & audit" 
        sub="Role-based access control and a tamper-evident log of sensitive actions." 
      />

      <Card title="Administrators & moderators">
        <Table 
          head={['Email', 'User ID', 'Role', '']} 
          empty={admins.length ? null : 'No staff'}
        >
          {admins.map((a) => (
            <tr key={a.uid}>
              <td className="td">{a.email}</td>
              <td className="td text-xs">{a.uid}</td>
              <td className="td">
                <Badge tone={a.role === 'admin' ? 'green' : 'lime'}>
                  {a.role}
                </Badge>
              </td>
              <td className="td">
                {role === 'admin' && (
                  <button 
                    className="btn-ghost" 
                    onClick={() => confirm('Remove access?') && set(a.uid, 'none', a.email)}
                  >
                    Remove
                  </button>
                )}
              </td>
            </tr>
          ))}
        </Table>

        {role === 'admin' && (
          <div className="flex flex-wrap items-end gap-3 border-t border-slate-100 p-4 bg-slate-50/50">
            <Field label="User ID (create the account in Firebase Auth first)">
              <input 
                className="input w-80" 
                value={uid} 
                onChange={(e) => setUid(e.target.value)} 
                placeholder="Firebase Auth UID"
              />
            </Field>
            <Field label="Email">
              <input 
                className="input w-56" 
                value={email} 
                onChange={(e) => setEmail(e.target.value)} 
                placeholder="staff@spark.com"
              />
            </Field>
            <Field label="Role">
              <select 
                className="input" 
                value={r} 
                onChange={(e) => setR(e.target.value)}
              >
                <option value="moderator">moderator</option>
                <option value="admin">admin</option>
              </select>
            </Field>
            <button 
              className="btn-primary mb-3" 
              onClick={() => uid && set(uid, r, email)}
            >
              Grant role
            </button>
          </div>
        )}
      </Card>

      {role === 'admin' ? (
        <Card title="Audit log" className="mt-6">
          <Table 
            head={['Time', 'Actor', 'Action', 'Target', 'Reason']} 
            empty={logs.length ? null : 'No entries'}
          >
            {logs.map((l) => (
              <tr key={l.id}>
                <td className="td whitespace-nowrap">{fmt(l.at)}</td>
                <td className="td text-xs">{l.actor?.slice(0, 10)}</td>
                <td className="td">
                  <Badge tone="green">{l.action}</Badge>
                </td>
                <td className="td text-xs">{String(l.target || '').slice(0, 18)}</td>
                <td className="td">{l.reason}</td>
              </tr>
            ))}
          </Table>
        </Card>
      ) : (
        <p className="mt-6 text-sm text-slate-500">
          The audit log is visible to administrators only.
        </p>
      )}
    </>
  );
}