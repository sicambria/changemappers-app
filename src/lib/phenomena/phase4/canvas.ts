import {
  PHASE4_LIMITS,
  canvasBindingRequestSchema,
  type ParsedPhenomenaCanvasBindingRequest,
} from './contracts';
import type { PhenomenaGraphEdgeResult, PhenomenaGraphNodeResult } from './repository';

export interface PhenomenaCanvasBindingEntity {
  externalKey: string; roleLabel: string; semanticType: string;
  latitude: number | null; longitude: number | null;
  evidenceClass: string; provenance: unknown;
}
export interface PhenomenaCanvasBindingRelation {
  externalKey: string; fromExternalKey: string; toExternalKey: string;
  relationType: string; weight: number | null; confidence: number | null;
  evidenceClass: string; explanation: string | null; provenance: unknown;
}
export interface PhenomenaCanvasBinding {
  version: 'phenomena-canvas-binding-v1';
  source: { datasetVersionId: string; projectionSlug: string };
  entities: PhenomenaCanvasBindingEntity[]; relations: PhenomenaCanvasBindingRelation[];
  caveat: string;
}
function externalKey(projectionSlug: string, nodeKey: string): string {
  return `phenomena:${projectionSlug}:${nodeKey}`;
}
function selectNodes(nodes: readonly PhenomenaGraphNodeResult[], request: ParsedPhenomenaCanvasBindingRequest): PhenomenaGraphNodeResult[] {
  const selected = new Set(request.selectedNodeKeys);
  const result = nodes.filter((node) => selected.has(node.nodeKey)).sort((left, right) => left.nodeKey.localeCompare(right.nodeKey));
  if (result.length !== selected.size) throw new Error('Canvas binding selection contains a node outside the graph result');
  if (result.length > PHASE4_LIMITS.maxNeighborhoodNodes) throw new Error('Canvas binding exceeds the node budget');
  return result;
}
export function toPhenomenaCanvasBinding(input: {
  request: unknown; nodes: readonly PhenomenaGraphNodeResult[]; edges: readonly PhenomenaGraphEdgeResult[];
}): PhenomenaCanvasBinding {
  const request = canvasBindingRequestSchema.parse(input.request);
  const nodes = selectNodes(input.nodes, request);
  const nodeKeys = new Set(nodes.map((node) => node.nodeKey));
  const edges = request.includeRelations
    ? input.edges
      .filter((edge) => nodeKeys.has(edge.sourceNodeKey) && nodeKeys.has(edge.targetNodeKey))
      .sort((left, right) => `${left.sourceNodeKey}|${left.targetNodeKey}|${left.relationType}`.localeCompare(`${right.sourceNodeKey}|${right.targetNodeKey}|${right.relationType}`))
    : [];
  return {
    version: 'phenomena-canvas-binding-v1',
    source: { datasetVersionId: request.datasetVersionId, projectionSlug: request.projectionSlug },
    entities: nodes.map((node) => ({
      externalKey: externalKey(request.projectionSlug, node.nodeKey), roleLabel: node.label,
      semanticType: node.nodeType, latitude: node.latitude, longitude: node.longitude,
      evidenceClass: node.evidenceClass, provenance: node.provenance,
    })),
    relations: edges.map((edge) => ({
      externalKey: `phenomena:${request.projectionSlug}:${edge.id}`,
      fromExternalKey: externalKey(request.projectionSlug, edge.sourceNodeKey),
      toExternalKey: externalKey(request.projectionSlug, edge.targetNodeKey),
      relationType: edge.relationType, weight: edge.weight, confidence: edge.confidence,
      evidenceClass: edge.evidenceClass, explanation: edge.explanation, provenance: edge.provenance,
    })),
    caveat: 'Derived graph evidence is not causal proof; inspect provenance and uncertainty before adding it to a user-authored canvas.',
  };
}
