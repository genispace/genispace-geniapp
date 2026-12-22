import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import AnalyticsTableRenderer from './AnalyticsTableRenderer';
import type { AnalyticsColumn } from './AnalyticsTableRenderer';

vi.mock('react-i18next', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-i18next')>();
  return {
    ...actual,
    useTranslation: () => ({ t: (_key: string, defaultValue?: string) => defaultValue ?? _key }),
  };
});

vi.mock('@/contexts/WorkbenchConfigLocaleContext', () => ({
  useWorkbenchConfigLocale: () => ({
    language: 'en',
    resolveBilingualText: (v: unknown) =>
      v && typeof v === 'object'
        ? String((v as Record<string, unknown>).en ?? (v as Record<string, unknown>).zh ?? '')
        : String(v ?? ''),
  }),
}));

vi.mock('@/mobile/mobileFlowLayoutContext', () => ({ useMobileFlowLayout: () => false }));
vi.mock('@/layout/grid24CellContext', () => ({ useGrid24FillCell: () => false }));
vi.mock('@/hooks/useComponentCommunication', () => ({
  useComponentCommunication: () => ({ getCurrentParameter: () => undefined }),
}));
vi.mock('../shared/useStickyHeaderClone', () => ({ useStickyHeaderClone: () => undefined }));

vi.mock('../data/useBoundRows', () => ({
  useBoundRows: () => ({ rows: [], loading: false }),
}));

const ROWS = [{ label_en: 'A', comp_pct: -12.3 }];

const renderTable = (columns: AnalyticsColumn[]) =>
  render(
    <AnalyticsTableRenderer
      useMockData
      mockData={ROWS}
      columns={columns}
      summaryDataSourceConfig={null as never}
    />,
  );

const headerCellOf = (text: string): HTMLElement => {
  const el = screen.getByText(text);
  const th = el.closest('th');
  if (!th) throw new Error(`no <th> ancestor for "${text}"`);
  return th;
};

describe('AnalyticsTableRenderer subLabelSameFont (#369)', () => {
  const base: AnalyticsColumn = {
    key: 'comp',
    kind: 'Delta',
    field: 'comp_pct',
    label: 'Comp/',
    subLabel: 'Control%',
    sortField: 'comp_pct',
  };

  it('renders both lines in the same font with the sort icon right of the two-line block', () => {
    renderTable([{ key: 'name', kind: 'label', label: 'Store' }, { ...base, subLabelSameFont: true }]);
    const th = headerCellOf('Comp/');
    const sub = screen.getByText('Control%');
    // Same font: the sub line no longer carries the muted 9px styling.
    expect(sub.className).not.toContain('text-[9px]');
    expect(sub.className).not.toContain('text-slate-400');
    // Two lines stack in a flex column; the sort icon is a sibling to the right of that column.
    const column = screen.getByText('Comp/').parentElement;
    expect(column?.className).toContain('flex-col');
    const icon = th.querySelector('svg');
    expect(icon).not.toBeNull();
    expect(icon?.parentElement).toBe(th.firstElementChild);
    expect(icon?.previousElementSibling).toBe(column);
  });

  it('keeps the small grey second line by default (pivot date columns)', () => {
    renderTable([{ key: 'name', kind: 'label', label: 'Store' }, base]);
    const sub = screen.getByText('Control%');
    expect(sub.className).toContain('text-[9px]');
    // Default layout: icon stays inline with the main label, not right of the block.
    const main = screen.getByText('Comp/');
    expect(main.parentElement?.querySelector('svg')).not.toBeNull();
  });
});
