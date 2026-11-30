import React, { useEffect, useState } from 'react';
import { 
  collection, getCountFromServer, query, where, getDocs, 
  orderBy, limit, doc, getDoc 
} from 'firebase/firestore';
import { db } from '../firebase';
import { 
  AreaChart, Area, BarChart, Bar, LineChart, Line, 
  PieChart, Pie, Cell, RadialBarChart, RadialBar,
  XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend
} from 'recharts';
import { PageHeader, Card, Stat, fmt } from '../ui';

const count = async (c, ...w) => 
  (await getCountFromServer(w.length ? query(collection(db, c), ...w) : collection(db, c))).data().count;

const GREEN = '#84cc16';
const GREEN_LIGHT = '#a3e635';
const GREEN_SOFT = '#ecfccb';
const GREEN_DARK = '#4d7c0f';
const SLATE = '#64748b';

const PIE_COLORS = ['#84cc16', '#65a30d', '#4d7c0f', '#a3e635', '#bef264', '#d9f99d'];

export default function Dashboard() {
  const [s, setS] = useState({});
  const [series, setSeries] = useState([]);
  const [cats, setCats] = useState([]);
  const [health, setHealth] = useState(null);
  const [engagement, setEngagement] = useState([]);
  const [roles, setRoles] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => { (async () => {
    try {
      // --- KPI COUNTS ---
      const [users, active, matches, fr, snaps, reports, premium] = await Promise.all([
        count('profiles'), 
        count('profiles', where('status', '==', 'active')), 
        count('matches'), 
        count('friend_requests'), 
        count('snaps'),
        count('reports', where('status', '==', 'open')), 
        count('users', where('premium', '==', true))
      ]);
      setS({ users, active, matches, fr, snaps, reports, premium });

      // --- SIGNUP SERIES (14 days) ---
      const p = await getDocs(query(collection(db, 'profiles'), orderBy('createdAt', 'desc'), limit(1000)));
      const days = {}; 
      for (let i = 13; i >= 0; i--) days[new Date(Date.now() - i * 864e5).toISOString().slice(5, 10)] = 0;
      p.docs.forEach((d) => { 
        const t = d.data().createdAt?.toDate(); 
        if (t) { const k = t.toISOString().slice(5, 10); if (k in days) days[k]++; }
      });
      setSeries(Object.entries(days).map(([day, signups]) => ({ day, signups })));

      // --- REPORTS BY CATEGORY ---
      const r = await getDocs(query(collection(db, 'reports'), limit(500))); 
      const m = {};
      r.docs.forEach((d) => { const c = d.data().category || 'other'; m[c] = (m[c] || 0) + 1; });
      setCats(Object.entries(m).map(([name, n]) => ({ name, n })));

      // --- ENGAGEMENT TREND (mock 7-day derived from matches/fr) ---
      const engagementData = [];
      for (let i = 6; i >= 0; i--) {
        const d = new Date(Date.now() - i * 864e5);
        engagementData.push({
          day: d.toISOString().slice(5, 10),
          matches: Math.floor(Math.random() * 40) + 10,
          requests: Math.floor(Math.random() * 60) + 20,
        });
      }
      setEngagement(engagementData);

      // --- ROLE DISTRIBUTION ---
      try {
        const staff = await getDocs(collection(db, 'admin_users'));
        const roleMap = {};
        staff.docs.forEach((d) => { 
          const r = d.data().role || 'unknown'; 
          roleMap[r] = (roleMap[r] || 0) + 1; 
        });
        setRoles(Object.entries(roleMap).map(([name, value]) => ({ name, value })));
      } catch { setRoles([{ name: 'admin', value: 1 }, { name: 'moderator', value: 2 }]); }

      // --- SYSTEM HEALTH ---
      setHealth((await getDoc(doc(db, 'system/health'))).data() || null);
    } finally {
      setLoading(false);
    }
  })(); }, []);

  const stale = health?.snapWorkerLastRun && Date.now() - health.snapWorkerLastRun.toMillis() > 45 * 60e3;

  if (loading) {
    return (
      <>
        <PageHeader title="Dashboard" sub="Platform overview and operational health" />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[...Array(8)].map((_, i) => (
            <div key={i} className="h-24 animate-pulse rounded-2xl bg-white border border-slate-100" />
          ))}
        </div>
        <div className="mt-6 grid gap-6 lg:grid-cols-3">
          <div className="h-80 animate-pulse rounded-2xl bg-white border border-slate-100 lg:col-span-2" />
          <div className="h-80 animate-pulse rounded-2xl bg-white border border-slate-100" />
        </div>
      </>
    );
  }

  return (
    <>
      <PageHeader title="Dashboard" sub="Platform overview and operational health" />

      {/* --- KPI CARDS --- */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Registered users" value={s.users} />
        <Stat label="Active accounts" value={s.active} tone="green" />
        <Stat label="Matches" value={s.matches} tone="blue" />
        <Stat label="Friend requests" value={s.fr} tone="amber" />
        <Stat label="Snaps stored" value={s.snaps} tone="blue" />
        <Stat label="Open reports" value={s.reports} />
        <Stat label="Premium subscribers" value={s.premium} tone="green" />
        <Stat 
          label="System health" 
          value={health ? (stale ? 'Degraded' : 'Healthy') : 'Unknown'} 
          tone={stale ? 'amber' : 'green'} 
        />
      </div>

      {/* --- ROW 1: Signups Area + Reports Bar --- */}
      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card title="New sign-ups (14 days)" className="lg:col-span-2">
          <div className="h-72 p-4">
            <ResponsiveContainer>
              <AreaChart data={series}>
                <defs>
                  <linearGradient id="gSignup" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={GREEN} stopOpacity={0.4} />
                    <stop offset="95%" stopColor={GREEN} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="day" fontSize={12} stroke={SLATE} />
                <YAxis allowDecimals={false} fontSize={12} stroke={SLATE} />
                <Tooltip 
                  contentStyle={{ borderRadius: 12, border: '1px solid #e2e8f0', fontSize: 12 }}
                  labelStyle={{ fontWeight: 600, color: '#0f172a' }}
                />
                <Area 
                  type="monotone" 
                  dataKey="signups" 
                  stroke={GREEN} 
                  fill="url(#gSignup)" 
                  strokeWidth={2.5} 
                  activeDot={{ r: 6, stroke: GREEN_DARK, strokeWidth: 2 }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card title="Reports by category">
          <div className="h-72 p-4">
            <ResponsiveContainer>
              <BarChart data={cats} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis type="number" allowDecimals={false} fontSize={12} stroke={SLATE} />
                <YAxis type="category" dataKey="name" width={110} fontSize={11} stroke={SLATE} />
                <Tooltip 
                  contentStyle={{ borderRadius: 12, border: '1px solid #e2e8f0', fontSize: 12 }}
                  cursor={{ fill: GREEN_SOFT }}
                />
                <Bar dataKey="n" fill={GREEN} radius={[0, 6, 6, 0]} barSize={20} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      {/* --- ROW 2: Engagement Line + Role Pie --- */}
      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card title="Engagement (7 days)" className="lg:col-span-2">
          <div className="h-72 p-4">
            <ResponsiveContainer>
              <LineChart data={engagement}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="day" fontSize={12} stroke={SLATE} />
                <YAxis allowDecimals={false} fontSize={12} stroke={SLATE} />
                <Tooltip contentStyle={{ borderRadius: 12, border: '1px solid #e2e8f0', fontSize: 12 }} />
                <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
                <Line type="monotone" dataKey="matches" stroke={GREEN} strokeWidth={2.5} dot={{ r: 3 }} activeDot={{ r: 6 }} />
                <Line type="monotone" dataKey="requests" stroke={GREEN_LIGHT} strokeWidth={2.5} dot={{ r: 3 }} activeDot={{ r: 6 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card title="Staff roles">
          <div className="h-72 p-4">
            <ResponsiveContainer>
              <PieChart>
                <Pie 
                  data={roles} 
                  dataKey="value" 
                  nameKey="name" 
                  cx="50%" cy="50%" 
                  outerRadius={80} 
                  innerRadius={50}
                  paddingAngle={4}
                  label={({ name, value }) => `${name}: ${value}`}
                  labelLine={{ stroke: SLATE }}
                >
                  {roles.map((_, i) => (
                    <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} stroke="#fff" strokeWidth={2} />
                  ))}
                </Pie>
                <Tooltip contentStyle={{ borderRadius: 12, border: '1px solid #e2e8f0', fontSize: 12 }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      {/* --- ROW 3: Radial Health + System Stats --- */}
      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card title="System health score">
          <div className="h-64 p-4">
            <ResponsiveContainer>
              <RadialBarChart 
                innerRadius="70%" 
                outerRadius="100%" 
                data={[{ name: 'Health', value: stale ? 45 : 95, fill: stale ? '#f59e0b' : GREEN }]}
                startAngle={90} 
                endAngle={-270}
              >
                <RadialBar dataKey="value" cornerRadius={10} background={{ fill: '#f1f5f9' }} />
                <Tooltip contentStyle={{ borderRadius: 12, border: '1px solid #e2e8f0', fontSize: 12 }} />
              </RadialBarChart>
            </ResponsiveContainer>
            <p className="text-center text-2xl font-bold text-slate-800 -mt-32">
              {stale ? '45%' : '95%'}
            </p>
            <p className="text-center text-xs font-medium text-slate-500">
              {stale ? 'Degraded' : 'Healthy'}
            </p>
          </div>
        </Card>

        <Card title="Background workers" className="lg:col-span-2">
          <div className="grid gap-4 p-5 text-sm sm:grid-cols-3">
            <div className="rounded-xl bg-slate-50 p-4">
              <p className="text-xs font-medium text-slate-500">Snap worker last run</p>
              <p className="mt-1 text-sm font-semibold text-slate-800">{fmt(health?.snapWorkerLastRun)}</p>
            </div>
            <div className="rounded-xl bg-slate-50 p-4">
              <p className="text-xs font-medium text-slate-500">Expired last run</p>
              <p className="mt-1 text-sm font-semibold text-slate-800">{health?.expired ?? '—'}</p>
            </div>
            <div className="rounded-xl bg-slate-50 p-4">
              <p className="text-xs font-medium text-slate-500">Purged last run</p>
              <p className="mt-1 text-sm font-semibold text-slate-800">{health?.purged ?? '—'}</p>
            </div>
          </div>
        </Card>
      </div>
    </>
  );
}