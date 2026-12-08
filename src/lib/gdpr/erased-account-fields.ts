import { Availability, ChangemakerLevel, Prisma } from '@/lib/prisma';

/**
 * Values erasure writes so the tombstone row keeps no rights and no profile
 * choices. Every User column is either written by erasure or listed with a
 * reason in the GDPR column guard test.
 */
export function erasedAccountRightsAndChoices() {
  return {
    // An erased account holds no rights. The row stays, so these must be dropped
    // here or they outlive the person.
    isAdmin: false,
    isModerator: false,
    inviteSlotsTotal: 0,
    totpSecretEncrypted: null,
    totpEnrolledAt: null,
    totpLastUsedStep: null,
    isTotpEnabled: false,
    // Profile choices that describe the person.
    timezone: null,
    workingSectors: [] as string[],
    archetypes: [] as [],
    isRemoteCapable: false,
    availability: Availability.AWAY,
    changemakeLevel: ChangemakerLevel.LEVEL_2,
    seekingConnections: false,
    seekingCoFounders: false,
    seekingSupport: false,
    seekingLocalEcoCommunity: false,
    seekingIntentionalCommunity: false,
    highStakesProjectHelp: false,
    strictNoRomance: false,
    allowSensitiveMatching: false,
    emailNotificationsEnabled: false,
    routeOverrides: Prisma.JsonNull,
    experimentalFeatureOverrides: Prisma.JsonNull,
  } satisfies Prisma.UserUpdateInput;
}
