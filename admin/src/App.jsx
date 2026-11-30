import React, { useEffect, useState } from 'react';
import { Routes, Route, NavLink, Navigate } from 'react-router-dom';
import { onAuthStateChanged, signInWithEmailAndPassword, signOut } from 'firebase/auth';
import { auth } from './firebase';
import { 
  LayoutDashboard, Users, ShieldAlert, BadgeCheck, Globe2, CreditCard, 
  Megaphone, FileText, KeyRound, LogOut, ChevronLeft, ChevronRight,
  ShieldCheck, Sparkles, Lock
} from 'lucide-react';

// Page imports
import Dashboard from './pages/Dashboard'; 
import UsersPage from './pages/Users'; 
import Moderation from './pages/Moderation'; 
import Verification from './pages/Verification';
import Regions from './pages/Regions'; 
import Subscriptions from './pages/Subscriptions'; 
import Advertising from './pages/Advertising'; 
import Cms from './pages/Cms'; 
import Access from './pages/Access';

const nav = [
  ['/', 'Dashboard', LayoutDashboard], 
  ['/users', 'Users', Users], 
  ['/moderation', 'Moderation', ShieldAlert], 
  ['/verification', 'Verification', BadgeCheck], 
  ['/regions', 'Regions', Globe2], 
  ['/subscriptions', 'Subscriptions', CreditCard], 
  ['/advertising', 'Advertising', Megaphone], 
  ['/cms', 'CMS & Notices', FileText], 
  ['/access', 'Roles & Audit', KeyRound]
];

// --- TWO-PANEL LOGIN (uses favicon logo) ---
function Login({ denied }) {
  const [email, setEmail] = useState(''), [pw, setPw] = useState(''), [err, setErr] = useState('');
  const go = async (e) => { 
    e.preventDefault(); 
    setErr(''); 
    try { await signInWithEmailAndPassword(auth, email, pw); } 
    catch { setErr('Invalid credentials'); } 
  };
  
  return (
    <div className="flex min-h-screen">
      {/* ─── LEFT BRAND PANEL ─── */}
      <div className="relative hidden w-1/2 flex-col justify-between overflow-hidden bg-gradient-to-br from-[#84cc16] via-[#65a30d] to-[#4d7c0f] p-12 text-white lg:flex">
        <div className="pointer-events-none absolute -right-24 -top-24 h-96 w-96 rounded-full bg-white/10 blur-3xl"></div>
        <div className="pointer-events-none absolute -bottom-32 -left-16 h-96 w-96 rounded-full bg-white/10 blur-3xl"></div>

        {/* Logo — favicon */}
        <div className="relative z-10 flex items-center gap-3">
          <img src="/favicon.svg" alt="Spark" className="h-11 w-11" />
          <div>
            <p className="text-xl font-bold">Spark Admin</p>
            <p className="text-xs font-medium text-white/80">Trust & Safety Console</p>
          </div>
        </div>

        <div className="relative z-10 max-w-md">
          <h1 className="text-4xl font-bold leading-tight">
            Keep your platform safe, fair, and fast.
          </h1>
          <p className="mt-4 text-base text-white/80">
            Moderate reports, verify users, manage regions, and audit every action — all from one console.
          </p>
          <ul className="mt-8 space-y-3 text-sm">
            <li className="flex items-center gap-3"><ShieldCheck size={18} className="shrink-0" /> End-to-end audit log of every sensitive action</li>
            <li className="flex items-center gap-3"><Sparkles size={18} className="shrink-0" /> Real-time dashboards and moderation queue</li>
            <li className="flex items-center gap-3"><Lock size={18} className="shrink-0" /> Role-based access (admin / moderator)</li>
          </ul>
        </div>

        <p className="relative z-10 text-xs text-white/60">
          © {new Date().getFullYear()} Spark. All rights reserved.
        </p>
      </div>

      {/* ─── RIGHT FORM PANEL ─── */}
      <div className="flex w-full items-center justify-center bg-[#f8fafc] p-6 lg:w-1/2">
        <form onSubmit={go} className="w-full max-w-sm">
          {/* Mobile logo — favicon */}
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <img src="/favicon.svg" alt="Spark" className="h-10 w-10" />
            <div>
              <p className="text-lg font-bold text-slate-800">Spark Admin</p>
              <p className="text-xs text-slate-500">Trust & Safety Console</p>
            </div>
          </div>

          <h2 className="text-2xl font-bold text-slate-800">Welcome back</h2>
          <p className="mt-1 text-sm text-slate-500">Sign in to the admin console to continue.</p>

          {(denied || err) && (
            <p className="mt-5 rounded-lg bg-red-50 p-3 text-sm font-medium text-red-600">
              {denied ? 'This account has no admin access.' : err}
            </p>
          )}

          <div className="mt-6 space-y-4">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">Email</label>
              <input 
                className="w-full rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm outline-none transition focus:border-[#84cc16] focus:ring-2 focus:ring-[#84cc16]/20" 
                placeholder="admin@spark.com" type="email" autoComplete="email"
                value={email} onChange={(e) => setEmail(e.target.value)} required 
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">Password</label>
              <input 
                className="w-full rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm outline-none transition focus:border-[#84cc16] focus:ring-2 focus:ring-[#84cc16]/20" 
                placeholder="••••••••" type="password" autoComplete="current-password"
                value={pw} onChange={(e) => setPw(e.target.value)} required 
              />
            </div>
          </div>

          <button className="mt-6 w-full rounded-lg bg-[#84cc16] px-4 py-2.5 text-sm font-bold text-white transition hover:bg-[#65a30d]">
            Sign in
          </button>

          {denied && (
            <button 
              type="button" 
              className="mt-3 w-full text-center text-sm font-medium text-slate-500 hover:text-slate-800" 
              onClick={() => signOut(auth)}
            >
              Use another account
            </button>
          )}

          <p className="mt-8 text-center text-xs text-slate-400">
            Access is restricted to authorized staff only.
          </p>
        </form>
      </div>
    </div>
  );
}

// --- MAIN APP ---
export default function App() {
  const [user, setUser] = useState(undefined), [role, setRole] = useState(null);
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => onAuthStateChanged(auth, async (u) => { 
    setUser(u); 
    setRole(u ? (await u.getIdTokenResult(true)).claims.role || null : null); 
  }), []);

  if (user === undefined) return <div className="flex h-screen items-center justify-center text-slate-500">Loading…</div>;
  if (!user) return <Login />;
  if (!['admin', 'moderator'].includes(role)) return <Login denied />;

  return (
    <div className="flex min-h-screen bg-[#f8fafc]">
      {/* ─── SIDEBAR ─── */}
      <aside className={`fixed inset-y-0 left-0 z-50 hidden flex-col border-r border-slate-200 bg-white transition-all duration-300 md:flex ${collapsed ? 'w-20' : 'w-64'}`}>
        {/* Logo + collapse toggle — favicon */}
        <div className={`flex h-16 items-center border-b border-slate-100 ${collapsed ? 'justify-center px-2' : 'justify-between px-6'}`}>
          {!collapsed ? (
            <div className="flex items-center gap-3">
              <img src="/favicon.svg" alt="Spark" className="h-8 w-8" />
              <span className="text-lg font-bold text-slate-800">
                Spark<span className="text-slate-400">Admin</span>
              </span>
            </div>
          ) : (
            <img src="/favicon.svg" alt="Spark" className="h-8 w-8" />
          )}
          <button
            onClick={() => setCollapsed(!collapsed)}
            className={`rounded-lg p-1.5 text-slate-400 hover:bg-slate-50 hover:text-slate-600 ${collapsed ? 'absolute -right-3 top-4 z-50 rounded-full border border-slate-200 bg-white shadow-sm' : ''}`}
          >
            {collapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
          </button>
        </div>

        {/* Navigation */}
        <nav className={`flex-1 space-y-1 overflow-y-auto ${collapsed ? 'p-2' : 'p-3'}`}>
          {!collapsed && (
            <p className="px-3 pb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">Main Menu</p>
          )}
          {nav.map(([to, label, Icon]) => (
            <NavLink 
              key={to} to={to} end={to === '/'} 
              title={collapsed ? label : undefined}
              className={({ isActive }) => `group flex items-center rounded-lg text-sm font-medium transition-all ${
                collapsed ? 'justify-center px-2 py-2' : 'gap-3 px-3 py-1.5'
              } ${
                isActive ? 'bg-[#ecfccb] text-[#4d7c0f]' : 'text-slate-500 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              {({ isActive }) => (
                <>
                  <Icon size={17} className={`shrink-0 ${isActive ? 'text-[#65a30d]' : 'text-slate-400 group-hover:text-slate-600'}`} />
                  {!collapsed && <span className="truncate">{label}</span>}
                </>
              )}
            </NavLink>
          ))}
        </nav>

        {/* ─── USER PROFILE FOOTER (with photo) ─── */}
        <div className={`border-t border-slate-100 ${collapsed ? 'p-2' : 'p-3'}`}>
          {collapsed ? (
            <div className="flex flex-col items-center gap-2">
              <img
                src="/avatar.jpg"
                alt="Profile"
                title={user.email}
                className="h-8 w-8 rounded-full object-cover ring-2 ring-[#ecfccb]"
                onError={(e) => {
                  e.currentTarget.style.display = 'none';
                  e.currentTarget.nextSibling.style.display = 'flex';
                }}
              />
              <div
                className="hidden h-8 w-8 items-center justify-center rounded-full bg-[#84cc16] text-xs font-bold text-white"
                title={user.email}
              >
                {user.email[0].toUpperCase()}
              </div>
              <button onClick={() => signOut(auth)} className="rounded-lg p-1.5 text-slate-400 hover:bg-white hover:text-red-500 hover:shadow-sm" title="Sign out">
                <LogOut size={16} />
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-3 rounded-xl bg-slate-50 p-2">
              <img
                src="/avatar.jpg"
                alt="Profile"
                className="h-8 w-8 rounded-full object-cover ring-2 ring-[#ecfccb]"
                onError={(e) => {
                  e.currentTarget.style.display = 'none';
                  e.currentTarget.nextSibling.style.display = 'flex';
                }}
              />
              <div className="hidden h-8 w-8 items-center justify-center rounded-full bg-[#84cc16] text-xs font-bold text-white">
                {user.email[0].toUpperCase()}
              </div>
              <div className="flex-1 overflow-hidden">
                <p className="truncate text-sm font-semibold text-slate-700">{user.email}</p>
                <p className="truncate text-xs capitalize text-slate-500">{role}</p>
              </div>
              <button onClick={() => signOut(auth)} className="rounded-lg p-1.5 text-slate-400 hover:bg-white hover:text-red-500 hover:shadow-sm">
                <LogOut size={16} />
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* ─── MAIN CONTENT ─── */}
      <div className={`flex flex-1 flex-col transition-all duration-300 ${collapsed ? 'md:pl-20' : 'md:pl-64'}`}>
        <header className="sticky top-0 z-40 flex h-16 items-center justify-between border-b border-slate-200 bg-white px-6 lg:px-8">
          <h1 className="text-lg font-semibold text-slate-800">Dashboard</h1>
        </header>

        <main className="flex-1 p-6 lg:p-8">
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/users" element={<UsersPage role={role} />} />
            <Route path="/moderation" element={<Moderation />} />
            <Route path="/verification" element={<Verification />} />
            <Route path="/regions" element={<Regions role={role} />} />
            <Route path="/subscriptions" element={<Subscriptions role={role} />} />
            <Route path="/advertising" element={<Advertising role={role} />} />
            <Route path="/cms" element={<Cms role={role} />} />
            <Route path="/access" element={<Access role={role} />} />
            <Route path="*" element={<Navigate to="/" />} />
          </Routes>
        </main>
      </div>
    </div>
  );
}