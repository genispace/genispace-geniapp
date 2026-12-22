import { HorizonRibbon } from '../../ui/horizon-ribbon';
import { useMatch } from 'react-router-dom';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { LOGOUT_COMPLETED_MESSAGE, LOGOUT_NOTIFICATION_PATH } from '@genispace/shared-utils';

// A receiver must never mount account providers. Otherwise a concurrent
// profile refresh can restore stale user data or trigger another SSO redirect.
export function LogoutBoundary({ children }: { children: ReactNode }) {
  const receiver = useMatch(LOGOUT_NOTIFICATION_PATH);
  return receiver ? <LogoutNotificationPage /> : <>{children}</>;
}

const AUTH_STORAGE_KEYS = ['token', 'refreshToken', 'user'];

/**
 * Front-channel logout receiver. Every app mounts this at
 * `/logout-notification`; sign-out in any app loads it in a hidden iframe
 * (see `broadcastLogoutNotifications` in shared-utils) so this origin's auth
 * storage is cleared too. Open tabs on this origin pick the change up via the
 * native cross-context `storage` event (`useAuthTokenSync` / `RequireAuth`).
 */
export function LogoutNotificationPage() {
  const { t } = useTranslation('common');

  const notified = useRef(false);
  const [status, setStatus] = useState<'processing' | 'completed' | 'failed'>('processing');

  useEffect(() => {
    if (notified.current) return;
    notified.current = true;
    let failed = false;
    for (const key of AUTH_STORAGE_KEYS) {
      try {
        localStorage.removeItem(key);
      } catch {
        failed = true;
        continue;
      }
      try {
        window.dispatchEvent(new CustomEvent('localStorageChange', { detail: { key } }));
      } catch {
        /* ignore */
      }
    }

    if (failed) {
      setStatus('failed');
      return;
    }
    setStatus('completed');
    if (window.parent && window.parent !== window) {
      window.parent.postMessage(LOGOUT_COMPLETED_MESSAGE, '*');
    }
  }, []);

  return (
    <div className="gs-transition">
      <HorizonRibbon placement="page" />
      <div role="status" className="gs-receipt text-center text-sm">
        {status === 'failed'
          ? t('logout_notification.failed', 'Unable to clear sign-in data. Allow storage access and retry.')
          : status === 'completed'
          ? t('logout_notification.completed', 'Signed out of this app')
          : t('logout_notification.processing', 'Processing logout notification...')}
      </div>
    </div>
  );
}
