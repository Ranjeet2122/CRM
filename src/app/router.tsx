import { lazy, Suspense, type ReactNode } from 'react';
import { createHashRouter, Navigate } from 'react-router';
import { Layout } from '../components/Layout';
import { Skeleton } from '../components/ui';
import { CallsPage } from '../features/calls/CallsPage';
import { DashboardPage } from '../features/dashboard/DashboardPage';
import { FollowUpsPage } from '../features/followups/FollowUpsPage';
import { LeadPage } from '../features/leads/LeadPage';
import { LeadsPage } from '../features/leads/LeadsPage';
import { PipelinePage } from '../features/leads/PipelinePage';
import { TeamPage } from '../features/team/TeamPage';
import { useMe } from './hooks';

const MapPage = lazy(() => import('../features/team/MapPage'));

/** Hides manager screens from executives. The API enforces the same rule on the data. */
function ManagersOnly({ children }: { children: ReactNode }) {
  return useMe().role === 'EXECUTIVE' ? <Navigate to="/" replace /> : children;
}

// Hash URLs work on any static host with no redirect rules to configure.
export const router = createHashRouter([{
  path: '/',
  element: <Layout />,
  children: [
    { index: true, element: <DashboardPage /> },
    { path: 'leads', element: <LeadsPage /> },
    { path: 'leads/:id', element: <LeadPage /> },
    { path: 'pipeline', element: <PipelinePage /> },
    { path: 'calls', element: <CallsPage /> },
    { path: 'follow-ups', element: <FollowUpsPage /> },
    { path: 'map', element: <ManagersOnly><Suspense fallback={<Skeleton className="h-[70dvh] w-full rounded-2xl" />}><MapPage /></Suspense></ManagersOnly> },
    { path: 'team', element: <ManagersOnly><TeamPage /></ManagersOnly> },
    { path: '*', element: <Navigate to="/" replace /> },
  ],
}]);
