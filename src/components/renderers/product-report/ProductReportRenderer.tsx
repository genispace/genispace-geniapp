import React, { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '@genispace/shared-utils';
import { Skeleton } from '../../skeleton';
import { ChevronUp, ChevronDown, BarChart3, Table as TableIcon, Filter as FilterIcon, X as XIcon } from 'lucide-react';
import type { DatabaseDataSourceConfig } from '@/types/databaseDataSource';
import type { ComponentParameterConfig } from '@/types/parameters';
import { useComponentCommunication } from '@/hooks/useComponentCommunication';
import { useWorkbenchConfigLocale } from '@/contexts/WorkbenchConfigLocaleContext';
import { resolveBilingualText, type BilingualText } from '@/utils/workbenchDisplayLocale';
import { useBoundRows } from '../data/useBoundRows';
import type {
  ProductReportConfig,
  ProductReportViewMode,
  ReportColumn,
  DimensionConfig,
  SummaryCardConfig,
  SummaryCardSub,
  TopSummaryEntry,
} from '@/types/productReport';
import RangeSliderField from '../shared/RangeSliderField';
import {
  buildRangeChipText,
  isRangeEmpty,
  normalizeRange,
  rangeToParams,
  type RangeValue,
} from '../shared/rangeSliderUtils';
import { renderReportCell, resolveFieldByLang, formatReportValue, ReportCard } from '../product-detail/productCellRender';
import { useMobileViewport } from '@/hooks/useMobileViewport';
import { useMobileFlowLayout } from '@/mobile/mobileFlowLayoutContext';
import { useStickyHeaderClone } from '../shared/useStickyHeaderClone';
import { useStickyFooterClone } from '../shared/useStickyFooterClone';
import { evaluateVisibleWhen } from '@/utils/visibleWhen';
import { useVisibleWhenContext } from '@/hooks/useVisibleWhenContext';

// Sort UX (task #104, 2026-09-14): header-click debounce before the request fires, and the minimum
// time the skeleton stays up after the table blanks (fast responses must not strobe).
const SORT_DEBOUNCE_MS = 300;
const MIN_SKELETON_MS = 250;

export interface ProductReportRendererProps extends ProductReportConfig {
  id?: string;
  /** Owning page key — scopes tab-back-history stack entries and the restore-event filter
   *  (MultiPageRenderer keeps all pages mounted, so events are double-filtered by pageId+id). */
  pageId?: string;
  databaseDataSourceConfig?: DatabaseDataSourceConfig | null; // primary (e.g. PLU) source
  dimDataSourceConfig?: DatabaseDataSourceConfig | null; // dimension source
  summaryDataSourceConfig?: DatabaseDataSourceConfig | null; // summary cards
  totalRowDataSourceConfig?: DatabaseDataSourceConfig | null; // dimension-tab pinned footer total row (dims flagged showTotalRow)
  componentParameterConfig?: ComponentParameterConfig;
  pageParams?: Record<string, unknown>;
  // Per-role content font sizes (px). Empty → readable defaults; raises tiny text for low-vision users.
  titleFontSize?: number; // page/section title
  valueFontSize?: number; // summary card value
  labelFontSize?: number; // summary card labels, item-count caption, sort/reset buttons, chips
  cellFontSize?: number; // table header + cell text
  badgeFontSize?: number; // dimension tab / sub-tab badges
}

const ProductReportRenderer: React.FC<ProductReportRendererProps> = (props) => {
  const {
    id = 'product-report',
    pageId = 'default',
    databaseDataSourceConfig,
    dimDataSourceConfig,
    summaryDataSourceConfig,
    totalRowDataSourceConfig,
    componentParameterConfig,
    pageParams = {},
    titleFontSize,
    valueFontSize,
    labelFontSize,
    cellFontSize,
    badgeFontSize,
  } = props;
  const titleFs = titleFontSize ?? 16;
  const valueFs = valueFontSize ?? 15;
  const labelFs = labelFontSize ?? 13;
  const cellFs = cellFontSize ?? 13;
  const badgeFs = badgeFontSize ?? 12;
  const { t } = useTranslation('renderers');
  const { language } = useWorkbenchConfigLocale();
  const { isMobile } = useMobileViewport(); // real viewport only — NOT true inside the studio phone frame
  const isMobileFlow = useMobileFlowLayout(); // true on real mobile AND inside the studio phone frame

  // Audit decision 2026-07-07: the SW_DEFAULTS fallback shim was removed — business config must come
  // explicitly from the page JSON (the setup-workbench.js product-page props are already a full config);
  // with config missing, each section renders an empty state that is visible and debuggable.
  const cfg: ProductReportConfig = props;

  const dims = useMemo(() => cfg.dimensions ?? [], [cfg]);
  const summaryCards = cfg.summaryCards ?? [];
  // Per-card visibility (role/user/pageParam rules, same engine as Tabs items) — e.g. the SW
  // discount card hides for store_manager; the remaining cards re-tile since the grid column
  // count below derives from the filtered length.
  const visibleWhenCtx = useVisibleWhenContext(pageParams);
  const visibleSummaryCards = useMemo(
    () => summaryCards.filter((c) => evaluateVisibleWhen(c.visibleWhen, visibleWhenCtx)),
    [summaryCards, visibleWhenCtx]
  );
  const sortOptions = cfg.sortOptions ?? [];
  // Quick-scope pills row (store/national/retail/outlet/city…) — the selected value is injected into
  // the data sources via pillParam (storeScope SQL branches), see scopeExtra below.
  const quickScope = cfg.quickScope;
  const showItemCount = cfg.showItemCount !== false;
  const quickScopePills = quickScope?.pills ?? [];
  const showQuickScope =
    quickScopePills.length > 0 && evaluateVisibleWhen(quickScope?.visibleWhen, visibleWhenCtx);
  const filterKeys = useMemo(() => cfg.filterKeys ?? [], [cfg]);
  // req-1109 #22 quick filter (slow-mover range ruler): entry shows on the primary (product) tab
  // toolbar only; applying injects the qty range into the list and summary datasources
  // (qtyMin/qtyMax, empty string = unbounded), so KPI cards and the sticky total row follow the hits.
  const quickFilter = cfg.quickFilter;
  const quickFilterEnabled = quickFilter?.enabled === true;
  const [qfOpen, setQfOpen] = useState(false);
  const [qtyRange, setQtyRange] = useState<RangeValue | null>(null); // applied range (null = unfiltered)
  const [qfDraft, setQfDraft] = useState<RangeValue>({ min: null, max: null }); // sheet draft
  const qfMinParam = quickFilter?.minParam ?? 'qtyMin';
  const qfMaxParam = quickFilter?.maxParam ?? 'qtyMax';
  const qfParams = useMemo(
    () => (qtyRange ? rangeToParams(qtyRange, qfMinParam, qfMaxParam) : {}),
    [qtyRange, qfMinParam, qfMaxParam],
  );
  const qtySig = qtyRange ? `${qtyRange.min ?? ''}~${qtyRange.max ?? ''}` : '';
  const enabledViews = cfg.enabledViews ?? ['list', 'table'];
  const filterComponentId = cfg.filterComponentId ?? '';
  const primaryKeyField = cfg.primaryKeyField ?? 'plu';
  const dimKeyField = cfg.dimKeyField ?? 'dim_key';
  const title = cfg.title ? resolveBilingualText(cfg.title, language) : '';

  const [primaryKey, setPrimaryKey] = useState(dims[0]?.key ?? '');
  const activeDim: DimensionConfig | undefined = dims.find(d => d.key === primaryKey) ?? dims[0];
  // Per-sub-tab visibility (same engine as summaryCards above) — e.g. the SW e-commerce sub-tab
  // hides for store_manager via a role rule; every consumer below reads the filtered list.
  const visibleSubTabs = useMemo(
    () => (activeDim?.subTabs ?? []).filter(s => evaluateVisibleWhen(s.visibleWhen, visibleWhenCtx)),
    [activeDim, visibleWhenCtx]
  );
  const [subTabKey, setSubTabKey] = useState<string | undefined>(() => {
    const def = visibleSubTabs.find(s => s.key === activeDim?.defaultSubTab);
    return (def ?? visibleSubTabs[0])?.key;
  });
  // When the active subTab is hidden by visibleWhen, fall back to the first visible subTab
  // synchronously during render (same precedent as pageResetSig: React's official
  // "adjusting state during render" pattern), avoiding a one-frame stale request from a useEffect fallback.
  if (visibleSubTabs.length > 0 && !visibleSubTabs.some(s => s.key === subTabKey)) {
    setSubTabKey(visibleSubTabs[0].key);
  }
  const [sortKey, setSortKey] = useState(sortOptions[0]?.key ?? '');
  const [sortAsc, setSortAsc] = useState((sortOptions[0]?.defaultDir ?? 'desc') === 'asc');
  const [viewMode, setViewMode] = useState<ProductReportViewMode>(cfg.defaultViewMode ?? enabledViews[0] ?? 'table');
  // Server-side pagination: rows/limit/offset go to the /data endpoint, which returns the true COUNT(*)
  // total. pageSize is configurable (page JSON); 20 is a readable default for both mobile and desktop.
  const pageSize = cfg.pageSize && cfg.pageSize > 0 ? cfg.pageSize : 20;
  const [page, setPage] = useState(1);

  const isPrimary = activeDim?.source === 'primary';
  // Quick-scope pills render as the primary dimension's sub-tab row — same SubTabs look as the
  // store/category second-level tabs. Other dims keep their own subTabs; when this row isn't
  // visible the sort buttons fall back to the count row below.
  const showScopeSubTab = showQuickScope && isPrimary;

  const [, forceTick] = useReducer((x: number) => x + 1, 0);
  const pname = (k: string) => `${filterComponentId}_${k}`;
  const emitNames = useMemo(() => filterKeys.map(f => `${filterComponentId}_${f.key}`), [filterComponentId, filterKeys]);
  const detailEmit = cfg.detailNav?.emitParam;
  // Quick-scope pill selection rides the cross-page parameter bus (requirement E, 2026-08-05): the pill is
  // emitted as `<componentId>_<pillParam>` (e.g. sw-product-report_storeScope) so navigating to
  // the product detail page and back restores the list exactly as left. ⚠️ The key must NOT use the
  // filterComponentId namespace (sw-filter-global_*): ParameterContext's revisit init treats every
  // param whose first segment contains "filter" as FilterPanel-owned and STRIPS it before the panel
  // remounts (isFilterPanelParameter) — FilterPanel's own params survive via the panel's re-emit, a
  // pill has no such re-emitter, so it must live under this component's own id instead. Stale/
  // unknown values (config changed) fall back to the first pill. HQ (pills hidden) never touches
  // the bus — requests stay byte-identical to before.
  const scopeParam = quickScope?.pillParam ?? '';
  const scopeBusKey = scopeParam ? `${id}_${scopeParam}` : '';
  // Date/period keys the page bus drives (e.g. sw-filter-global_periodStart/End). Listening here lets a
  // date change re-render this orchestrator so paging resets to page 1 (see resetSig below).
  const dateKeys = useMemo(() => componentParameterConfig?.listenToParameters ?? [], [componentParameterConfig?.listenToParameters]);
  const comm = useComponentCommunication({
    componentId: `${id}-filters`,
    emitParameters: [...emitNames, ...(showQuickScope && scopeBusKey ? [scopeBusKey] : []), ...(detailEmit ? [detailEmit] : [])],
    listenParameters: useMemo(() => [...emitNames, ...dateKeys], [emitNames, dateKeys]),
    onParameterChange: () => forceTick(),
    autoCleanup: true,
  });
  const [scopeKey, setScopeKeyState] = useState(() => {
    const fallback = quickScopePills[0]?.value ?? '';
    if (!showQuickScope || !scopeBusKey) return fallback;
    const v = comm.getCurrentParameter(scopeBusKey);
    const s = typeof v === 'string' ? v : '';
    return quickScopePills.some(p => p.value === s) ? s : fallback;
  });
  const setScopeKey = (v: string) => {
    setScopeKeyState(v);
    if (showQuickScope && scopeBusKey) comm.emit(scopeBusKey, v);
  };
  const getStr = (k: string): string => {
    const v = comm.getCurrentParameter(pname(k));
    // Multi-select params travel as first-class arrays (2026-07-03 array-params migration); the
    // ProductReport consumes them as CSV, so fold arrays back to a comma string. Without this, a
    // multi-select value (storeIds / categories / …) reads as '' → filterKeyHash never changes →
    // list & summary cards never refetch on filter change.
    if (Array.isArray(v)) return v.map(x => String(x)).filter(Boolean).join(',');
    return typeof v === 'string' ? v : (v == null ? '' : String(v));
  };
  const getCsv = (k: string): string[] => getStr(k).split(',').map(s => s.trim()).filter(Boolean);

  const filterVals: Record<string, string> = {};
  for (const fk of filterKeys) filterVals[fk.key] = getStr(fk.key);
  const filterKeyHash = filterKeys.map(fk => filterVals[fk.key]).join('|');

  // Reset to page 1 whenever the result-set identity changes (filters / date / sort / active dimension).
  // Adjusting state during render (React's documented pattern) resets page BEFORE the row fetch fires, so
  // we never fetch page N of a freshly-changed dataset and then bounce back to page 1.
  const dateKey = dateKeys.map(k => String(comm.getCurrentParameter(k) ?? '')).join('|');
  const displaySig = `${filterKeyHash}|${primaryKey}|${subTabKey ?? ''}|${scopeKey}|${dateKey}|${qtySig}`;
  const sortSig = `${sortKey}|${sortAsc}`;
  // Sort debounce (task #104): a header click flips the arrow and blanks the table to the skeleton
  // SAME FRAME (tableSig below), but the request params wait SORT_DEBOUNCE_MS — a click burst
  // (column hopping, asc/desc toggling) restarts the timer and fires exactly one query with the
  // final sort. A displaySig flip (filter/dimension/scope/date change) flushes a pending debounce
  // immediately, so that query carries the latest sort instead of firing a stale-sort query first.
  const [debouncedSort, setDebouncedSort] = useState({ key: sortKey, asc: sortAsc });
  const sortDebouncing = debouncedSort.key !== sortKey || debouncedSort.asc !== sortAsc;
  useEffect(() => {
    if (!sortDebouncing) return;
    const t = setTimeout(() => setDebouncedSort({ key: sortKey, asc: sortAsc }), SORT_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [sortKey, sortAsc, sortDebouncing]);
  const [sortFlushSig, setSortFlushSig] = useState(displaySig);
  if (sortFlushSig !== displaySig) {
    setSortFlushSig(displaySig);
    if (sortDebouncing) setDebouncedSort({ key: sortKey, asc: sortAsc });
  }
  // resetSig rides the DEBOUNCED sort: the page-1 reset lands in the same render as the sort-param
  // change, so the debounce settle fires a single query (new sort + page 1) — never a stale-sort one.
  const resetSig = `${filterKeyHash}|${primaryKey}|${subTabKey ?? ''}|${debouncedSort.key}|${debouncedSort.asc}|${scopeKey}|${dateKey}|${qtySig}`;
  const [pageResetSig, setPageResetSig] = useState(resetSig);
  if (resetSig !== pageResetSig) {
    setPageResetSig(resetSig);
    setPage(1);
  }
  // Table identity INCLUDES sort (task #104): a sort click blanks the rows accumulator during render,
  // so the skeleton shows while the re-sorted page 1 loads — the same loading shape as a filter
  // change. displaySig still EXCLUDES sort: the footer total / TopN subtitle aggregates don't change
  // with sorting and must not blank on a re-sort.
  const tableSig = `${displaySig}|${sortSig}`;

  const { dimension, groupBy } = useMemo((): { dimension: string; groupBy: string } => {
    if (!activeDim || activeDim.source === 'primary') return { dimension: '', groupBy: '' };
    const sub = visibleSubTabs.find(s => s.key === subTabKey);
    return {
      dimension: sub?.dimension ?? activeDim.dimension ?? '',
      groupBy: sub?.groupBy ?? activeDim.groupBy ?? '',
    };
  }, [activeDim, subTabKey, visibleSubTabs]);

  // Request params ride the DEBOUNCED sort; the header arrow rides the immediate one (uiSortField).
  const sortField = sortOptions.find(o => o.key === debouncedSort.key)?.field ?? '';
  const sortDir = debouncedSort.asc ? 'asc' : 'desc';
  const uiSortField = sortOptions.find(o => o.key === sortKey)?.field ?? '';
  // Server-side pagination + sorting: page/limit drive the endpoint's LIMIT/OFFSET (auto-wrapped for
  // enablePagination datasources), sortField/sortDir feed the SQL's dynamic ORDER BY. All params sit at
  // the top level of the request body (the /data endpoint reads params flat).
  // Quick-scope pills: inject the selected store scope into every data source (only when the
  // pills are visible — HQ requests stay byte-identical to before). scopeKey sits in resetSig/
  // displaySig above, so switching a pill resets to page 1 and refetches like a filter change.
  const scopeExtra = showQuickScope && scopeParam ? { [scopeParam]: scopeKey } : {};
  const rowsExtra = useMemo(
    () => ({
      ...filterVals,
      ...scopeExtra,
      ...qfParams,
      ...(isPrimary ? {} : { dimension, groupBy }),
      sortField,
      sortDir,
      page,
      limit: pageSize,
    }),
    [filterKeyHash, isPrimary, dimension, groupBy, sortField, sortDir, page, pageSize, scopeKey, scopeParam, showQuickScope, qfParams],
  );
  const summaryExtra = useMemo(
    () => ({ ...filterVals, ...scopeExtra, ...qfParams }),
    [filterKeyHash, scopeKey, scopeParam, showQuickScope, qfParams],
  );

  // total = true COUNT(*) across all pages (endpoint pagination.total); rawRows is the current page only.
  const { rows: rawRows, loading, total } = useBoundRows(
    isPrimary ? databaseDataSourceConfig : dimDataSourceConfig,
    componentParameterConfig, pageParams, `${id}-rows`, 'product-rows', rowsExtra,
  );
  const { rows: sumRows } = useBoundRows(summaryDataSourceConfig, componentParameterConfig, pageParams, `${id}-sum`, 'product-summary', summaryExtra);
  const summary = sumRows[0];

  // Pinned footer total row (2026-08-28 task#44 req 3): only on dimension tabs flagged showTotalRow
  // (SW: category/season/series). Bound to a separate single-row total datasource fed with the same
  // filters + dimension/groupBy, so the total equals the sum of the table's rows regardless of
  // pagination/sorting (server-side paging means the client never sees the full row set).
  const showTotalRow = !isPrimary && activeDim?.showTotalRow === true;
  const totalExtra = useMemo(
    () => ({ ...filterVals, ...scopeExtra, dimension, groupBy }),
    [filterKeyHash, dimension, groupBy, scopeKey, scopeParam, showQuickScope],
  );
  const { rows: totalRows, loading: totalLoading } = useBoundRows(
    showTotalRow ? totalRowDataSourceConfig : undefined,
    componentParameterConfig, pageParams, `${id}-total`, 'product-dim-total', totalExtra,
  );
  // Stale-data guard (2026-09-01 task#44 follow-up): mirrors the main rows' acc pattern above.
  // The footer must never show a previous result set's totals — e.g. a store-scope switch whose
  // new rows are all '—' (LY NULL) while the footer still shows the old scope's 105.0%.
  // A displaySig flip blanks the footer DURING RENDER (loading only flips in the post-paint
  // effect, too late); the completion effect then commits the fresh row only if the result set
  // is still current (a superseded completion is dropped, same as the rows acc).
  const [totalAcc, setTotalAcc] = useState<{ sig: string; row: Record<string, unknown> | undefined }>(
    { sig: displaySig, row: undefined },
  );
  if (totalAcc.sig !== displaySig) setTotalAcc({ sig: displaySig, row: undefined });
  useEffect(() => {
    if (totalLoading) return; // refetch in flight — keep the blank from the render-time reset
    const row = showTotalRow ? totalRows[0] : undefined;
    // Identity bail-out: committing an unchanged row would re-render with a fresh totalRows
    // reference (rows arrays are re-created per render in some feeds), firing this effect again
    // forever — an unbounded render↔effect loop.
    setTotalAcc(prev => (prev.sig !== displaySig || prev.row === row ? prev : { sig: displaySig, row }));
  }, [totalLoading, totalRows, displaySig, showTotalRow]);
  const totalRow = totalAcc.sig === displaySig ? totalAcc.row : undefined;

  // TopN header subtitle (2026-09-08 task #92, ex-#60): same wrap-aggregate pattern as the footer
  // total row above, slot moved to a second line under each column title. Keyed by dimension key —
  // tabs without an entry (store/category/season on SW) neither fetch nor render. Fixed ranking by
  // sales desc inside the DS; follows the current list scope (filters + quickScope), never pinned.
  const topEntry: TopSummaryEntry | undefined = cfg.topSummary?.entries[activeDim?.key ?? ''];
  const { rows: topRows, loading: topLoading } = useBoundRows(
    topEntry?.dataSourceConfig,
    componentParameterConfig, pageParams, `${id}-topn`, 'product-topn', totalExtra,
  );
  // Stale-data guard mirroring totalAcc: the subtitle must never show a previous result set's values.
  const [topAcc, setTopAcc] = useState<{ sig: string; row: Record<string, unknown> | undefined }>(
    { sig: displaySig, row: undefined },
  );
  if (topAcc.sig !== displaySig) setTopAcc({ sig: displaySig, row: undefined });
  useEffect(() => {
    if (topLoading) return;
    const row = topEntry ? topRows[0] : undefined;
    setTopAcc(prev => (prev.sig !== displaySig || prev.row === row ? prev : { sig: displaySig, row }));
  }, [topLoading, topRows, displaySig, topEntry]);
  const topRow = topAcc.sig === displaySig ? topAcc.row : undefined;
  const headerSub = useMemo(() => {
    if (!topEntry || !topRow) return undefined;
    const values: Record<string, string> = {};
    for (const it of topEntry.items) values[it.field] = formatTopSubValue(topRow[it.valueField], it.format, topRow.currency);
    return { prefix: resolveBilingualText(topEntry.prefix, language), values };
  }, [topEntry, topRow, language]);

  // Dynamic city pill label: union of the authorized stores' home cities (single-row `cities`
  // field). Only fetched while the pills are visible (HQ never requests it); unconfigured / query
  // failure / empty result → fall back to the pill's static label.
  const citiesCfg = showQuickScope ? quickScope?.citiesDataSourceConfig : undefined;
  const { rows: cityRows } = useBoundRows(citiesCfg, componentParameterConfig, pageParams, `${id}-cities`, 'product-scope-cities');
  const cityPillValue = quickScope?.cityPillValue ?? 'city';
  const citiesText = String(cityRows[0]?.cities ?? '').trim();
  const cityPillLabel =
    citiesText && quickScope?.cityLabelTemplate
      ? quickScope.cityLabelTemplate.replace('{{cities}}', citiesText)
      : null;

  const keyField = isPrimary ? primaryKeyField : dimKeyField;
  // Guard against rendering rows from the other source mid-switch (key absent).
  const stale = rawRows.length > 0 && !(keyField in rawRows[0]);

  const addToken = (k: string, key: string) => comm.emit(pname(k), [...new Set([...getCsv(k), key])].join(','));

  // Server-side "load more": each page fetch REPLACES rawRows with just that page, so accumulate pages
  // here. The accumulator blanks during render (mirroring the page reset) whenever tableSig flips —
  // filters/date/dimension AND (since task #104) sort: a re-sort shows the skeleton, then the
  // completion edge below fills in the re-sorted page 1.
  const blankedAtRef = useRef(Date.now());
  // True while a fast completion is being held back to honour MIN_SKELETON_MS — keeps the skeleton
  // branch up (loading already flipped false) instead of flashing the empty state.
  const [dwellHold, setDwellHold] = useState(false);
  const [acc, setAcc] = useState<{ sig: string; rows: Record<string, unknown>[]; loadedPage: number }>(
    { sig: tableSig, rows: [], loadedPage: 0 },
  );
  if (acc.sig !== tableSig) {
    blankedAtRef.current = Date.now();
    setAcc({ sig: tableSig, rows: [], loadedPage: 0 });
  }
  // Append only on a load COMPLETION (loading true→false edge). Otherwise the effect could fire right
  // after tableSig flips — while rawRows still holds the PREVIOUS result set and loading hasn't turned
  // true yet — and append stale rows as "page 1" of the new set. A completion landing while a sort
  // debounce is pending is dropped outright: that query predates the pending sort.
  const prevLoadingRef = useRef(loading);
  useEffect(() => {
    const wasLoading = prevLoadingRef.current;
    prevLoadingRef.current = loading;
    if (loading || !wasLoading) return;          // act only on the true→false completion edge
    if (sortDebouncing) return;                  // stale completion from before the pending sort
    if (stale || rawRows.length === 0) return;
    const applyCommit = () => setAcc(prev => {
      if (prev.sig !== tableSig) return prev;    // completion for a superseded result set
      if (prev.loadedPage >= page) return prev;  // this page already accumulated
      return { sig: tableSig, rows: page <= 1 ? rawRows : [...prev.rows, ...rawRows], loadedPage: page };
    });
    // Minimum skeleton dwell: after a blank, keep the skeleton up at least MIN_SKELETON_MS so fast
    // responses don't strobe (dwellHold holds the skeleton branch while loading is already false).
    // The deferred commit is deliberately NOT cancelled on effect re-runs — rawRows gets a fresh
    // identity per render in some feeds, which would clear the timer before it ever fires;
    // applyCommit's sig guard drops the commit if the result set has moved on by then.
    // Load-more appends (rows already on screen) commit instantly.
    const elapsed = Date.now() - blankedAtRef.current;
    if (acc.rows.length === 0 && elapsed < MIN_SKELETON_MS) {
      setDwellHold(true);
      setTimeout(() => { setDwellHold(false); applyCommit(); }, MIN_SKELETON_MS - elapsed);
      return;
    }
    applyCommit();
  }, [loading, rawRows, stale, page, tableSig, sortDebouncing, acc.rows.length]);
  const view = acc.sig === tableSig ? acc.rows : [];

  const handleSortBtn = (key: string) => {
    if (sortKey === key) setSortAsc(v => !v);
    else { setSortKey(key); const o = sortOptions.find(s => s.key === key); setSortAsc((o?.defaultDir ?? 'desc') === 'asc'); }
  };
  // Column-header sorting: headers map to sortOptions via field === column.dataIndex.
  const handleSortField = (field: string) => {
    const o = sortOptions.find(s => s.field === field);
    if (o) handleSortBtn(o.key);
  };

  // Tab back-history (task #80, opt-in via cfg.tabBackHistory + the workbench-level
  // floatingBackButton gate): before a user-driven tab switch, push the CURRENT selection onto
  // the shared nav stack through the workbench-component-tab-push event (in view mode this
  // renderer runs in the geniapp bundle — never import the nav store directly, that instance
  // is a different module). The floating back button pops the entry and answers with
  // workbench-component-tab-back (listener below). The render-time subTab fallback above is
  // NOT a user switch and never pushes.
  const tabBackHistory = Boolean(cfg.tabBackHistory);
  const pushTabHistory = useCallback((next: { primaryKey: string; subTabKey?: string }) => {
    if (!tabBackHistory) return;
    if (primaryKey === next.primaryKey && subTabKey === next.subTabKey) return; // no-op switch
    window.dispatchEvent(new CustomEvent('workbench-component-tab-push', {
      detail: { pageId, componentId: id, state: { primaryKey, subTabKey } },
    }));
  }, [tabBackHistory, primaryKey, subTabKey, pageId, id]);

  // Restore answer to the floating back button: set the selection directly — NOT via
  // changePrimaryTab, which would reset the sub-tab to defaultSubTab and lose the exact state.
  useEffect(() => {
    if (!tabBackHistory) return;
    const handler = (event: Event) => {
      const detail = (event as CustomEvent).detail as
        { pageId?: string; componentId?: string; state?: { primaryKey: string; subTabKey?: string } } | undefined;
      if (!detail?.state || detail.pageId !== pageId || detail.componentId !== id) return;
      setPrimaryKey(detail.state.primaryKey);
      setSubTabKey(detail.state.subTabKey);
    };
    window.addEventListener('workbench-component-tab-back', handler);
    return () => window.removeEventListener('workbench-component-tab-back', handler);
  }, [tabBackHistory, pageId, id]);

  const changePrimaryTab = (k: string) => {
    const d = dims.find(x => x.key === k);
    // Land on the filtered visible subTabs: a hidden defaultSubTab also falls back to the first visible item.
    const vis = (d?.subTabs ?? []).filter(s => evaluateVisibleWhen(s.visibleWhen, visibleWhenCtx));
    const nextSub = (vis.find(s => s.key === d?.defaultSubTab) ?? vis[0])?.key;
    pushTabHistory({ primaryKey: k, subTabKey: nextSub });
    // req-1109 #22: the quick filter serves the product tab only — auto-clear on switching to a
    // dimension tab (the entry hides at the same time).
    if (d && d.source !== 'primary' && qtyRange) setQtyRange(null);
    setPrimaryKey(k);
    setSubTabKey(nextSub);
  };

  // req-1109 #22 quick filter handlers: apply (normalize; empty range = clear), clear, open the
  // sheet (draft echoes the applied value).
  const applyQuickFilter = () => {
    const norm = normalizeRange(qfDraft);
    setQtyRange(isRangeEmpty(norm) ? null : norm);
    setQfOpen(false);
  };
  const clearQuickFilter = () => {
    setQtyRange(null);
    setQfDraft({ min: null, max: null });
  };
  const openQuickFilter = () => {
    setQfDraft(qtyRange ?? { min: null, max: null });
    setQfOpen(true);
  };
  const qfLabel = quickFilter?.label ? resolveBilingualText(quickFilter.label, language) : t('product_report.quick_filter', 'Quick Filter');
  const qfMetric = quickFilter?.metricLabel ? resolveBilingualText(quickFilter.metricLabel, language) : t('product_report.quick_filter_metric', 'Qty');
  const qfUnit = quickFilter?.unit ? resolveBilingualText(quickFilter.unit, language) : t('product_report.quick_filter_unit', 'pcs');
  const qfPlaceholder = quickFilter?.inputPlaceholder ? resolveBilingualText(quickFilter.inputPlaceholder, language) : t('product_report.quick_filter_placeholder', 'Any');
  // No default footer hint (comment 9274): the ruler is self-explanatory; config may still set one
  const qfHint = quickFilter?.hint ? resolveBilingualText(quickFilter.hint, language) : undefined;

  const handleSubTabChange = (k: string) => {
    pushTabHistory({ primaryKey, subTabKey: k });
    setSubTabKey(k);
  };

  const handleDimClick = (row: Record<string, unknown>) => {
    const key = String(row[dimKeyField] ?? '');
    if (!key || !activeDim) return;
    const sub = visibleSubTabs.find(s => s.key === subTabKey);
    const drill = sub?.drill ?? activeDim.drill;
    if (!drill) return;
    if (drill.mode === 'set') comm.emit(pname(drill.emitParam), key);
    else addToken(drill.emitParam, key);
    const then = drill.then ?? { type: 'none' };
    if (then.type === 'primaryTab') changePrimaryTab(then.key);
    else if (then.type === 'subTab') handleSubTabChange(then.key);
  };

  const resolveDetailTitle = (row: Record<string, unknown>, titleField: BilingualText | string | undefined): string => {
    if (!titleField) return '';
    if (typeof titleField === 'string') return resolveFieldByLang(row, titleField, language);
    const fieldName = (language.startsWith('zh') ? titleField.zh : titleField.en) ?? titleField.zh ?? titleField.en;
    return fieldName ? String(row[fieldName] ?? '') : '';
  };

  const handlePrimaryClick = (row: Record<string, unknown>) => {
    const dn = cfg.detailNav;
    const idVal = dn ? String(row[dn.idField] ?? '') : '';
    if (!dn || !idVal) return;
    if (dn.emitParam) comm.emit(dn.emitParam, idVal);
    if (dn.pageId) {
      // Requirement E (2026-08-05): when quickScope pills are visible, carry the current pill
      // (storeScope) along with the navigation into the detail page. The detail page's data-source
      // SQL all has a {{storeScope}} branch, and config parameters handle the page-param → SQL mapping.
      // The current-store pill needs no extra storeIds — the detail page's FilterPanel shares the
      // same sw-filter-global as the list page (cross-page shared), so the store manager's store
      // selection naturally carries over via the sw-filter-global_storeIds parameter.
      const urlParams: Record<string, string> = { [dn.urlParam]: idVal };
      if (showQuickScope && scopeParam && scopeKey) urlParams[scopeParam] = scopeKey;
      window.dispatchEvent(new CustomEvent('workbench-open-tab', {
        detail: { pageId: dn.pageId, navigationTitle: resolveDetailTitle(row, dn.titleField) || idVal, icon: dn.icon, urlParams },
      }));
    }
  };

  const onRowClick = isPrimary ? handlePrimaryClick : handleDimClick;
  const count = total; // total items across all pages (COUNT(*) from the endpoint)
  const scrollRef = useRef<HTMLDivElement | null>(null);

  // Load-more: more rows exist while the accumulated count is below the true total. loadMore only advances
  // once the current page has landed (loadedPage === page), so a burst of scroll events (or taps) can't
  // queue several heavy queries at once.
  const hasMore = total > 0 && view.length < total;
  const loadMore = useCallback(() => {
    if (loading || acc.loadedPage !== page || view.length >= total) return;
    setPage(p => p + 1);
  }, [loading, acc.loadedPage, page, view.length, total]);
  const loadMoreRef = useRef(loadMore);
  loadMoreRef.current = loadMore;
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!hasMore) return;
    const el = sentinelRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    // Fire ~200px before the sentinel is visible so the next page is fetching before the user hits bottom.
    const io = new IntersectionObserver(
      entries => { if (entries.some(e => e.isIntersecting)) loadMoreRef.current(); },
      { rootMargin: '200px' },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [hasMore, view.length]);

  const cardLayout = isPrimary ? cfg.listCard?.primary : cfg.listCard?.dimension;
  const freezeFirstColumn = !!cfg.freezeFirstColumn;
  // Flow flag (not viewport) so the studio phone frame previews the real-mobile pinned header.
  const stickyHeader = isMobileFlow && freezeFirstColumn;
  // Fields hidden for the active dimension (e.g. store dims have no store-level stock → hide stock cols).
  const hiddenFields = useMemo(
    () => new Set<string>(isPrimary ? [] : activeDim?.hiddenFields ?? []),
    [isPrimary, activeDim],
  );
  const allColumns = (isPrimary ? cfg.tableColumns?.primary : cfg.tableColumns?.dimension) ?? [];
  const rawColumns = hiddenFields.size ? allColumns.filter(c => !hiddenFields.has(c.dataIndex)) : allColumns;
  // Per-sub-tab / per-dimension frozen name-column width: dimension tabs share one column config,
  // but name lengths differ per tab (channel vs store), so the width is overridable from the page JSON.
  const activeSub = visibleSubTabs.find(s => s.key === subTabKey);
  const labelColWidth = isPrimary ? undefined : activeSub?.labelWidth ?? activeDim?.labelWidth;
  const widthedColumns = labelColWidth != null && rawColumns.length > 0
    ? [{ ...rawColumns[0], minWidth: labelColWidth, maxWidth: labelColWidth }, ...rawColumns.slice(1)]
    : rawColumns;
  // When freezeFirstColumn is on, guarantee the first column is sticky-left even if the
  // per-column config didn't set it.
  const columns = freezeFirstColumn && widthedColumns.length > 0 && !widthedColumns[0].frozen
    ? [{ ...widthedColumns[0], frozen: true }, ...widthedColumns.slice(1)]
    : widthedColumns;
  const showViewToggle = enabledViews.length > 1;

  // req-1109 #28: primary (product) tab sticky total row — reuses the summary single row (with
  // sales_amt/sales_qty/stock aliases and sku_count); the product cell shows "Total · #hit-count".
  // When the quick filter is active summaryExtra already carries the range params, so this row
  // automatically totals the hits.
  const showPrimaryFooter = isPrimary && cfg.showPrimaryTotalRow === true;
  const reportFooterRow = isPrimary ? (showPrimaryFooter ? summary : undefined) : totalRow;
  const reportFooterLabel = isPrimary
    ? `Total · #${summary?.sku_count ?? '—'}`
    : resolveBilingualText(cfg.totalRowLabel, language) || t('product_report.total', 'Total');
  // req-1109 #21: leading "#" row-index column (table and list views; continuous numbering,
  // renumbered after sorting, "—" on the total row).
  const showRowIndex = cfg.showRowIndex === true;

  return (
    <div className="space-y-3">
      {title && <h2 className="font-semibold text-slate-900 dark:text-neutral-100" style={{ fontSize: titleFs }}>{title}</h2>}

      {visibleSummaryCards.length > 0 && (
        // Narrow flow (real mobile or phone frame): 3 columns — inline template beats any class.
        <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${isMobileFlow ? Math.min(visibleSummaryCards.length, 3) : visibleSummaryCards.length}, minmax(0, 1fr))` }}>
          {visibleSummaryCards.map((c, i) => (
            <SummaryCard
              key={c.key ?? c.field ?? i}
              label={resolveBilingualText(c.label, language)}
              value={formatSummary(summary, c)}
              subs={(c.subs ?? []).map(s => ({ prefix: s.prefix, field: s.field, text: formatSummarySub(summary, s) }))}
              color={c.color}
              labelFontSize={labelFs}
              valueFontSize={valueFs}
            />
          ))}
        </div>
      )}

      <div className="rounded-2xl border border-slate-100 dark:border-neutral-800 bg-white dark:bg-neutral-900 px-3 py-2.5 shadow-sm">
        <div className="flex items-center gap-2">
          <div className="flex flex-1 gap-1.5 overflow-x-auto pb-0.5" style={{ scrollbarWidth: 'none' }}>
            {dims.map(d => (
              <button
                key={d.key} type="button" onClick={() => changePrimaryTab(d.key)}
                style={{ fontSize: badgeFs }}
                className={cn('flex-shrink-0 whitespace-nowrap rounded-full px-3 py-1.5 transition-colors',
                  primaryKey === d.key ? 'bg-indigo-500 text-white' : 'bg-slate-100 text-slate-600 dark:bg-neutral-800 dark:text-neutral-400')}
              >
                {resolveBilingualText(d.label, language)}
              </button>
            ))}
          </div>
          {showViewToggle && (
            <div className="flex flex-shrink-0 rounded-full bg-slate-100 dark:bg-neutral-800 p-0.5">
              {enabledViews.includes('list') && (
                <button type="button" onClick={() => setViewMode('list')}
                  className={cn('rounded-full p-1.5 transition-colors', viewMode === 'list' ? 'bg-white dark:bg-neutral-700 text-indigo-600 dark:text-indigo-300 shadow-sm' : 'text-slate-400 dark:text-neutral-500')}>
                  <BarChart3 className="h-3.5 w-3.5" />
                </button>
              )}
              {enabledViews.includes('table') && (
                <button type="button" onClick={() => setViewMode('table')}
                  className={cn('rounded-full p-1.5 transition-colors', viewMode === 'table' ? 'bg-white dark:bg-neutral-700 text-indigo-600 dark:text-indigo-300 shadow-sm' : 'text-slate-400 dark:text-neutral-500')}>
                  <TableIcon className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          )}
        </div>

        {showScopeSubTab && (
          <SubTabs
            value={scopeKey || quickScopePills[0].value}
            onChange={setScopeKey}
            items={quickScopePills.map(p => ({
              key: p.value,
              label: p.value === cityPillValue && cityPillLabel ? cityPillLabel : resolveBilingualText(p.label, language),
            }))}
            fontSize={badgeFs}
            isMobileFlow={isMobileFlow}
          />
        )}

        {visibleSubTabs.length > 0 && (
          <SubTabs
            value={subTabKey ?? visibleSubTabs[0].key}
            onChange={handleSubTabChange}
            items={visibleSubTabs.map(s => ({ key: s.key, label: resolveBilingualText(s.label, language) }))}
            fontSize={badgeFs}
            isMobileFlow={isMobileFlow}
          />
        )}
      </div>

      {isPrimary && quickFilterEnabled && (
        // req-1109 #22 toolbar entry: white pill styled like the filter button; once applied the
        // pill becomes the active-condition chip (click ✕ to clear).
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={openQuickFilter}
            className={cn('inline-flex items-center gap-1 rounded-full border bg-white dark:bg-neutral-900 px-3 py-1.5 shadow-sm transition-colors',
              qtyRange ? 'border-indigo-300 text-indigo-600 dark:border-indigo-700 dark:text-indigo-300' : 'border-slate-200 text-slate-600 dark:border-neutral-700 dark:text-neutral-300')}
            style={{ fontSize: badgeFs }}
          >
            <FilterIcon className="h-3 w-3" />
            {qtyRange ? `${qfLabel} · ${buildRangeChipText(qtyRange, { metricLabel: qfMetric })}` : `${qfLabel} ⌄`}
            {qtyRange && (
              <span
                role="button"
                aria-label={t('product_report.quick_filter_clear', 'Clear quick filter')}
                className="ml-0.5 inline-flex items-center text-slate-400 hover:text-slate-600 dark:hover:text-neutral-200"
                onClick={(e) => { e.stopPropagation(); clearQuickFilter(); }}
              >
                <XIcon className="h-3 w-3" />
              </span>
            )}
          </button>
        </div>
      )}

      {showItemCount && (
        <div className="flex items-center justify-between">
          <span className={isMobileFlow ? 'flex-shrink-0 whitespace-nowrap text-slate-400 dark:text-neutral-500' : 'text-slate-400 dark:text-neutral-500'} style={{ fontSize: labelFs }}>{t('product_report.item_count', '{{count}} items', { count })}</span>
        </div>
      )}

      {(loading || stale || sortDebouncing || dwellHold) && view.length === 0 ? (
        <div className="space-y-2" aria-busy="true">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="flex items-center gap-3 rounded-2xl border border-slate-100 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-4 shadow-sm">
              <Skeleton className="h-12 w-12 shrink-0 rounded-xl" />
              <div className="min-w-0 flex-1 space-y-2">
                <Skeleton className="h-4" style={{ width: `${50 + ((i * 13) % 35)}%` }} />
                <Skeleton className="h-3 w-1/3" />
              </div>
              <Skeleton className="h-5 w-14 shrink-0" />
            </div>
          ))}
        </div>
      ) : view.length === 0 ? (
        <EmptyState />
      ) : viewMode === 'list' && cardLayout ? (
        <div ref={scrollRef} className="space-y-2 pr-0.5">
          {view.map((row, i) => (
            <div key={String(row[keyField] ?? i)} className="flex items-start gap-2">
              {showRowIndex && (
                <span className="w-5 shrink-0 pt-4 text-right text-[11px] text-slate-400 dark:text-neutral-500" style={{ fontVariantNumeric: 'tabular-nums' }}>{i + 1}</span>
              )}
              <div className="min-w-0 flex-1">
                <ReportCard layout={cardLayout} row={row} language={language} hiddenFields={hiddenFields} onClick={() => onRowClick(row)} />
              </div>
            </div>
          ))}
        </div>
      ) : columns.length > 0 ? (
        <ReportTable columns={columns} rows={view} language={language} keyField={keyField} onRowClick={onRowClick} rowClickColumn={isPrimary ? undefined : 'label'} scrollRef={scrollRef} cellFontSize={cellFs} stickyHeader={stickyHeader}
          headerSub={headerSub}
          showRowIndex={showRowIndex}
          footerRow={reportFooterRow} footerLabel={reportFooterLabel}
          sort={sortOptions.length > 0 ? { fields: sortOptions.map(o => o.field).filter(Boolean), field: uiSortField, asc: sortAsc, onToggle: handleSortField } : undefined} />
      ) : (
        <EmptyState />
      )}

      {hasMore && (
        <div ref={sentinelRef} className="pt-0.5">
          <button
            type="button"
            onClick={() => loadMoreRef.current()}
            disabled={loading}
            className="flex w-full items-center justify-center gap-1.5 rounded-2xl border border-slate-100 dark:border-neutral-800 bg-white dark:bg-neutral-900 py-2.5 text-slate-500 dark:text-neutral-400 shadow-sm transition-colors disabled:opacity-60"
            style={{ fontSize: labelFs }}
          >
            {loading ? (
              <>
                <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-slate-300 border-t-transparent dark:border-neutral-600 dark:border-t-transparent" />
                {t('product_report.loading_more', 'Loading…')}
              </>
            ) : (
              <>
                {t('product_report.load_more', 'Load more')}
                <ChevronDown className="h-3.5 w-3.5" />
              </>
            )}
          </button>
        </div>
      )}

      {qfOpen && (
        // req-1109 #22 bottom sheet: range ruler + custom inputs; no summary block inside the sheet.
        <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label={qfLabel}>
          <div className="absolute inset-0 bg-black/40" onClick={() => setQfOpen(false)} />
          <div className="absolute inset-x-0 bottom-0 mx-auto w-full max-w-lg rounded-t-2xl bg-white dark:bg-neutral-900 px-4 pb-6 pt-2 shadow-xl">
            <div className="mx-auto mb-2 h-1 w-10 rounded-full bg-slate-200 dark:bg-neutral-700" />
            <div className="mb-1 flex items-center justify-between">
              <span className="font-semibold text-slate-900 dark:text-neutral-100" style={{ fontSize: titleFs }}>{qfLabel}</span>
              <button type="button" aria-label="close" className="text-slate-400 hover:text-slate-600 dark:hover:text-neutral-200" onClick={() => setQfOpen(false)}>
                <XIcon className="h-4 w-4" />
              </button>
            </div>
            <div className="mb-3 text-slate-500 dark:text-neutral-400" style={{ fontSize: labelFs }}>
              {t('product_report.quick_filter_by', 'Filter by qty (pcs) · range ruler + custom input')}
            </div>
            <RangeSliderField
              value={qfDraft}
              onChange={setQfDraft}
              ticks={quickFilter?.ticks}
              metricLabel={qfMetric}
              unit={qfUnit}
              zeroNote={t('product_report.qty_zero_note', '(no sales)')}
              inputPlaceholder={qfPlaceholder}
              hint={qfHint}
            />
            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={() => setQfDraft({ min: null, max: null })}
                className="flex-1 rounded-xl border border-slate-200 py-2 text-slate-600 transition-colors hover:bg-slate-50 dark:border-neutral-700 dark:text-neutral-300 dark:hover:bg-neutral-800"
                style={{ fontSize: labelFs }}
              >
                {t('product_report.reset', 'Reset')}
              </button>
              <button
                type="button"
                onClick={applyQuickFilter}
                className="flex-1 rounded-xl bg-indigo-500 py-2 text-white transition-colors hover:bg-indigo-600"
                style={{ fontSize: labelFs }}
              >
                {t('product_report.apply', 'Apply')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

function formatSummary(summary: Record<string, unknown> | undefined, c: SummaryCardConfig): string {
  if (!summary) return '—';
  return formatReportValue(summary[c.field], c.format, summary[c.currencyField ?? 'currency']);
}

/** req-1109 #20 sub-line value: "—" when empty (no misleading 0 placeholder); number format by default. */
function formatSummarySub(summary: Record<string, unknown> | undefined, s: SummaryCardSub): string {
  if (!summary) return '—';
  const v = summary[s.field];
  if (v == null || v === '') return '—';
  return formatReportValue(v, s.format ?? 'number', summary.currency);
}

/** TopN header-subtitle value formatting: reuses formatReportValue; 'trend' renders a signed %
 *  as plain text (subtitle is uniformly de-emphasized — no trend colors); 'wos' appends 'w'. */
function formatTopSubValue(raw: unknown, format: TopSummaryEntry['items'][number]['format'], currency: unknown): string {
  if (raw == null || raw === '') return '—';
  if (format === 'trend') {
    const n = Number(raw);
    return isNaN(n) ? '—' : `${n > 0 ? '+' : ''}${n.toFixed(1)}%`;
  }
  if (format === 'wos') {
    const n = Number(raw);
    return isNaN(n) ? '—' : `${n.toFixed(1)}w`;
  }
  return formatReportValue(raw, format, currency);
}

const DOT_CLASS: Record<string, string> = {
  indigo: 'bg-indigo-400', emerald: 'bg-emerald-400', amber: 'bg-amber-400', rose: 'bg-rose-400', slate: 'bg-slate-400',
};

function SummaryCard({ label, value, subs, color, labelFontSize, valueFontSize }: { label: string; value: string; subs?: { prefix?: string; field: string; text: string }[]; color?: string; labelFontSize: number; valueFontSize: number }) {
  const dot = DOT_CLASS[color ?? 'indigo'] ?? DOT_CLASS.indigo;
  return (
    <div className="rounded-xl border border-slate-100 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-3 shadow-sm">
      <div className="flex items-center gap-1 text-slate-500 dark:text-neutral-400" style={{ fontSize: labelFontSize }}>
        <span className={cn('h-1.5 w-1.5 rounded-full', dot)} />{label}
      </div>
      <div className="mt-1.5 text-slate-900 dark:text-neutral-100" style={{ fontSize: valueFontSize, fontWeight: 600 }}>{value}</div>
      {subs?.map((s) => (
        <div key={s.field} className="mt-0.5 text-slate-400 dark:text-neutral-500" style={{ fontSize: Math.max(labelFontSize - 2, 9), fontVariantNumeric: 'tabular-nums' }}>
          {s.prefix && <b className="mr-0.5 text-slate-500 dark:text-neutral-400">{s.prefix}</b>}{s.text}
        </div>
      ))}
    </div>
  );
}

function SubTabs({ value, onChange, items, fontSize, isMobileFlow }: { value: string; onChange: (v: string) => void; items: { key: string; label: string }[]; fontSize: number; isMobileFlow: boolean }) {
  // Narrow flow with >3 tabs: an equal flex-1 split squeezes labels unreadably narrow — scroll natural-width tabs instead.
  const scrollTabs = isMobileFlow && items.length > 3;
  return (
    <div
      className={cn('mt-2 flex gap-1 rounded-xl bg-slate-50 dark:bg-neutral-800/60 p-1', scrollTabs && 'overflow-x-auto')}
      style={scrollTabs ? { scrollbarWidth: 'none' } : undefined}
    >
      {items.map(s => (
        <button key={s.key} type="button" onClick={() => onChange(s.key)}
          style={{ fontSize }}
          className={cn(scrollTabs ? 'flex-none whitespace-nowrap px-3' : 'flex-1', 'rounded-lg py-1.5 transition-colors', value === s.key ? 'bg-white dark:bg-neutral-700 text-indigo-600 dark:text-indigo-300 shadow-sm' : 'text-slate-500 dark:text-neutral-400')}>
          {s.label}
        </button>
      ))}
    </div>
  );
}

function EmptyState() {
  const { t } = useTranslation('renderers');
  return (
    <div className="rounded-2xl border border-slate-100 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-8 text-center shadow-sm">
      <div className="mb-2 text-3xl">🔍</div>
      <div className="text-sm text-slate-500 dark:text-neutral-400">{t('product_report.no_data', 'No data available')}</div>
    </div>
  );
}

/** Width constraints apply to any column (frozen or not); frozen only adds sticky positioning.
 *  Equal min/max (labelWidth override) also sets `width`: max-width alone is ignored by
 *  auto table layout on cells, so a fixed column needs the explicit width to actually pin. */
const colWidthStyle = (c: ReportColumn): React.CSSProperties | undefined =>
  c.minWidth != null || c.maxWidth != null
    ? {
        minWidth: c.minWidth,
        maxWidth: c.maxWidth,
        ...(c.minWidth != null && c.minWidth === c.maxWidth ? { width: c.minWidth } : {}),
      }
    : undefined;

function ReportTable({ columns, rows, language, keyField, onRowClick, rowClickColumn, scrollRef, cellFontSize, stickyHeader, sort, headerSub, footerRow, footerLabel, showRowIndex }: {
  columns: ReportColumn[];
  rows: Record<string, unknown>[];
  language: string;
  keyField: string;
  onRowClick: (row: Record<string, unknown>) => void;
  /** When set, only the cell of this dataIndex triggers onRowClick (dimension tabs: name column only). */
  rowClickColumn?: string;
  scrollRef?: React.Ref<HTMLDivElement>;
  cellFontSize: number;
  stickyHeader?: boolean;
  /** Column-header sorting: `fields` = sortable dataIndexes, `field`/`asc` = current sort. */
  sort?: { fields: string[]; field: string; asc: boolean; onToggle: (field: string) => void };
  /** TopN header subtitle: a second line under each column title (prefix under the first column);
   *  uniformly de-emphasized — slate-400, normal weight, no trend colors. */
  headerSub?: { prefix?: string; values: Record<string, string> };
  /** Pinned footer total row (from a separate single-row datasource); label goes in the name column. */
  footerRow?: Record<string, unknown>;
  footerLabel?: string;
  /** req-1109 #21: leading "#" row index (1-based continuous, accumulated across pages, renumbered
   * after sorting; the total row shows "—"). */
  showRowIndex?: boolean;
}) {
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const footerOverlayRef = useRef<HTMLDivElement | null>(null);
  // Re-clone when the header content (columns/language/font/sort indicator) changes; row-width
  // drift is handled by the hook's ResizeObserver. headerSub values join the key — the subtitle
  // makes the thead one line taller, so a value change must trigger a re-clone.
  const cloneKey = `${language}|${cellFontSize}|${showRowIndex ? 'ri' : ''}|${columns.map(c => c.dataIndex).join(',')}|${sort?.field ?? ''}|${sort?.asc ?? ''}|${headerSub ? `${headerSub.prefix ?? ''}~${columns.map(c => headerSub.values[c.dataIndex] ?? '').join(',')}` : ''}`;
  useStickyHeaderClone({ enabled: !!stickyHeader, overlayRef, cloneKey });
  // Footer clone re-clones when the total VALUES change (the clone is a DOM snapshot, not live).
  const footerCloneKey = `${cloneKey}|${footerLabel ?? ''}|${footerRow ? columns.map(c => String(footerRow[c.dataIndex] ?? '')).join(',') : ''}`;
  useStickyFooterClone({ enabled: !!footerRow, overlayRef: footerOverlayRef, cloneKey: footerCloneKey });
  // req-1109 #21 follow-up (comments 9443/9464/9493): freeze the "#" index column too — it sticks
  // at left:0 and the frozen first data column shifts right by the index column's width. Width is
  // digits-based and snug: px-1 padding (8px) + ~0.55em per digit, floor 24px, sized from the
  // LOADED row count (a 420-row list reserves 3-digit width even for row 1 — comment 9493);
  // width+minWidth+maxWidth pins it so table-layout:auto free-space distribution cannot stretch
  // it. Cells are right-aligned so the digit always hugs the name column — the per-digit slack
  // lands on the column's left side and the index↔name gap stays constant for every row.
  const indexColWidth = showRowIndex ? Math.max(24, 8 + String(rows.length).length * Math.ceil(cellFontSize * 0.55)) : 0;
  const indexColStyle: React.CSSProperties = { width: indexColWidth, minWidth: indexColWidth, maxWidth: indexColWidth };
  // Comment 9474: with the index column shown, the first data column drops to pl-1.5 so the
  // index↔name gap reads as one tight column pair instead of two padded columns.
  const dataColPadX = (i: number) => (showRowIndex && i === 0 ? 'pl-1.5 pr-3' : 'px-3');
  const frozenOffset = (c: ReportColumn): React.CSSProperties | undefined =>
    c.frozen ? { left: showRowIndex ? indexColWidth : 0 } : undefined;
  return (
    // overflow must stay visible whenever a sticky header/footer overlay needs to pin against
    // the page scrollport; the inner wrapper still clips the table body to the rounded card.
    <div className={cn('rounded-2xl border border-slate-100 dark:border-neutral-800 bg-white dark:bg-neutral-900 shadow-sm', (stickyHeader || footerRow) ? 'overflow-visible' : 'overflow-hidden')}>
      {stickyHeader && <div ref={overlayRef} aria-hidden className="rounded-t-2xl" />}
      <div className="overflow-hidden rounded-2xl">
      {/* req-1109 #28: the total row pins to the PAGE scrollport bottom via a sticky clone
          overlay below the table (useStickyFooterClone) — the horizontal scroller cannot host
          a page-level sticky footer itself, and a bounded inner scroll box left the pinned
          footer below the fold. Short lists: the clone rests at its natural position right
          after the last row. */}
      <div ref={scrollRef} className="overflow-x-auto">
        <table className="w-full" style={{ fontSize: cellFontSize }}>
          <thead className="sticky top-0 z-10 bg-slate-50 dark:bg-neutral-800">
            <tr>
              {showRowIndex && (
                <th className="sticky left-0 z-20 whitespace-nowrap bg-slate-50 px-1 py-2.5 text-right font-normal text-slate-400 dark:bg-neutral-800 dark:text-neutral-500" style={indexColStyle}>#</th>
              )}
              {columns.map((c, i) => {
                const sortable = !!sort && sort.fields.includes(c.dataIndex);
                const sortActive = sortable && sort!.field === c.dataIndex;
                return (
                  <th
                    key={i}
                    onClick={sortable ? () => sort!.onToggle(c.dataIndex) : undefined}
                    className={cn('whitespace-nowrap py-2.5 font-normal text-slate-500 dark:text-neutral-400', dataColPadX(i), c.align === 'center' ? 'text-center' : c.align === 'left' ? 'text-left' : 'text-right', c.frozen && 'sticky left-0 z-20 bg-slate-50 dark:bg-neutral-800',
                      sortable && 'cursor-pointer select-none hover:text-slate-700 dark:hover:text-neutral-200', sortActive && 'text-indigo-600 dark:text-indigo-300')}
                    style={{ ...colWidthStyle(c), ...frozenOffset(c) }}
                  >
                    <span className="inline-flex items-center gap-0.5">
                      {resolveBilingualText(c.title, language)}
                      {sortActive ? (sort!.asc ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />) : null}
                    </span>
                    {(() => {
                      // TopN subtitle line: prefix under the first column's title, mapped values under
                      // their columns; unmapped columns render no second line. Uniformly slate-400.
                      const sub = i === 0 ? (headerSub?.prefix ?? headerSub?.values[c.dataIndex]) : headerSub?.values[c.dataIndex];
                      return sub ? (
                        <span className="block mt-0.5 text-[10px] leading-snug font-normal text-slate-400 dark:text-neutral-500" style={{ fontVariantNumeric: 'tabular-nums' }}>{sub}</span>
                      ) : null;
                    })()}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, ri) => (
              <tr
                key={String(row[keyField] ?? ri)}
                onClick={rowClickColumn ? undefined : () => onRowClick(row)}
                className={cn('border-t border-slate-100 dark:border-neutral-800 hover:bg-slate-50 dark:hover:bg-neutral-800/60', !rowClickColumn && 'cursor-pointer')}
              >
                {showRowIndex && (
                  <td className="sticky left-0 bg-white px-1 py-2.5 text-right text-slate-400 dark:bg-neutral-900 dark:text-neutral-500" style={{ ...indexColStyle, fontVariantNumeric: 'tabular-nums' }}>{ri + 1}</td>
                )}
                {columns.map((c, ci) => {
                  const cellClickable = rowClickColumn != null && c.dataIndex === rowClickColumn;
                  return (
                    <td
                      key={ci}
                      onClick={cellClickable ? () => onRowClick(row) : undefined}
                      className={cn('py-2.5', dataColPadX(ci), c.align === 'center' ? 'text-center' : c.align === 'left' ? 'text-left' : 'whitespace-nowrap text-right', c.frozen && 'sticky left-0 bg-white dark:bg-neutral-900', cellClickable && 'cursor-pointer')}
                      style={{ ...colWidthStyle(c), ...frozenOffset(c) }}
                    >
                      {renderReportCell(c, row, language)}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
          {footerRow && (
            // Pinning is handled by the sticky clone overlay below the card; this real tfoot
            // supplies layout widths and gets visibility:hidden while the clone is active.
            <tfoot>
              <tr className="border-t-2 border-slate-200 dark:border-neutral-700 bg-slate-50 dark:bg-neutral-800 font-semibold">
                {showRowIndex && <td className="sticky left-0 z-20 bg-slate-50 px-1 py-2.5 text-right text-slate-400 dark:bg-neutral-800 dark:text-neutral-500" style={indexColStyle}>—</td>}
                {columns.map((c, ci) => {
                  // The footer label sits in the name column (rowClickColumn on dimension tabs, else col 0).
                  const isLabelCell = rowClickColumn != null ? c.dataIndex === rowClickColumn : ci === 0;
                  return (
                    <td
                      key={ci}
                      className={cn('py-2.5', dataColPadX(ci), c.align === 'center' ? 'text-center' : c.align === 'left' ? 'text-left' : 'whitespace-nowrap text-right', c.frozen && 'sticky left-0 z-20 bg-slate-50 dark:bg-neutral-800')}
                      style={{ ...colWidthStyle(c), ...frozenOffset(c) }}
                    >
                      {isLabelCell ? (footerLabel ?? '') : renderReportCell(c, footerRow, language)}
                    </td>
                  );
                })}
              </tr>
            </tfoot>
          )}
        </table>
      </div>
      </div>
      {footerRow && <div ref={footerOverlayRef} aria-hidden className="rounded-b-2xl" />}
    </div>
  );
}

export default ProductReportRenderer;
