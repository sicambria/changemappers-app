'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { ActionRequirements } from '@/components/ui/ActionRequirements';
import {
  cancelPhenomenaPilotImportAction,
  getPhenomenaPilotLayersAction,
  importPhenomenaPilotCsvAction,
  loadPhenomenaPilotViewAction,
  publishPhenomenaPilotVersionAction,
  queryPhenomenaPilotAction,
  savePhenomenaPilotViewAction,
  withdrawPhenomenaPilotVersionAction,
} from '@/app/actions/phenomena-slice-a';
import {
  createPhenomenaCanvasEvidenceBindingAction,
  createPhenomenaShareGrantAction,
  queryPhenomenaSharedGridAction,
  redeemPhenomenaShareGrantAction,
} from '@/app/actions/phenomena-slice-b';
import type { PhenomenaPilotFilter } from '@/lib/phenomena/slice-a/contracts';
import { safeExternalHref } from '@/lib/url-safety';
import { buildPilotFilterAst, hydratePilotFilterAst, PILOT_DEFAULT_VIEWPORT, type PilotFilterValues } from '@/lib/phenomena/slice-a/pilot-view';

type Layer = {
  id: string;
  slug: string;
  title: string;
  datasetVersion: { id: string; version: string; sourceVersion: string | null; recordCount: number; importedAt: string | null; publishedAt: string | null; dataset: { name: string; publisher: string; canonicalUrl: string | null; attribution: string | null; licenseId: string; licenseUrl: string | null } };
};
type PointResult = { rows: Array<{ id: string; latitude: number | null; longitude: number | null; indicator: string; value: number | null; missingState: string; evidenceClass: string; validFrom: string | Date | null; validTo: string | Date | null; recordedAt: string | Date | null; sourceRowLocator: string | null }>; truncated: boolean; count?: number };
type ImportResult = { datasetVersionId: string; runId: string | null; status: string };
type Setter = (value: string) => void;
type Translator = (key: string, options?: Record<string, unknown>) => string;
type LayerSetter = (layer: Layer | null) => void;
type QuerySequence = { current: number };
type GridResult = { cells: Array<{ gridX: number; gridY: number; count: number; mean: number | null; min: number | null; max: number | null }>; truncated: boolean; count?: number; provenanceHash: string };
type LoadedView = Extract<Awaited<ReturnType<typeof loadPhenomenaPilotViewAction>>, { success: true }>['data'];

function pointX(longitude: number | null): number {
  return longitude === null ? 0 : ((longitude + 180) / 360) * 100;
}

function pointY(latitude: number | null): number {
  return latitude === null ? 0 : ((90 - latitude) / 180) * 100;
}

function dateLabel(value: string | Date | null): string {
  return value ? new Date(value).toLocaleDateString() : '';
}

function validTimeLabel(row: PointResult['rows'][number]): string {
  const from = dateLabel(row.validFrom);
  const to = dateLabel(row.validTo);
  if (!from && !to) return '—';
  return `${from || '…'} — ${to || '…'}`;
}

function sourceLabel(row: PointResult['rows'][number]): string {
  if (row.sourceRowLocator) return row.sourceRowLocator;
  if (row.recordedAt) return dateLabel(row.recordedAt);
  return '—';
}

async function runPilotQuery(args: { layer: Layer | null; filterAst: PhenomenaPilotFilter; setStatus: Setter; setResult: (result: PointResult) => void; t: Translator; sequence: QuerySequence }): Promise<void> {
  if (!args.layer) return;
  const sequence = ++args.sequence.current;
  args.setStatus(args.t('loading'));
  const response = await queryPhenomenaPilotAction({ datasetVersionId: args.layer.datasetVersion.id, layerSlug: args.layer.slug, mode: 'POINTS', filterAst: args.filterAst, limit: 1000, includeCount: true });
  if (sequence !== args.sequence.current) return;
  if (!response.success) { args.setStatus(response.error ?? args.t('actionFailed')); return; }
  args.setResult(response.data);
  args.setStatus(response.data.truncated ? args.t('truncated') : args.t('queryComplete', { count: response.data.count ?? response.data.rows.length }));
}

async function savePilotView(args: { layer: Layer | null; viewName: string; filterAst: PhenomenaPilotFilter; viewport: { west: number; south: number; east: number; north: number }; setStatus: Setter; setSavedViewId: Setter; t: Translator }): Promise<void> {
  if (!args.layer || !args.viewName.trim()) return;
  const response = await savePhenomenaPilotViewAction({ datasetVersionId: args.layer.datasetVersion.id, layerSlug: args.layer.slug, name: args.viewName.trim(), viewport: args.viewport, filterAst: args.filterAst });
  if (!response.success) { args.setStatus(response.error ?? args.t('actionFailed')); return; }
  args.setSavedViewId(response.data.id);
  args.setStatus(args.t('saved'));
}

async function loadPilotView(savedViewId: string, setStatus: Setter, t: Translator, onLoaded: (view: LoadedView) => boolean): Promise<void> {
  if (!savedViewId.trim()) return;
  const response = await loadPhenomenaPilotViewAction(savedViewId.trim());
  if (!response.success) { setStatus(response.error ?? t('actionFailed')); return; }
  if (!onLoaded(response.data)) return;
  setStatus(t('loaded', { name: response.data.name }));
}

async function importPilotCsv(form: HTMLFormElement, setStatus: Setter, setImportResult: (result: ImportResult) => void, t: Translator): Promise<void> {
  const response = await importPhenomenaPilotCsvAction(new FormData(form));
  if (!response.success) { setStatus(response.error ?? t('actionFailed')); return; }
  setImportResult({ datasetVersionId: response.data.datasetVersionId, runId: response.data.runId ?? null, status: response.data.status });
  setStatus(t('imported'));
  form.reset();
}

async function publishPilotVersion(importResult: ImportResult | null, setStatus: Setter, loadLayers: () => Promise<void>, t: Translator): Promise<void> {
  if (!importResult) return;
  const response = await publishPhenomenaPilotVersionAction(importResult.datasetVersionId);
  if (!response.success) { setStatus(response.error ?? t('actionFailed')); return; }
  setStatus(t('published'));
  await loadLayers();
}

async function cancelPilotImport(importResult: ImportResult | null, setStatus: Setter, setImportResult: (result: ImportResult) => void, t: Translator): Promise<void> {
  if (!importResult?.runId) return;
  const response = await cancelPhenomenaPilotImportAction(importResult.runId);
  if (!response.success) { setStatus(response.error ?? t('actionFailed')); return; }
  setImportResult({ ...importResult, status: response.data.status });
  setStatus(t('cancelled'));
}

async function withdrawPilotVersion(importResult: ImportResult | null, setStatus: Setter, loadLayers: () => Promise<void>, t: Translator): Promise<void> {
  if (!importResult) return;
  const response = await withdrawPhenomenaPilotVersionAction(importResult.datasetVersionId);
  if (!response.success) { setStatus(response.error ?? t('actionFailed')); return; }
  setStatus(t('withdrawn'));
  await loadLayers();
}

function LayerProvenance({ layer }: Readonly<{ layer: Layer }>) {
  const { t } = useTranslation('phenomena');
  const { datasetVersion } = layer;
  const { dataset } = datasetVersion;
  const publishedAt = datasetVersion.publishedAt ? new Date(datasetVersion.publishedAt).toLocaleDateString() : t('unknown');
  return <div data-testid="phenomena-layer-provenance" className="mt-3 space-y-1 text-sm text-gray-600 dark:text-gray-300"><p>{dataset.name} · {datasetVersion.recordCount} {t('records')} · {dataset.licenseId} · {dataset.attribution ?? dataset.publisher}</p><p>{t('sourceVersion')}: {datasetVersion.sourceVersion ?? datasetVersion.version} · {t('publishedAt')}: {publishedAt}</p><div className="flex flex-wrap gap-3">{safeExternalHref(dataset.canonicalUrl) && <a className="underline" href={safeExternalHref(dataset.canonicalUrl)} target="_blank" rel="noreferrer">{t('sourceLink')}</a>}{safeExternalHref(dataset.licenseUrl) && <a className="underline" href={safeExternalHref(dataset.licenseUrl)} target="_blank" rel="noreferrer">{t('licenseLink')}</a>}</div></div>;
}

function LayerCard({ layers, selectedLayer, setSelectedLayer }: Readonly<{ layers: Layer[]; selectedLayer: Layer | null; setSelectedLayer: LayerSetter }>) {
  const { t } = useTranslation('phenomena');
  const provenance = selectedLayer ? <LayerProvenance layer={selectedLayer} /> : null;
  return <Card><CardHeader><CardTitle>{t('layerTitle')}</CardTitle><CardDescription>{t('layerDescription')}</CardDescription></CardHeader><CardContent><label className="sr-only" htmlFor="phenomena-layer">{t('layerLabel')}</label><select id="phenomena-layer" data-testid="phenomena-layer-select" className="w-full rounded-lg border p-2 dark:bg-slate-900" value={selectedLayer?.id ?? ''} onChange={(event) => setSelectedLayer(layers.find((layer) => layer.id === event.target.value) ?? null)}><option value="">{t('noLayer')}</option>{layers.map((layer) => <option key={layer.id} value={layer.id}>{layer.title} — {layer.datasetVersion.version}</option>)}</select>{provenance}</CardContent></Card>;
}

function FilterCard({ values, setters, selectedLayer, runQuery }: Readonly<{ values: PilotFilterValues; setters: Record<string, Setter>; selectedLayer: Layer | null; runQuery: () => void }>) {
  const { t } = useTranslation('phenomena');
  return <Card><CardHeader><CardTitle>{t('filtersTitle')}</CardTitle><CardDescription>{t('filtersDescription')}</CardDescription></CardHeader><CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"><Input data-testid="phenomena-indicator-filter" aria-label={t('indicator')} placeholder={t('indicator')} value={values.indicator} onChange={(event) => setters.indicator(event.target.value)} /><Input data-testid="phenomena-taxonomy-filter" aria-label={t('taxonomy')} placeholder={t('taxonomy')} value={values.taxonomy} onChange={(event) => setters.taxonomy(event.target.value)} /><Input data-testid="phenomena-unit-filter" aria-label={t('unit')} placeholder={t('unit')} value={values.unit} onChange={(event) => setters.unit(event.target.value)} /><Input data-testid="phenomena-min-filter" aria-label={t('min')} placeholder={t('min')} inputMode="decimal" value={values.min} onChange={(event) => setters.min(event.target.value)} /><Input data-testid="phenomena-max-filter" aria-label={t('max')} placeholder={t('max')} inputMode="decimal" value={values.max} onChange={(event) => setters.max(event.target.value)} /><select data-testid="phenomena-missing-filter" aria-label={t('missing')} className="rounded-lg border p-2 dark:bg-slate-900" value={values.missing} onChange={(event) => setters.missing(event.target.value)}><option value="">{t('anyMissing')}</option>{['COMPLETE', 'PARTIAL', 'MISSING', 'UNKNOWN', 'NOT_APPLICABLE', 'SUPPRESSED'].map((value) => <option key={value} value={value}>{value}</option>)}</select><select data-testid="phenomena-evidence-filter" aria-label={t('evidence')} className="rounded-lg border p-2 dark:bg-slate-900" value={values.evidence} onChange={(event) => setters.evidence(event.target.value)}><option value="">{t('anyEvidence')}</option>{['OBSERVED', 'MODELED', 'REPORTED', 'PROXY', 'COMMUNITY_ASSERTED', 'INFERRED'].map((value) => <option key={value} value={value}>{value}</option>)}</select><fieldset className="grid gap-2 rounded-lg border p-2 sm:col-span-2 lg:col-span-4"><legend className="px-1 text-sm font-medium">{t('viewport')}</legend><div className="grid gap-2 sm:grid-cols-4"><Input data-testid="phenomena-west-filter" aria-label={t('west')} inputMode="decimal" value={values.west} onChange={(event) => setters.west(event.target.value)} /><Input data-testid="phenomena-south-filter" aria-label={t('south')} inputMode="decimal" value={values.south} onChange={(event) => setters.south(event.target.value)} /><Input data-testid="phenomena-east-filter" aria-label={t('east')} inputMode="decimal" value={values.east} onChange={(event) => setters.east(event.target.value)} /><Input data-testid="phenomena-north-filter" aria-label={t('north')} inputMode="decimal" value={values.north} onChange={(event) => setters.north(event.target.value)} /></div></fieldset><fieldset className="grid gap-2 rounded-lg border p-2 sm:col-span-2 lg:col-span-4"><legend className="px-1 text-sm font-medium">{t('validTime')}</legend><div className="grid gap-2 sm:grid-cols-2"><Input data-testid="phenomena-valid-from-filter" aria-label={t('validFrom')} type="date" value={values.validFrom} onChange={(event) => setters.validFrom(event.target.value)} /><Input data-testid="phenomena-valid-to-filter" aria-label={t('validTo')} type="date" value={values.validTo} onChange={(event) => setters.validTo(event.target.value)} /></div></fieldset><Button data-testid="phenomena-apply-filters" type="button" onClick={runQuery} disabled={!selectedLayer}>{t('apply')}</Button></CardContent></Card>;
}

function ResultsCard({ result }: Readonly<{ result: PointResult }>) {
  const { t } = useTranslation('phenomena');
  return <Card><CardHeader><CardTitle>{t('resultsTitle')}</CardTitle><CardDescription>{t('resultDescription', { count: result.count ?? result.rows.length })}</CardDescription></CardHeader><CardContent><figure className="mb-4 overflow-hidden rounded-lg border bg-sky-50 dark:bg-slate-900"><figcaption className="sr-only">{t('mapAlternative')}</figcaption><svg viewBox="0 0 100 50" className="h-64 w-full" aria-hidden="true"><rect width="100" height="50" fill="currentColor" className="text-sky-100 dark:text-slate-800" />{result.rows.filter((row) => row.latitude !== null && row.longitude !== null).map((row) => <circle key={row.id} cx={pointX(row.longitude)} cy={pointY(row.latitude) / 2} r="0.8" className="fill-emerald-600" />)}</svg></figure><div className="overflow-x-auto"><table data-testid="phenomena-results-table" className="w-full text-left text-sm"><caption className="sr-only">{t('tableCaption')}</caption><thead><tr><th scope="col" className="p-2">{t('indicator')}</th><th scope="col" className="p-2">{t('value')}</th><th scope="col" className="p-2">{t('evidence')}</th><th scope="col" className="p-2">{t('validTime')}</th><th scope="col" className="p-2">{t('source')}</th></tr></thead><tbody>{result.rows.map((row) => <tr key={row.id} className="border-t"><td className="p-2">{row.indicator}</td><td className="p-2">{row.value ?? row.missingState}</td><td className="p-2">{row.evidenceClass}</td><td className="p-2">{validTimeLabel(row)}</td><td className="p-2">{sourceLabel(row)}</td></tr>)}</tbody></table></div></CardContent></Card>;
}

function SavedViewsCard({ selectedLayer, viewName, savedViewId, setViewName, setSavedViewId, saveView, loadView }: Readonly<{ selectedLayer: Layer | null; viewName: string; savedViewId: string; setViewName: Setter; setSavedViewId: Setter; saveView: () => void; loadView: () => void }>) {
  const { t } = useTranslation('phenomena');
  const saveRequirements = [selectedLayer ? null : t('selectLayer'), viewName.trim() ? null : t('enterViewName')];
  const loadRequirements = [savedViewId.trim() ? null : t('enterViewId')];
  return <Card><CardHeader><CardTitle>{t('savedTitle')}</CardTitle><CardDescription>{t('savedDescription')}</CardDescription></CardHeader><CardContent className="flex flex-wrap gap-3"><Input data-testid="phenomena-view-name" aria-label={t('viewName')} placeholder={t('viewName')} value={viewName} onChange={(event) => setViewName(event.target.value)} /><Button data-testid="phenomena-save-view" type="button" onClick={saveView} disabled={!selectedLayer || !viewName.trim()} aria-describedby="phenomena-save-requirements">{t('save')}</Button><Input data-testid="phenomena-view-id" aria-label={t('viewId')} placeholder={t('viewId')} value={savedViewId} onChange={(event) => setSavedViewId(event.target.value)} /><Button data-testid="phenomena-load-view" type="button" variant="outline" onClick={loadView} disabled={!savedViewId.trim()} aria-describedby="phenomena-load-requirements">{t('load')}</Button><ActionRequirements id="phenomena-save-requirements" requirements={saveRequirements} /><ActionRequirements id="phenomena-load-requirements" requirements={loadRequirements} /></CardContent></Card>;
}

function StewardCard({ importResult, importCsv, publishVersion, cancelImport, withdrawVersion }: Readonly<{ importResult: ImportResult | null; importCsv: (form: HTMLFormElement) => void; publishVersion: () => void; cancelImport: () => void; withdrawVersion: () => void }>) {
  const { t } = useTranslation('phenomena');
  return <Card><CardHeader><CardTitle>{t('stewardTitle')}</CardTitle><CardDescription>{t('stewardDescription')}</CardDescription></CardHeader><CardContent><form className="grid gap-3 sm:grid-cols-2" onSubmit={(event) => { event.preventDefault(); importCsv(event.currentTarget); }}><Input data-testid="phenomena-import-file" name="file" type="file" accept=".csv,text/csv" required aria-label={t('file')} /><Input data-testid="phenomena-import-slug" name="slug" placeholder={t('slug')} required /><Input data-testid="phenomena-import-name" name="name" placeholder={t('datasetName')} required /><Input data-testid="phenomena-import-description" name="description" placeholder={t('descriptionShort')} /><Input data-testid="phenomena-import-publisher" name="publisher" placeholder={t('publisher')} required /><Input data-testid="phenomena-import-canonical-url" name="canonicalUrl" type="url" placeholder={t('canonicalUrl')} /><Input data-testid="phenomena-import-license" name="licenseId" placeholder={t('license')} required /><Input data-testid="phenomena-import-license-url" name="licenseUrl" type="url" placeholder={t('licenseUrl')} /><Input data-testid="phenomena-import-attribution" name="attribution" placeholder={t('attribution')} /><Input data-testid="phenomena-import-layer-title" name="layerTitle" placeholder={t('layerTitle')} required /><Input data-testid="phenomena-import-source-version" name="sourceVersion" placeholder={t('sourceVersion')} /><Button data-testid="phenomena-import-submit" type="submit">{t('import')}</Button></form>{importResult && <div className="mt-4 flex flex-wrap gap-3"><span className="text-sm">{importResult.datasetVersionId} · {importResult.status}</span>{['PENDING', 'VALIDATING', 'LOADING'].includes(importResult.status) && importResult.runId && <Button type="button" variant="outline" onClick={cancelImport}>{t('cancel')}</Button>}<Button data-testid="phenomena-publish" type="button" onClick={publishVersion} disabled={importResult.status !== 'SUCCEEDED'}>{t('publish')}</Button><Button type="button" variant="danger" onClick={withdrawVersion}>{t('withdraw')}</Button></div>}</CardContent></Card>;
}

function SliceBCard({ savedViewId, setStatus }: Readonly<{ savedViewId: string; setStatus: Setter }>) {
  const { t } = useTranslation('phenomena');
  const [audience, setAudience] = useState<'PRIVATE' | 'REGISTERED'>('REGISTERED');
  const [token, setToken] = useState('');
  const [canvasId, setCanvasId] = useState('');
  const [target, setTarget] = useState<'SYSTEMS' | 'ENERGY'>('SYSTEMS');
  const [caveat, setCaveat] = useState('');
  const [grid, setGrid] = useState<GridResult | null>(null);
  const runGrid = async () => {
    const response = await queryPhenomenaSharedGridAction({ savedViewId, ...(token ? { token } : {}), includeCount: true });
    if (!response.success) { setStatus(response.error ?? t('actionFailed')); return; }
    setGrid(response.data);
    setStatus(t('sliceBGridReady', { count: response.data.count ?? response.data.cells.length }));
  };
  const createGrant = async () => {
    const response = await createPhenomenaShareGrantAction({ savedViewId, audience });
    if (!response.success) { setStatus(response.error ?? t('actionFailed')); return; }
    setToken(response.data.token);
    setStatus(t('sliceBGrantCreated'));
  };
  const redeem = async () => {
    const response = await redeemPhenomenaShareGrantAction({ savedViewId, token });
    setStatus(response.success ? t('sliceBGrantRedeemed') : response.error ?? t('actionFailed'));
  };
  const bindEvidence = async () => {
    const response = await createPhenomenaCanvasEvidenceBindingAction({ savedViewId, ...(token ? { token } : {}), targetCanvas: target, targetCanvasId: canvasId, evidenceClass: 'OBSERVED', caveat: caveat || t('sliceBDefaultCaveat'), includeCount: true });
    setStatus(response.success ? t('sliceBEvidenceBound') : response.error ?? t('actionFailed'));
  };
  const disabled = !savedViewId;
  return <Card><CardHeader><CardTitle>{t('sliceBTitle')}</CardTitle><CardDescription>{t('sliceBDescription')}</CardDescription></CardHeader><CardContent className="grid gap-3 sm:grid-cols-2"><div className="flex gap-2"><select aria-label={t('sliceBAudience')} className="rounded-lg border p-2 dark:bg-slate-900" value={audience} onChange={(event) => setAudience(event.target.value as 'PRIVATE' | 'REGISTERED')}><option value="REGISTERED">{t('sliceBRegistered')}</option><option value="PRIVATE">{t('sliceBPrivate')}</option></select><Button type="button" onClick={() => void createGrant()} disabled={disabled}>{t('sliceBCreateGrant')}</Button></div><Input aria-label={t('sliceBToken')} placeholder={t('sliceBToken')} value={token} onChange={(event) => setToken(event.target.value)} /><div className="flex gap-2"><Button type="button" variant="outline" onClick={() => void redeem()} disabled={disabled || !token}>{t('sliceBRedeem')}</Button><Button type="button" onClick={() => void runGrid()} disabled={disabled}>{t('sliceBGrid')}</Button></div>{grid && <output className="text-sm">{t('sliceBGridSummary', { cells: grid.cells.length, count: grid.count ?? 0 })} · {grid.provenanceHash.slice(0, 12)}</output>}<div className="grid gap-2 sm:col-span-2 sm:grid-cols-3"><select aria-label={t('sliceBTarget')} className="rounded-lg border p-2 dark:bg-slate-900" value={target} onChange={(event) => setTarget(event.target.value as 'SYSTEMS' | 'ENERGY')}><option value="SYSTEMS">{t('sliceBSystems')}</option><option value="ENERGY">{t('sliceBEnergy')}</option></select><Input aria-label={t('sliceBCanvasId')} placeholder={t('sliceBCanvasId')} value={canvasId} onChange={(event) => setCanvasId(event.target.value)} /><Input aria-label={t('sliceBCaveat')} placeholder={t('sliceBCaveat')} value={caveat} onChange={(event) => setCaveat(event.target.value)} /><Button type="button" onClick={() => void bindEvidence()} disabled={disabled || !canvasId || !caveat}>{t('sliceBBindEvidence')}</Button></div></CardContent></Card>;
}

export default function PhenomenaPilotClient({ canSteward, sliceBEnabled }: Readonly<{ canSteward: boolean; sliceBEnabled: boolean }>) {
  const { t } = useTranslation('phenomena');
  const tRef = useRef(t);
  useEffect(() => { tRef.current = t; }); // §1B: mirror latest t for callbacks; no deps array on purpose
  const [layers, setLayers] = useState<Layer[]>([]);
  const [selectedLayer, setSelectedLayer] = useState<Layer | null>(null);
  const [indicator, setIndicator] = useState('');
  const [taxonomy, setTaxonomy] = useState('');
  const [unit, setUnit] = useState('');
  const [min, setMin] = useState('');
  const [max, setMax] = useState('');
  const [missing, setMissing] = useState('');
  const [evidence, setEvidence] = useState('');
  const [west, setWest] = useState(String(PILOT_DEFAULT_VIEWPORT.west));
  const [south, setSouth] = useState(String(PILOT_DEFAULT_VIEWPORT.south));
  const [east, setEast] = useState(String(PILOT_DEFAULT_VIEWPORT.east));
  const [north, setNorth] = useState(String(PILOT_DEFAULT_VIEWPORT.north));
  const [validFrom, setValidFrom] = useState('');
  const [validTo, setValidTo] = useState('');
  const [result, setResult] = useState<PointResult | null>(null);
  const [status, setStatus] = useState('');
  const [viewName, setViewName] = useState('');
  const [savedViewId, setSavedViewId] = useState('');
  const [importResult, setImportResult] = useState<ImportResult | null>(null);
  const querySequence = useRef(0);
  const loadLayers = useCallback(async () => { const response = await getPhenomenaPilotLayersAction(); if (!response.success) { setStatus(response.error ?? tRef.current('actionFailed')); return; } setLayers(response.data); setSelectedLayer((current) => current ?? response.data[0] ?? null); }, []);
  useEffect(() => { void loadLayers(); }, [loadLayers]);
  const filterValues: PilotFilterValues = { indicator, taxonomy, unit, min, max, missing, evidence, west, south, east, north, validFrom, validTo };
  const builtFilter = buildPilotFilterAst(filterValues);
  const filterError = (error: string | null) => error ? t(error) : t('invalidFilter');
  const runQuery = () => {
    if (!builtFilter.filterAst) { setStatus(filterError(builtFilter.error)); return; }
    void runPilotQuery({ layer: selectedLayer, filterAst: builtFilter.filterAst, setStatus, setResult, t, sequence: querySequence });
  };
  const saveView = () => {
    if (!builtFilter.filterAst) { setStatus(filterError(builtFilter.error)); return; }
    void savePilotView({ layer: selectedLayer, viewName, filterAst: builtFilter.filterAst, viewport: { west: Number(west), south: Number(south), east: Number(east), north: Number(north) }, setStatus, setSavedViewId, t });
  };
  const loadView = () => void loadPilotView(savedViewId, setStatus, t, (view) => {
    const targetLayer = layers.find((layer) => layer.datasetVersion.id === view.datasetVersionId && layer.slug === view.layerSlug);
    if (!targetLayer) { setStatus(t('savedLayerUnavailable')); return false; }
    const hydrated = hydratePilotFilterAst(view.filterAst, view.viewport);
    if (hydrated.unsupported) { setStatus(t('savedFilterUnsupported')); return false; }
    const nextValues = hydrated.values;
    const nextFilter = buildPilotFilterAst(nextValues);
    if (!nextFilter.filterAst) { setStatus(filterError(nextFilter.error)); return false; }
    setSelectedLayer(targetLayer);
    setIndicator(nextValues.indicator); setTaxonomy(nextValues.taxonomy); setUnit(nextValues.unit); setMin(nextValues.min); setMax(nextValues.max); setMissing(nextValues.missing); setEvidence(nextValues.evidence);
    setWest(nextValues.west); setSouth(nextValues.south); setEast(nextValues.east); setNorth(nextValues.north); setValidFrom(nextValues.validFrom); setValidTo(nextValues.validTo);
    void runPilotQuery({ layer: targetLayer, filterAst: nextFilter.filterAst, setStatus, setResult, t, sequence: querySequence });
    return true;
  });
  const importCsv = (form: HTMLFormElement) => void importPilotCsv(form, setStatus, setImportResult, t);
  const publishVersion = () => void publishPilotVersion(importResult, setStatus, loadLayers, t);
  const cancelImport = () => void cancelPilotImport(importResult, setStatus, setImportResult, t);
  const withdrawVersion = () => void withdrawPilotVersion(importResult, setStatus, loadLayers, t);
  const filterSetters = { indicator: setIndicator, taxonomy: setTaxonomy, unit: setUnit, min: setMin, max: setMax, missing: setMissing, evidence: setEvidence, west: setWest, south: setSouth, east: setEast, north: setNorth, validFrom: setValidFrom, validTo: setValidTo };
  return <main data-testid="phenomena-page" className="mx-auto flex w-full max-w-7xl flex-col gap-6 p-6" aria-labelledby="phenomena-title"><header><h1 id="phenomena-title" className="text-3xl font-semibold text-gray-900 dark:text-gray-100">{t('title')}</h1><p className="mt-2 max-w-3xl text-gray-600 dark:text-gray-300">{t('description')}</p></header>{status && <output data-testid="phenomena-status" className="rounded-lg bg-slate-100 p-3 text-sm dark:bg-slate-800">{status}</output>}<LayerCard layers={layers} selectedLayer={selectedLayer} setSelectedLayer={setSelectedLayer} /><FilterCard values={filterValues} setters={filterSetters} selectedLayer={selectedLayer} runQuery={runQuery} />{result && <ResultsCard result={result} /> }<SavedViewsCard selectedLayer={selectedLayer} viewName={viewName} savedViewId={savedViewId} setViewName={setViewName} setSavedViewId={setSavedViewId} saveView={saveView} loadView={loadView} />{sliceBEnabled && <SliceBCard savedViewId={savedViewId} setStatus={setStatus} />}{canSteward && <StewardCard importResult={importResult} importCsv={importCsv} publishVersion={publishVersion} cancelImport={cancelImport} withdrawVersion={withdrawVersion} />}</main>;
}
