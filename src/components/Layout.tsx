import { ROLE_LABEL } from '../../shared/types';
import { CalendarClock, KanbanSquare, LayoutDashboard, LogOut, MapPin, Menu, PhoneCall, Search, UserRoundCog, Users, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router';
import { dayEnd, dayOf } from '../../shared/time';
import { useAppDispatch, useAppSelector, useMe, useRefresh } from '../app/hooks';
import { signOut } from '../features/auth/authSlice';
import { fetchLeads, leadSelectors } from '../features/leads/leadsSlice';
import { fetchTeam } from '../features/team/teamSlice';
import { QuickFind } from './QuickFind';
import { Logo } from './StagePhoto';
import { Avatar } from './ui';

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
  const [finding, setFinding] = useState(false);
  const isDemo = useAppSelector((s) => s.auth.isDemo);
  const leads = useAppSelector(leadSelectors.selectAll);
  const cutoff = dayEnd(dayOf(Date.now()));
  const due = leads.filter((l) => l.nextFollowUpAt && l.nextFollowUpAt <= cutoff).length;
  useRefresh(() => { dispatch(fetchLeads()); dispatch(fetchTeam()); }, []);
  useEffect(() => { setOpen(false); window.scrollTo(0, 0); }, [pathname]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setFinding(true); } };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);
  const badge = <span className="rounded-md bg-brand px-1.5 text-xs font-bold text-white" aria-label={`${due} due`}>{due}</span>;

  return (
    <div className="min-h-dvh lg:pl-64">
      <div className="sticky top-0 z-20 flex h-15 items-center gap-2 border-b border-line bg-white px-3 lg:hidden">
        <button aria-label={open ? 'Close menu' : 'Open menu'} aria-expanded={open} className="grid size-11 place-items-center" onClick={() => setOpen(!open)}>
          {open ? <X /> : <Menu />}
        </button>
        <Logo className="w-32" />
        <button aria-label="Find a lead" className="ml-auto grid size-11 place-items-center" onClick={() => setFinding(true)}><Search className="size-5" /></button>
      </div>
      <aside className={`${open ? 'flex' : 'hidden'} fixed inset-0 top-15 z-20 flex-col border-line bg-white lg:top-0 lg:right-auto lg:flex lg:w-64 lg:border-r`}>
        <div className="hidden px-6 pt-7 pb-6 lg:block"><Logo className="w-44" /></div>
        <button className="mx-3 mb-4 hidden min-h-11 items-center gap-2.5 rounded-lg border border-line px-3 text-sm text-muted hover:bg-paper hover:text-ink lg:flex" onClick={() => setFinding(true)}>
          <Search className="size-4.5" />Find a lead<kbd className="ml-auto rounded-md bg-paper px-1.5 py-0.5 font-sans text-xs">Ctrl K</kbd>
        </button>
        <nav className="flex-1 space-y-1 overflow-y-auto px-3 pt-3 lg:pt-0" aria-label="Main">
          {NAV.filter((n) => !n.managers || me.role !== 'EXECUTIVE').map(({ to, label, icon: Icon }) => (
            <NavLink key={to} to={to} end={to === '/'} viewTransition
              className={({ isActive }) => `flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-semibold transition-colors ${isActive ? 'bg-sun text-night' : 'text-muted hover:bg-paper hover:text-ink'}`}>
              <Icon className="size-5" /><b className="flex-1 font-semibold">{label}</b>{to === '/follow-ups' && due > 0 && badge}
            </NavLink>
          ))}
        </nav>
        <div className="flex items-center gap-2.5 border-t border-line p-4 max-lg:mb-20">
          <Avatar name={me.name} />
          <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{me.name}</p><p className="text-xs text-muted">{ROLE_LABEL[me.role]}</p></div>
          <button aria-label="Sign out" title="Sign out" className="grid size-10 place-items-center rounded-lg text-muted hover:bg-paper hover:text-ink" onClick={() => { location.hash = '#/'; dispatch(signOut()); }}><LogOut className="size-4.5" /></button>
        </div>
      </aside>
      {isDemo && <p className="border-b border-line bg-white px-4 py-1.5 text-center text-sm text-muted">Demo with made-up data. Changes disappear when you reload.</p>}
      <main className="mx-auto max-w-7xl space-y-6 p-4 pb-28 sm:p-6 sm:pb-28 lg:pb-12"><Outlet /></main>
      <nav aria-label="Shortcuts" className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 border-t border-line bg-white pb-[env(safe-area-inset-bottom)] lg:hidden">
        {NAV.slice(0, 5).map(({ to, label, icon: Icon }) => (
          <NavLink key={to} to={to} end={to === '/'} viewTransition aria-label={`${label} tab`}
            className={({ isActive }) => `relative flex h-15 flex-col items-center justify-center gap-0.5 text-xs font-semibold ${isActive ? 'text-brand' : 'text-muted'}`}>
            <Icon className="size-5" />{label}{to === '/follow-ups' && due > 0 && <i className="absolute top-2.5 right-[calc(50%-1rem)] size-2.5 rounded-full bg-brand ring-2 ring-white" />}
          </NavLink>
        ))}
      </nav>
      {finding && <QuickFind onClose={() => setFinding(false)} />}
    </div>
  );
}
