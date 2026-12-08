import type { WizardFormData } from './config/wizard-types';

export function buildResearchPrompt(data: Partial<WizardFormData>): string {
  const lines: string[] = [];
  if (data.name) lines.push(`Research brief for: ${data.name}`);
  if (data.location || data.localContext) lines.push(`Location / context: ${[data.location, data.localContext].filter(Boolean).join(' — ')}`);
  if (data.systemicChallenge) lines.push(`Core challenge: ${data.systemicChallenge}`);
  if (data.vision) lines.push(`Vision: ${data.vision}`);
  if (data.rdgTags?.length) lines.push(`RDG alignment: ${data.rdgTags.join(', ')}`);
  if (data.topicTags?.length) lines.push(`Topic areas: ${data.topicTags.join(', ')}`);
  lines.push(
    '',
    'Please research:',
    '1. Similar initiatives worldwide and their outcomes',
    '2. Evidence-based approaches effective for this type of challenge',
    '3. Key stakeholders, funders, and expert communities in this space',
    '4. Relevant datasets, reports, or policy frameworks',
    '5. Common failure modes and how comparable efforts avoided them',
  );
  return lines.join('\n');
}

export function buildAdversarialPrompt(data: Partial<WizardFormData>): string {
  const lines: string[] = [];
  if (data.name) lines.push(`Adversarial review for: ${data.name}`);
  if (data.summary) lines.push(`Summary: ${data.summary}`);
  if (data.systemicChallenge) lines.push(`Challenge: ${data.systemicChallenge}`);
  if (data.vision) lines.push(`Proposed vision: ${data.vision}`);
  lines.push(
    '',
    'Act as a rigorous, skeptical evaluator. Identify:',
    '1. Factual claims that need verification or stronger evidence',
    '2. Blind spots — overlooked stakeholders, affected communities, or second-order effects',
    '3. Systemic risks or unintended consequences of the proposed approach',
    '4. Counter-narratives or competing evidence that weakens the case',
    '5. Weaknesses in feasibility, team composition, or resource assumptions',
    '6. What this pitch would look like to its strongest critic',
    '',
    'The goal is to make the pitch stronger, not to dismiss it.',
  );
  return lines.join('\n');
}
