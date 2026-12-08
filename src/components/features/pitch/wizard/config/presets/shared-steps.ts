import type { MentorHighlight, WizardField, WizardStep } from '../wizard-types';

export function makeStep(
  id: string,
  fields: WizardField[],
  mentorMessageKey: string,
  mentorHighlight: MentorHighlight,
  flags?: { isOptional?: boolean; patternTrigger?: boolean },
): WizardStep {
  return {
    id,
    fields,
    mentorMessageKey,
    mentorHighlight,
    ...(flags?.isOptional === true ? { isOptional: true as const } : {}),
    ...(flags?.patternTrigger === true ? { patternTrigger: true as const } : {}),
  };
}

export function nameStep(): WizardStep {
  return makeStep(
    'name',
    [{ name: 'name', type: 'text', maxLength: 80 }],
    'steps.name.mentor',
    'clarity',
  );
}

export function summaryStep(mentorMessageKey: string): WizardStep {
  return makeStep(
    'summary',
    [{ name: 'summary', type: 'textarea', rows: 3, maxLength: 200 }],
    mentorMessageKey,
    'clarity',
  );
}

export function locationStep(mentorMessageKey: string, mentorHighlight: MentorHighlight): WizardStep {
  return makeStep(
    'location',
    [{ name: 'location', type: 'text', maxLength: 120 }],
    mentorMessageKey,
    mentorHighlight,
  );
}

export function localContextStep(mentorMessageKey: string, mentorHighlight: MentorHighlight): WizardStep {
  return makeStep(
    'localContext',
    [{ name: 'localContext', type: 'textarea', rows: 4, maxLength: 500 }],
    mentorMessageKey,
    mentorHighlight,
  );
}

export function systemicChallengeStep(mentorMessageKey: string): WizardStep {
  return makeStep(
    'systemicChallenge',
    [{ name: 'systemicChallenge', type: 'textarea', rows: 3, maxLength: 300 }],
    mentorMessageKey,
    'resonance',
    { patternTrigger: true },
  );
}

export function visionStep(mentorMessageKey: string): WizardStep {
  return makeStep(
    'vision',
    [{ name: 'vision', type: 'textarea', rows: 3, maxLength: 300 }],
    mentorMessageKey,
    'resonance',
    { patternTrigger: true },
  );
}

export function rdgTagsStep(): WizardStep {
  return makeStep(
    'rdgTags',
    [{ name: 'rdgTags', type: 'rdg-multi' }],
    'steps.rdgTags.mentor',
    'credibility',
  );
}

export function topicTagsStep(): WizardStep {
  return makeStep(
    'topicTags',
    [{ name: 'topicTags', type: 'tags', maxTags: 5 }],
    'steps.topicTags.mentor',
    'clarity',
    { isOptional: true },
  );
}

export function protocolLabelsStep(): WizardStep {
  return makeStep(
    'protocolLabels',
    [{ name: 'protocolLabels', type: 'multi-combobox', optionsKey: 'options.protocolLabels' }],
    'steps.protocolLabels.mentor',
    'trust',
    { isOptional: true },
  );
}

export function stageStep(mentorMessageKey: string): WizardStep {
  return makeStep(
    'stage',
    [{ name: 'stage', type: 'select', optionsKey: 'options.stage' }],
    mentorMessageKey,
    'credibility',
  );
}

export function expectedOutcomesStep(mentorMessageKey: string): WizardStep {
  return makeStep(
    'expectedOutcomes',
    [{ name: 'expectedOutcomes', type: 'textarea', rows: 3, maxLength: 400 }],
    mentorMessageKey,
    'clarity',
  );
}

export function teamDescriptionStep(mentorMessageKey: string): WizardStep {
  return makeStep(
    'teamDescription',
    [{ name: 'teamDescription', type: 'textarea', rows: 3, maxLength: 300 }],
    mentorMessageKey,
    'trust',
  );
}

export function mainObstaclesStep(mentorMessageKey: string): WizardStep {
  return makeStep(
    'mainObstacles',
    [{ name: 'mainObstacles', type: 'textarea', rows: 3, maxLength: 400 }],
    mentorMessageKey,
    'credibility',
  );
}

export function needsStep(): WizardStep {
  return makeStep(
    'needs',
    [
      { name: 'needsFunding', type: 'toggle', labelKey: 'steps.needs.funding' },
      { name: 'needsPartners', type: 'toggle', labelKey: 'steps.needs.partners' },
      { name: 'needsVolunteers', type: 'toggle', labelKey: 'steps.needs.volunteers' },
    ],
    'steps.needs.mentor',
    'trust',
  );
}

export function callToActionStep(mentorMessageKey: string): WizardStep {
  return makeStep(
    'callToAction',
    [{ name: 'callToAction', type: 'textarea', rows: 2, maxLength: 200 }],
    mentorMessageKey,
    'clarity',
  );
}
