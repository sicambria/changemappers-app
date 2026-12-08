import type { WizardPresetId, WizardDefinition } from '../wizard-types';
import { socialStartupPreset } from './social-startup';
import { localCommunityPreset } from './local-community';
import { crossBorderPreset } from './cross-border';
import { policyFeedbackPreset } from './policy-feedback';

export const WIZARD_PRESETS: Record<WizardPresetId, WizardDefinition> = {
  'social-startup': socialStartupPreset,
  'local-community': localCommunityPreset,
  'cross-border': crossBorderPreset,
  'policy-feedback': policyFeedbackPreset,
};

export const WIZARD_PRESET_IDS = Object.keys(WIZARD_PRESETS) as WizardPresetId[];
