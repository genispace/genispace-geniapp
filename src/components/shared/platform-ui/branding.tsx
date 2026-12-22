import { createContext, useContext, useEffect, useLayoutEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

export type EnterpriseBrand = Partial<Record<
  'nameZh' | 'nameEn' | 'titleZh' | 'titleEn' | 'subtitleZh' | 'subtitleEn' |
  'copyrightZh' | 'copyrightEn' | 'supportZh' | 'supportEn' | 'supportUrl' |
  'logoLight' | 'logoDark' | 'favicon' | 'primary', string>>;
type Config = { RELEASE_EDITION?: string; API_BASE_URL?: string; APP_URL?: string;
  PUBLIC_PORTAL?: {name?: string; logo?: string; support?: string} };
const runtime = globalThis as unknown as Window & { __APP_CONFIG__?: Config; onConfigReady?: (cb: () => void) => void };
const eventName = 'gs-branding-update';
export function refreshBranding() {
  window.dispatchEvent(new Event(eventName));
}

export function resolveBrand(data: EnterpriseBrand, zh: boolean, dark: boolean, config?: Config) {
  const localized = (key: 'name' | 'title' | 'subtitle' | 'copyright' | 'support') =>
    (zh ? data[`${key}Zh`] : data[`${key}En`]) || data[`${key}En`] || data[`${key}Zh`];
  function resource(value?: string) {
    if (!value) return;
    if (/^(https:\/\/|data:image\/(png|webp|jpeg);base64,)/i.test(value)) return value;
    if (/^\/(?![/\\])/.test(value)) {
      try { return new URL(value, config?.APP_URL || window.location.origin).href; } catch { return; }
    }
  }
  const portal = config?.PUBLIC_PORTAL;
  const support = data.supportUrl || portal?.support;
  return {
    name: localized('name') || portal?.name,
    title: localized('title'), subtitle: localized('subtitle'),
    copyright: localized('copyright'), supportLabel: localized('support'),
    supportUrl: support?.startsWith('mailto:') ? support : resource(support),
    logo: resource((dark && data.logoDark) || data.logoLight || data.logoDark || portal?.logo),
    favicon: resource(data.favicon),
  };
}

// Move extreme colors toward black or white until text on the action meets 4.5:1.
export function brandPalette(hex: string, dark: boolean): Record<string, string> {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return {};
  const base = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
  const mix = (rgb: number[], amount: number) => rgb.map(c => c + ((dark ? 1 : 0) - c) * amount);
  function luminance(rgb: number[]) {
    return rgb.reduce((sum, c, i) => sum + [0.2126, 0.7152, 0.0722][i] *
      (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4), 0);
  }
  function hsl(rgb: number[]) {
    const [r, g, b] = rgb;
    const max = Math.max(...rgb), min = Math.min(...rgb), delta = max - min, l = (max + min) / 2;
    const h = !delta ? 0 : max === r ? (g - b) / delta : max === g ? 2 + (b - r) / delta : 4 + (r - g) / delta;
    const s = delta ? delta / (1 - Math.abs(2 * l - 1)) : 0;
    return [((h * 60 + 360) % 360).toFixed(2), (s * 100).toFixed(2) + '%', (l * 100).toFixed(2) + '%'].join(' ');
  }
  // Legacy filled controls use white text even in dark mode. Keep their core shade dark enough.
  let solid = base;
  for (let i = 1; i <= 100 && luminance(solid) > 0.182; i++) solid = base.map(c => c * (1 - i / 100));
  const ramp: Record<string, string> = {};
  const stops = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950];
  const weights = [0.93, 0.86, 0.73, 0.57, 0.4, 0.12, 0, -0.14, -0.3, -0.54, -0.72];
  stops.forEach((stop, i) => {
    const w = weights[i];
    ramp['--gs-blue-' + stop] = solid.map(c =>
      Math.round(255 * (c * (1 - Math.abs(w)) + Math.max(w, 0)))).join(' ');
  });
  let rgb = base;
  for (let i = 1; i <= 100 && (dark ? luminance(rgb) < 0.36 : luminance(rgb) > 0.182); i++) rgb = mix(base, i / 100);
  const primary = hsl(rgb), ink = dark ? '222 45% 10%' : '0 0% 100%';
  return {
    ...ramp,
    '--primary': primary, '--primary-foreground': ink, '--ring': primary,
    '--action': primary, '--action-foreground': ink, '--action-hover': hsl(mix(rgb, 0.12)),
    '--action-pressed': hsl(mix(rgb, 0.23)), '--accent-foreground': hsl(mix(rgb, 0.12)),
    '--accent': hsl(rgb.map(c => dark ? 0.09 + c * 0.17 : 0.91 + c * 0.09)),
    '--sidebar-primary': primary, '--sidebar-primary-foreground': ink, '--sidebar-ring': primary,
  };
}

const BrandContext = createContext<Partial<ReturnType<typeof resolveBrand>>>({});
export const useEnterpriseBrand = () => useContext(BrandContext);

export function BrandRuntime({ children }: { children: ReactNode }) {
  const [config, setConfig] = useState(runtime.__APP_CONFIG__);
  useEffect(() => { runtime.onConfigReady?.(() => setConfig(runtime.__APP_CONFIG__)); }, []);
  return config?.RELEASE_EDITION === 'standalone'
    ? <PrivateBrand config={config}>{children}</PrivateBrand> : <>{children}</>;
}

function PrivateBrand({ children, config }: { children: ReactNode; config: Config }) {
  const { i18n } = useTranslation(undefined, { useSuspense: false });
  const [data, setData] = useState<EnterpriseBrand>({});
  const root = document.documentElement;
  const [dark, setDark] = useState(root.classList.contains('dark'));
  const brand = resolveBrand(data, i18n.language?.startsWith('zh'), dark, config);
  useEffect(() => {
    const observer = new MutationObserver(() => setDark(root.classList.contains('dark')));
    observer.observe(root, { attributes: true, attributeFilter: ['class'] });
    return () => observer.disconnect();
  }, [root]);

  useEffect(() => {
    if (!config.API_BASE_URL) return;
    const endpoint = config.API_BASE_URL.replace(/\/$/, '') + '/public/branding';
    let revision = '';
    let pending: AbortController | undefined;
    async function refresh() {
      if (document.hidden) return;
      pending?.abort();
      const controller = new AbortController();
      pending = controller;
      const timeout = window.setTimeout(() => controller.abort(), 8000);
      try {
        const response = await fetch(endpoint + '?revision=' + encodeURIComponent(revision),
          { signal: controller.signal, credentials: 'omit', cache: 'no-store' });
        if (!response.ok || response.status === 204) return;
        const result = await response.json();
        if (!controller.signal.aborted && result.success && result.data) {
          revision = result.revision;
          setData(result.data);
        }
      } catch { /* Keep the last good brand on network failures. */ }
      finally { window.clearTimeout(timeout); }
    }
    void refresh();
    const timer = window.setInterval(refresh, 30000);
    window.addEventListener(eventName, refresh);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      pending?.abort();
      window.clearInterval(timer);
      window.removeEventListener(eventName, refresh);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [config.API_BASE_URL]);

  useLayoutEffect(() => {
    if (!data.primary) return;
    root.dataset.enterprisePalette = 'true';
    const previous = new Map<string, string>();
    for (const [key, value] of Object.entries(brandPalette(data.primary || '', dark))) {
      previous.set(key, root.style.getPropertyValue(key));
      root.style.setProperty(key, value);
    }
    return () => {
      delete root.dataset.enterprisePalette;
      previous.forEach((value, key) => root.style.setProperty(key, value));
    };
  }, [data.primary, dark, root]);

  useLayoutEffect(() => {
    if (!brand.favicon) return;
    const icons = Array.from(document.querySelectorAll<HTMLLinkElement>('link[rel~="icon"],link[rel="apple-touch-icon"]'));
    const originals = icons.map(icon => icon.cloneNode() as HTMLLinkElement);
    icons.forEach(icon => { icon.href = brand.favicon!; icon.removeAttribute('type'); });
    return () => icons.forEach((icon, i) => icon.replaceWith(originals[i]));
  }, [brand.favicon]);

  useLayoutEffect(() => {
    const name = brand.name;
    if (!name || name === 'GeniSpace') return;
    let original = document.title;
    let applied = '';
    const update = () => {
      if (document.title === applied) return;
      original = document.title;
      applied = /GeniSpace/i.test(original) ? original.replace(/GeniSpace/gi, () => name)
        : original.includes(name) ? original : original + ' · ' + name;
      if (document.title !== applied) document.title = applied;
    };
    update();
    const observer = new MutationObserver(update);
    observer.observe(document.head, { childList: true, characterData: true, subtree: true });
    return () => { observer.disconnect(); if (document.title === applied) document.title = original; };
  }, [brand.name]);
  return <BrandContext.Provider value={brand}>{children}</BrandContext.Provider>;
}

export function BrandContact() {
  const brand = useEnterpriseBrand();
  const { t } = useTranslation('common');
  if (!brand.copyright && !brand.supportUrl) return null;
  return <div className="mt-5 flex flex-wrap justify-center gap-x-4 gap-y-1 break-words text-center text-xs text-muted-foreground">
    {brand.copyright && <span className="break-all">{brand.copyright}</span>}
    {brand.supportUrl && <a className="break-all text-primary hover:underline" href={brand.supportUrl}>
      {brand.supportLabel || t('brandSupport', 'Support')}
    </a>}
  </div>;
}

/** Compact identity for verification and invitation cards without a navigation bar. */
export function BrandIdentity() {
  const { name, logo } = useEnterpriseBrand();
  if (!name && !logo) return null;
  return <div className="mb-5 flex min-w-0 items-center justify-center gap-2 text-lg font-semibold">
    {logo && <img src={logo} className="size-8 shrink-0 object-contain" alt="" />}
    <span className="break-all">{name}</span>
  </div>;
}
