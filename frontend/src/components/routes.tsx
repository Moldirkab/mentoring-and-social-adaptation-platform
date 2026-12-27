import { useState, type ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import type { Session } from '../api/client';
import { useAuth } from '../api/mentorApi';
import type { Role } from '../api/types';
import { ApplyPage } from '../pages/ApplyPage';
import { NotFoundPage } from '../pages/NotFoundPage';

// These checks only choose what to show. The service checks the role itself on every request.

const isMentor = (role: Role | null) => role === 'MENTOR_CANDIDATE' || role === 'MENTOR';

/** The first page of a signed-in user. */
export function homePath({ role, mustChangePassword }: Session): string {
  if (mustChangePassword) return '/set-password';
  if (role === 'SYSTEM_ADMIN') return '/admin/organisations';
  if (role === 'ORPHANAGE_STAFF') return '/children';
  return isMentor(role) ? '/apply' : '/home';
}

export function HomeRedirect() {
  const { session } = useAuth();
  return <Navigate to={session ? homePath(session) : '/login'} replace />;
}

/** A page for signed-in users, or only for some roles. */
export function Protected({ roles, children }: { roles?: Role[]; children: ReactNode }) {
  const { session } = useAuth();
  if (!session) return <Navigate to="/login" replace />;
  if (session.mustChangePassword) return <Navigate to="/set-password" replace />;
  if (roles && !(session.role && roles.includes(session.role))) return <NotFoundPage forbidden />;
  return children;
}

/**
 * Mentor registration is public, but not meant for users signed in with another role.
 * Checked only on opening: the page has its own sign-in and handles the rest itself.
 */
export function ApplyRoute() {
  const { session } = useAuth();
  const [other] = useState(() => (session && !isMentor(session.role) ? session : null));
  return other ? <Navigate to={homePath(other)} replace /> : <ApplyPage />;
}
