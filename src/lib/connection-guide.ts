export type ConnectionGuideTopic = { id: string; title: string; questions: string[]; agreement: string };

export type ConnectingGuide = {
  timeEstimate: string;
  types: { id: string; title: string; note: string }[];
  tiers: { id: string; meantFor: string; topics: string }[];
  topics: ConnectionGuideTopic[];
  safetyNote: string;
  flow: string[];
  privacy: { note: string; shared: string; sharedStored: boolean };
  minimum: Record<string, string>;
  agreementRules: string[];
  situation: { title: string; story: string; options: string[] };
  template: { columns: string[]; confirmLine: string; note: string };
  requiredCopy: { notLegal: string; independentAdvice: string; outsideHelp: string; leaveFreely: string };
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

function isNonEmptyStringArray(value: unknown): value is string[] {
  return isStringArray(value) && value.length > 0 && value.every((item) => item.length > 0);
}

/** Lists the guide renders with each item as its React key, so items must be distinct. */
function isDistinctNonEmptyStringArray(value: unknown): value is string[] {
  return isNonEmptyStringArray(value) && new Set(value).size === value.length;
}

function isTopic(value: unknown): boolean {
  if (!isRecord(value)) return false;
  return (
    typeof value.id === 'string' &&
    value.id.length > 0 &&
    typeof value.title === 'string' &&
    value.title.length > 0 &&
    isNonEmptyStringArray(value.questions) &&
    typeof value.agreement === 'string' &&
    value.agreement.length > 0
  );
}

function isTemplate(value: unknown): boolean {
  if (!isRecord(value)) return false;
  return isDistinctNonEmptyStringArray(value.columns) && typeof value.confirmLine === 'string' && value.confirmLine.length > 0 && typeof value.note === 'string' && value.note.length > 0;
}

function isRequiredCopy(value: unknown): boolean {
  if (!isRecord(value)) return false;
  return ['notLegal', 'independentAdvice', 'outsideHelp', 'leaveFreely'].every((key) => typeof value[key] === 'string' && (value[key] as string).length > 0);
}

function isPrivacy(value: unknown): boolean {
  if (!isRecord(value)) return false;
  return typeof value.note === 'string' && value.note.length > 0 && typeof value.shared === 'string' && typeof value.sharedStored === 'boolean';
}

function isSituation(value: unknown): boolean {
  if (!isRecord(value)) return false;
  return (
    typeof value.title === 'string' &&
    value.title.length > 0 &&
    typeof value.story === 'string' &&
    value.story.length > 0 &&
    isDistinctNonEmptyStringArray(value.options)
  );
}

function isMinimum(value: unknown): boolean {
  if (!isRecord(value)) return false;
  const entries = Object.entries(value);
  return entries.length > 0 && entries.every(([key, item]) => key.length > 0 && typeof item === 'string' && item.length > 0);
}

function isTypeEntry(value: unknown): boolean {
  if (!isRecord(value)) return false;
  return typeof value.id === 'string' && value.id.length > 0 && typeof value.title === 'string' && value.title.length > 0 && typeof value.note === 'string' && value.note.length > 0;
}

function isTierEntry(value: unknown): boolean {
  if (!isRecord(value)) return false;
  return typeof value.id === 'string' && value.id.length > 0 && typeof value.meantFor === 'string' && value.meantFor.length > 0 && typeof value.topics === 'string' && value.topics.length > 0;
}

function hasTopicShape(value: Record<string, unknown>): boolean {
  return (
    Array.isArray(value.topics) &&
    value.topics.length === 8 &&
    (value.topics as unknown[]).every(isTopic) &&
    typeof value.timeEstimate === 'string' &&
    value.timeEstimate.length > 0 &&
    typeof value.safetyNote === 'string' &&
    value.safetyNote.length > 0
  );
}

function hasCollectionShape(value: Record<string, unknown>): boolean {
  return (
    Array.isArray(value.types) &&
    value.types.length > 0 &&
    (value.types as unknown[]).every(isTypeEntry) &&
    Array.isArray(value.tiers) &&
    value.tiers.length > 0 &&
    (value.tiers as unknown[]).every(isTierEntry) &&
    isDistinctNonEmptyStringArray(value.flow) &&
    isDistinctNonEmptyStringArray(value.agreementRules)
  );
}

function hasContentShape(value: Record<string, unknown>): boolean {
  return isPrivacy(value.privacy) && isMinimum(value.minimum) && isSituation(value.situation) && isTemplate(value.template) && isRequiredCopy(value.requiredCopy);
}

/** Validates unknown JSON as a ConnectingGuide. Strict so malformed locale data fails closed. */
export function isConnectingGuide(value: unknown): value is ConnectingGuide {
  if (!isRecord(value)) return false;
  return hasTopicShape(value) && hasCollectionShape(value) && hasContentShape(value);
}

/** Parses raw JSON text into a ConnectingGuide, or null when malformed. No I/O. */
export function parseConnectionGuide(raw: string): ConnectingGuide | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    return isConnectingGuide(parsed) ? parsed : null;
  } catch {
    return null;
  }
}
