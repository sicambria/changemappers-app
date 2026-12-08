export type WizardFieldType =
  | 'textarea'
  | 'text'
  | 'select'
  | 'rdg-multi'
  | 'combobox'
  | 'multi-combobox'
  | 'tags'
  | 'toggle';

export type WizardField = {
  name: keyof WizardFormData;
  type: WizardFieldType;
  optionsKey?: string;
  optionsLoader?: 'rdgGoals' | 'socialCauses';
  maxTags?: number;
  maxLength?: number;
  rows?: number;
  labelKey?: string;
  placeholderKey?: string;
};

export type MentorHighlight = 'trust' | 'clarity' | 'credibility' | 'resonance';

export type WizardStep = {
  id: string;
  fields: WizardField[];
  mentorMessageKey: string;
  mentorHighlight: MentorHighlight;
  isOptional?: boolean;
  patternTrigger?: boolean;
};

export type WizardDefinition = {
  id: string;
  titleKey: string;
  descriptionKey: string;
  iconName: string;
  steps: WizardStep[];
  defaultValues?: Partial<WizardFormData>;
};

export type WizardPresetId =
  | 'social-startup'
  | 'local-community'
  | 'cross-border'
  | 'policy-feedback';

// Pitch fields accumulated during wizard (all optional until submit)
export type WizardFormData = {
  name?: string;
  summary?: string;
  location?: string;
  localContext?: string;
  systemicChallenge?: string;
  vision?: string;
  rdgTags?: string[];
  expectedOutcomes?: string;
  teamDescription?: string;
  experience?: string;
  evidenceLinks?: string[];
  temporalClass?: 'PROJECT' | 'SEASONAL' | 'GENERATIONAL';
  license?: string;
  protocolLabels?: Array<'TK_NOTICE' | 'TK_ATTRIBUTION' | 'BC_NOTICE' | 'BC_PROVENANCE'>;
  casesWithProvenance?: boolean;
  notInRoomAck?: string;
  stage?: 'IDEA' | 'RESEARCH' | 'PROTOTYPE' | 'PILOT' | 'OPERATING' | 'SCALING';
  mainObstacles?: string;
  needsSkills?: string[];
  needsFunding?: boolean;
  fundingAmount?: number;
  fundingCurrency?: string;
  needsPartners?: boolean;
  needsVolunteers?: boolean;
  needsKnowledge?: string;
  needsOther?: string;
  callToAction?: string;
  contactEmail?: string;
  usePlatformMessaging?: boolean;
  topicTags?: string[];
  communityId?: string;
  initiativeId?: string;
  language?: 'hu' | 'en';
  website?: string;
};

// Required fields from createPitchSchema (no .optional(), no .default())
export const WIZARD_REQUIRED_FIELDS: Array<keyof WizardFormData> = [
  'name',
  'summary',
  'location',
  'localContext',
  'systemicChallenge',
  'vision',
  'rdgTags',
  'expectedOutcomes',
  'teamDescription',
  'stage',
  'mainObstacles',
  'callToAction',
];
