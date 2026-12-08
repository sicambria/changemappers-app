import { PrismaClient } from "../src/generated/prisma/client.js";
import { hash } from "bcryptjs";
import { LEGAL_VERSIONS } from "../src/lib/legal-versions";
import { RDG_GOALS } from "../src/lib/taxonomy";

import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";

const connectionString = `${process.env.DATABASE_URL}`;
const pool = new Pool({ connectionString });
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const adapter = new PrismaPg(pool as any);

const prisma = new PrismaClient({ adapter });

interface SeedPasswordOptions {
  envName: "SEED_CMAP_ADMIN_PASSWORD";
  devFallback: string;
  isProduction: boolean;
}

function requireSeedPassword({ envName, devFallback, isProduction }: SeedPasswordOptions): string {
  const configured = process.env[envName];
  if (configured) {
    return configured;
  }

  if (isProduction) {
    console.error(`SEEDING BLOCKED: ${envName} must be set when seeding production.`);
    process.exit(1);
  }

  return devFallback;
}

async function main() {
  console.log("Start seeding...");

  const isProduction = process.env.NODE_ENV === "production";
  const forceSeed = process.argv.includes("--force");
  const bootstrapProfile = process.env.DB_BOOTSTRAP_PROFILE ?? (isProduction ? "production" : process.env.CI_E2E === "1" ? "ci" : "dev");

  if (!["dev", "ci", "production"].includes(bootstrapProfile)) {
    throw new Error(`Unsupported DB_BOOTSTRAP_PROFILE: ${bootstrapProfile}`);
  }
  if (isProduction !== (bootstrapProfile === "production")) {
    throw new Error("DB_BOOTSTRAP_PROFILE must match NODE_ENV; production and non-production seed paths are isolated.");
  }
  if (bootstrapProfile === "ci" && process.env.CI_E2E !== "1") {
    throw new Error("The ci seed profile requires CI_E2E=1.");
  }
  if (bootstrapProfile === "production" && (process.env.CI_E2E === "1" || process.env.SEED_E2E_USER === "true" || process.env.SEED_DEV_SAMPLE_USERS === "true")) {
    throw new Error("Production seeding refuses E2E and development fixtures.");
  }

  if (isProduction && !forceSeed) {
    console.error(
      "❌ SEEDING BLOCKED: You are in production. Use --force to seed foundational data.",
    );
    console.error(
      "⚠️ Be extremely careful. Seeding in production can overwrite admin settings.",
    );
    process.exit(1);
  }

  const seedDevSampleUsers =
    bootstrapProfile === "dev" && process.env.SEED_DEV_SAMPLE_USERS === "true";
  const seedE2eUser =
    bootstrapProfile === "ci" ||
    (bootstrapProfile === "dev" &&
      (process.env.SEED_E2E_USER === "true" || seedDevSampleUsers));

  if (!seedDevSampleUsers) {
    console.log(
      "Development sample users skipped. Set SEED_DEV_SAMPLE_USERS=true outside production to include them.",
    );
  }

  const e2eEmail = process.env.E2E_TEST_EMAIL || "test@changemappers.example";
  const e2ePasswordRaw =
    process.env.E2E_TEST_PASSWORD ||
    process.env.SEED_E2E_PASSWORD ||
    "TestPassword123!";
  const requireE2eUser2 = process.env.CI_E2E === "1" || process.env.E2E_REQUIRE_USER2 === "1";
  const e2eEmail2 = process.env.E2E_TEST_EMAIL_2 || (requireE2eUser2 ? "gazda@changemappers.example" : "");
  const e2ePassword2Raw = process.env.E2E_TEST_PASSWORD_2 || (requireE2eUser2 ? "TestPassword123!" : "");
  const cmapAdminPasswordRaw = requireSeedPassword({
    envName: "SEED_CMAP_ADMIN_PASSWORD",
    devFallback: "local-dev-only-password", // never accepted in production
    isProduction,
  });
  const resetAdminPasswords =
    !isProduction || process.env.SEED_RESET_ADMIN_PASSWORDS === "true";

  const e2ePassword = await hash(e2ePasswordRaw, 12);
  const cmapAdminPassword = await hash(cmapAdminPasswordRaw, 12);

  // 1. Foundational Users
  // Production creates an admin only for an address the operator chose: password reset mail goes there.
  const cmapAdminEmail = process.env.SEED_CMAP_ADMIN_EMAIL?.trim() || (isProduction ? "" : "changemappers@pm.me");
  if (!cmapAdminEmail) console.warn("SEED_CMAP_ADMIN_EMAIL is not set: no admin account was created or changed.");
  else await prisma.user.upsert({
    where: { email: cmapAdminEmail },
    update: isProduction
      ? (resetAdminPasswords ? { passwordHash: cmapAdminPassword } : {})
      : { isAdmin: true, ...(resetAdminPasswords ? { passwordHash: cmapAdminPassword } : {}) },
    create: {
      email: cmapAdminEmail,
      name: "Changemappers Admin",
      passwordHash: cmapAdminPassword,
      isAdmin: true,
      isEmailVerified: true,
      profileType: "CHANGEMAPPER",
      verificationLevel: "ADMIN_VERIFIED",
      uiLanguage: "hu",
    },
  });

  if (seedE2eUser) {
    const now = new Date();
    const connectableFunctionalProfileData = {
      availabilityMode: "DELIVERING" as const,
      networkRoles: [],
      communityPresence: [],
      energisingFunctions: [],
      drainingFunctions: [],
      rdgMain: [],
      rdgInterested: [],
      momentNeeds: [],
      protectionNeeds: [],
      currentActivities: [],
      desiredActivities: [],
    };

    const seededUser1 = await prisma.user.upsert({
      where: { email: e2eEmail },
      update: {
        passwordHash: e2ePassword,
        profileType: "CHANGEMAPPER",
        verificationLevel: "SELF_DECLARED",
        uiLanguage: "hu",
        isEmailVerified: true,
        isRegistrationPending: false,
        termsAcceptedAt: now,
        lastActiveAt: now,
        availability: "AVAILABLE",
        allowSensitiveMatching: true,
        specialCategoryConsentAt: now,
        specialCategoryConsentVersion: LEGAL_VERSIONS.privacy,
        specialCategoryConsentSource: "e2e_seed",
        // Route-readiness: the Two-Gate join gate (AUDIT-20260611-001,
        // src/lib/registration-gate.ts resumeTargetForUser) treats a user as
        // route-ready only when profileCompleteness > 10. A stage-6 user with
        // the schema default 0 would be bounced /dashboard -> /register?regmode=full
        // forever (RCA: docs/errors/2026-06/20260613-e2e-seed-route-ready-redirect-loop.md).
        // 85 == the app's own orientation-complete value (actions/onboarding.ts).
        profileCompleteness: 85,
      },
      create: {
        email: e2eEmail,
        name: "E2E Test User",
        displayName: "E2E Test User",
        passwordHash: e2ePassword,
        changemakeLevel: "LEVEL_3",
        profileType: "CHANGEMAPPER",
        verificationLevel: "SELF_DECLARED",
        isEmailVerified: true,
        isRegistrationPending: false,
        termsAcceptedAt: now,
        lastActiveAt: now,
        availability: "AVAILABLE",
        allowSensitiveMatching: true,
        specialCategoryConsentAt: now,
        specialCategoryConsentVersion: LEGAL_VERSIONS.privacy,
        specialCategoryConsentSource: "e2e_seed",
        profileCompleteness: 85, // route-ready (see update branch above)
        uiLanguage: "hu",
        city: "Budapest",
        country: "Magyarország",
        latitude: 47.4979,
        longitude: 19.0402,
      },
    });

    await prisma.userOnboardingState.upsert({
      where: { userId: seededUser1.id },
      create: { userId: seededUser1.id, lastStageCompleted: 6, stage6CompletedAt: now },
      update: { lastStageCompleted: 6, stage6CompletedAt: now },
    });

    await prisma.userFunctionalProfile.upsert({
      where: { userId: seededUser1.id },
      create: { userId: seededUser1.id, ...connectableFunctionalProfileData },
      update: { availabilityMode: "DELIVERING" },
    });

    if (e2eEmail2 && e2ePassword2Raw) {
      const e2ePassword2 = await hash(e2ePassword2Raw, 12);

      const seededUser2 = await prisma.user.upsert({
        where: { email: e2eEmail2 },
        update: {
          passwordHash: e2ePassword2,
          profileType: "CHANGEMAPPER",
          verificationLevel: "SELF_DECLARED",
          uiLanguage: "en",
          isEmailVerified: true,
          isRegistrationPending: false,
          termsAcceptedAt: now,
          lastActiveAt: now,
          availability: "AVAILABLE",
          allowSensitiveMatching: true,
          specialCategoryConsentAt: now,
          specialCategoryConsentVersion: LEGAL_VERSIONS.privacy,
          specialCategoryConsentSource: "e2e_seed",
          profileCompleteness: 85, // route-ready (Two-Gate join gate; see User 1)
          name: "gazda",
          displayName: "gazda",
          isAdmin: false, // reset any admin state left by E2E tests (e.g. critical-major-gaps.spec.ts)
          isSuspended: false,
          // Reset 2FA/TOTP state left by E2E tests. critical-major-gaps.spec.ts enables admin
          // 2FA on gazda; if it crashes before its restore runs, gazda is left 2FA-enabled and
          // the next run's auth.setup is trapped at /verify-2fa. This is the durable cascade guard.
          isTotpEnabled: false,
          totpSecretEncrypted: null,
          totpEnrolledAt: null,
          totpLastUsedStep: null,
        },
        create: {
          email: e2eEmail2,
          name: "gazda",
          displayName: "gazda",
          passwordHash: e2ePassword2,
          changemakeLevel: "LEVEL_3",
          profileType: "CHANGEMAPPER",
          verificationLevel: "SELF_DECLARED",
          isEmailVerified: true,
          isRegistrationPending: false,
          termsAcceptedAt: now,
          lastActiveAt: now,
          availability: "AVAILABLE",
          allowSensitiveMatching: true,
          specialCategoryConsentAt: now,
          specialCategoryConsentVersion: LEGAL_VERSIONS.privacy,
          specialCategoryConsentSource: "e2e_seed",
          profileCompleteness: 85, // route-ready (Two-Gate join gate; see User 1)
          uiLanguage: "en",
          city: "Budapest",
          country: "Magyarország",
          latitude: 47.4979,
          longitude: 19.0402,
        },
      });

      // Clear any TOTP backup codes left by E2E 2FA tests (the User reset above cannot
      // cascade into this child table); pairs with the TOTP-field reset to fully de-pollute gazda.
      await prisma.twoFactorBackupCode.deleteMany({ where: { userId: seededUser2.id } });

      await prisma.userOnboardingState.upsert({
        where: { userId: seededUser2.id },
        create: { userId: seededUser2.id, lastStageCompleted: 6, stage6CompletedAt: now },
        update: { lastStageCompleted: 6, stage6CompletedAt: now },
      });

      await prisma.userFunctionalProfile.upsert({
        where: { userId: seededUser2.id },
        create: { userId: seededUser2.id, ...connectableFunctionalProfileData },
        update: { availabilityMode: "DELIVERING" },
      });
    }
  }

  // 2. Seeding Foundational Social Causes (Always seeded)
  console.log("Seeding Social Causes...");

  const socialCauses = [
    {
      title: "Universal Clean Water and Sanitation",
      slug: "universal-clean-water-and-sanitation",
      description:
        "Ensuring access to safe drinking water and adequate sanitation for all people — essential for a healthy and secure life.",
    },
    {
      title: "Sustainable Food Security and Regenerative Agriculture",
      slug: "sustainable-food-security-and-regenerative-agriculture",
      description:
        "Building agricultural systems that create a hunger-free world while restoring the health of farmland and wider ecosystems.",
    },
    {
      title: "Global Biodiversity and Ecosystem Protection",
      slug: "global-biodiversity-and-ecosystem-protection",
      description:
        "Preserving the diversity of life on Earth — forests, oceans and natural habitats — to maintain the planet's ecological balance.",
    },
    {
      title: "Holistic and Prevention-Centred Health",
      slug: "holistic-and-prevention-centred-health",
      description:
        "Integrated support for the physical, mental and social dimensions of human health, focused on proactive prevention of illness and improving quality of life.",
    },
    {
      title: "Mental Health and Emotional Wellbeing",
      slug: "mental-health-and-emotional-wellbeing",
      description:
        "Destigmatising psychological wellbeing and making emotional intelligence and professional mental health support widely accessible.",
    },
    {
      title: "Quality, Integral and Lifelong Education",
      slug: "quality-integral-and-lifelong-education",
      description:
        "Providing education that develops critical thinking, creativity and collaboration for all ages, continuously adapting to the complexity of the world.",
    },
    {
      title: "Children's Rights and Safe Development",
      slug: "childrens-rights-and-safe-development",
      description:
        "Guaranteeing a non-violent, loving, safe and supportive environment for every child that enables their full potential to unfold.",
    },
    {
      title: "Dignity in Old Age and Intergenerational Solidarity",
      slug: "dignity-in-old-age-and-intergenerational-solidarity",
      description:
        "Respecting the physical and emotional needs of older people, valuing their life experience and supporting their active participation in society.",
    },
    {
      title: "Clean and Renewable Energy for All",
      slug: "clean-and-renewable-energy-for-all",
      description:
        "Transitioning humanity's energy supply to sustainable and clean sources that operate in long-term harmony with Earth's systems.",
    },
    {
      title: "Circular Economy and Resource Awareness",
      slug: "circular-economy-and-resource-awareness",
      description:
        "Operating an economic model that minimises waste and intelligently recycles materials, respecting the planet's finite resources.",
    },
    {
      title: "Social Equity and Equal Opportunity",
      slug: "social-equity-and-equal-opportunity",
      description:
        "Ensuring equal opportunities for flourishing and self-realisation for every individual, regardless of their circumstances of birth.",
    },
    {
      title: "Safe and Dignified Housing",
      slug: "safe-and-dignified-housing",
      description:
        "Ensuring healthy, safe and affordable homes for everyone — the foundation of human dignity and stability.",
    },
    {
      title: "Human-Centred, Value-Creating Work and Fair Livelihoods",
      slug: "human-centred-value-creating-work-and-fair-livelihoods",
      description:
        "Building workplace cultures and systems where work not only guarantees secure income but also serves individual flourishing.",
    },
    {
      title: "Technology Ethics and Digital Wellbeing",
      slug: "technology-ethics-and-digital-wellbeing",
      description:
        "Steering technological development (including artificial intelligence) in a direction that serves humanity, protects privacy and improves collective wellbeing.",
    },
    {
      title: "Peacebuilding and Non-violent, Integrative Conflict Resolution",
      slug: "peacebuilding-and-non-violent-integrative-conflict-resolution",
      description:
        "Addressing social and global conflicts through empathy, deep dialogue and cooperation rather than armed violence, at a systemic level.",
    },
    {
      title: "Animal Welfare and Compassionate Treatment",
      slug: "animal-welfare-and-compassionate-treatment",
      description:
        "Respecting the life and dignity of all sentient beings, eliminating unnecessary suffering and promoting responsible coexistence with animals.",
    },
    {
      title: "Open Science and Global Knowledge Sharing",
      slug: "open-science-and-global-knowledge-sharing",
      description:
        "Making humanity's collective knowledge, scientific discoveries and innovations freely accessible for solving shared problems as quickly as possible.",
    },
    {
      title: "Cultural Heritage and Human Diversity",
      slug: "cultural-heritage-and-human-diversity",
      description:
        "Respecting and protecting the world's diverse cultures, languages, wisdom traditions and heritage — preserving humanity's shared, irreplaceable network.",
    },
    {
      title: "Disaster Preparedness and Community Resilience",
      slug: "disaster-preparedness-and-community-resilience",
      description:
        "Building the resilience of local and global communities against natural and human-caused crises, with a focus on recovery and solidarity.",
    },
    {
      title: "Responsible Management of Long-term Existential Risks",
      slug: "responsible-management-of-long-term-existential-risks",
      description:
        "Safeguarding the life opportunities of future generations through conscious, preventive and systemic mitigation of global threats to human survival.",
    },
    {
      title: "Planetary Awareness and Respect for Earth as a Living System",
      slug: "planetary-awareness-and-respect-for-earth-as-a-living-system",
      description:
        "The practical application of the scientific and spiritual recognition that humanity is an inseparable, responsible part of a greater cosmic and ecological whole.",
    },
  ];

  for (const cause of socialCauses) {
    await prisma.socialCause.upsert({
      where: { slug: cause.slug },
      update: {},
      create: {
        title: cause.title,
        slug: cause.slug,
        description: cause.description,
      },
    });
  }

  // 3. Seeding Foundational Regenerative Goals (RDGs)
  console.log("Seeding Regenerative Goals...");

  const rdgData = RDG_GOALS.map((goal) => ({
    key: goal.id,
    label: goal.officialTitle,
    labelHu: null as string | null,
    category: goal.domainId,
    description: goal.slug,
    parentKey: goal.domainId,
    sortOrder: goal.sortOrder,
  }));

  for (const rdg of rdgData) {
    await prisma.regenerativeGoal.upsert({
      where: { key: rdg.key },
      update: rdg,
      create: rdg,
    });
  }

  // System kill switches.
  // Schema default is false (fail-closed). The /register proxy guard redirects
  // GET /register → / when userRegistrationEnabled is false, which breaks every
  // registration and onboarding E2E test on a fresh CI database. Seed enables
  // registration deterministically so CI does not depend on the optional cleanup
  // endpoint (gated by E2E_CLEANUP_SECRET) to flip the switch. Cross-instance
  // and external-fetch surfaces stay disabled for the single-server MVP baseline.
  // RCA: docs/errors/2026-05/20260511-ci-e2e-register-killswitch-gate.md
  await prisma.systemKillSwitch.upsert({
    where: { id: "singleton" },
    create: {
      id: "singleton",
      activityPubEnabled: false,
      lanDiscoveryEnabled: false,
      externalExportsEnabled: false,
      userRegistrationEnabled: !isProduction,
      rssFetchingEnabled: false,
    },
    update: isProduction ? {} : { userRegistrationEnabled: true },
  });

  // Experimental features: bottom-banner
  await prisma.experimentalFeature.upsert({
    where: { slug: "bottom-banner" },
    update: {},
    create: {
      slug: "bottom-banner",
      label: "Bottom Banner",
      description: "A thin bottom bar with radio player, news ticker, and quote of the day",
      globallyEnabled: false,
      optInByDefault: false,
      sortOrder: 1,
    },
  });

  // Phenomena Data Fabric is a development-only, fail-closed capability. It is
  // intentionally not enabled by seed; production onboarding requires a licensed,
  // non-personal dataset and a separate privacy/licence review.
  await prisma.experimentalFeature.upsert({
    where: { slug: 'phenomena-data-fabric' },
    update: {},
    create: {
      slug: 'phenomena-data-fabric',
      label: 'Phenomena Data Fabric',
      description: 'Development-only catalog and bounded batch ingestion for socio-economic and environmental observations',
      globallyEnabled: false,
      optInByDefault: false,
      sortOrder: 2,
    },
  });

  // Example radio stations across all source kinds. Deterministic IDs + upsert
  // (idempotent, no network calls at seed time). The STREAM station is the
  // default; the SoundCloud example is NOT default so its embed iframe never
  // loads on first render (keeps E2E offline). The LOCAL example points at a
  // file operators drop into public/music/ (see public/music/README.md).
  const exampleStations = [
    {
      id: "seed-radio-stream",
      name: "Example Stream",
      url: "https://example.com/stream.mp3",
      kind: "STREAM" as const,
      genre: "Ambient",
      language: "en",
      isDefault: true,
      sortOrder: 0,
    },
    {
      id: "seed-radio-soundcloud",
      name: "Example SoundCloud",
      url: "https://soundcloud.com/example/example-track",
      kind: "SOUNDCLOUD" as const,
      genre: "Electronic",
      language: "en",
      attribution: "Example artist on SoundCloud",
      isDefault: false,
      sortOrder: 1,
    },
    {
      id: "seed-radio-local",
      name: "Example Local",
      url: "/music/example.mp3",
      kind: "LOCAL" as const,
      genre: "Royalty-free",
      language: "en",
      attribution: "Royalty-free placeholder (replace in public/music/)",
      isDefault: false,
      sortOrder: 2,
    },
  ];
  for (const s of exampleStations) {
    const { id, ...rest } = s;
    await prisma.radioStation.upsert({
      where: { id },
      update: {},
      create: { id, ...rest },
    });
  }

  // CoachMe crisis support resources (roadmap slug
  // `coachme-support-region-and-crisis-phrases`, owner decision D7 2026-10-27: researched
  // real helplines, Pareto scope HU + ES with HU fallback). Deterministic IDs + upsert
  // (idempotent, no network calls at seed time). Numbers verified 2026-11-14:
  // HU 116-123 (Magyar Lelki Elsősegély / LESZ, free, 24/7) and ES 024 (Ministerio de
  // Sanidad Línea 024 de atención a la conducta suicida, free/confidential, 24/7/365).
  const supportResources = [
    {
      id: "seed-support-hu-lesz",
      region: "HU",
      name: "Lelki Elsősegély (LESZ)",
      type: "Krízisvonal",
      contact: "116-123",
      description: "Ingyenes, éjjel-nappal · Free, 24/7",
      order: 0,
      active: true,
    },
    {
      id: "seed-support-es-024",
      region: "ES",
      name: "Línea 024",
      type: "Línea de crisis",
      contact: "024",
      description: "Gratuita, 24/7, confidencial · Free, 24/7, confidential",
      order: 0,
      active: true,
    },
  ];
  for (const r of supportResources) {
    const { id, ...rest } = r;
    await prisma.coachMeSupportResource.upsert({
      where: { id },
      update: {},
      create: { id, ...rest },
    });
  }

  console.log("Seeding finished.");
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
