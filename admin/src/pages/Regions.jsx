import React, { useEffect, useState } from 'react';
import { doc, getDoc, setDoc, addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { db, auth } from '../firebase';
import { Plus, Trash2 } from 'lucide-react';
import { PageHeader, Card, Badge } from '../ui';

const seed = { 
  countries: { 
    IN: { 
      name: 'India', 
      enabled: true, 
      language: 'en', 
      currency: 'INR', 
      discovery: true, 
      states: { 
        Odisha: { 
          enabled: true, 
          cities: [{ name: 'Bhubaneswar', enabled: true }, { name: 'Cuttack', enabled: true }] 
        } 
      } 
    } 
  } 
};

export const audit = (action, target, reason = '') => 
  addDoc(collection(db, 'audit_logs'), { 
    actor: auth.currentUser.uid, 
    action, 
    target, 
    reason, 
    at: serverTimestamp() 
  });

export default function Regions({ role }) {
  const [data, setData] = useState(null), 
        [code, setCode] = useState(''), 
        [name, setName] = useState(''), 
        [saved, setSaved] = useState(false);
  const ro = role !== 'admin';

  useEffect(() => { 
    getDoc(doc(db, 'config/regions')).then((d) => setData(d.data() || seed)); 
  }, []);

  if (!data) return null;

  const upd = (fn) => { 
    const n = structuredClone(data); 
    fn(n.countries); 
    setData(n); 
    setSaved(false); 
  };

  const save = async () => { 
    await setDoc(doc(db, 'config/regions'), data); 
    await audit('regions_updated', 'config/regions'); 
    setSaved(true); 
  };

  const C = data.countries;

  return (
    <>
      <PageHeader 
        title="Regions & locales" 
        sub="Country → state/province → city hierarchy. Disabled countries are hidden from onboarding and discovery."
      >
        {!ro && (
          <button className="btn-primary" onClick={save}>
            Save changes
          </button>
        )}
      </PageHeader>

      {saved && (
        <p className="mb-4 rounded-lg bg-[#ecfccb] p-3 text-sm font-medium text-[#4d7c0f]">
          Saved. The app loads this catalogue at launch.
        </p>
      )}

      {!ro && (
        <Card className="mb-6 flex flex-wrap items-end gap-3 p-4">
          <div>
            <p className="mb-1 text-xs font-medium text-slate-500">ISO code</p>
            <input 
              className="w-24 rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none transition focus:border-[#84cc16] focus:ring-2 focus:ring-[#84cc16]/20" 
              maxLength={2} 
              value={code} 
              onChange={(e) => setCode(e.target.value.toUpperCase())} 
            />
          </div>
          <div>
            <p className="mb-1 text-xs font-medium text-slate-500">Country name</p>
            <input 
              className="w-56 rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none transition focus:border-[#84cc16] focus:ring-2 focus:ring-[#84cc16]/20" 
              value={name} 
              onChange={(e) => setName(e.target.value)} 
            />
          </div>
          <button 
            className="rounded-lg bg-slate-100 px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-200" 
            onClick={() => code && name && upd((c) => { 
              c[code] = { name, enabled: false, language: 'en', currency: 'USD', discovery: true, states: {} }; 
              setCode(''); 
              setName(''); 
            })}
          >
            <Plus size={16} /> Add country
          </button>
        </Card>
      )}

      <div className="space-y-4">
        {Object.entries(C).map(([cc, c]) => (
          <Card 
            key={cc} 
            title={`${c.name} (${cc})`} 
            action={
              <div className="flex items-center gap-3 text-sm">
                <label className="flex items-center gap-1 text-slate-600">
                  <input 
                    type="checkbox" 
                    disabled={ro} 
                    checked={c.enabled} 
                    onChange={(e) => upd((x) => { x[cc].enabled = e.target.checked; })} 
                    className="accent-[#84cc16]"
                  />
                  Enabled
                </label>
                <label className="flex items-center gap-1 text-slate-600">
                  <input 
                    type="checkbox" 
                    disabled={ro} 
                    checked={c.discovery} 
                    onChange={(e) => upd((x) => { x[cc].discovery = e.target.checked; })} 
                    className="accent-[#84cc16]"
                  />
                  Discovery
                </label>
                <Badge tone={c.enabled ? 'green' : 'gray'}>
                  {c.enabled ? 'Live' : 'Off'}
                </Badge>
              </div>
            }
          >
            <div className="grid gap-3 border-b border-slate-100 p-4 sm:grid-cols-2">
              <label className="text-xs text-slate-500">
                Default language
                <input 
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none transition focus:border-[#84cc16] focus:ring-2 focus:ring-[#84cc16]/20" 
                  disabled={ro} 
                  value={c.language} 
                  onChange={(e) => upd((x) => { x[cc].language = e.target.value; })} 
                />
              </label>
              <label className="text-xs text-slate-500">
                Currency
                <input 
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none transition focus:border-[#84cc16] focus:ring-2 focus:ring-[#84cc16]/20" 
                  disabled={ro} 
                  value={c.currency} 
                  onChange={(e) => upd((x) => { x[cc].currency = e.target.value; })} 
                />
              </label>
            </div>

            <div className="space-y-3 p-4">
              {Object.entries(c.states || {}).map(([sn, s]) => (
                <div key={sn} className="rounded-lg border border-slate-200 p-3">
                  <div className="flex items-center justify-between">
                    <p className="font-medium text-slate-800">{sn}</p>
                    <div className="flex items-center gap-3 text-sm">
                      <label className="flex items-center gap-1 text-slate-600">
                        <input 
                          type="checkbox" 
                          disabled={ro} 
                          checked={s.enabled !== false} 
                          onChange={(e) => upd((x) => { x[cc].states[sn].enabled = e.target.checked; })} 
                          className="accent-[#84cc16]"
                        />
                        Enabled
                      </label>
                      {!ro && (
                        <button onClick={() => upd((x) => { delete x[cc].states[sn]; })}>
                          <Trash2 size={15} className="text-red-500 hover:text-red-700" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="mt-2 flex flex-wrap gap-2">
                    {s.cities.map((ct, i) => (
                      <button 
                        key={i} 
                        disabled={ro} 
                        onClick={() => upd((x) => { x[cc].states[sn].cities[i].enabled = !ct.enabled; })} 
                        className={`rounded-full border px-3 py-1 text-xs transition ${
                          ct.enabled 
                            ? 'border-[#84cc16] bg-[#ecfccb] text-[#4d7c0f]' 
                            : 'border-slate-200 text-slate-400 line-through'
                        }`}
                      >
                        {ct.name}
                      </button>
                    ))}
                    {!ro && (
                      <button 
                        className="rounded-full border border-dashed border-slate-300 px-3 py-1 text-xs text-slate-500 transition hover:border-[#84cc16] hover:text-[#4d7c0f]" 
                        onClick={() => { 
                          const n = prompt('City name'); 
                          if (n) upd((x) => { x[cc].states[sn].cities.push({ name: n, enabled: true }); }); 
                        }}
                      >
                        + city
                      </button>
                    )}
                  </div>
                </div>
              ))}

              {!ro && (
                <button 
                  className="rounded-lg bg-slate-100 px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-200" 
                  onClick={() => { 
                    const n = prompt('State / province name'); 
                    if (n) upd((x) => { x[cc].states[n] = { enabled: true, cities: [] }; }); 
                  }}
                >
                  <Plus size={16} /> Add state
                </button>
              )}
            </div>
          </Card>
        ))}
      </div>
    </>
  );
}