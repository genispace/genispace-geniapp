import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ChevronDown,
  FileText,
  Globe,
  List,
  Moon,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import { useEnterpriseBrand } from '../../../branding';
import { HorizonRibbon } from '../../ui/horizon-ribbon';

export interface LegalDocumentProps {
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  standalone?: boolean;
  admin?: boolean;
  brand?: { name: string; logo: string };
  className?: string;
}

const chapters = {
  terms: ['scope', 'account', 'usage', 'content', 'ai', 'availability', 'changes'],
  privacy: ['scope', 'account', 'content', 'storage', 'providers', 'retention', 'rights', 'changes'],
};
const control =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-3 text-sm font-medium hover:bg-muted';
const number = (i: number) => String(i + 1).padStart(2, '0');

export function LegalDocument({
  kind,
  standalone,
  admin,
  brand,
  theme,
  onToggleTheme,
  className = '',
}: LegalDocumentProps & { kind: keyof typeof chapters }) {
  const { t, i18n } = useTranslation('auth');
  const enterprise = useEnterpriseBrand();
  const name = enterprise.name || brand?.name || 'GeniSpace';
  const zh = i18n.language.startsWith('zh');
  const edition = standalone ? 'enterprise' : 'cloud';
  const sections = chapters[kind];
  const other = kind === 'terms' ? 'privacy' : 'terms';
  const Icon = kind === 'terms' ? FileText : ShieldCheck;
  const [current, setCurrent] = useState(sections[0]);
  const details = useRef<HTMLDetailsElement>(null);
  const { hash, state } = useLocation();
  const fromRegistration = !standalone && !admin && state?.fromRegistration === true;
  const title = t(kind + '.title');
  const text = (key: string) => t(kind + '.' + key, { brand: name });
  const support = standalone && enterprise.supportUrl;

  useEffect(() => {
    const previous = document.title;
    document.title = title + ' · ' + name;
    return () => {
      document.title = previous;
    };
  }, [title, name]);

  useEffect(() => {
    const elements = sections.map((id) => document.getElementById(id));
    const update = () => {
      const atEnd = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2;
      const index = elements.reduce((last, el, i) => (el && el.getBoundingClientRect().top <= 130 ? i : last), 0);
      setCurrent(sections[atEnd ? sections.length - 1 : index]);
    };
    const anchor = hash.slice(1);
    if (sections.includes(anchor) || anchor === 'top') document.getElementById(anchor)?.scrollIntoView();
    else window.scrollTo(0, 0);
    update();
    window.addEventListener('scroll', update, { passive: true });
    return () => window.removeEventListener('scroll', update);
  }, [sections, hash]);

  const contents = (
    <nav aria-label={t('legal.contents')} className="grid gap-1">
      {sections.map((id, i) => (
        <a
          key={id}
          href={'#' + id}
          aria-current={current === id ? 'location' : undefined}
          onClick={() => {
            if (details.current) details.current.open = false;
          }}
          className={
            'flex min-h-11 items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors ' +
            (current === id
              ? 'bg-primary/10 font-semibold text-primary'
              : 'text-muted-foreground hover:bg-muted hover:text-foreground')
          }
        >
          <span className="text-xs tabular-nums">{number(i)}</span>
          {text(id + '.title')}
        </a>
      ))}
    </nav>
  );

  return (
    <div id="top" className={'min-h-screen bg-background text-foreground [overflow-wrap:anywhere] ' + className}>
      <header className="sticky top-0 z-30 border-b border-border bg-background/95 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 md:px-8">
          <Link to={admin ? '/sign-in' : '/'} className="flex min-w-0 items-center gap-2.5 font-semibold">
            <img
              className="h-7 max-w-20 shrink-0 object-contain"
              src={enterprise.logo || brand?.logo || '/logo.svg'}
              alt=""
            />
            <span className="truncate text-lg tracking-tight">{name}</span>
          </Link>
          <div className="flex shrink-0 items-center gap-1">
            <button
              className={control}
              onClick={() => void i18n.changeLanguage(zh ? 'en' : 'zh')}
              aria-label={t('signIn.changeLanguage')}
            >
              <Globe size={17} />
              {zh ? 'EN' : '中文'}
            </button>
            <button className={control} onClick={onToggleTheme} aria-label={t('signIn.changeTheme')}>
              {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
            </button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 pb-12 pt-5 md:px-8 md:pt-8">
        <div className="gs-workspace-horizon rounded-2xl px-6 py-8 sm:rounded-3xl sm:px-10 sm:py-11 max-sm:[&_svg[data-ribbon]]:opacity-30 [&_svg[data-ribbon]]:[mask-image:linear-gradient(105deg,transparent_48%,black_100%)]">
          <HorizonRibbon />
          <div className="flex items-center gap-2 text-sm font-medium text-primary">
            <Icon size={18} />
            {t('legal.' + edition)}
          </div>
          <h1 className="mt-4 text-3xl font-semibold tracking-tight sm:text-4xl">{title}</h1>
          <p className="mt-3 max-w-xl text-sm leading-6 text-muted-foreground sm:max-w-[60%] sm:text-base">
            {text('intro')}
          </p>
        </div>
        <details ref={details} className="mt-5 rounded-xl border border-border bg-card px-3 lg:hidden">
          <summary className="flex min-h-12 cursor-pointer items-center gap-2 px-1 text-sm font-medium">
            <List size={17} />
            {t('legal.contents')}
            <ChevronDown size={16} className="ml-auto" />
          </summary>
          <div className="pb-3">{contents}</div>
        </details>
        <div className="mt-6 grid items-start gap-10 lg:mt-10 lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-14">
          <aside className="sticky top-24 hidden max-h-[calc(100vh-7rem)] overflow-y-auto lg:block">
            <h2 className="mb-3 px-3 text-sm font-semibold">{t('legal.contents')}</h2>
            {contents}
            <Link
              className="mt-5 flex items-center justify-between gap-2 border-t border-border px-3 py-5 text-sm font-medium text-primary hover:underline"
              to={'/' + other}
              state={{ fromRegistration }}
            >
              {t(other + '.title')}
              <ArrowRight size={16} />
            </Link>
          </aside>
          <article className="min-w-0 rounded-2xl border border-border bg-card px-5 sm:px-9">
            {sections.map((id, i) => {
              const specific = id === 'scope' || id === 'changes' || (kind === 'privacy' && id === 'account');
              return (
                <section
                  key={id}
                  id={id}
                  tabIndex={-1}
                  className="scroll-mt-24 border-b border-border py-7 last:border-0 sm:py-8"
                >
                  <h2 className="flex items-baseline gap-3 text-lg font-semibold tracking-tight sm:text-xl">
                    <span className="text-sm font-medium tabular-nums text-primary">{number(i)}</span>
                    {text(id + '.title')}
                  </h2>
                  <div className="mt-3 space-y-3 text-[15px] leading-7 text-foreground/80 sm:text-base sm:leading-8">
                    {text(id + '.' + (specific ? edition : 'body'))
                      .split('\n')
                      .map((paragraph, n) => (
                        <p key={n}>{paragraph}</p>
                      ))}
                  </div>
                  {support && (id === 'rights' || (kind === 'terms' && id === 'changes')) && (
                    <a
                      className="mt-3 inline-flex items-center gap-2 font-medium text-primary hover:underline"
                      href={support}
                    >
                      {enterprise.supportLabel || t('legal.support')}
                      <ArrowRight size={16} />
                    </a>
                  )}
                </section>
              );
            })}
          </article>
        </div>
        <footer className="mt-7 flex flex-wrap items-center justify-between gap-2 text-sm">
          <Link to={fromRegistration ? '/sign-up' : admin ? '/sign-in' : '/'} className={control}>
            <ArrowLeft size={16} />
            {t(fromRegistration ? 'legal.register' : admin ? 'legal.login' : 'legal.home')}
          </Link>
          <Link className={control + ' text-primary'} to={'/' + other} state={{ fromRegistration }}>
            {t(other + '.title')}
            <ArrowRight size={16} />
          </Link>
          <a className={control} href="#top">
            <ArrowUp size={16} />
            {t('legal.top')}
          </a>
        </footer>
      </main>
    </div>
  );
}
