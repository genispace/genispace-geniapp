import React from 'react';
import { render } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import EChartsChartRenderer from './EChartsChartRenderer';

const captured = vi.hoisted(() => ({
  option: null as Record<string, any> | null,
}));

vi.mock('echarts-for-react', async () => {
  const ReactActual = await import('react');
  return {
    __esModule: true,
    default: ReactActual.forwardRef((props: Record<string, unknown>, _ref: unknown) => {
      captured.option = props.option as Record<string, any>;
      return ReactActual.createElement('div', { 'data-testid': 'echarts' });
    }),
  };
});

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (_key: string, defaultValue?: string) => defaultValue ?? _key,
  }),
}));

vi.mock('@/locales/i18n', () => ({
  default: { t: (_key: string, defaultValue?: string) => defaultValue ?? _key },
}));

vi.mock('@/contexts/WorkbenchConfigLocaleContext', () => ({
  useWorkbenchConfigLocale: () => ({
    language: 'en',
    localizeRows: (rows: Record<string, unknown>[]) => rows,
    localizeText: (text: string) => text,
    labelMap: {},
  }),
}));

vi.mock('@/contexts/PageFullscreenContext', () => ({
  usePageFullscreen: () => false,
}));

vi.mock('@/mobile/mobileFlowLayoutContext', () => ({
  useMobileFlowLayout: () => false,
}));

vi.mock('@/layout/grid24CellContext', () => ({
  useGrid24FillCell: () => false,
}));

vi.mock('@/utils/styleUtils', () => ({
  applyCustomStyles: (_id: string, _styles: unknown, className?: string) => ({
    className,
    style: {},
  }),
}));

vi.mock('@/renderers/shared/ViewToggleButton', () => ({
  ViewToggleButton: () => null,
}));

vi.mock('@/skeleton', () => ({
  Skeleton: () => null,
  ChartAreaSkeleton: () => null,
  ChartEmptyState: () => null,
}));

vi.mock('@genispace/shared-ui', () => {
  const Card = ({ children, ...props }: React.HTMLAttributes<HTMLDivElement>) => (
    <div {...props}>{children}</div>
  );
  return {
    Card,
    CardHeader: Card,
    CardTitle: Card,
    CardContent: Card,
    Z_INDEX_CLASSES: { STICKY_HEADER: 'z-sticky-header' },
  };
});

vi.mock('@/hooks/useDatabaseDataSource', () => ({
  useDatabaseDataSource: () => ({
    data: undefined,
    loading: false,
    error: null,
    isInitialized: true,
    refetch: vi.fn(),
  }),
}));

vi.mock('@/hooks/useWaitForParameters', () => ({
  useWaitForParameters: () => ({ ready: true, isReady: () => true }),
}));

vi.mock('@/utils/workbenchDisplayLocale', () => ({
  resolveCanonicalFieldKeys: (field: string) => [field],
}));

const ROWS = [
  { name: '一月', a: 10, b: 4 },
  { name: '二月', a: 20, b: 6 },
];

function renderStackedBar(extra: Record<string, unknown> = {}, rows: Record<string, unknown>[] = ROWS) {
  return render(
    <EChartsChartRenderer
      chartType="stackedBar"
      data={rows}
      nameField="name"
      valueField="a"
      stackedBarValueFields={['a', 'b']}
      colors={['#111111', '#222222']}
      {...extra}
    />
  );
}

const lastOption = () => {
  expect(captured.option).toBeTruthy();
  return captured.option as Record<string, any>;
};

beforeEach(() => {
  captured.option = null;
});

describe('EChartsChartRenderer stackedBar', () => {
  it('builds one stacked series per value field with alias names and palette colors', () => {
    renderStackedBar({
      meta: { a: { alias: '销售额' }, b: { alias: '利润' } },
    });
    const option = lastOption();
    expect(option.series).toHaveLength(2);
    expect(option.series[0]).toMatchObject({ type: 'bar', name: '销售额', stack: 'total', stackStrategy: 'all' });
    expect(option.series[0].itemStyle.color).toBe('#111111');
    expect(option.series[0].data).toEqual([10, 20]);
    expect(option.series[1]).toMatchObject({ type: 'bar', name: '利润', stack: 'total' });
    expect(option.series[1].itemStyle.color).toBe('#222222');
    expect(option.series[1].data).toEqual([4, 6]);
    expect(option.legend.data).toEqual(['销售额', '利润']);
  });

  it('falls back to a single valueField series when stackedBarValueFields is empty', () => {
    renderStackedBar({ stackedBarValueFields: [] });
    const option = lastOption();
    expect(option.series).toHaveLength(1);
    expect(option.series[0]).toMatchObject({ type: 'bar', name: 'a', stack: 'total' });
    expect(option.series[0].data).toEqual([10, 20]);
  });

  it('default tooltip lists the category plus every series with meta formatter applied', () => {
    renderStackedBar({
      meta: {
        a: { alias: '销售额', formatter: (v: number) => `${v}元` },
        b: { alias: '利润' },
      },
    });
    const option = lastOption();
    const html = option.tooltip.formatter([
      { axisValueLabel: '一月', seriesName: '销售额', seriesIndex: 0, marker: '<m1>', value: 10 },
      { axisValueLabel: '一月', seriesName: '利润', seriesIndex: 1, marker: '<m2>', value: 4 },
    ]);
    expect(html).toContain('一月');
    expect(html).toContain('销售额');
    expect(html).toContain('10元');
    expect(html).toContain('利润');
  });

  it('custom tooltipFormatter receives (params, chartData) and its result is used', () => {
    const tooltipFormatter = vi.fn(() => 'CUSTOM-TOOLTIP');
    renderStackedBar({ tooltipFormatter });
    const option = lastOption();
    const params = [{ axisValueLabel: '一月', seriesName: 'a', value: 10 }];
    const html = option.tooltip.formatter(params);
    expect(html).toBe('CUSTOM-TOOLTIP');
    expect(tooltipFormatter).toHaveBeenCalledTimes(1);
    const [receivedParams, receivedRows] = tooltipFormatter.mock.calls[0];
    expect(receivedParams).toEqual(params);
    expect(receivedRows).toEqual(ROWS);
  });

  it('horizontal barOrientation flips axes (x=value, y=category inverse)', () => {
    renderStackedBar({ barOrientation: 'horizontal' });
    const option = lastOption();
    expect(option.xAxis.type).toBe('value');
    expect(option.yAxis.type).toBe('category');
    expect(option.yAxis.inverse).toBe(true);
    expect(option.yAxis.data).toEqual(['一月', '二月']);
  });

  it('empty state does not render the chart icon', () => {
    const { container } = renderStackedBar({ data: [] });
    expect(container.textContent).toContain('No data');
    expect(container.textContent).not.toContain('📊');
  });

  it('vertical orientation keeps category on the x axis', () => {
    renderStackedBar();
    const option = lastOption();
    expect(option.xAxis.type).toBe('category');
    expect(option.xAxis.data).toEqual(['一月', '二月']);
    expect(option.yAxis.type).toBe('value');
  });

  it('supports a default bar cursor, disabled legend selection and a centered confined tooltip', () => {
    renderStackedBar({
      stackedBarCursor: 'default',
      stackedBarLegend: { selectedMode: false },
      stackedBarTooltipPosition: 'center',
      stackedBarTooltipTriggerOn: 'mousemove',
    });
    const option = lastOption();
    expect(option.series.every((series) => series.cursor === 'default')).toBe(true);
    expect(option.legend.selectedMode).toBe(false);
    expect(option.tooltip.triggerOn).toBe('mousemove');
    expect(option.tooltip.appendToBody).toBe(false);
    expect(option.tooltip.confine).toBe(true);
    expect(option.tooltip.position(null, null, null, null, { viewSize: [300, 200], contentSize: [100, 80] })).toEqual([100, 60]);
  });

  it('defaults series emphasis focus to series and supports opting out with none', () => {
    renderStackedBar();
    expect(lastOption().series.every((series) => series.emphasis?.focus === 'series')).toBe(true);

    renderStackedBar({ stackedBarEmphasisFocus: 'none' });
    expect(lastOption().series.every((series) => series.emphasis?.focus === 'none')).toBe(true);
  });
});

describe('EChartsChartRenderer additionalStats textField / signed colors', () => {
  const statsContainer = (container: HTMLElement) => {
    const el = container.querySelector('.chart-additional-stats');
    expect(el).toBeTruthy();
    return el as HTMLElement;
  };

  it('textField shows the first row pre-formatted text instead of the sum', () => {
    const rows = [
      { name: '一月', a: 10, b: 4, txt: '+12.3%' },
      { name: '二月', a: 20, b: 6, txt: '+12.3%' },
    ];
    const { container } = renderStackedBar(
      { additionalStats: [{ field: 'a', label: '同比', textField: 'txt' }] },
      rows
    );
    expect(statsContainer(container).textContent).toContain('+12.3%');
    expect(statsContainer(container).textContent).toContain('同比');
  });

  it('allows an empty additional stats label suffix', () => {
    const { container } = renderStackedBar({
      additionalStats: [{ field: 'a', label: '同比' }],
      additionalStatsLabelSuffix: '',
    });
    expect(statsContainer(container).querySelector('[data-stat-label]')?.textContent).toBe('同比');
  });

  it('signed mode colors a positive sum with signedUpColor and keeps the legend square on the series color', () => {
    const { container } = renderStackedBar({
      additionalStats: [{ field: 'a', colorMode: 'signed' }],
      additionalStatsShowLegendSquare: true,
    });
    const stat = statsContainer(container).querySelector('[data-stat-value]') as HTMLElement;
    expect(stat).toHaveStyle({ color: '#16a34a' });
    const square = statsContainer(container).querySelector(
      'span[style*="background-color"]'
    ) as HTMLElement;
    expect(square).toHaveStyle({ backgroundColor: '#111111' });
  });

  it('signed mode colors a negative sum with signedDownColor', () => {
    const rows = [
      { name: '一月', a: -10, b: 4 },
      { name: '二月', a: -20, b: 6 },
    ];
    const { container } = renderStackedBar(
      { additionalStats: [{ field: 'a', colorMode: 'signed' }] },
      rows
    );
    const stat = statsContainer(container).querySelector('[data-stat-value]') as HTMLElement;
    expect(stat).toHaveStyle({ color: '#dc2626' });
  });

  it('signed mode keeps the neutral series color when the value is zero', () => {
    const rows = [
      { name: '一月', a: 5, b: 4 },
      { name: '二月', a: -5, b: 6 },
    ];
    const { container } = renderStackedBar(
      { additionalStats: [{ field: 'a', colorMode: 'signed' }] },
      rows
    );
    const stat = statsContainer(container).querySelector('span[style*="color"]') as HTMLElement;
    expect(stat).toHaveStyle({ color: '#111111' });
  });

  it('signed mode honors custom signedUpColor/signedDownColor', () => {
    const { container } = renderStackedBar({
      additionalStats: [
        { field: 'a', colorMode: 'signed', signedUpColor: '#00ff00', signedDownColor: '#ff0000' },
      ],
    });
    const stat = statsContainer(container).querySelector('[data-stat-value]') as HTMLElement;
    expect(stat).toHaveStyle({ color: '#00ff00' });
  });

  it('signField takes priority over the aggregated stat value', () => {
    const rows = [
      { name: '一月', a: 10, b: 4, delta: -1 },
      { name: '二月', a: 20, b: 6, delta: -2 },
    ];
    const { container } = renderStackedBar(
      { additionalStats: [{ field: 'a', colorMode: 'signed', signField: 'delta' }] },
      rows
    );
    // sum(a) = 30 > 0, but aggregated signField delta = -3 < 0 → down color
    const stat = statsContainer(container).querySelector('[data-stat-value]') as HTMLElement;
    expect(stat).toHaveStyle({ color: '#dc2626' });
  });

  it('textField + signField: sign comes from the first row signField value', () => {
    const rows = [
      { name: '一月', a: 10, b: 4, txt: '12.3%', delta: '-0.5' },
      { name: '二月', a: 20, b: 6, txt: '12.3%', delta: '0.8' },
    ];
    const { container } = renderStackedBar(
      {
        additionalStats: [
          { field: 'summary', textField: 'txt', colorMode: 'signed', signField: 'delta' },
        ],
      },
      rows
    );
    const stat = statsContainer(container).querySelector('[data-stat-value]') as HTMLElement;
    expect(stat).toHaveStyle({ color: '#dc2626' });
    expect(statsContainer(container).textContent).toContain('12.3%');
  });

  it('unparseable textField content stays neutral (series color)', () => {
    const rows = [
      { name: '一月', a: 10, b: 4, txt: 'N/A' },
      { name: '二月', a: 20, b: 6, txt: 'N/A' },
    ];
    const { container } = renderStackedBar(
      { additionalStats: [{ field: 'a', textField: 'txt', colorMode: 'signed' }] },
      rows
    );
    const stat = statsContainer(container).querySelector('span[style*="color"]') as HTMLElement;
    expect(stat).toHaveStyle({ color: '#111111' });
  });

  it('default colorMode=series keeps the series color regardless of sign', () => {
    const rows = [
      { name: '一月', a: -10, b: 4 },
      { name: '二月', a: -20, b: 6 },
    ];
    const { container } = renderStackedBar(
      { additionalStats: [{ field: 'a' }] },
      rows
    );
    const stat = statsContainer(container).querySelector('span[style*="color"]') as HTMLElement;
    expect(stat).toHaveStyle({ color: '#111111' });
  });

  it('supports fixed text colors without changing the legend square color', () => {
    const { container } = renderStackedBar({
      additionalStats: [{ field: 'a', color: '#171717' }],
      additionalStatsShowLegendSquare: true,
    });
    const item = statsContainer(container).querySelector(':scope > span');
    expect(item).toHaveStyle({ color: '#171717' });
    expect(item?.querySelector('[data-stat-value]')).toHaveStyle({ color: '#171717' });
    expect(item?.querySelector('span')).toHaveStyle({ backgroundColor: '#111111' });
  });
});

describe('EChartsChartRenderer stackedBar native formatters', () => {
  it('formats axis ticks and rich total labels using raw rows', () => {
    renderStackedBar({
      stackedBarAxisFormatter: (value: number, maxValue: number) => `${value}/${maxValue}`,
      stackedBarGrid: { left: 0, right: 0, top: 24, bottom: 28 },
      stackedBarLegend: { left: 0, itemGap: 10.5, itemWidth: 10.5, itemHeight: 10.5, textStyle: { color: '#64748b', fontSize: 12 } },
      stackedBarMaxWidth: 44,
      stackedBarTooltipExtraCssText: 'padding:5.25px 8.75px;',
      stackedBarTooltipTextStyle: { fontSize: 11 },
      stackedBarAxisMin: 0,
      stackedBarAxisLineVisible: false,
      stackedBarAxisTickVisible: false,
      stackedBarLabelFormatter: ({ dataIndex, value }: { dataIndex: number; value: number }, rows: Record<string, unknown>[]) => ({
        text: `{amount|${value}}\n{delta|${rows[dataIndex].b}}`,
        rich: { amount: { color: '#6366f1' }, delta: { color: '#16a34a' } },
      }),
    });
    const option = lastOption();
    expect(option.yAxis.axisLabel.formatter(100)).toBe('100/26');
    expect(option.tooltip.extraCssText).toBe('padding:5.25px 8.75px;');
    expect(option.tooltip.textStyle.fontSize).toBe(11);
    expect(option.grid).toMatchObject({ left: 0, right: 0, top: 24, bottom: 28 });
    expect(option.legend).toMatchObject({ left: 0, itemGap: 10.5, itemWidth: 10.5, itemHeight: 10.5 });
    expect(option.legend.textStyle).toMatchObject({ color: '#64748b', fontSize: 12 });
    expect(option.series[0].barMaxWidth).toBe(44);
    expect(option.xAxis.axisLine.show).toBe(false);
    expect(option.xAxis.axisTick.show).toBe(false);
    expect(option.yAxis.axisLine.show).toBe(false);
    expect(option.yAxis.axisTick.show).toBe(false);
    expect(option.yAxis.min).toBe(0);
    expect(option.series[0].data[0]).toBe(10);
    expect(option.series[1].data[0]).toMatchObject({
      value: 4,
      label: {
        formatter: '{amount|14}\n{delta|4}',
        rich: { amount: { color: '#6366f1' }, delta: { color: '#16a34a' } },
      },
    });
  });
});
