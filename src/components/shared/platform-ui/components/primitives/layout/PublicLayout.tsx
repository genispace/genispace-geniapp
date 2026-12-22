import { Outlet } from 'react-router-dom';
import { PublicHeader, PublicHeaderProps } from './PublicHeader';
import { PublicFooter } from './PublicFooter';

export interface PublicLayoutProps extends Omit<PublicHeaderProps, 'children'> {

  showFooter?: boolean;
  footer?: React.ReactNode;
}

export function PublicLayout({
  showFooter = true,
  footer,
  ...headerProps
}: PublicLayoutProps) {
  return (
    <div className="gs-public flex min-h-dvh flex-col bg-background text-foreground">
      <PublicHeader {...headerProps} />
      <div className="flex flex-1 flex-col min-h-0 w-full pt-16">
        <main className="relative flex min-h-0 w-full flex-1 flex-col">
          <Outlet />
          <div className="min-h-0 flex-1" aria-hidden="true" />
        </main>
        {showFooter && headerProps.navigationConfig && (
          <div className="shrink-0">
            {footer ?? <PublicFooter navigationConfig={headerProps.navigationConfig} />}
          </div>
        )}
      </div>
    </div>
  );
}
