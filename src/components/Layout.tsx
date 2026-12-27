import { CalendarClock, KanbanSquare, LayoutDashboard, LogOut, MapPin, Menu, PhoneCall, UserRoundCog, Users, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router';
import { APP_NAME } from '../../shared/config';
import { dayEnd, dayOf } from '../../shared/time';
import { useAppDispatch, useAppSelector, useMe, useRefresh } from '../app/hooks';
import { signOut } from '../features/auth/authSlice';
import { fetchLeads, leadSelectors } from '../features/leads/leadsSlice';
import { fetchTeam } from '../features/team/teamSlice';

const NAV = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/leads', label: 'Leads', icon: Users },
  { to: '/pipeline', label: 'Pipeline', icon: KanbanSquare },
  { to: '/calls', label: 'Calls', icon: PhoneCall },
  { to: '/follow-ups', label: 'Follow-ups', icon: CalendarClock },
  { to: '/map', label: 'Live map', icon: MapPin, managers: true },
  { to: '/team', label: 'Team', icon: UserRoundCog, managers: true },
];

export function Layout() {
  const me = useMe();
  const dispatch = useAppDispatch();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const isDemo = useAppSelector((s) => s.auth.isDemo);
  const leads = useAppSelector(leadSelectors.selectAll);
  const cutoff = dayEnd(dayOf(Date.now()));
  const due = leads.filter((l) => l.nextFollowUpAt && l.nextFollowUpAt <= cutoff).length;
  useRefresh(() => { dispatch(fetchLeads()); dispatch(fetchTeam()); }, []);
  useEffect(() => { setOpen(false); window.scrollTo(0, 0); }, [pathname]);

  return (
    <div className="min-h-dvh lg:pl-60">
      <div className="sticky top-0 z-20 flex items-center gap-3 bg-night px-4 py-2 text-white lg:hidden">
        <button aria-label={open ? 'Close menu' : 'Open menu'} aria-expanded={open} className="-ml-2 grid size-11 place-items-center" onClick={() => setOpen(!open)}>
          {open ? <X /> : <Menu />}
        </button>
        <span className="font-bold">{APP_NAME}</span>
      </div>
      <aside className={`${open ? 'flex' : 'hidden'} fixed inset-0 top-15 z-20 flex-col bg-night text-white lg:top-0 lg:right-auto lg:flex lg:w-60`}>
        <div className="hidden items-center gap-2.5 px-5 pt-6 pb-7 lg:flex">
          <img src="/icon.svg" alt="" className="size-8 rounded-lg ring-1 ring-white/20" /><span className="text-lg font-bold">{APP_NAME}</span>
        </div>
        <nav className="flex-1 space-y-1 overflow-y-auto px-3 pt-3 lg:pt-0" aria-label="Main">
          {NAV.filter((n) => !n.managers || me.role !== 'EXECUTIVE').map(({ to, label, icon: Icon }) => (
            <NavLink key={to} to={to} end={to === '/'}
              className={({ isActive }) => `flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-semibold ${isActive ? 'bg-white/14 text-white' : 'text-white/75 hover:bg-white/8 hover:text-white'}`}>
              <Icon className="size-4.5" />{label}
              {to === '/follow-ups' && due > 0 && <span className="ml-auto rounded-md bg-sun px-1.5 py-0.5 text-xs font-bold text-night" aria-label={`${due} due`}>{due}</span>}
            </NavLink>
          ))}
        </nav>
        <div className="flex items-center gap-2 border-t border-white/12 p-4">
          <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{me.name}</p><p className="text-xs text-white/65">{{ ADMIN: 'Admin', MANAGER: 'Manager', EXECUTIVE: 'Sales executive' }[me.role]}</p></div>
          <button aria-label="Sign out" title="Sign out" className="grid size-10 place-items-center rounded-lg text-white/75 hover:bg-white/10 hover:text-white" onClick={() => dispatch(signOut())}><LogOut className="size-4.5" /></button>
        </div>
      </aside>
      {isDemo && <p className="bg-sun px-4 py-1.5 text-center text-sm font-medium text-night">Demo with made-up data. Changes disappear when you reload.</p>}
      <main className="mx-auto max-w-7xl space-y-5 p-4 pb-12 sm:p-6 lg:p-8"><Outlet /></main>
    </div>
  );
}
