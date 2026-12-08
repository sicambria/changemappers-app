'use client';

import { useCallback, useEffect, useRef, useState, WheelEvent } from 'react';
import {
  createEnergyEntityAction,
  updateEnergyEntityAction,
  updateEnergyEntityPositionAction,
  softDeleteEnergyEntityAction,
} from '@/app/actions/energy/entity';
import {
  createEnergyRelationAction,
  softDeleteEnergyRelationAction,
} from '@/app/actions/energy/relation';
import { EnergyContextMenu } from './EnergyContextMenu';
import { EnergyEditSidebar } from './EnergyEditSidebar';
import { EnergyEntityCard, type EnergyEntity } from './EnergyEntityCard';
import { useUndoRedo, type HistoryAction } from '@/hooks/useUndoRedo';
import { useKeyedDebounce } from '@/hooks/useKeyedDebounce';
import { resolveBand, useEntityDragSession } from './useEntityDragSession';
import {
  MousePointer2, Type, StickyNote, Link2, Youtube, MapPin, ZoomIn, ZoomOut, Maximize2, HelpCircle,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';

export type EnergyRelation = {
  id: string;
  fromEntityId: string;
  toEntityId: string;
  energyFlow: string;
  powerDistance: string;
  informationFlow: string;
  consent: string;
  energyMagnitude: string;
  notes: string | null;
  deletedAt?: Date | null;
};

type Props = {
  canvasId: string;
  initialEntities: EnergyEntity[];
  initialRelations: EnergyRelation[];
  isOwner: boolean;
  privacy?: string;
  onPrivacyChange?: (p: string) => void;
};

type Tool = 'SELECT' | 'TEXT' | 'STICKY_NOTE' | 'LINK' | 'YOUTUBE' | 'OSM';

const DEFAULT_BAND_HEIGHT = 130;
const NUM_BANDS = 7;
const MIN_ZOOM = 0.15;
const MAX_ZOOM = 3;
const ZOOM_STEP = 0.08;
const CANVAS_WIDTH = 8000;
export const ENERGY_KEYBOARD_MOVE_STEP = 8;
export const ENERGY_KEYBOARD_MOVE_STEP_LARGE = 24;
export const ENERGY_KEYBOARD_PAN_STEP = 40;
export const ENERGY_KEYBOARD_RESIZE_STEP = 8;
export const ENERGY_KEYBOARD_RESIZE_STEP_LARGE = 24;
export const ENERGY_MIN_BAND_HEIGHT = 60;
// Burst window for coalescing rapid keyboard moves into one undo entry.
// Slightly longer than the autosave debounce so the committed entry matches
// the persisted position.
export const ENERGY_KEYBOARD_UNDO_BURST_MS = 600;

const SCALE_BANDS = [
  'canvas.scale.planetary',
  'canvas.scale.supranational',
  'canvas.scale.national',
  'canvas.scale.stateRegional',
  'canvas.scale.bioregional',
  'canvas.scale.community',
  'canvas.scale.localGroup',
];

const FLOW_COLORS: Record<string, { stroke: string; labelKey: string }> = {
  EXTRACTIVE_FLOW: { stroke: '#ef4444', labelKey: 'canvas.flow.extractive' },
  GENERATIVE_FLOW: { stroke: '#10b981', labelKey: 'canvas.flow.generative' },
  CAPTURED_FLOW: { stroke: '#8b5cf6', labelKey: 'canvas.flow.captured' },
  DIVERTED_FLOW: { stroke: '#f59e0b', labelKey: 'canvas.flow.diverted' },
};

/** True when keys typed at the event target belong to a text control. */
function isTextEntry(target: EventTarget | null): boolean {
  return target instanceof HTMLElement
    && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable);
}

/** True when the event target is inside an embedded player that handles its own input. */
function isInsideEmbed(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest('[data-embed-interactive]') !== null;
}

function getBandTop(bandHeights: number[], bandIndex: number): number {
  return bandHeights.slice(0, bandIndex).reduce((a, b) => a + b, 0);
}

function getBandFromY(bandHeights: number[], y: number): number {
  let top = 0;
  for (let i = 0; i < bandHeights.length; i++) {
    top += bandHeights[i];
    if (y < top) return i + 1;
  }
  return bandHeights.length;
}

export function computeKeyboardMove(
  x: number,
  y: number,
  dx: number,
  dy: number,
  max?: { x: number; y: number },
): { x: number; y: number } {
  const nx = Math.round(x + dx);
  const ny = Math.round(y + dy);
  return {
    x: Math.min(max?.x ?? Number.POSITIVE_INFINITY, Math.max(0, nx)),
    y: Math.min(max?.y ?? Number.POSITIVE_INFINITY, Math.max(0, ny)),
  };
}

export function getArrowDelta(key: string, step: number): { dx: number; dy: number } | null {
  if (key === 'ArrowLeft') return { dx: -step, dy: 0 };
  if (key === 'ArrowRight') return { dx: step, dy: 0 };
  if (key === 'ArrowUp') return { dx: 0, dy: -step };
  if (key === 'ArrowDown') return { dx: 0, dy: step };
  return null;
}

export function getEntityTabIndex(entityId: string, inlineEditId: string | null, rovingEntityId: string | null): number {
  if (inlineEditId === entityId) return -1;
  return entityId === rovingEntityId ? 0 : -1;
}

export function getNextEntityId(entities: Array<{ id: string }>, entityId: string, backwards: boolean): string | null {
  if (entities.length < 2) return null;
  const idx = entities.findIndex(en => en.id === entityId);
  if (idx === -1) return null;
  return entities[(idx + (backwards ? entities.length - 1 : 1)) % entities.length].id;
}

export function isViewportPanKey(key: string): boolean {
  return key === 'ArrowUp' || key === 'ArrowDown' || key === 'ArrowLeft' || key === 'ArrowRight';
}

export function EnergyCanvasClient({
  canvasId, initialEntities, initialRelations, isOwner, privacy: _privacy, onPrivacyChange: _onPrivacyChange,
}: Readonly<Props>) {
  const { t } = useTranslation('energy');
  const tRef = useRef(t);
  useEffect(() => { tRef.current = t; }); // §1B: mirror latest t for effects/callbacks below; no deps array on purpose
  const [entities, setEntities] = useState<EnergyEntity[]>(initialEntities.filter(e => !e.deletedAt));
  const [relations, setRelations] = useState<EnergyRelation[]>(initialRelations);
  const [bandHeights, setBandHeights] = useState<number[]>(new Array(NUM_BANDS).fill(DEFAULT_BAND_HEIGHT));

  const [dragging, setDragging] = useState<string | null>(null);
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  const [bandResizing, setBandResizing] = useState<number | null>(null);
  const [bandResizeStartY, setBandResizeStartY] = useState(0);
  const [bandResizeStartHeight, setBandResizeStartHeight] = useState(0);

  const [selectedEntity, setSelectedEntity] = useState<string | null>(null);
  const [focusedEntityId, setFocusedEntityId] = useState<string | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [editedEntity, setEditedEntity] = useState<EnergyEntity | null>(null);
  const [inlineEditId, setInlineEditId] = useState<string | null>(null);
  const [inlineEditValue, setInlineEditValue] = useState('');

  const [contextMenuPos, setContextMenuPos] = useState({ x: 0, y: 0 });
  const [showContextMenu, setShowContextMenu] = useState(false);
  const [showHelp, setShowHelp] = useState(false);

  const [linkFrom, setLinkFrom] = useState<string | null>(null);
  const [showLinkModal, setShowLinkModal] = useState(false);
  const [linkTo, setLinkTo] = useState<string | null>(null);
  const [linkFlow, setLinkFlow] = useState<string>('GENERATIVE_FLOW');

  const [showWidgetModal, setShowWidgetModal] = useState(false);
  const [widgetTool, setWidgetTool] = useState<'YOUTUBE' | 'OSM' | null>(null);
  const [widgetPos, setWidgetPos] = useState({ x: 0, y: 0 });
  const [widgetInput, setWidgetInput] = useState('');

  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 160, y: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const [panStart, setPanStart] = useState({ x: 0, y: 0 });
  const [spaceDown, setSpaceDown] = useState(false);
  const [activeTool, setActiveTool] = useState<Tool>('SELECT');

  const viewportRef = useRef<HTMLDivElement>(null);
  const inlineInputRef = useRef<HTMLTextAreaElement>(null);
  const undoRedo = useUndoRedo();
  const { schedule: scheduleSave, cancel: cancelPendingSave, saving } = useKeyedDebounce(500);
  const dragSession = useEntityDragSession();
  // Pending keyboard-move burst: rapid arrow presses coalesce into one undo
  // entry committed after ENERGY_KEYBOARD_UNDO_BURST_MS of inactivity.
  const kbMoveBurstRef = useRef<{
    entityId: string;
    from: { positionX: number; positionY: number; scaleBandY: number };
    to: { positionX: number; positionY: number; scaleBandY: number };
    timer: ReturnType<typeof setTimeout> | null;
  } | null>(null);
  // Commits a pending keyboard-move burst as a single undo entry. Defined here
  // (not in the keyboard block below) so undo/redo can call it directly.
  const commitKeyboardMoveBurst = useCallback(() => {
    const burst = kbMoveBurstRef.current;
    kbMoveBurstRef.current = null;
    if (!burst) return;
    if (burst.timer) clearTimeout(burst.timer);
    undoRedo.pushAction({
      type: 'MOVE_ENTITY',
      payload: { id: burst.entityId, ...burst.to },
      inversePayload: { id: burst.entityId, ...burst.from },
    });
  }, [undoRedo]);

  // Every other history entry goes through here so a pending burst stays in order.
  const pushHistory = useCallback((action: Omit<HistoryAction, 'timestamp'>) => {
    commitKeyboardMoveBurst();
    undoRedo.pushAction(action);
  }, [commitKeyboardMoveBurst, undoRedo]);

  // Ends the running drag, recording it when the entity actually moved.
  const finishDrag = useCallback(() => {
    const move = dragSession.end();
    if (move) pushHistory({ type: 'MOVE_ENTITY', payload: { id: move.id, ...move.to }, inversePayload: { id: move.id, ...move.from } });
    setDragging(null);
  }, [dragSession, pushHistory]);

  // Undo during a drag: a moved gesture that the newest entry belongs to is
  // recorded first, so Ctrl+Z reverts the gesture, never the entry beneath it.
  const settleDragBeforeUndo = useCallback(() => {
    const id = dragSession.entityId();
    if (!id) return;
    const top = undoRedo.peekUndo();
    const targetsDragged = !top || (top.payload as { id: string }).id === id;
    if (targetsDragged) finishDrag();
  }, [dragSession, undoRedo, finishDrag]);

  // Removes a deleted entity from the canvas, its relations, selection and drag.
  const dropEntityLocally = useCallback((entityId: string) => {
    if (dragSession.entityId() === entityId) { dragSession.end(); setDragging(null); }
    cancelPendingSave(entityId);
    setEntities(prev => prev.filter(e => e.id !== entityId));
    setRelations(prev => prev.filter(r => r.fromEntityId !== entityId && r.toEntityId !== entityId));
    setSelectedEntity(prev => prev === entityId ? null : prev);
    setEditedEntity(prev => prev?.id === entityId ? null : prev);
  }, [dragSession, cancelPendingSave]);

  const totalCanvasHeight = bandHeights.reduce((a, b) => a + b, 0);

  // --- Coordinate helpers ---
  const clientToCanvas = useCallback((cx: number, cy: number) => {
    const rect = viewportRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return { x: (cx - rect.left - pan.x) / zoom, y: (cy - rect.top - pan.y) / zoom };
  }, [pan, zoom]);

  // --- Undo/Redo ---
  const handleUndo = useCallback(() => {
    commitKeyboardMoveBurst();
    settleDragBeforeUndo();
    const action = undoRedo.undo();
    if (!action) return;
    const p = action.payload as { id: string };
    const inv = action.inversePayload as { id: string; positionX: number; positionY: number; scaleBandY: number };
    cancelPendingSave(p.id);
    // No server undelete exists, so an undone creation cannot be redone.
    if (action.type.startsWith('CREATE_')) undoRedo.discardRedo();
    if (action.type === 'CREATE_ENTITY') { dropEntityLocally(p.id); softDeleteEnergyEntityAction(p.id); }
    if (action.type === 'MOVE_ENTITY') {
      setEntities(prev => prev.map(e => e.id === p.id ? { ...e, positionX: inv.positionX, positionY: inv.positionY, scaleBandY: inv.scaleBandY } : e));
      updateEnergyEntityPositionAction(p.id, { positionX: inv.positionX, positionY: inv.positionY, scaleBandY: inv.scaleBandY });
    }
    if (action.type === 'CREATE_RELATION') { setRelations(prev => prev.filter(r => r.id !== p.id)); softDeleteEnergyRelationAction(p.id); }
    // Undo of a confirmed delete restores the local snapshot only: no server
    // undelete action exists (src/app/actions/energy has softDelete only), so a
    // refresh re-syncs with the server-persisted deletion.
    if (action.type === 'DELETE_ENTITY') {
      const inv = action.inversePayload as { entity: EnergyEntity; relations: EnergyRelation[] };
      setEntities(prev => prev.some(e => e.id === inv.entity.id) ? prev : [...prev, inv.entity]);
      setRelations(prev => {
        const known = new Set(prev.map(r => r.id));
        return [...prev, ...inv.relations.filter(r => !known.has(r.id))];
      });
    }
    if (action.type === 'DELETE_RELATION') {
      const inv = action.inversePayload as { relation: EnergyRelation };
      setRelations(prev => prev.some(r => r.id === inv.relation.id) ? prev : [...prev, inv.relation]);
    }
  }, [undoRedo, commitKeyboardMoveBurst, settleDragBeforeUndo, cancelPendingSave, dropEntityLocally]);

  const handleRedo = useCallback(() => {
    // A running drag owns the canvas until the pointer is released.
    if (dragSession.entityId()) return;
    commitKeyboardMoveBurst();
    const action = undoRedo.redo();
    if (!action) return;
    const p = action.payload as { id: string; positionX: number; positionY: number; scaleBandY: number };
    if (action.type === 'MOVE_ENTITY') {
      cancelPendingSave(p.id);
      setEntities(prev => prev.map(e => e.id === p.id ? { ...e, positionX: p.positionX, positionY: p.positionY, scaleBandY: p.scaleBandY } : e));
      updateEnergyEntityPositionAction(p.id, { positionX: p.positionX, positionY: p.positionY, scaleBandY: p.scaleBandY });
    }
    // Local removal only, mirroring the local-only undo of a delete.
    if (action.type === 'DELETE_ENTITY') dropEntityLocally(p.id);
    if (action.type === 'DELETE_RELATION') setRelations(prev => prev.filter(r => r.id !== p.id));
  }, [dragSession, undoRedo, commitKeyboardMoveBurst, cancelPendingSave, dropEntityLocally]);

  const handleDeleteEntity = useCallback(async (entityId: string) => {
    if (!confirm(tRef.current('editSidebar.deleteConfirm'))) return;
    const removed = entities.find(e => e.id === entityId);
    const attachedRelations = relations.filter(r => r.fromEntityId === entityId || r.toEntityId === entityId);
    await softDeleteEnergyEntityAction(entityId);
    dropEntityLocally(entityId);
    if (removed) {
      pushHistory({ type: 'DELETE_ENTITY', payload: { id: entityId }, inversePayload: { entity: removed, relations: attachedRelations } });
    }
  }, [entities, relations, pushHistory, dropEntityLocally]);

  // --- Keyboard ---
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = document.activeElement?.tagName;
      const onEntityCard = !!target?.closest?.('[data-entity-id]');
      if (e.key === ' ' && !inlineEditId && !onEntityCard && tag !== 'INPUT' && tag !== 'TEXTAREA') {
        e.preventDefault(); setSpaceDown(true);
      }
      const typing = isTextEntry(target);
      if (e.key === '?' && !e.ctrlKey && !e.metaKey && !typing) setShowHelp(h => !h);
      if (e.key === 'Escape') { setShowContextMenu(false); setInlineEditId(null); setLinkFrom(null); setShowLinkModal(false); setShowWidgetModal(false); }
      if (!isOwner || typing) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) { handleRedo(); } else { handleUndo(); } }
      if (e.key === 'Delete' && selectedEntity && !inlineEditId && !isInsideEmbed(e.target)) handleDeleteEntity(selectedEntity);
    };
    const up = (e: KeyboardEvent) => { if (e.key === ' ') setSpaceDown(false); };
    globalThis.addEventListener('keydown', down);
    globalThis.addEventListener('keyup', up);
    return () => { globalThis.removeEventListener('keydown', down); globalThis.removeEventListener('keyup', up); };
  }, [isOwner, selectedEntity, inlineEditId, handleUndo, handleRedo, handleDeleteEntity]);

  useEffect(() => () => {
    const burst = kbMoveBurstRef.current;
    kbMoveBurstRef.current = null;
    if (burst?.timer) clearTimeout(burst.timer);
  }, []);

  // Inline edit focus
  useEffect(() => { if (inlineEditId && inlineInputRef.current) { inlineInputRef.current.focus(); inlineInputRef.current.select(); } }, [inlineEditId]);

  // --- Smooth zoom ---
  const applyZoom = useCallback((delta: number, focalX: number, focalY: number) => {
    setZoom(prev => {
      const next = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, prev + delta));
      const rect = viewportRef.current?.getBoundingClientRect();
      if (!rect) return next;
      const fx = (focalX - rect.left - pan.x) / prev;
      const fy = (focalY - rect.top - pan.y) / prev;
      setPan({ x: focalX - rect.left - fx * next, y: focalY - rect.top - fy * next });
      return next;
    });
  }, [pan]);

  const handleWheel = useCallback((e: WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    applyZoom(e.deltaY > 0 ? -ZOOM_STEP : ZOOM_STEP, e.clientX, e.clientY);
  }, [applyZoom]);

  const handleZoomIn = () => applyZoom(ZOOM_STEP * 3, window.innerWidth / 2, window.innerHeight / 2);
  const handleZoomOut = () => applyZoom(-ZOOM_STEP * 3, window.innerWidth / 2, window.innerHeight / 2);
  const handleResetView = () => { setZoom(1); setPan({ x: 160, y: 0 }); };

  // --- Mouse handlers ---
  const handleViewportMouseDown = useCallback((e: React.MouseEvent) => {
    if (e.button === 1 || (e.button === 0 && spaceDown)) {
      e.preventDefault();
      setIsPanning(true);
      setPanStart({ x: e.clientX - pan.x, y: e.clientY - pan.y });
    }
  }, [pan, spaceDown]);

  const handleEntityMouseDown = useCallback((e: React.MouseEvent, entityId: string) => {
    // Embedded players (YouTube play button) own their pointer events: no drag start,
    // no preventDefault, so the click reaches the button. Grab the card header/frame to drag.
    if (isInsideEmbed(e.target)) return;
    if (e.button !== 0 || !isOwner || spaceDown || activeTool === 'LINK') return;
    e.preventDefault(); e.stopPropagation();
    const entity = entities.find(en => en.id === entityId);
    if (!entity) return;
    const cp = clientToCanvas(e.clientX, e.clientY);
    commitKeyboardMoveBurst();
    dragSession.start(entity, getBandFromY(bandHeights, entity.positionY + 22));
    setDragging(entityId);
    setDragOffset({ x: cp.x - entity.positionX, y: cp.y - entity.positionY });
  }, [entities, isOwner, spaceDown, activeTool, clientToCanvas, bandHeights, commitKeyboardMoveBurst, dragSession]);

  const handleBandResizeMouseDown = useCallback((e: React.MouseEvent, bandIndex: number) => {
    e.preventDefault(); e.stopPropagation();
    setBandResizing(bandIndex);
    setBandResizeStartY(e.clientY);
    setBandResizeStartHeight(bandHeights[bandIndex]);
  }, [bandHeights]);

  const handleMouseMove = useCallback((e: React.MouseEvent) => {
    if (isPanning) { setPan({ x: e.clientX - panStart.x, y: e.clientY - panStart.y }); return; }

    if (bandResizing !== null) {
      const dy = (e.clientY - bandResizeStartY) / zoom;
      const newHeight = Math.max(60, bandResizeStartHeight + dy);
      setBandHeights(prev => prev.map((h, i) => i === bandResizing ? newHeight : h));
      return;
    }

    if (!dragging || dragSession.entityId() !== dragging) return;
    const cp = clientToCanvas(e.clientX, e.clientY);
    const newX = Math.round(Math.max(0, cp.x - dragOffset.x));
    const newY = Math.round(Math.max(0, cp.y - dragOffset.y));
    const newBand = getBandFromY(bandHeights, newY + 22); // 22 = half entity height approx

    // Dynamic band expansion: expand band if entity drags near bottom
    const bandIdx = newBand - 1;
    const bandTop = getBandTop(bandHeights, bandIdx);
    const withinBand = newY - bandTop;
    if (withinBand > bandHeights[bandIdx] - 50) {
      setBandHeights(prev => prev.map((h, i) => i === bandIdx ? h + 20 : h));
    }

    const placement = dragSession.move(newX, newY, newBand);
    setEntities(prev => prev.map(en => en.id === dragging ? { ...en, ...placement } : en));
    scheduleSave(dragging, () => updateEnergyEntityPositionAction(dragging, placement));
  }, [dragging, dragOffset, clientToCanvas, isPanning, panStart, bandResizing, bandResizeStartY, bandResizeStartHeight, zoom, bandHeights, scheduleSave, dragSession]);

  const handleMouseUp = useCallback(() => {
    if (isPanning) { setIsPanning(false); return; }
    if (bandResizing !== null) { setBandResizing(null); return; }
    finishDrag();
  }, [isPanning, bandResizing, finishDrag]);

  // --- Canvas click: tool actions ---
  const handleCanvasClick = useCallback(async (e: React.MouseEvent) => {
    if (!isOwner || dragging || isPanning || spaceDown || showContextMenu) return;
    if (activeTool === 'SELECT') {
      setSelectedEntity(null); setSidebarOpen(false); setEditedEntity(null); setLinkFrom(null);
      return;
    }
    if (activeTool === 'TEXT' || activeTool === 'STICKY_NOTE') {
      const pos = clientToCanvas(e.clientX, e.clientY);
      const type = activeTool === 'TEXT' ? 'TEXT' : 'STICKY_NOTE';
      const band = getBandFromY(bandHeights, pos.y);
      const result = await createEnergyEntityAction({
        canvasId, roleLabel: activeTool === 'TEXT' ? 'Text' : 'Note',
        entityType: type as never, primaryScale: 'COMMUNITY', energyState: 'NEUTRAL',
        visibility: 'VISIBLE', energyMagnitude: 'MEDIUM', energyRate: 'CHRONIC',
        internalPower: 'DISTRIBUTED', voiceAccess: 'FULL', boundaryPermeability: 'SEMI_PERMEABLE',
        selfDetermination: 'PRESENT', positionX: Math.round(pos.x), positionY: Math.round(pos.y), scaleBandY: band,
      });
      if (result.success && result.data) {
        const newEnt: EnergyEntity = { id: result.data.id, roleLabel: activeTool === 'TEXT' ? 'Text' : 'Note', entityType: type, primaryScale: 'COMMUNITY', energyState: 'NEUTRAL', positionX: Math.round(pos.x), positionY: Math.round(pos.y), scaleBandY: band, notes: null, widgetContent: null, deletedAt: null };
        setEntities(prev => [...prev, newEnt]);
        pushHistory({ type: 'CREATE_ENTITY', payload: { id: result.data.id }, inversePayload: { id: result.data.id } });
        setInlineEditId(result.data.id); setInlineEditValue(newEnt.roleLabel);
      }
      setActiveTool('SELECT');
    }
    if (activeTool === 'YOUTUBE' || activeTool === 'OSM') {
      const pos = clientToCanvas(e.clientX, e.clientY);
      setWidgetPos(pos); setWidgetTool(activeTool); setWidgetInput(''); setShowWidgetModal(true);
      setActiveTool('SELECT');
    }
  }, [isOwner, activeTool, canvasId, clientToCanvas, dragging, isPanning, spaceDown, showContextMenu, bandHeights, pushHistory]);

  const handleCreateWidget = useCallback(async () => {
    if (!widgetTool) return;
    setShowWidgetModal(false);
    const band = getBandFromY(bandHeights, widgetPos.y);
    const result = await createEnergyEntityAction({
      canvasId, roleLabel: widgetTool === 'YOUTUBE' ? 'YouTube' : 'Map',
      entityType: widgetTool === 'YOUTUBE' ? 'YOUTUBE_EMBED' : 'OSM_EMBED',
      primaryScale: 'COMMUNITY', energyState: 'NEUTRAL',
      visibility: 'VISIBLE', energyMagnitude: 'MEDIUM', energyRate: 'CHRONIC',
      internalPower: 'DISTRIBUTED', voiceAccess: 'FULL', boundaryPermeability: 'SEMI_PERMEABLE',
      selfDetermination: 'PRESENT', positionX: Math.round(widgetPos.x), positionY: Math.round(widgetPos.y),
      scaleBandY: band, widgetContent: widgetInput,
    } as never);
    if (result.success && result.data) {
      const isYoutube = widgetTool === 'YOUTUBE';
      const newEnt: EnergyEntity = { id: result.data.id, roleLabel: isYoutube ? 'YouTube' : 'Map', entityType: isYoutube ? 'YOUTUBE_EMBED' : 'OSM_EMBED', primaryScale: 'COMMUNITY', energyState: 'NEUTRAL', positionX: Math.round(widgetPos.x), positionY: Math.round(widgetPos.y), scaleBandY: band, notes: null, widgetContent: widgetInput, deletedAt: null };
      setEntities(prev => [...prev, newEnt]);
      pushHistory({ type: 'CREATE_ENTITY', payload: { id: result.data.id }, inversePayload: { id: result.data.id } });
    }
  }, [widgetTool, widgetPos, widgetInput, canvasId, bandHeights, pushHistory]);

  // --- Context menu (right-click: create energy entity) ---
  const handleContextMenu = useCallback((e: React.MouseEvent) => {
    if (!isOwner) { return; } e.preventDefault();
    setContextMenuPos({ x: e.clientX, y: e.clientY }); setShowContextMenu(true);
  }, [isOwner]);

  const handleCreateEntity = useCallback(async (entityType: string, energyState: string) => {
    setShowContextMenu(false);
    const pos = clientToCanvas(contextMenuPos.x, contextMenuPos.y);
    const band = getBandFromY(bandHeights, pos.y);
    const newLabel = tRef.current('canvas.newEntityType', { type: entityType.replaceAll('_', ' ').toLowerCase() });
    const result = await createEnergyEntityAction({
      canvasId, roleLabel: newLabel,
      entityType: entityType as never, primaryScale: 'COMMUNITY', energyState: energyState as never,
      visibility: 'VISIBLE', energyMagnitude: 'MEDIUM', energyRate: 'CHRONIC', internalPower: 'DISTRIBUTED',
      voiceAccess: 'FULL', boundaryPermeability: 'SEMI_PERMEABLE', selfDetermination: 'PRESENT',
      positionX: Math.round(pos.x), positionY: Math.round(pos.y), scaleBandY: band,
    });
    if (result.success && result.data) {
      const newEnt: EnergyEntity = { id: result.data.id, roleLabel: newLabel, entityType, primaryScale: 'COMMUNITY', energyState, positionX: Math.round(pos.x), positionY: Math.round(pos.y), scaleBandY: band, notes: null, widgetContent: null, deletedAt: null };
      setEntities(prev => [...prev, newEnt]);
      pushHistory({ type: 'CREATE_ENTITY', payload: { id: result.data.id }, inversePayload: { id: result.data.id } });
      setSelectedEntity(result.data.id); setEditedEntity(newEnt); setSidebarOpen(true);
    }
  }, [canvasId, contextMenuPos, clientToCanvas, bandHeights, pushHistory]);

  // --- Entity click ---
  const handleEntityDoubleClick = useCallback((e: React.MouseEvent, entityId: string) => {
    if (!isOwner) { return; } e.stopPropagation();
    const entity = entities.find(en => en.id === entityId);
    if (!entity) return;
    setInlineEditId(entityId); setInlineEditValue(entity.roleLabel);
  }, [entities, isOwner]);

  // --- Keyboard navigation (WCAG 2.1.1): every drag/select action has a key equivalent ---
  const moveEntityByKeyboard = useCallback((entityId: string, dx: number, dy: number) => {
    if (!isOwner) return;
    const entity = entities.find(en => en.id === entityId);
    if (!entity) return;
    const prev = { positionX: entity.positionX, positionY: entity.positionY, scaleBandY: entity.scaleBandY };
    const { x: newX, y: newY } = computeKeyboardMove(entity.positionX, entity.positionY, dx, dy, { x: CANVAS_WIDTH, y: totalCanvasHeight });
    // 22 = half entity height approx; same band rule as the mouse drag.
    const newBand = resolveBand(entity.scaleBandY, getBandFromY(bandHeights, entity.positionY + 22), getBandFromY(bandHeights, newY + 22));
    setEntities(prevList => prevList.map(en => en.id === entityId ? { ...en, positionX: newX, positionY: newY, scaleBandY: newBand } : en));
    scheduleSave(entityId, () => updateEnergyEntityPositionAction(entityId, { positionX: newX, positionY: newY, scaleBandY: newBand }));
    setSelectedEntity(entityId);
    // Coalesce rapid presses into one undo entry: extend the pending burst for
    // this entity, flush a burst for any other entity first.
    const pending = kbMoveBurstRef.current;
    if (pending && pending.entityId !== entityId) commitKeyboardMoveBurst();
    const burst = kbMoveBurstRef.current;
    const to = { positionX: newX, positionY: newY, scaleBandY: newBand };
    if (burst?.entityId === entityId) {
      if (burst.timer) clearTimeout(burst.timer);
      burst.to = to;
      burst.timer = setTimeout(commitKeyboardMoveBurst, ENERGY_KEYBOARD_UNDO_BURST_MS);
    } else {
      kbMoveBurstRef.current = { entityId, from: prev, to, timer: setTimeout(commitKeyboardMoveBurst, ENERGY_KEYBOARD_UNDO_BURST_MS) };
    }
  }, [entities, isOwner, bandHeights, totalCanvasHeight, scheduleSave, commitKeyboardMoveBurst]);

  const selectEntity = useCallback((entityId: string) => {
    if (activeTool === 'LINK' && isOwner) {
      if (!linkFrom) { setLinkFrom(entityId); return; }
      if (linkFrom !== entityId) { setLinkTo(entityId); setShowLinkModal(true); }
      return;
    }
    const entity = entities.find(en => en.id === entityId);
    if (!entity) return;
    if (selectedEntity === entityId) { setSelectedEntity(null); setSidebarOpen(false); setEditedEntity(null); }
    else { setSelectedEntity(entityId); setEditedEntity(entity); setSidebarOpen(true); }
  }, [entities, selectedEntity, activeTool, isOwner, linkFrom]);

  // --- Entity click (mouse equivalent of Enter/Space on a focused card) ---
  const handleEntityClick = useCallback((e: React.MouseEvent, entityId: string) => {
    e.stopPropagation();
    // Clicks inside an embedded player (e.g. the play button) are the player's own, not card selection.
    if (isInsideEmbed(e.target)) return;
    selectEntity(entityId);
  }, [selectEntity]);

  const focusEntityById = useCallback((entityId: string) => {
    setFocusedEntityId(entityId);
    const safeId = typeof CSS !== 'undefined' && typeof CSS.escape === 'function' ? CSS.escape(entityId) : entityId;
    viewportRef.current?.querySelector<HTMLElement>(`[data-entity-id="${safeId}"]`)?.focus();
  }, []);

  const handleEntityFocus = useCallback((entityId: string) => {
    setFocusedEntityId(entityId);
  }, []);

  const handleEntityMoveKeyDown = useCallback((e: React.KeyboardEvent, entityId: string) => {
    if (!isOwner || e.ctrlKey || e.metaKey || e.altKey) return;
    const delta = getArrowDelta(e.key, e.shiftKey ? ENERGY_KEYBOARD_MOVE_STEP_LARGE : ENERGY_KEYBOARD_MOVE_STEP);
    if (!delta) return;
    e.preventDefault(); e.stopPropagation();
    moveEntityByKeyboard(entityId, delta.dx, delta.dy);
  }, [isOwner, moveEntityByKeyboard]);

  const handleEntityActivateKeyDown = useCallback((e: React.KeyboardEvent, entityId: string) => {
    // Enter/Space on the embed's own play button must activate that button, not the card.
    if (isInsideEmbed(e.target)) return;
    e.preventDefault(); e.stopPropagation();
    if (e.key === 'Enter' && isOwner && selectedEntity === entityId && activeTool !== 'LINK') {
      const entity = entities.find(en => en.id === entityId);
      if (entity) { setInlineEditId(entityId); setInlineEditValue(entity.roleLabel); }
      return;
    }
    selectEntity(entityId);
  }, [isOwner, selectedEntity, activeTool, entities, selectEntity]);

  // Intra-group focus travel. Tab/Shift+Tab are deliberately NOT intercepted:
  // with roving tabindex there is a single tab stop and native Tab must be
  // free to enter and leave the canvas (WCAG 2.1.2). `[` / `]` move focus
  // between entities instead.
  const handleEntityFocusKeyDown = useCallback((e: React.KeyboardEvent, entityId: string) => {
    if (e.key !== '[' && e.key !== ']') return;
    const nextId = getNextEntityId(entities, entityId, e.key === '[');
    if (!nextId) return;
    e.preventDefault(); e.stopPropagation();
    commitKeyboardMoveBurst();
    focusEntityById(nextId);
  }, [entities, commitKeyboardMoveBurst, focusEntityById]);

  const handleEntityKeyDown = useCallback((e: React.KeyboardEvent, entityId: string) => {
    if (inlineEditId === entityId) return;
    // Keys pressed on the embed's own controls (play button) belong to that control, not the card.
    if (isInsideEmbed(e.target)) return;
    if (getArrowDelta(e.key, ENERGY_KEYBOARD_MOVE_STEP)) { handleEntityMoveKeyDown(e, entityId); return; }
    if (e.key === 'Enter' || e.key === ' ') { handleEntityActivateKeyDown(e, entityId); return; }
    if (e.key === '[' || e.key === ']') handleEntityFocusKeyDown(e, entityId);
  }, [inlineEditId, handleEntityMoveKeyDown, handleEntityActivateKeyDown, handleEntityFocusKeyDown]);

  const handleBandResizeKeyDown = useCallback((e: React.KeyboardEvent, bandIndex: number) => {
    if (!isOwner || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
    e.preventDefault(); e.stopPropagation();
    const step = e.shiftKey ? ENERGY_KEYBOARD_RESIZE_STEP_LARGE : ENERGY_KEYBOARD_RESIZE_STEP;
    const delta = e.key === 'ArrowUp' ? -step : step;
    // Band heights are session-local layout (mirrors the mouse path): no
    // persistence and no undo entry, unlike entity moves.
    setBandHeights(prev => prev.map((h, i) => i === bandIndex ? Math.max(ENERGY_MIN_BAND_HEIGHT, h + delta) : h));
  }, [isOwner]);

  const zoomViewportAtCenter = useCallback((direction: 1 | -1) => {
    const rect = viewportRef.current?.getBoundingClientRect();
    const fx = rect ? rect.left + rect.width / 2 : window.innerWidth / 2;
    const fy = rect ? rect.top + rect.height / 2 : window.innerHeight / 2;
    applyZoom(direction * ZOOM_STEP * 3, fx, fy);
  }, [applyZoom]);

  const handleViewportPanKeyDown = useCallback((e: React.KeyboardEvent, panStep: number) => {
    if (e.key === 'ArrowUp') { e.preventDefault(); setPan(p => ({ x: p.x, y: p.y + panStep })); return; }
    if (e.key === 'ArrowDown') { e.preventDefault(); setPan(p => ({ x: p.x, y: p.y - panStep })); return; }
    if (e.key === 'ArrowLeft') { e.preventDefault(); setPan(p => ({ x: p.x + panStep, y: p.y })); return; }
    if (e.key === 'ArrowRight') { e.preventDefault(); setPan(p => ({ x: p.x - panStep, y: p.y })); }
  }, []);

  const handleViewportZoomKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === '+' || e.key === '=') { e.preventDefault(); zoomViewportAtCenter(1); return; }
    if (e.key === '-' || e.key === '_') { e.preventDefault(); zoomViewportAtCenter(-1); return; }
    if (e.key === '0') { e.preventDefault(); handleResetView(); }
  }, [zoomViewportAtCenter]);

  const handleViewportKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.target !== e.currentTarget || e.ctrlKey || e.metaKey || e.altKey) return;
    if (isViewportPanKey(e.key)) {
      handleViewportPanKeyDown(e, e.shiftKey ? ENERGY_KEYBOARD_PAN_STEP * 3 : ENERGY_KEYBOARD_PAN_STEP);
      return;
    }
    handleViewportZoomKeyDown(e);
  }, [handleViewportPanKeyDown, handleViewportZoomKeyDown]);

  // Roving tabindex: a single entity carries tabIndex 0 (focused, else selected, else first).
  const rovingEntityId = focusedEntityId ?? selectedEntity ?? entities[0]?.id ?? null;

  // --- Update entity (sidebar and inline rename) ---
  // Local state first, so reselecting shows the typed text; the id guard keeps a
  // late write for one entity out of whichever entity is being edited now.
  const handleUpdateEntity = useCallback(async (id: string, data: { roleLabel?: string; notes?: string; widgetContent?: string }) => {
    setEntities(prev => prev.map(e => e.id === id ? { ...e, ...data } : e));
    setEditedEntity(prev => prev?.id === id ? { ...prev, ...data } : prev);
    await updateEnergyEntityAction(id, data);
  }, []);

  // --- Inline edit ---
  const handleInlineBlur = useCallback(async () => {
    if (!inlineEditId) return;
    setInlineEditId(null);
    await handleUpdateEntity(inlineEditId, { roleLabel: inlineEditValue.trim() || 'Text' });
  }, [inlineEditId, inlineEditValue, handleUpdateEntity]);

  // --- Create relation ---
  const handleCreateRelation = useCallback(async () => {
    if (!linkFrom || !linkTo) return;
    setShowLinkModal(false);
    const result = await createEnergyRelationAction({
      canvasId, fromEntityId: linkFrom, toEntityId: linkTo,
      energyFlow: linkFlow as never, powerDistance: 'PEER', informationFlow: 'TRANSPARENT', consent: 'AGREED',
      visibility: 'VISIBLE', energyMagnitude: 'MEDIUM',
    });
    if (result.success && result.data) {
      const newRel: EnergyRelation = { id: result.data.id, fromEntityId: linkFrom, toEntityId: linkTo, energyFlow: linkFlow, powerDistance: 'PEER', informationFlow: 'TRANSPARENT', consent: 'AGREED', energyMagnitude: 'MEDIUM', notes: null };
      setRelations(prev => [...prev, newRel]);
      pushHistory({ type: 'CREATE_RELATION', payload: { id: result.data.id }, inversePayload: { id: result.data.id } });
    }
    setLinkFrom(null); setLinkTo(null);
  }, [canvasId, linkFrom, linkTo, linkFlow, pushHistory]);

  const handleDeleteRelation = useCallback(async (relationId: string) => {
    if (!confirm(tRef.current('editSidebar.deleteConfirm'))) return;
    const removed = relations.find(r => r.id === relationId);
    await softDeleteEnergyRelationAction(relationId);
    setRelations(prev => prev.filter(r => r.id !== relationId));
    if (removed) {
      pushHistory({ type: 'DELETE_RELATION', payload: { id: relationId }, inversePayload: { relation: removed } });
    }
  }, [relations, pushHistory]);

  // --- Render SVG relations ---
  const renderRelations = () => relations.map(rel => {
    const from = entities.find(e => e.id === rel.fromEntityId);
    const to = entities.find(e => e.id === rel.toEntityId);
    if (!from || !to) return null;
    const fx = from.positionX + 60; const fy = from.positionY + 22;
    const tx = to.positionX + 60;   const ty = to.positionY + 22;
    const mx = (fx + tx) / 2;       const my = (fy + ty) / 2;
    const flowInfo = FLOW_COLORS[rel.energyFlow] ?? { stroke: '#6b7280', labelKey: 'canvas.flow.unknown' };
    const dx = tx - fx; const dy = ty - fy; const len = Math.hypot(dx, dy) || 1;
    const arrowX = tx - (dx / len) * 12; const arrowY = ty - (dy / len) * 12;
    return (
      <g key={rel.id} className="group" style={{ cursor: isOwner ? 'pointer' : 'default' }}>
        <line x1={fx} y1={fy} x2={arrowX} y2={arrowY} stroke={flowInfo.stroke} strokeWidth="2" strokeOpacity="0.7" markerEnd={`url(#arrow-${rel.energyFlow})`} />
        <rect x={mx - 30} y={my - 9} width={60} height={18} rx={4} fill="white" fillOpacity="0.85" />
      <text x={mx} y={my + 4} textAnchor="middle" fontSize="9" fill={flowInfo.stroke} className="pointer-events-none select-none font-medium">
        {t(flowInfo.labelKey)}
        </text>
        {isOwner && (
          <rect data-testid={`energy-relation-delete-${rel.id}`} x={mx - 30} y={my - 9} width={60} height={18} rx={4} fill="transparent" onClick={e => { e.stopPropagation(); handleDeleteRelation(rel.id); }} />
        )}
      </g>
    );
  });

  const gridSize = 24;
  const gridOffsetX = ((pan.x % (gridSize * zoom)) + gridSize * zoom) % (gridSize * zoom);
  const gridOffsetY = ((pan.y % (gridSize * zoom)) + gridSize * zoom) % (gridSize * zoom);
  let cursorClass: string;
  if (spaceDown || isPanning) { cursorClass = 'cursor-grab'; }
  else if (bandResizing !== null) { cursorClass = 'cursor-ns-resize'; }
  else if (activeTool === 'TEXT' || activeTool === 'STICKY_NOTE' || activeTool === 'YOUTUBE' || activeTool === 'OSM') { cursorClass = 'cursor-crosshair'; }
  else if (activeTool === 'LINK') { cursorClass = 'cursor-cell'; }
  else { cursorClass = 'cursor-default'; }

  return (
    <div className="relative flex h-full w-full overflow-hidden bg-gray-50">
      {/* Left toolbar */}
      <aside className="flex flex-col items-center gap-1 px-1.5 py-3 bg-white border-r border-gray-200 shadow-sm z-20 shrink-0">
      <ToolButton icon={<MousePointer2 size={18} />} label={t('canvas.toolbar.select')} active={activeTool === 'SELECT'} onClick={() => { setActiveTool('SELECT'); setLinkFrom(null); }} />
      <ToolButton icon={<Type size={18} />} label={t('canvas.toolbar.text')} active={activeTool === 'TEXT'} onClick={() => setActiveTool('TEXT')} />
      <ToolButton icon={<StickyNote size={18} />} label={t('canvas.toolbar.stickyNote')} active={activeTool === 'STICKY_NOTE'} onClick={() => setActiveTool('STICKY_NOTE')} />
      <ToolButton icon={<Link2 size={18} />} label={t('canvas.toolbar.connect')} active={activeTool === 'LINK'} onClick={() => { setActiveTool('LINK'); setLinkFrom(null); }} />
        <div className="w-8 h-px bg-gray-200 my-1" />
      <ToolButton icon={<Youtube size={18} />} label={t('canvas.toolbar.youtubeEmbed')} active={activeTool === 'YOUTUBE'} onClick={() => setActiveTool('YOUTUBE')} />
      <ToolButton icon={<MapPin size={18} />} label={t('canvas.toolbar.osmMapEmbed')} active={activeTool === 'OSM'} onClick={() => setActiveTool('OSM')} />
        <div className="flex-1" />
        <div className="w-8 h-px bg-gray-200 my-1" />
        <ToolButton icon={<ZoomIn size={18} />} label={t('canvas.toolbar.zoomIn')} active={false} onClick={handleZoomIn} />
        <div className="text-xs text-gray-500 font-mono w-10 text-center">{Math.round(zoom * 100)}%</div>
      <ToolButton icon={<ZoomOut size={18} />} label={t('canvas.toolbar.zoomOut')} active={false} onClick={handleZoomOut} />
      <ToolButton icon={<Maximize2 size={18} />} label={t('canvas.toolbar.resetView')} active={false} onClick={handleResetView} />
        <div className="w-8 h-px bg-gray-200 my-1" />
        <div className="relative">
          <ToolButton icon={<HelpCircle size={18} />} label={t('canvas.toolbar.help')} active={showHelp} onClick={() => setShowHelp(h => !h)} />
          {showHelp && (
            <div className="absolute left-full top-0 ml-2 bg-white rounded-xl border border-gray-200 shadow-xl p-4 w-64 text-xs text-gray-600 z-50">
            <h4 className="font-semibold text-gray-800 mb-2 text-sm">{t('canvas.help.title')}</h4>
            <ul className="space-y-1.5">
              <li><kbd className="bg-gray-100 px-1 rounded">{t('canvas.help.rightClick')}</kbd> {t('canvas.help.rightClickDesc')}</li>
              <li><kbd className="bg-gray-100 px-1 rounded">{t('canvas.help.doubleClick')}</kbd> {t('canvas.help.doubleClickDesc')}</li>
              <li><kbd className="bg-gray-100 px-1 rounded">{t('canvas.help.space')}</kbd> {t('canvas.help.spaceDesc')}</li>
              <li><kbd className="bg-gray-100 px-1 rounded">{t('canvas.help.scroll')}</kbd> {t('canvas.help.scrollDesc')}</li>
              <li><kbd className="bg-gray-100 px-1 rounded">{t('canvas.help.drag')}</kbd> {t('canvas.help.dragDesc')}</li>
              <li><kbd className="bg-gray-100 px-1 rounded">{t('common:shortcuts.undo', 'Ctrl+Z')}</kbd> {t('canvas.help.undo')} / <kbd className="bg-gray-100 px-1 rounded">{t('common:shortcuts.redo', 'Ctrl+Shift+Z')}</kbd> {t('canvas.help.redo')}</li>
              <li><kbd className="bg-gray-100 px-1 rounded">{t('canvas.help.delete')}</kbd> {t('canvas.help.deleteDesc')}</li>
              <li><kbd className="bg-gray-100 px-1 rounded">{t('canvas.help.moveKeys')}</kbd> {t('canvas.help.moveKeysDesc')}</li>
              <li><kbd className="bg-gray-100 px-1 rounded">{t('canvas.help.cycleKeys')}</kbd> {t('canvas.help.cycleKeysDesc')}</li>
              <li><kbd className="bg-gray-100 px-1 rounded">{t('canvas.help.selectKeys')}</kbd> {t('canvas.help.selectKeysDesc')}</li>
              <li><kbd className="bg-gray-100 px-1 rounded">{t('canvas.help.panKeys')}</kbd> {t('canvas.help.panKeysDesc')}</li>
              <li><kbd className="bg-gray-100 px-1 rounded">{t('canvas.help.resizeKeys')}</kbd> {t('canvas.help.resizeKeysDesc')}</li>
              <li><kbd className="bg-gray-100 px-1 rounded">{t('canvas.help.keyboardToggle')}</kbd> {t('canvas.help.keyboardToggleDesc')}</li>
              </ul>
            </div>
          )}
        </div>
      </aside>

      {/* Canvas viewport: natively focusable with arrow-key pan / +/- zoom.
          role="region" (not application): screen-reader users stay in browse mode; the help overlay documents the keys. */}
      <div // NOSONAR(S6847) — custom pan/zoom canvas surface with documented arrow-key path; no native element expresses a focusable pan surface, and region keeps screen-reader browse mode
        ref={viewportRef}
        tabIndex={0} // NOSONAR(S6845) — region viewport is intentionally focusable for arrow-key pan and zoom; see the NOSONAR on the opening line
        role="region"
        aria-label={t('canvas.keyboard.viewportLabel')}
        className={`relative flex-1 overflow-hidden select-none focus-visible:outline-2 focus-visible:outline-indigo-600 focus-visible:outline-offset-[-2px] ${cursorClass}`}
        style={{
          backgroundImage: `radial-gradient(circle, #cbd5e1 1px, transparent 1px)`,
          backgroundSize: `${gridSize * zoom}px ${gridSize * zoom}px`,
          backgroundPosition: `${gridOffsetX}px ${gridOffsetY}px`,
          backgroundColor: '#f9fafb',
          touchAction: 'none',
        }}
        onWheel={handleWheel}
        onMouseDown={handleViewportMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        onContextMenu={handleContextMenu}
        onClick={handleCanvasClick}
        onKeyDown={handleViewportKeyDown}
      >
        {/* Transformed canvas */}
        <div data-testid="energy-canvas-transform" style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`, transformOrigin: '0 0', position: 'absolute', top: 0, left: 0, width: `${CANVAS_WIDTH}px`, height: `${totalCanvasHeight}px` }}>
          {/* SVG defs + relations */}
          <svg className="absolute inset-0 pointer-events-none overflow-visible" style={{ width: '100%', height: '100%', zIndex: 5 }}>
            <defs>
              {Object.entries(FLOW_COLORS).map(([key, val]) => (
                <marker key={key} id={`arrow-${key}`} markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto">
                  <path d="M0,0 L0,6 L8,3 z" fill={val.stroke} fillOpacity="0.7" />
                </marker>
              ))}
            </defs>
            {renderRelations()}
          </svg>

          {/* Band rows */}
          {SCALE_BANDS.map((label, index) => {
            const top = getBandTop(bandHeights, index);
            const h = bandHeights[index];
            const isEven = index % 2 === 0;
            return (
              <div key={label} className="absolute left-0 right-0 pointer-events-none" style={{ top, height: h, backgroundColor: isEven ? 'rgba(248,250,252,0.55)' : 'rgba(241,245,249,0.55)', zIndex: 0 }}>
                <div className="absolute left-3 top-3">
                  <span className="text-xs font-medium uppercase tracking-wider select-none" style={{ color: '#94a3b8' }}>{t(label)}</span>
                </div>
                {/* Resize handle: focusable separator with arrow-key resize */}
                <div // NOSONAR(S6847) — splitter separator with arrow-key resize and value semantics; native separator has no keyboard resize, and the help overlay documents the keys
                  tabIndex={0} // NOSONAR(S6845) — separator is a focusable splitter with arrow-key resize and aria value semantics
                  role="separator"
                  aria-orientation="horizontal"
                  aria-label={t('canvas.keyboard.resizeLabel', { band: t(label) })}
                  aria-valuenow={Math.round(h)}
                  aria-valuemin={ENERGY_MIN_BAND_HEIGHT}
                  aria-valuemax={800}
                  className="absolute bottom-0 left-0 right-0 pointer-events-auto cursor-ns-resize group focus-visible:outline-2 focus-visible:outline-indigo-600 focus-visible:outline-offset-[-2px]"
                  style={{ height: 8, zIndex: 15 }}
                  onMouseDown={(e) => handleBandResizeMouseDown(e, index)}
                  onKeyDown={(e) => handleBandResizeKeyDown(e, index)}
                >
                  <div className="absolute bottom-0 left-0 right-0 h-px bg-gray-200 group-hover:bg-indigo-400 group-hover:h-0.5 transition-all" />
                </div>
              </div>
            );
          })}

          {/* Entities */}
          {entities.map(entity => (
            <EnergyEntityCard
              key={entity.id}
              entity={entity}
              isSelected={selectedEntity === entity.id}
              isDragging={dragging === entity.id}
              isLinkSource={linkFrom === entity.id}
              isInlineEditing={inlineEditId === entity.id}
              inlineEditValue={inlineEditValue}
              inlineInputRef={inlineInputRef as React.RefObject<HTMLTextAreaElement>}
              isOwner={isOwner}
              tabIndex={getEntityTabIndex(entity.id, inlineEditId, rovingEntityId)}
              ariaLabel={t('canvas.keyboard.entityLabel', { label: entity.roleLabel, x: Math.round(entity.positionX), y: Math.round(entity.positionY), band: entity.scaleBandY })}
              onFocus={() => handleEntityFocus(entity.id)}
              onKeyDown={(e) => handleEntityKeyDown(e, entity.id)}
              onMouseDown={(e) => handleEntityMouseDown(e, entity.id)}
              onClick={(e) => handleEntityClick(e, entity.id)}
              onDoubleClick={(e) => handleEntityDoubleClick(e, entity.id)}
              onInlineChange={setInlineEditValue}
              onInlineBlur={handleInlineBlur}
              onInlineKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleInlineBlur(); }
                if (e.key === 'Escape') setInlineEditId(null);
                e.stopPropagation();
              }}
            />
          ))}
        </div>

        {/* Saving + hints */}
    {saving && <div className="absolute top-3 right-3 text-xs text-indigo-500 dark:text-indigo-300 bg-white/90 dark:bg-indigo-950/90 border border-indigo-100 dark:border-indigo-800 px-2 py-1 rounded-lg shadow animate-pulse z-30">{t('canvas.saving')}</div>}
    {activeTool !== 'SELECT' && (
      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 text-xs text-gray-500 dark:text-gray-400 bg-white/90 dark:bg-gray-900/90 border border-gray-200 dark:border-gray-700 px-3 py-1.5 rounded-full shadow z-30 pointer-events-none">
        {activeTool === 'TEXT' && t('canvas.hint.clickToAddText')}
        {activeTool === 'STICKY_NOTE' && t('canvas.hint.clickToAddStickyNote')}
        {activeTool === 'LINK' && (linkFrom ? t('canvas.hint.clickTargetEntity') : t('canvas.hint.clickSourceEntity'))}
        {activeTool === 'YOUTUBE' && t('canvas.hint.clickToPlaceYoutube')}
        {activeTool === 'OSM' && t('canvas.hint.clickToPlaceOsm')}
      </div>
    )}
    {!isOwner && <div className="absolute bottom-4 right-4 text-xs text-gray-400 dark:text-gray-400 bg-white/80 dark:bg-gray-900/80 border border-gray-200 dark:border-gray-700 px-2 py-1 rounded-lg shadow-sm pointer-events-none z-20">{t('canvas.viewOnly')}</div>}
      </div>

      {/* Context menu */}
      <EnergyContextMenu position={contextMenuPos} visible={showContextMenu} onSelect={handleCreateEntity} onClose={() => setShowContextMenu(false)} />

      {/* Edit sidebar */}
      <EnergyEditSidebar
        entity={editedEntity}
        isOpen={sidebarOpen && editedEntity !== null}
        onClose={() => { setSidebarOpen(false); setEditedEntity(null); setSelectedEntity(null); }}
        isOwner={isOwner}
        onDelete={handleDeleteEntity}
        onUpdate={handleUpdateEntity}
      />

      {/* Link creation modal */}
      {showLinkModal && (
        <div // NOSONAR(S6848) — backdrop convenience mouse-dismiss; keyboard users close via the dialog's own close control — a native element here is a bogus tab stop
          className="fixed inset-0 bg-black/25 flex items-center justify-center z-50" onClick={() => { setShowLinkModal(false); setLinkFrom(null); setLinkTo(null); }}>
          <div // NOSONAR(S6848) — backdrop convenience mouse-dismiss; keyboard users close via the dialog's own close control — a native element here is a bogus tab stop
            className="bg-white rounded-2xl p-6 max-w-xs w-full mx-4 shadow-2xl border border-gray-100" onClick={e => e.stopPropagation()}>
            <h3 className="text-base font-semibold text-gray-900 mb-4">{t('canvas.linkModal.createRelation')}</h3>
            <div className="space-y-2 mb-4">
              {Object.entries(FLOW_COLORS).map(([key, val]) => (
                <button key={key} onClick={() => setLinkFlow(key)}
                  className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl border-2 text-sm transition-colors ${linkFlow === key ? 'border-indigo-500 bg-indigo-50' : 'border-gray-200 hover:border-gray-300'}`}
                >
                <span className="w-3 h-3 rounded-full" style={{ backgroundColor: val.stroke }} />
                {t(val.labelKey)} {t('canvas.linkModal.flow')}
                </button>
              ))}
            </div>
            <div className="flex gap-2">
        <button onClick={handleCreateRelation} className="flex-1 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500 transition-colors">{t('canvas.linkModal.connect')}</button>
        <button onClick={() => { setShowLinkModal(false); setLinkFrom(null); setLinkTo(null); }} className="flex-1 rounded-xl border border-gray-200 bg-gray-50 px-4 py-2 text-sm text-gray-600 hover:bg-gray-100 transition-colors">{t('canvas.linkModal.cancel')}</button>
            </div>
          </div>
        </div>
      )}

      {/* Widget URL modal */}
      {showWidgetModal && (
        <div // NOSONAR(S6848) — backdrop convenience mouse-dismiss; keyboard users close via the dialog's own close control — a native element here is a bogus tab stop
          className="fixed inset-0 bg-black/25 flex items-center justify-center z-50" onClick={() => setShowWidgetModal(false)}>
          <div // NOSONAR(S6848) — backdrop convenience mouse-dismiss; keyboard users close via the dialog's own close control — a native element here is a bogus tab stop
            className="bg-white rounded-2xl p-6 max-w-sm w-full mx-4 shadow-2xl border border-gray-100" onClick={e => e.stopPropagation()}>
        <h3 className="text-base font-semibold text-gray-900 mb-1">{widgetTool === 'YOUTUBE' ? t('canvas.widgetModal.youtubeVideo') : t('canvas.widgetModal.openStreetMap')}</h3>
        <p className="text-xs text-gray-400 mb-4">{widgetTool === 'YOUTUBE' ? t('canvas.widgetModal.pasteYoutubeUrl') : t('canvas.widgetModal.enterCoordinates')}</p>
            <input autoFocus value={widgetInput} onChange={e => setWidgetInput(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') { handleCreateWidget(); } if (e.key === 'Escape') { setShowWidgetModal(false); } }}
              className="w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-700 mb-4 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              placeholder={widgetTool === 'YOUTUBE' ? t('canvas.widgetModal.youtubePlaceholder') : t('canvas.widgetModal.osmPlaceholder')}
            />
            <div className="flex gap-2">
        <button onClick={handleCreateWidget} className="flex-1 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500 transition-colors">{t('canvas.widgetModal.add')}</button>
        <button onClick={() => setShowWidgetModal(false)} className="flex-1 rounded-xl border border-gray-200 bg-gray-50 px-4 py-2 text-sm text-gray-600 hover:bg-gray-100 transition-colors">{t('canvas.widgetModal.cancel')}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function ToolButton({ icon, label, active, onClick, disabled }: Readonly<{ icon: React.ReactNode; label: string; active: boolean; onClick: () => void; disabled?: boolean }>) {
  const activeClass = active ? 'bg-indigo-100 text-indigo-700' : 'text-gray-500 hover:bg-gray-100 hover:text-gray-700';
  const disabledClass = disabled ? 'opacity-30 cursor-not-allowed' : 'cursor-pointer';
  return (
    <button onClick={onClick} disabled={disabled} title={label}
      className={`w-9 h-9 flex items-center justify-center rounded-lg transition-colors ${activeClass} ${disabledClass}`}
    >{icon}</button>
  );
}
