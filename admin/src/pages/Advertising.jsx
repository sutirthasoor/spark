import React, { useEffect, useState } from 'react';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { PageHeader, Card, Badge } from '../ui';
import { audit } from './Regions';

const def = { 
  enabled: true, 
  frequencyCap: 8, 
  disabledCountries: [], 
  placements: [
    { id: 'discovery_feed', name: 'Discovery feed banner', screen: 'Discover', enabled: true, frequencyCap: 8 }, 
    { id: 'matches_list', name: 'Matches list banner', screen: 'Matches', enabled: false, frequencyCap: 10 }
  ] 
};

export default function Advertising({ role }) {
  const [c, setC] = useState(null), [saved, setSaved] = useState(false), ro = role !== 'admin';
  
  useEffect(() => { 
    getDoc(doc(db, 'config/ads')).then((d) => setC(d.data() || def)); 
  }, []);
  
  if (!c) return null;
  
  const set = (p) => { setC({ ...c, ...p }); setSaved(false); };
  const setPl = (i, p) => set({ placements: c.placements.map((x, j) => (j === i ? { ...x, ...p } : x)) });
  const save = async () => { 
    await setDoc(doc(db, 'config/ads'), c); 
    await audit('ads_config_updated', 'config/ads'); 
    setSaved(true); 
  };

  return (
    <>
      <PageHeader 
        title="Advertising" 
        sub="Placements, frequency caps and regional enablement. Ads never appear in private chat or the Snap viewer."
      >
        {!ro && (
          <button className="btn-primary" onClick={save}>
            Save
          </button>
        )}
      </PageHeader>

      {saved && (
        <p className="mb-4 rounded-lg bg-[#ecfccb] p-3 text-sm font-medium text-[#4d7c0f]">
          Saved.
        </p>
      )}

      <Card title="Global">
        <div className="grid gap-4 p-5 sm:grid-cols-3">
          <label className="flex items-center gap-2 text-sm">
            <input 
              type="checkbox" 
              disabled={ro} 
              checked={c.enabled} 
              onChange={(e) => set({ enabled: e.target.checked })} 
              className="accent-[#84cc16]"
            />
            Ads enabled globally
          </label>
          
          <label className="text-sm">
            Default frequency (every N cards)
            <input 
              type="number" 
              className="input mt-1" 
              disabled={ro} 
              value={c.frequencyCap} 
              onChange={(e) => set({ frequencyCap: Number(e.target.value) })} 
            />
          </label>
          
          <label className="text-sm">
            Disabled countries (ISO, comma-separated)
            <input 
              className="input mt-1" 
              disabled={ro} 
              value={(c.disabledCountries || []).join(',')} 
              onChange={(e) => set({ 
                disabledCountries: e.target.value.split(',').map((x) => x.trim().toUpperCase()).filter(Boolean) 
              })} 
            />
          </label>
        </div>
      </Card>

      <Card title="Placements" className="mt-6">
        <div className="divide-y divide-slate-100">
          {c.placements.map((p, i) => (
            <div key={p.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div>
                <p className="font-medium text-slate-800">{p.name}</p>
                <p className="text-xs text-slate-500">Screen: {p.screen} · id {p.id}</p>
              </div>
              
              <div className="flex items-center gap-4 text-sm">
                <label className="flex items-center gap-1 text-slate-600">
                  Cap 
                  <input 
                    type="number" 
                    className="input ml-1 w-20" 
                    disabled={ro} 
                    value={p.frequencyCap} 
                    onChange={(e) => setPl(i, { frequencyCap: Number(e.target.value) })} 
                  />
                </label>
                
                <label className="flex items-center gap-1 text-slate-600">
                  <input 
                    type="checkbox" 
                    disabled={ro} 
                    checked={p.enabled} 
                    onChange={(e) => setPl(i, { enabled: e.target.checked })} 
                    className="accent-[#84cc16]"
                  />
                  Enabled
                </label>
                
                <Badge tone={p.enabled ? 'green' : 'gray'}>
                  {p.enabled ? 'On' : 'Off'}
                </Badge>
              </div>
            </div>
          ))}
        </div>
      </Card>
    </>
  );
}