import { HorizonRibbon } from '../../ui/horizon-ribbon';
import {
  useEffect,
  useState,
  useLayoutEffect,
  useRef,
  useCallback,
  type Dispatch,
  type SetStateAction,
} from 'react';
import { AlertCircle } from 'lucide-react';
import { Z_INDEX_CLASSES } from '../../../styles/z-index-layers';
import { useNavigate } from 'react-router-dom';
import { isLogoutBroadcastInProgress, type SSOClient } from '@genispace/shared-utils';

type AuthState = 'initializing' | 'processing-sso' | 'processing-token' | 'validating-token' | 'checking-auth' | 'authenticated' | 'unauthenticated' | 'error';

interface ValidateTokenUserPayload {
  id: string;
  email: string;
  [key: string]: unknown;
}

interface ValidateTokenResponse {
  valid: boolean;
  user?: ValidateTokenUserPayload;
  message: string;
}

export type RequireAuthUser = {
  isLoggedIn: boolean;
  token?: string;
  refreshToken?: string;
  email?: string;
  name?: string;
  id?: string;
  avatarUrl?: string | null;
};

export type RequireAuthApiClient = {
  get: <T = unknown>(
    url: string,
    params?: Record<string, unknown>,
  ) => Promise<{ data?: T }>;
};

export interface RequireAuthProps {

  ssoClient: SSOClient;

  apiClient: RequireAuthApiClient;

  userContext: {
    user: RequireAuthUser | null;
    setUser: Dispatch<SetStateAction<RequireAuthUser | null>>;
  };

  defaultReturnPath?: string;

  safeReturnPath?: string;

  children: JSX.Element;

  t?: (key: string, defaultValue?: string) => string;

  supportUrlToken?: boolean;
}

export function RequireAuth({
  ssoClient,
  apiClient,
  userContext,
  defaultReturnPath = '/',
  safeReturnPath,
  children,
  t = (key: string, defaultValue?: string) => defaultValue || key,
  supportUrlToken = false,
}: RequireAuthProps) {
  const navigate = useNavigate();
  const { user, setUser } = userContext;
  const [authState, setAuthState] = useState<AuthState>('initializing');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const hasProcessedTokenRef = useRef(false);
  const hasValidatedTokenRef = useRef(false);

  const finalSafeReturnPath = safeReturnPath || defaultReturnPath;

  const handleSSOCallback = useCallback(async (_code: string, state: string) => {
    try {
      const { token, refreshToken, user: userInfo } = await ssoClient.handleCallback();

      const stateData = ssoClient.parseState(state);

      const returnPath = stateData?.returnPath || defaultReturnPath;

      let cleanPath: string;
      if (returnPath === '/sso/callback' || returnPath.startsWith('/sso/callback')) {
        cleanPath = finalSafeReturnPath;
      } else {
        const [path, queryString] = returnPath.split('?');
        if (queryString) {
          const params = new URLSearchParams(queryString);
          const prompt = params.get('prompt');
          if (prompt) {
            cleanPath = `${path}?prompt=${encodeURIComponent(prompt)}`;
          } else {
            cleanPath = path;
          }
        } else {
          cleanPath = path;
        }
      }

      window.history.replaceState({}, '', cleanPath);

      localStorage.setItem('token', token);
      if (refreshToken) {
        localStorage.setItem('refreshToken', refreshToken);
      } else {
        console.warn(' RequireAuth: 未获取到 refreshToken');
      }

      const fullUserInfo: RequireAuthUser = {
        isLoggedIn: true,
        token,
        ...userInfo,
      };

      localStorage.setItem('user', JSON.stringify(fullUserInfo));

      setUser(fullUserInfo);

      await new Promise(resolve => setTimeout(resolve, 10));

      window.dispatchEvent(new CustomEvent('user-login-success'));

      hasValidatedTokenRef.current = false;

      navigate(cleanPath, { replace: true });

      setAuthState('validating-token');
    } catch (error) {
      // Authorization parameters and provider messages can contain credentials.
      console.error('SSO callback failed', error instanceof Error ? error.name : 'Error');
      hasProcessedTokenRef.current = true;
      window.history.replaceState(window.history.state, '', window.location.pathname);
      setErrorMessage(t('require_auth.incomplete', 'This sign-in link is incomplete or expired. Sign in again.'));
      setAuthState('error');
      hasValidatedTokenRef.current = false;
    }
  }, [ssoClient, navigate, setUser, defaultReturnPath, finalSafeReturnPath, setAuthState, setErrorMessage, t]);

  useLayoutEffect(() => {

    // Strict Mode can repeat this effect after the callback URL has been scrubbed.
    if (authState !== 'initializing' || hasProcessedTokenRef.current) {
      return;
    }

    const urlParams = new URLSearchParams(window.location.search);
    const code = urlParams.get('code');
    const state = urlParams.get('state');
    const urlToken = supportUrlToken ? urlParams.get('token') : null; 
    const localToken = localStorage.getItem('token');
    const currentPath = window.location.pathname + window.location.search;

    if (window.location.pathname.endsWith('/sso/callback') && !urlToken &&
        (urlParams.has('error') || Boolean(code) !== Boolean(state))) {
      hasProcessedTokenRef.current = true;
      window.history.replaceState(window.history.state, '', window.location.pathname);
      setErrorMessage(t('require_auth.incomplete', 'This sign-in link is incomplete or expired. Sign in again.'));
      setAuthState('error');
      return;
    }

    if (code && state) {
      hasProcessedTokenRef.current = true;
      setAuthState('processing-sso');
      handleSSOCallback(code, state);
      return;
    }

    if (supportUrlToken && urlToken) {
      console.warn(' Using deprecated URL token authentication. Please use SSO flow.');
      hasProcessedTokenRef.current = true;
      hasValidatedTokenRef.current = false; 
      setAuthState('processing-token');

      localStorage.setItem('token', urlToken);

      const newUrl = window.location.pathname + (window.location.search.replace(/[?&]token=[^&]*/g, '').replace(/^&/, '?') || '');
      window.history.replaceState({}, '', newUrl);

      setUser({
        isLoggedIn: true,
        token: urlToken,
      });

      return;
    }

    if (localToken) {

      const storedUser = localStorage.getItem('user');
      if (storedUser) {
        try {
          const parsedUser = JSON.parse(storedUser);
          if (parsedUser.isLoggedIn && user?.isLoggedIn) {

            if (!user.token) {
              setUser({ ...parsedUser, isLoggedIn: true, token: localToken } as RequireAuthUser);
            }
            setAuthState('authenticated');
            return;
          }
        } catch (e) {
          console.warn(' RequireAuth: 无法解析存储的用户信息，继续验证流程', e);
        }
      }

      hasValidatedTokenRef.current = false;
      setAuthState('validating-token');
      return;
    }

    const isProcessingCallback = currentPath.includes('/sso/callback') && code && state;

    if (isProcessingCallback) {
      return;
    }

    setAuthState('unauthenticated');
    const returnPath = window.location.pathname + window.location.search;

    const safePath = returnPath.includes('/sso/callback') ? finalSafeReturnPath : returnPath;
    void ssoClient.startLogin(safePath).catch(() => {
      setErrorMessage(t('require_auth.login_unavailable', 'Sign-in is temporarily unavailable. Try again.'));
      setAuthState('error');
    });
  }, [
    authState,
    user?.isLoggedIn,
    user?.token,
    ssoClient,
    setUser,
    finalSafeReturnPath,
    supportUrlToken,
    handleSSOCallback,
    t,
  ]);

  useEffect(() => {
    if (authState === 'processing-token' && user?.isLoggedIn) {
      setAuthState('validating-token');
    }
  }, [authState, user?.isLoggedIn]);

  useEffect(() => {
    if (authState !== 'validating-token' || hasValidatedTokenRef.current) {
      return;
    }

    const validateTokenWithAPI = async () => {
      const token = localStorage.getItem('token');
      if (!token) {
        setAuthState('unauthenticated');

        return;
      }

      hasValidatedTokenRef.current = true;

      try {
        const response = await apiClient.get<ValidateTokenResponse>('/auth/validate-token');

        if (response.data?.valid && response.data?.user) {
          setUser({
            isLoggedIn: true,
            token: token,
            ...response.data.user,
          } as RequireAuthUser);

          setAuthState('checking-auth');
        } else {
          console.error('RequireAuth: API 返回无效响应', response.data);
          throw new Error('API validation failed: ' + (response.data?.message || 'Invalid response'));
        }
      } catch (error) {
        const errorMsg = error instanceof Error ? error.message : String(error);
        console.error('RequireAuth: API validation failed', {
          error: errorMsg,
          errorType: error instanceof Error ? error.constructor.name : typeof error,
          stack: error instanceof Error ? error.stack : undefined
        });

        localStorage.removeItem('token');
        localStorage.removeItem('user');
        setUser(null);

        setErrorMessage(t('require_auth.token_validation_failed', 'Token validation failed'));
        setAuthState('error');
      }
    };

    validateTokenWithAPI();
  }, [authState, setUser, apiClient, t]);

  // A bare callback can also be opened in an already authenticated tab.
  useEffect(() => {
    if (authState !== 'authenticated' || !window.location.pathname.endsWith('/sso/callback')) return;
    if (/^https?:\/\//.test(finalSafeReturnPath)) {
      window.location.replace(finalSafeReturnPath);
    } else {
      navigate(finalSafeReturnPath, { replace: true });
    }
  }, [authState, finalSafeReturnPath, navigate]);

  // Front-channel logout / account switch: when another app clears this
  // origin's token (logout-notification receiver iframe, another tab, or the
  // in-app sign-out), restart the auth flow so the SSO login is re-triggered
  // with the identity provider's current session.
  useEffect(() => {
    if (authState !== 'authenticated') {
      return;
    }

    const restartIfLoggedOut = () => {
      // A local sign-out is still broadcasting to the other app origins.
      // Restarting now would redirect to SSO before the identity provider's
      // storage is cleared and silently log the user straight back in; the
      // sign-out flow itself redirects once the broadcast completes.
      if (isLogoutBroadcastInProgress()) return;
      let token: string | null = null;
      try {
        token = localStorage.getItem('token');
      } catch {
        return;
      }
      if (token) return;
      hasProcessedTokenRef.current = false;
      hasValidatedTokenRef.current = false;
      setUser(null);
      setAuthState('initializing');
    };

    const onStorage = (e: StorageEvent) => {
      // key === null means localStorage.clear(); token/user removals carry a null newValue.
      if ((e.key === null || e.key === 'token' || e.key === 'user') && !e.newValue) {
        restartIfLoggedOut();
      }
    };

    const timer = window.setInterval(restartIfLoggedOut, 1000);
    window.addEventListener('storage', onStorage);
    window.addEventListener('localStorageChange', restartIfLoggedOut);

    return () => {
      window.clearInterval(timer);
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('localStorageChange', restartIfLoggedOut);
    };
  }, [authState, setUser]);

  useEffect(() => {
    if (authState !== 'checking-auth') {
      return;
    }

    const token = localStorage.getItem('token');

    if (user?.isLoggedIn && token) {
      setAuthState('authenticated');
    } else {
      if (token && !user?.isLoggedIn) {
        const storedUser = localStorage.getItem('user');
        if (storedUser) {
          try {
            const parsedUser = JSON.parse(storedUser);
            setUser({ ...parsedUser, isLoggedIn: true, token } as RequireAuthUser);

            return;
          } catch (e) {
            console.error('RequireAuth: 无法解析存储的用户信息', e);
          }
        }
      }

      setErrorMessage(t('require_auth.auth_check_failed', 'Authentication check failed: invalid user state or token'));
      setAuthState('error');
    }
  }, [authState, user?.isLoggedIn, user, setUser, t]);

  switch (authState) {
    case 'initializing':
    case 'processing-sso':
    case 'processing-token':
    case 'validating-token':
    case 'checking-auth':
      return (
        <div className={`gs-transition fixed inset-0 ${Z_INDEX_CLASSES.MODAL_BACKDROP}`}>
          <HorizonRibbon placement="page" />
          <div role="status" className="text-center">
            <div className="inline-block motion-safe:animate-spin rounded-full h-8 w-8 border-b-2 border-brand-primary dark:border-neutral-400 mb-4"></div>
            <div className="text-neutral-600 dark:text-neutral-400 text-sm">
              {authState === 'initializing' && t('require_auth.initializing', 'Initializing...')}
              {authState === 'processing-sso' && t('require_auth.processing_sso', 'Processing SSO login...')}
              {authState === 'processing-token' && t('require_auth.processing_token', 'Processing login credentials...')}
              {authState === 'validating-token' && t('require_auth.validating_token', 'Validating login credentials...')}
              {authState === 'checking-auth' && t('require_auth.checking_auth', 'Validating login status...')}
            </div>
          </div>
        </div>
      );

    case 'error':
      return (
        <div className={`gs-transition fixed inset-0 ${Z_INDEX_CLASSES.MODAL_BACKDROP}`}>
          <HorizonRibbon placement="page" />
          <div role="alert" className="gs-receipt">
            <div className="text-center">
              <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-full bg-red-50 dark:bg-red-950/40">
                <AlertCircle className="h-7 w-7 text-red-500" aria-hidden />
              </div>
              <h1 className="text-xl font-semibold tracking-tight text-neutral-900 dark:text-neutral-50">
                {t('require_auth.sso_error', 'SSO Login Failed')}
              </h1>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">
                {errorMessage || t('require_auth.error_hint', 'Sign-in could not be completed. Check your network and try again.')}
              </p>
            </div>

            <details className="mt-5 rounded-lg border border-neutral-200 dark:border-neutral-800">
              <summary className="cursor-pointer select-none px-3 py-2 text-xs font-medium text-neutral-500 hover:text-neutral-700 dark:text-neutral-400 dark:hover:text-neutral-200">
                {t('require_auth.technical_details', 'Technical details')}
              </summary>
              <div className="space-y-3 border-t border-neutral-200 px-3 py-3 text-xs leading-5 text-neutral-500 dark:border-neutral-800 dark:text-neutral-400">
                <div>
                  <div className="font-medium text-neutral-600 dark:text-neutral-300">
                    {t('require_auth.current_path', 'Current path')}
                  </div>
                  <div className="mt-1 break-all font-mono">{window.location.pathname}</div>
                </div>
              </div>
            </details>

            <div className="mt-6 flex flex-col gap-3">
              <button
                type="button"
                onClick={() => {
                  setErrorMessage(null);
                  hasProcessedTokenRef.current = false;
                  hasValidatedTokenRef.current = false;
                  setAuthState('initializing');
                }}
                className="btn btn-primary w-full"
              >
                {t('require_auth.retry', 'Retry')}
              </button>
              <button
                type="button"
                onClick={() => {
                  localStorage.removeItem('token');
                  localStorage.removeItem('refreshToken');
                  localStorage.removeItem('user');
                  setUser(null);
                  setErrorMessage(null);
                  hasProcessedTokenRef.current = false;
                  hasValidatedTokenRef.current = false;
                  setAuthState('initializing');
                }}
                className="btn btn-secondary w-full"
              >
                {t('require_auth.clear_and_retry', 'Clear cache and retry')}
              </button>
            </div>
          </div>
        </div>
      );

    case 'authenticated':
      return children;

    case 'unauthenticated':
      return (
        <div className={`gs-transition fixed inset-0 ${Z_INDEX_CLASSES.MODAL_BACKDROP}`}>
          <HorizonRibbon placement="page" />
          <div className="text-center">
            <div className="text-neutral-600 dark:text-neutral-400 text-sm">
              {t('require_auth.redirecting_to_login', 'Redirecting to login page...')}
            </div>
          </div>
        </div>
      );

    default:
      return (
        <div className={`gs-transition fixed inset-0 ${Z_INDEX_CLASSES.MODAL_BACKDROP}`}>
          <HorizonRibbon placement="page" />
          <div className="text-center">
            <div className="text-red-500 text-sm">{t('require_auth.auth_state_error', 'Authentication state error')}</div>
          </div>
        </div>
      );
  }
}

