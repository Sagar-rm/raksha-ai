import { useTranslation } from '../../hooks/useTranslation';
import { Link, Navigate } from 'react-router-dom';
import useAppStore from '../../store/useAppStore';
import LoadingScreen from '../LoadingScreen/LoadingScreen';

function AccessDenied({ required }) {
  const tr = useTranslation();
  return (
    <div className="page-container bg-rs-bg flex items-center justify-center p-4">
      <div className="text-center max-w-md">
        <div className="w-14 h-14 rounded-2xl bg-rs-surface-2 border border-rs-border flex items-center justify-center mx-auto mb-4">
          <svg className="w-7 h-7 text-rs-text-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
        </div>
        <h1 className="font-rajdhani font-bold text-2xl text-rs-text mb-2">{tr('ui.accessDenied')}</h1>
        <p className="text-sm text-rs-text-3 mb-6">
          {tr('ui.youDoNotHavePermissionToAccess')}{' '}
          {required ? `${tr('ui.thisAreaIsRestrictedTo')} ${required.map(tr).join(', ')}.` : tr('ui.pleaseSignInToContinue')}
        </p>
        <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
          <Link to="/" className="btn btn-primary no-underline">{tr('ui.goHome')}</Link>
          {required && !required.includes('citizen') ? (
            <Link to="/dashboard" className="btn btn-secondary no-underline">{tr('core.dashboard')}</Link>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export default function ProtectedRoute({ children, allowedRoles }) {
  const isAuthenticated = useAppStore((s) => s.isAuthenticated);
  const isAuthLoading = useAppStore((s) => s.isAuthLoading);
  const user = useAppStore((s) => s.user);

  // Development-only preview: render protected dashboards without logging in.
  // Disabled in production (import.meta.env.DEV is false), so real authentication
  // and role restrictions are always enforced there.
  const isPreview = import.meta.env.DEV && import.meta.env.VITE_DASHBOARD_PREVIEW === 'true';

  // Do not redirect while authentication is still being restored.
  if (isAuthLoading) {
    return <LoadingScreen />;
  }

  if (isPreview) {
    return children;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  const role = user?.role;
  const roles = Array.isArray(allowedRoles) ? allowedRoles : [];

  // No role restriction: any authenticated user may enter.
  if (roles.length === 0) {
    return children;
  }

  if (!roles.includes(role)) {
    return <AccessDenied required={roles} />;
  }

  return children;
}
