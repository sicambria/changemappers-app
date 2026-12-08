-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "FeedReactionType" AS ENUM ('INSPIRED', 'LEARNED', 'CAN_HELP', 'CAN_CONNECT', 'WORTH_DEEPER_LISTENING', 'REGENERATIVE');

-- CreateEnum
CREATE TYPE "FeedAnnotationSource" AS ENUM ('AUTHOR', 'VIEWER');

-- CreateEnum
CREATE TYPE "IdeaPostType" AS ENUM ('PAIN_POINT', 'FEATURE_IDEA', 'BUG_FIX');

-- CreateEnum
CREATE TYPE "IdeaPostStatus" AS ENUM ('OPEN', 'PLANNED', 'IN_PROGRESS', 'DONE', 'DECLINED');

-- CreateEnum
CREATE TYPE "ResearchMissionStatus" AS ENUM ('FRAMING', 'CONVENING', 'EXPLORING', 'TESTING', 'SYNTHESIZING', 'DECIDING', 'ACTING', 'FOLLOWING_UP', 'CLOSED');

-- CreateEnum
CREATE TYPE "ResearchConfidence" AS ENUM ('LOW', 'MEDIUM', 'HIGH');

-- CreateEnum
CREATE TYPE "ResearchNextStep" AS ENUM ('KEEP_LEARNING', 'TRY_SOMETHING', 'DECIDE', 'SHARE_FINDING', 'STOP', 'NEW_QUESTION');

-- CreateEnum
CREATE TYPE "ResearchMembershipStatus" AS ENUM ('INVITED', 'ACTIVE', 'DECLINED', 'LEFT', 'REVOKED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "ResearchFindingStatus" AS ENUM ('DRAFT', 'PUBLISHED');

-- CreateEnum
CREATE TYPE "ResearchLinkType" AS ENUM ('SIGNAL', 'CASE', 'EVENT', 'PITCH', 'SYSTEMS_CANVAS', 'ENERGY_CANVAS', 'COMMUNITY', 'BOARD', 'INITIATIVE', 'EXTERNAL');

-- CreateEnum
CREATE TYPE "ResearchLearningMethod" AS ENUM ('LOOK', 'LISTEN', 'COMPARE', 'TRY');

-- CreateEnum
CREATE TYPE "RadioStationKind" AS ENUM ('STREAM', 'SOUNDCLOUD', 'LOCAL');

-- CreateEnum
CREATE TYPE "AccountDeletionReason" AS ENUM ('USER_REQUESTED', 'INACTIVITY');

-- CreateEnum
CREATE TYPE "AnnouncementType" AS ENUM ('INFO', 'SECURITY');

-- CreateEnum
CREATE TYPE "Archetype" AS ENUM ('LOCAL_PRACTITIONER', 'NETWORK_WEAVER', 'INSTITUTIONAL_CHANGEMAKER', 'GLOBAL_AMPLIFIER', 'RESOURCE_MOBILIZER', 'INNOVATION_CATALYST', 'SYSTEM_DISRUPTOR', 'STRATEGIC_ADVISOR', 'MYCELIUM', 'KEYSTONE', 'POLLINATOR', 'PRISM', 'COMPOST', 'SENTINEL', 'ALCHEMIST', 'CANOPY', 'SPARK', 'ECHO', 'TIDE', 'HORIZON');

-- CreateEnum
CREATE TYPE "AuditAction" AS ENUM ('CREATE', 'UPDATE', 'DELETE', 'SOFT_DELETE', 'RESTORE', 'LOGIN', 'LOGOUT', 'LOGIN_FAILED', 'ACCOUNT_LOCKED', 'PASSWORD_CHANGE', 'PASSWORD_RESET', 'EMAIL_VERIFIED', 'PROFILE_UPDATE', 'PERMISSION_CHANGE', 'MEMBERSHIP_JOIN', 'MEMBERSHIP_LEAVE', 'DATA_EXPORT', 'DATA_IMPORT', 'REPORT_FILED', 'REPORT_RESOLVED', 'INVITE_CREATED', 'INVITE_SENT', 'INVITE_OPENED', 'INVITE_ACCEPTED', 'INVITE_EXPIRED', 'INVITE_REVOKED', 'KILL_SWITCH_TOGGLE', 'EXPERIMENTAL_FEATURE_TOGGLE', 'TWO_FACTOR_ENABLED', 'TWO_FACTOR_DISABLED', 'TWO_FACTOR_VERIFIED', 'TWO_FACTOR_FAILED', 'TWO_FACTOR_BACKUP_CODE_USED', 'STEP_UP_GRANTED', 'STEP_UP_FAILED');

-- CreateEnum
CREATE TYPE "Availability" AS ENUM ('AVAILABLE', 'BUSY', 'AWAY');

-- CreateEnum
CREATE TYPE "AvailabilityMode" AS ENUM ('DELIVERING', 'BETWEEN', 'BUILDING', 'REFLECTING', 'RESTING');

-- CreateEnum
CREATE TYPE "AvailabilityVote" AS ENUM ('AVAILABLE', 'IF_NEEDED', 'UNAVAILABLE');

-- CreateEnum
CREATE TYPE "BoardScope" AS ENUM ('PERSONAL', 'COMMUNITY_INTERNAL', 'COMMUNITY_PUBLIC', 'BIOREGIONAL', 'NATIONAL', 'INTERNATIONAL');

-- CreateEnum
CREATE TYPE "BoundaryPermeability" AS ENUM ('OPEN', 'SEMI_PERMEABLE', 'CLOSED', 'CONTESTED');

-- CreateEnum
CREATE TYPE "CanvasLinkType" AS ENUM ('CAUSES', 'REINFORCES', 'CONTRIBUTES_TO', 'MITIGATES', 'SOLVED_BY', 'RELATED_PATTERN');

-- CreateEnum
CREATE TYPE "CanvasNodeType" AS ENUM ('PROBLEM', 'PATTERN', 'ROOT_CAUSE', 'SOLUTION_PATTERN', 'INTERVENTION', 'TEXT', 'STICKY_NOTE');

-- CreateEnum
CREATE TYPE "CanvasStatus" AS ENUM ('ACTIVE', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "CanvasVisibility" AS ENUM ('REGISTERED', 'COMMUNITY', 'PUBLIC');

-- CreateEnum
CREATE TYPE "ChangemakerLevel" AS ENUM ('LEVEL_0', 'LEVEL_1', 'LEVEL_2', 'LEVEL_3', 'LEVEL_4', 'LEVEL_5', 'LEVEL_6', 'LEVEL_7', 'LEVEL_8', 'LEVEL_9');

-- CreateEnum
CREATE TYPE "ClaimStatus" AS ENUM ('UNCLAIMED', 'PENDING', 'CLAIMED', 'REJECTED');

-- CreateEnum
CREATE TYPE "CoachMeFocusTag" AS ENUM ('WORK_CAREER', 'RELATIONSHIPS', 'HEALTH', 'PERSONAL_GROWTH', 'LIFE_BALANCE', 'OTHER');

-- CreateEnum
CREATE TYPE "CoachMeEncryptionModel" AS ENUM ('STRONG', 'RECOVERABLE');

-- CreateEnum
CREATE TYPE "CoachingEngagementStatus" AS ENUM ('PENDING', 'ACTIVE', 'COMPLETE', 'CANCELLED');

-- CreateEnum
CREATE TYPE "CommitmentType" AS ENUM ('ONE_TIME', 'RECURRING', 'ONGOING');

-- CreateEnum
CREATE TYPE "CommunityPresenceType" AS ENUM ('PERMANENT_RESIDENT', 'LONG_TERM_STAY', 'PROJECT_BASED', 'VIRTUAL', 'OPEN');

-- CreateEnum
CREATE TYPE "CommunityRole" AS ENUM ('OWNER', 'ADMIN', 'MODERATOR', 'MEMBER');

-- CreateEnum
CREATE TYPE "CommunitySizeType" AS ENUM ('SIZE_5_15', 'SIZE_15_50', 'SIZE_50_200', 'SIZE_200_PLUS', 'ANY');

-- CreateEnum
CREATE TYPE "NetworkType" AS ENUM ('SAME_ACTIVITY', 'THEME', 'NETWORK_OF_NETWORKS', 'GEOGRAPHIC', 'SECTOR', 'FUNDER_COALITION', 'MOVEMENT');

-- CreateEnum
CREATE TYPE "NetworkMemberRole" AS ENUM ('MEMBER', 'COORDINATOR', 'STEWARD');

-- CreateEnum
CREATE TYPE "NetworkMembershipStatus" AS ENUM ('PENDING', 'ACTIVE', 'DECLINED', 'LEFT');

-- CreateEnum
CREATE TYPE "CommunityType" AS ENUM ('NATURE_CONNECTED_ECO_HUB', 'HEALING_SANCTUARY', 'INCLUSIVE_SUPPORT_NETWORK', 'CREATIVE_ARTS_COLONY', 'EGALITARIAN_LIVING', 'SPIRITUAL_HAVEN', 'KNOWLEDGE_HUB', 'NOMADIC_NETWORK', 'REGENERATIVE_ECONOMIC', 'VISIONARY_MODEL_CITY', 'EARTH_REGENERATION_CENTER', 'FRONTLINE_ACTIVIST', 'OTHER');

-- CreateEnum
CREATE TYPE "ConnectionStatus" AS ENUM ('PENDING', 'ACCEPTED', 'DECLINED', 'BLOCKED');

-- CreateEnum
CREATE TYPE "ConnectionType" AS ENUM ('GENERAL', 'ROMANTIC', 'COFOUNDER', 'SUPPORT', 'MENTORING', 'PEER_LEARNING');

-- CreateEnum
CREATE TYPE "ContributionConnectionStatus" AS ENUM ('PENDING', 'ACTIVE', 'COMPLETED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "ContributionType" AS ENUM ('SKILL_OFFERING', 'ACCOMPANIMENT', 'KNOWLEDGE_COMMONS', 'HOLDING_SPACE');

-- CreateEnum
CREATE TYPE "CostType" AS ENUM ('FREE', 'DONATION', 'PAID');

-- CreateEnum
CREATE TYPE "DecisionMakingType" AS ENUM ('HIERARCHICAL', 'SOCIOCRATIC', 'CONSENSUS');

-- CreateEnum
CREATE TYPE "DeliveryMode" AS ENUM ('ONLINE', 'IN_PERSON', 'HYBRID');

-- CreateEnum
CREATE TYPE "EnergyEntityType" AS ENUM ('INDIVIDUAL', 'HOUSEHOLD', 'WORKING_GROUP', 'COMMUNITY', 'INSTITUTION', 'CORPORATION', 'NORM', 'COMMONS', 'INFRASTRUCTURE', 'NARRATIVE', 'BIOREGION', 'NATION', 'TREATY_BODY', 'TEXT', 'STICKY_NOTE', 'YOUTUBE_EMBED', 'OSM_EMBED');

-- CreateEnum
CREATE TYPE "EnergyFlowType" AS ENUM ('EXTRACTIVE_FLOW', 'GENERATIVE_FLOW', 'CAPTURED_FLOW', 'DIVERTED_FLOW');

-- CreateEnum
CREATE TYPE "EnergyMagnitude" AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL');

-- CreateEnum
CREATE TYPE "EnergyPrivacy" AS ENUM ('ONLY_ME', 'MY_COMMUNITY', 'PUBLIC');

-- CreateEnum
CREATE TYPE "EnergyRate" AS ENUM ('ACUTE', 'CHRONIC', 'EPISODIC');

-- CreateEnum
CREATE TYPE "EnergyScale" AS ENUM ('PLANETARY_INTERNATIONAL', 'SUPRANATIONAL_REGIONAL', 'NATIONAL', 'STATE_REGIONAL', 'BIOREGIONAL', 'COMMUNITY', 'LOCAL_GROUP');

-- CreateEnum
CREATE TYPE "EnergyState" AS ENUM ('EXTRACTIVE', 'REGENERATIVE', 'NEUTRAL', 'CONTESTED', 'DEPLETED', 'CAPTURED');

-- CreateEnum
CREATE TYPE "EnergySystemState" AS ENUM ('REGENERATING', 'STABLE', 'DEPLETING', 'COLLAPSING', 'CONTESTED');

-- CreateEnum
CREATE TYPE "EntitySource" AS ENUM ('USER', 'IMPORT');

-- CreateEnum
CREATE TYPE "EntityVisibility" AS ENUM ('VISIBLE', 'PARTIALLY_VISIBLE', 'INVISIBLE');

-- CreateEnum
CREATE TYPE "EventCategory" AS ENUM ('WORKSHOP', 'MEETUP', 'CELEBRATION', 'OPEN_SPACE', 'WORKDAY', 'OPEN_DAY', 'TRAINING', 'RETREAT', 'CONFERENCE', 'CONVERGENCE', 'GATHERING', 'OTHER');

-- CreateEnum
CREATE TYPE "EventStatus" AS ENUM ('UPCOMING', 'ONGOING', 'ENDED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "EventRole" AS ENUM ('HOST', 'CO_HOST', 'MODERATOR');

-- CreateEnum
CREATE TYPE "EventType" AS ENUM ('PUBLIC', 'COMMUNITY', 'PRIVATE');

-- CreateEnum
CREATE TYPE "ExperienceLevel" AS ENUM ('ANY', 'BEGINNER', 'INTERMEDIATE', 'ADVANCED');

-- CreateEnum
CREATE TYPE "GovernanceType" AS ENUM ('CONSENSUS', 'SOCIOCRACY', 'DEMOCRATIC', 'OTHER');

-- CreateEnum
CREATE TYPE "ImpactScale" AS ENUM ('LOCAL', 'BIOREGIONAL', 'NATIONAL', 'GLOBAL');

-- CreateEnum
CREATE TYPE "IndoorOutdoor" AS ENUM ('INDOOR', 'OUTDOOR', 'BOTH');

-- CreateEnum
CREATE TYPE "InformationFlowType" AS ENUM ('TRANSPARENT', 'DISTORTED', 'SUPPRESSED', 'WEAPONIZED');

-- CreateEnum
CREATE TYPE "InitiativeRoleType" AS ENUM ('CONTRIBUTOR', 'COORDINATOR', 'STEWARD', 'NODE_FACILITATOR', 'SYSTEMS_STEWARD');

-- CreateEnum
CREATE TYPE "InitiativeState" AS ENUM ('IMAGINED', 'EXPLORING', 'PLANNED', 'IN_PROGRESS', 'INTEGRATING', 'COMPLETED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "InitiativeType" AS ENUM ('COMMUNITY_BUILDING', 'RESEARCH_DEVELOPMENT', 'ADVOCACY_CAMPAIGN', 'EDUCATION_TRAINING', 'SYSTEMS_CHANGE', 'ECOLOGICAL_RESTORATION', 'ECONOMIC_INNOVATION', 'CULTURAL_ARTS', 'HEALTH_WELLBEING', 'GOVERNANCE_POLITICS', 'TECHNOLOGY_INFRASTRUCTURE', 'OTHER');

-- CreateEnum
CREATE TYPE "InternalPower" AS ENUM ('DISTRIBUTED', 'CONCENTRATED', 'FRAGMENTED', 'ABSENT');

-- CreateEnum
CREATE TYPE "InterventionOutcome" AS ENUM ('TRYING', 'HELPED', 'DIDNT_HELP', 'MADE_WORSE');

-- CreateEnum
CREATE TYPE "InviteStatus" AS ENUM ('CREATED', 'SENT', 'OPENED', 'ACCEPTED', 'EXPIRED', 'REVOKED');

-- CreateEnum
CREATE TYPE "CampaignStatus" AS ENUM ('DRAFT', 'ACTIVE', 'PAUSED', 'COMPLETED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "IssueScope" AS ENUM ('LOCAL', 'BIOREGIONAL', 'NATIONAL', 'GLOBAL', 'SYSTEMIC');

-- CreateEnum
CREATE TYPE "IssueSeverity" AS ENUM ('LOW', 'MODERATE', 'HIGH', 'CRITICAL');

-- CreateEnum
CREATE TYPE "IssueStatus" AS ENUM ('PUBLISHED', 'VERIFIED', 'DISPUTED', 'RESOLVED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "AppreciateType" AS ENUM ('USER', 'COMMUNITY', 'EVENT');

-- CreateEnum
CREATE TYPE "LocationPrecision" AS ENUM ('EXACT', 'CITY', 'REGION', 'COUNTRY');

-- CreateEnum
CREATE TYPE "MemberStatus" AS ENUM ('PENDING', 'ACTIVE', 'REJECTED', 'BANNED', 'LEFT');

-- CreateEnum
CREATE TYPE "MembershipStatus" AS ENUM ('ACCEPTING', 'NOT_ACCEPTING', 'CONDITIONALLY');

-- CreateEnum
CREATE TYPE "MentoringRelationshipStatus" AS ENUM ('EXPLORING', 'ACTIVE', 'PAUSING', 'CLOSED');

-- CreateEnum
CREATE TYPE "ModerationStatus" AS ENUM ('APPROVED', 'PENDING_REVIEW', 'HIDDEN');

-- CreateEnum
CREATE TYPE "NetworkRole" AS ENUM ('WEAVER', 'BUILDER', 'CAREGIVER', 'EXPERIMENTER', 'CATALYST');

-- CreateEnum
CREATE TYPE "NotificationType" AS ENUM ('SYSTEM', 'CONNECTION_REQUEST', 'CONNECTION_ACCEPTED', 'EVENT_INVITE', 'COMMUNITY_INVITE', 'COMMUNITY_JOIN_REQUEST', 'COMMUNITY_JOIN_RESPONSE', 'PROXIMITY_ALERT', 'REFLECTION_RITUAL_PROMPT', 'ENGAGEMENT_COMPLETE_FEEDBACK', 'AVAILABILITY_STATE_CHANGE', 'COMMUNITY_HEALTH_ALERT', 'FORWARD_RECIPROCITY_PROMPT', 'MENTORING_REQUEST', 'PEER_SUPPORT_REQUEST', 'COACHING_REQUEST', 'TRAINING_REQUEST', 'CONTRIBUTION_MATCH');

-- CreateEnum
CREATE TYPE "PageModule" AS ENUM ('TRAINING', 'MENTORING', 'PEER_SUPPORT', 'COACHING', 'CONTRIBUTION', 'CANVAS', 'COORDINATE', 'PROFILE', 'COMMUNITY', 'EVENT', 'MAP', 'ADMIN', 'FEED', 'CAUSES', 'REFLECT', 'COMPASS', 'LEARNING', 'MESSAGES', 'CONNECTIONS', 'MATCHMAKING', 'SOCIAL_ISSUES', 'DASHBOARD', 'GROWTH', 'ENERGY', 'SCHEDULING', 'TASKS', 'STORIES', 'GRAPH', 'VOLUNTEER', 'PITCH', 'OTHER');

-- CreateEnum
CREATE TYPE "PatternConfidence" AS ENUM ('STRONG_SIGNAL', 'POSSIBLE', 'WORTH_EXAMINING');

-- CreateEnum
CREATE TYPE "PatternLibraryStatus" AS ENUM ('PROPOSED', 'VALIDATED', 'RETIRED');

-- CreateEnum
CREATE TYPE "PatternStatus" AS ENUM ('PROPOSED', 'VALIDATED', 'RETIRED');

-- CreateEnum
CREATE TYPE "PeerSupportConnectionStatus" AS ENUM ('PENDING', 'ACTIVE', 'PAUSING', 'CLOSED');

-- CreateEnum
CREATE TYPE "PhysicalEffortLevel" AS ENUM ('LIGHT', 'MODERATE', 'HEAVY');

-- CreateEnum
CREATE TYPE "PitchStage" AS ENUM ('IDEA', 'RESEARCH', 'PROTOTYPE', 'PILOT', 'OPERATING', 'SCALING');

-- CreateEnum
CREATE TYPE "PitchStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "PostSource" AS ENUM ('USER', 'COMMUNITY', 'EVENT', 'RSS');

-- CreateEnum
CREATE TYPE "PostVisibility" AS ENUM ('PUBLIC', 'REGISTERED', 'INTERNAL');

-- CreateEnum
CREATE TYPE "PowerDistance" AS ENUM ('OVER', 'UNDER', 'PEER', 'ABSENT', 'CONTESTED');

-- CreateEnum
CREATE TYPE "ProfileType" AS ENUM ('GUEST', 'COMMUNITY_SEEKER', 'CHANGEMAPPER');

-- CreateEnum
CREATE TYPE "PendingRegistrationMode" AS ENUM ('LEAN', 'FULL');

-- CreateEnum
CREATE TYPE "ProjectReflectionPhase" AS ENUM ('START', 'MID', 'CLOSURE', 'POST_CLOSURE');

-- CreateEnum
CREATE TYPE "ReflectionLevel" AS ENUM ('L1_PULSE', 'L2_AVAILABILITY', 'L3_PROJECT', 'L4_QUARTERLY', 'L5_HALF_YEAR', 'L6_ANNUAL');

-- CreateEnum
CREATE TYPE "RelationConsent" AS ENUM ('AGREED', 'IMPOSED', 'STRUCTURALLY_IMPOSSIBLE_TO_REFUSE', 'CONTESTED');

-- CreateEnum
CREATE TYPE "RelationVisibility" AS ENUM ('VISIBLE', 'PARTIALLY_VISIBLE', 'INVISIBLE');

-- CreateEnum
CREATE TYPE "ReportCategory" AS ENUM ('SPAM', 'HARASSMENT', 'MISINFORMATION', 'SAFETY_CONCERN', 'GREENWASHING', 'OTHER');

-- CreateEnum
CREATE TYPE "ReportStatus" AS ENUM ('PENDING', 'UNDER_REVIEW', 'RESOLVED', 'DISMISSED');

-- CreateEnum
CREATE TYPE "ReportTarget" AS ENUM ('USER', 'COMMUNITY', 'EVENT', 'MESSAGE');

-- CreateEnum
CREATE TYPE "RequesterType" AS ENUM ('INDIVIDUAL', 'NGO', 'SCHOOL', 'COMMUNITY_GROUP', 'PUBLIC_INSTITUTION');

-- CreateEnum
CREATE TYPE "ResourceSharingType" AS ENUM ('SHARED_TREASURY', 'CONTRIBUTION', 'PRIVATE');

-- CreateEnum
CREATE TYPE "RiskLevel" AS ENUM ('LOW', 'MEDIUM', 'HIGH');

-- CreateEnum
CREATE TYPE "RsvpStatus" AS ENUM ('REGISTERED', 'WAITLISTED', 'CANCELLED', 'ATTENDED');

-- CreateEnum
CREATE TYPE "SelfDetermination" AS ENUM ('PRESENT', 'PARTIAL', 'ABSENT', 'CONTESTED');

-- CreateEnum
CREATE TYPE "SkillType" AS ENUM ('OFFERED', 'SEEKING', 'EXPERIENCE');

-- CreateEnum
CREATE TYPE "SocialIntimacyType" AS ENUM ('RADICAL_TRANSPARENCY', 'CAMARADERIE', 'PROFESSIONAL');

-- CreateEnum
CREATE TYPE "SocialIssueCategory" AS ENUM ('ENVIRONMENTAL', 'GOVERNANCE', 'MEDIA', 'EDUCATION', 'ECONOMIC', 'SOCIAL', 'INFRASTRUCTURE', 'HEALTH', 'OTHER');

-- CreateEnum
CREATE TYPE "StoryType" AS ENUM ('SUCCESS', 'FAILURE');

-- CreateEnum
CREATE TYPE "SupervisionLevel" AS ENUM ('DIRECT', 'PERIODIC', 'MINIMAL', 'INDEPENDENT');

-- CreateEnum
CREATE TYPE "TagCategory" AS ENUM ('SKILL', 'INTEREST', 'WORK_TYPE', 'COALITION_NEED', 'EXISTENTIAL_RISK', 'PROFESSIONAL_BACKGROUND', 'NEW_SKILL');

-- CreateEnum
CREATE TYPE "TimePreference" AS ENUM ('DAYTIME', 'EVENING', 'WEEKEND', 'FLEXIBLE');

-- CreateEnum
CREATE TYPE "TrainingEngagementStatus" AS ENUM ('PENDING', 'ACTIVE', 'COMPLETE', 'CANCELLED');

-- CreateEnum
CREATE TYPE "TrainingFormat" AS ENUM ('WORKSHOP', 'COURSE', 'DEMO', 'RESOURCE', 'GUIDED_PRACTICE');

-- CreateEnum
CREATE TYPE "TrainingLevel" AS ENUM ('EXPLORER', 'PRACTITIONER', 'GUIDE');

-- CreateEnum
CREATE TYPE "UrgencyLevel" AS ENUM ('LOW', 'NORMAL', 'HIGH', 'URGENT');

-- CreateEnum
CREATE TYPE "VerificationLevel" AS ENUM ('SELF_DECLARED', 'PEER_VOUCHED', 'COMMUNITY_VERIFIED', 'ADMIN_VERIFIED');

-- CreateEnum
CREATE TYPE "ContactVisibility" AS ENUM ('PUBLIC', 'MEMBERS_ONLY', 'HIDDEN');

-- CreateEnum
CREATE TYPE "Visibility" AS ENUM ('PUBLIC', 'REGISTERED', 'CONNECTIONS', 'PRIVATE');

-- CreateEnum
CREATE TYPE "VoiceAccess" AS ENUM ('FULL', 'PARTIAL', 'GATEKEPT', 'ABSENT');

-- CreateEnum
CREATE TYPE "VolunteerApplicationStatus" AS ENUM ('PENDING', 'ACCEPTED', 'DECLINED', 'CONFIRMED', 'CANCELLED', 'COMPLETED');

-- CreateEnum
CREATE TYPE "VolunteerFormat" AS ENUM ('ONLINE', 'OFFLINE', 'HYBRID');

-- CreateEnum
CREATE TYPE "VolunteerOpportunityStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'ACCEPTING', 'PARTIALLY_FILLED', 'FULL', 'PAUSED', 'CLOSED', 'CANCELLED', 'COMPLETED');

-- CreateEnum
CREATE TYPE "WorkContextScale" AS ENUM ('COMMUNITY', 'SECTOR', 'CROSS_SECTOR', 'MULTI_SCALE');

-- CreateEnum
CREATE TYPE "SignalDomain" AS ENUM ('EDUCATION', 'GOVERNANCE', 'FOOD', 'TECHNOLOGY', 'HEALTH', 'ECONOMY', 'ECOLOGY', 'CULTURE', 'ENERGY', 'HOUSING', 'TRANSPORT', 'MEDIA', 'JUSTICE', 'FINANCE', 'OTHER');

-- CreateEnum
CREATE TYPE "SignalScale" AS ENUM ('INDIVIDUAL', 'COMMUNITY', 'INSTITUTIONAL', 'ECOSYSTEM');

-- CreateEnum
CREATE TYPE "SignalConfidence" AS ENUM ('LOW', 'MEDIUM', 'HIGH');

-- CreateEnum
CREATE TYPE "SignalNovelty" AS ENUM ('COMMON', 'UNCOMMON', 'RARE', 'NOVEL');

-- CreateEnum
CREATE TYPE "SignalSourceType" AS ENUM ('FIRSTHAND', 'SECONDHAND', 'NEWS', 'ACADEMIC', 'SOCIAL_MEDIA', 'OTHER');

-- CreateEnum
CREATE TYPE "PatternTrajectory" AS ENUM ('EMERGING', 'STABILIZING', 'DECLINING');

-- CreateEnum
CREATE TYPE "SignalResonance" AS ENUM ('RESONATES', 'DOESNT_RESONATE');

-- CreateEnum
CREATE TYPE "FeedbackStatus" AS ENUM ('NEW', 'IN_PROGRESS', 'DONE');

-- CreateEnum
CREATE TYPE "FeedbackType" AS ENUM ('LIKE', 'DISLIKE');

-- CreateEnum
CREATE TYPE "PhenomenaDataClassification" AS ENUM ('PUBLIC_NON_PERSONAL', 'AGGREGATED_RESTRICTED', 'PERSONAL_RESTRICTED');

-- CreateEnum
CREATE TYPE "PhenomenaImportStatus" AS ENUM ('PENDING', 'VALIDATING', 'LOADING', 'SUCCEEDED', 'FAILED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "PhenomenaPublicationState" AS ENUM ('DRAFT', 'PUBLISHED', 'WITHDRAWN');

-- CreateEnum
CREATE TYPE "PhenomenaLayerRenderer" AS ENUM ('POINTS', 'GRID');

-- CreateEnum
CREATE TYPE "PhenomenaAdapterKind" AS ENUM ('CSV', 'GEOJSON', 'PARQUET');

-- CreateEnum
CREATE TYPE "PhenomenaSourceAdapterKind" AS ENUM ('LOCAL_REPLAY', 'HTTP_CSV', 'HTTP_GEOJSON', 'CITY2GRAPH_ASYNC');

-- CreateEnum
CREATE TYPE "PhenomenaSourceRunStatus" AS ENUM ('QUEUED', 'CLAIMED', 'SUCCEEDED', 'FAILED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "PhenomenaSourceRunTrigger" AS ENUM ('SCHEDULED', 'MANUAL', 'RETRY');

-- CreateEnum
CREATE TYPE "PhenomenaLogicalType" AS ENUM ('TEXT', 'DECIMAL', 'INTEGER', 'BOOLEAN', 'DATETIME', 'LATITUDE', 'LONGITUDE');

-- CreateEnum
CREATE TYPE "PhenomenaGeometryRole" AS ENUM ('NONE', 'POINT');

-- CreateEnum
CREATE TYPE "PhenomenaTimeRole" AS ENUM ('NONE', 'VALID_FROM', 'VALID_TO', 'RECORDED_AT');

-- CreateEnum
CREATE TYPE "PhenomenaSensitivity" AS ENUM ('PUBLIC', 'AGGREGATED', 'RESTRICTED');

-- CreateEnum
CREATE TYPE "PhenomenaMissingState" AS ENUM ('COMPLETE', 'PARTIAL', 'MISSING', 'UNKNOWN', 'NOT_APPLICABLE', 'SUPPRESSED');

-- CreateEnum
CREATE TYPE "PhenomenaEvidenceClass" AS ENUM ('OBSERVED', 'MODELED', 'REPORTED', 'PROXY', 'COMMUNITY_ASSERTED', 'INFERRED');

-- CreateEnum
CREATE TYPE "PhenomenaShareAudience" AS ENUM ('PRIVATE', 'REGISTERED');

-- CreateEnum
CREATE TYPE "PhenomenaCanvasTarget" AS ENUM ('SYSTEMS', 'ENERGY');

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "userEmail" TEXT,
    "ipAddress" TEXT,
    "userAgent" TEXT,
    "action" "AuditAction" NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "previousState" JSONB,
    "newState" JSONB,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SystemKillSwitch" (
    "id" TEXT NOT NULL DEFAULT 'singleton',
    "activityPubEnabled" BOOLEAN NOT NULL DEFAULT false,
    "lanDiscoveryEnabled" BOOLEAN NOT NULL DEFAULT false,
    "externalExportsEnabled" BOOLEAN NOT NULL DEFAULT false,
    "userRegistrationEnabled" BOOLEAN NOT NULL DEFAULT false,
    "rssFetchingEnabled" BOOLEAN NOT NULL DEFAULT false,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SystemKillSwitch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BacklogItem" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "communityId" TEXT,
    "rdgGoal" TEXT,
    "domain" TEXT,
    "communityResonance" INTEGER NOT NULL DEFAULT 0,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BacklogItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BacklogResonance" (
    "id" TEXT NOT NULL,
    "backlogItemId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BacklogResonance_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Board" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "scope" "BoardScope" NOT NULL DEFAULT 'PERSONAL',
    "visibility" "Visibility" NOT NULL DEFAULT 'PUBLIC',
    "ownerId" TEXT,
    "communityId" TEXT,
    "bioregion" TEXT,
    "country" TEXT,
    "wipLimits" JSONB,
    "columns" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "Board_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BoardCommunityAudience" (
    "id" TEXT NOT NULL,
    "boardId" TEXT NOT NULL,
    "communityId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BoardCommunityAudience_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CanvasNodeComment" (
    "id" TEXT NOT NULL,
    "nodeId" TEXT NOT NULL,
    "parentId" TEXT,
    "authorId" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "CanvasNodeComment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CoachMeConsent" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "agreedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "encryptionModel" "CoachMeEncryptionModel",
    "encryptionSalt" TEXT,
    "encryptedDek" TEXT,

    CONSTRAINT "CoachMeConsent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CoachMeSession" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "focusTag" "CoachMeFocusTag" NOT NULL,
    "customFocusTag" TEXT,
    "whyImportant" TEXT,
    "sessionGoal" TEXT NOT NULL,
    "sessionSuccessCriteria" TEXT,
    "miracleSignsA" TEXT,
    "miracleSignsB" TEXT,
    "miracleSignsC" TEXT,
    "miracleOptional" TEXT,
    "scalingCurrent" INTEGER,
    "scalingAlreadyHere" INTEGER,
    "scalingResources" TEXT,
    "scalingRecentMoments" TEXT,
    "scalingNextStep" TEXT,
    "actionPlanV1" TEXT,
    "actionPlanFinal" TEXT,
    "actionOptional" TEXT,
    "sessionUsefulness" INTEGER,
    "finalReflections" TEXT,
    "currentPhase" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "completedAt" TIMESTAMP(3),
    "archivedAt" TIMESTAMP(3),

    CONSTRAINT "CoachMeSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CoachMeSupportResource" (
    "id" TEXT NOT NULL,
    "region" TEXT NOT NULL DEFAULT 'HU',
    "name" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "contact" TEXT NOT NULL,
    "description" TEXT,
    "order" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "CoachMeSupportResource_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CoachingEngagement" (
    "id" TEXT NOT NULL,
    "offerId" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "style" TEXT NOT NULL,
    "format" TEXT NOT NULL,
    "arcLength" TEXT NOT NULL,
    "checkInRhythm" TEXT,
    "status" "CoachingEngagementStatus" NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "completedAt" TIMESTAMP(3),

    CONSTRAINT "CoachingEngagement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CoachingFeedback" (
    "id" TEXT NOT NULL,
    "engagementId" TEXT NOT NULL,
    "coacheeReflection" TEXT NOT NULL,
    "coachObservation" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CoachingFeedback_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CoachingOffer" (
    "id" TEXT NOT NULL,
    "coachId" TEXT NOT NULL,
    "style" TEXT NOT NULL,
    "format" TEXT NOT NULL,
    "arcLengthOption" TEXT NOT NULL,
    "availability" TEXT NOT NULL,
    "coacheeKnow" TEXT NOT NULL,
    "isArchived" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CoachingOffer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CoachingRequest" (
    "id" TEXT NOT NULL,
    "requesterId" TEXT NOT NULL,
    "stuckOn" TEXT NOT NULL,
    "shiftsWanted" TEXT NOT NULL,
    "formatPreference" TEXT,
    "isWithdrawn" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CoachingRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Community" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "type" "CommunityType" NOT NULL DEFAULT 'OTHER',
    "city" TEXT,
    "country" TEXT,
    "region" TEXT,
    "address" TEXT,
    "zipCode" TEXT,
    "latitude" DOUBLE PRECISION,
    "longitude" DOUBLE PRECISION,
    "foundingYear" INTEGER,
    "website" TEXT,
    "acceptingMembers" "MembershipStatus" NOT NULL DEFAULT 'ACCEPTING',
    "joiningConditions" TEXT,
    "joiningProcess" TEXT,
    "governance" TEXT,
    "coverImage" TEXT,
    "contactEmail" TEXT,
    "contactPhone" TEXT,
    "contactVisibility" "ContactVisibility" NOT NULL DEFAULT 'MEMBERS_ONLY',
    "visibility" "Visibility" NOT NULL DEFAULT 'PUBLIC',
    "verificationLevel" "VerificationLevel" NOT NULL DEFAULT 'SELF_DECLARED',
    "seekingVolunteers" BOOLEAN NOT NULL DEFAULT false,
    "volunteerDescription" TEXT,
    "targetMemberDescription" TEXT,
    "membershipCost" TEXT,
    "vision" TEXT,
    "principles" TEXT,
    "houseRules" TEXT,
    "annualGoals" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),
    "ownerId" TEXT NOT NULL,
    "moderationStatus" "ModerationStatus" NOT NULL DEFAULT 'APPROVED',
    "source" "EntitySource" NOT NULL DEFAULT 'USER',
    "claimStatus" "ClaimStatus" NOT NULL DEFAULT 'UNCLAIMED',
    "claimRequestById" TEXT,

    CONSTRAINT "Community_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CommunityArchetype" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "description" TEXT,

    CONSTRAINT "CommunityArchetype_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CommunityFacility" (
    "id" TEXT NOT NULL,
    "communityId" TEXT NOT NULL,
    "facility" TEXT NOT NULL,

    CONSTRAINT "CommunityFacility_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CommunityFocusArea" (
    "id" TEXT NOT NULL,
    "communityId" TEXT NOT NULL,
    "focusArea" TEXT NOT NULL,

    CONSTRAINT "CommunityFocusArea_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CommunityHealthSnapshot" (
    "id" TEXT NOT NULL,
    "communityId" TEXT NOT NULL,
    "snapshotAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "totalActiveMembers" INTEGER NOT NULL,
    "deliveringCount" INTEGER NOT NULL,
    "buildingCount" INTEGER NOT NULL,
    "betweenCount" INTEGER NOT NULL,
    "reflectingCount" INTEGER NOT NULL,
    "restingCount" INTEGER NOT NULL,
    "alertTriggered" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "CommunityHealthSnapshot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CommunityMember" (
    "id" TEXT NOT NULL,
    "communityId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "role" "CommunityRole" NOT NULL DEFAULT 'MEMBER',
    "status" "MemberStatus" NOT NULL DEFAULT 'ACTIVE',
    "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CommunityMember_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CommunityValue" (
    "id" TEXT NOT NULL,
    "communityId" TEXT NOT NULL,
    "value" TEXT NOT NULL,

    CONSTRAINT "CommunityValue_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CommunityVolunteerCapability" (
    "id" TEXT NOT NULL,
    "communityId" TEXT NOT NULL,
    "capability" TEXT NOT NULL,

    CONSTRAINT "CommunityVolunteerCapability_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CompassProfile" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "northStar" TEXT,
    "nonNegotiables" TEXT[],
    "originQuestion" TEXT,
    "unlockedPillars" TEXT[] DEFAULT ARRAY['PILLAR_I']::TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "bandwidthScore" INTEGER,
    "biographyEntries" JSONB,
    "communicationNote" TEXT,
    "confirmedScope" INTEGER,
    "conflictStyleNote" TEXT,
    "domainBalance" JSONB,
    "ecosystemMap" JSONB,
    "emotionalPattern" TEXT,
    "energyPatterns" TEXT,
    "experiments" JSONB,
    "lastActiveSection" TEXT,
    "resourceScore" INTEGER,
    "riskFears" TEXT,
    "storyShift" TEXT,
    "storyVision" TEXT,
    "storyWhy" TEXT,
    "supportNetwork" JSONB,
    "timeScore" INTEGER,
    "translationMap" JSONB,

    CONSTRAINT "CompassProfile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Connection" (
    "id" TEXT NOT NULL,
    "senderId" TEXT NOT NULL,
    "receiverId" TEXT NOT NULL,
    "type" "ConnectionType" NOT NULL DEFAULT 'GENERAL',
    "status" "ConnectionStatus" NOT NULL DEFAULT 'PENDING',
    "message" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "respondedAt" TIMESTAMP(3),
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "Connection_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ContributionConnection" (
    "id" TEXT NOT NULL,
    "offerId" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "status" "ContributionConnectionStatus" NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "completedAt" TIMESTAMP(3),

    CONSTRAINT "ContributionConnection_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ContributionFeedback" (
    "id" TEXT NOT NULL,
    "connectionId" TEXT NOT NULL,
    "publicReflection" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ContributionFeedback_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ContributionOffer" (
    "id" TEXT NOT NULL,
    "offererId" TEXT NOT NULL,
    "type" "ContributionType" NOT NULL,
    "domain" TEXT,
    "timeCommitment" TEXT NOT NULL,
    "format" TEXT NOT NULL,
    "availability" TEXT NOT NULL,
    "prerequisites" TEXT,
    "isArchived" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ContributionOffer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ContributionRequest" (
    "id" TEXT NOT NULL,
    "requesterId" TEXT NOT NULL,
    "type" "ContributionType" NOT NULL,
    "whatNeeded" TEXT NOT NULL,
    "alreadyTried" TEXT,
    "willDoWith" TEXT,
    "isWithdrawn" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ContributionRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EnergyCanvas" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "systemState" "EnergySystemState" NOT NULL DEFAULT 'CONTESTED',
    "stateReason" TEXT,
    "privacy" "EnergyPrivacy" NOT NULL DEFAULT 'ONLY_ME',
    "communityId" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "EnergyCanvas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EnergyEntity" (
    "id" TEXT NOT NULL,
    "canvasId" TEXT NOT NULL,
    "roleLabel" TEXT NOT NULL,
    "entityType" "EnergyEntityType" NOT NULL,
    "primaryScale" "EnergyScale" NOT NULL,
    "multiScale" "EnergyScale"[],
    "visibility" "EntityVisibility" NOT NULL DEFAULT 'VISIBLE',
    "energyState" "EnergyState" NOT NULL,
    "energyMagnitude" "EnergyMagnitude" NOT NULL DEFAULT 'MEDIUM',
    "energyRate" "EnergyRate" NOT NULL DEFAULT 'CHRONIC',
    "internalPower" "InternalPower" NOT NULL DEFAULT 'DISTRIBUTED',
    "numericValue" DOUBLE PRECISION,
    "numericUnit" TEXT,
    "voiceAccess" "VoiceAccess" NOT NULL DEFAULT 'FULL',
    "boundaryPermeability" "BoundaryPermeability" NOT NULL DEFAULT 'SEMI_PERMEABLE',
    "selfDetermination" "SelfDetermination" NOT NULL DEFAULT 'PRESENT',
    "positionX" INTEGER NOT NULL DEFAULT 0,
    "positionY" INTEGER NOT NULL DEFAULT 0,
    "scaleBandY" INTEGER NOT NULL DEFAULT 4,
    "notes" TEXT,
    "uncertaintyFlag" BOOLEAN NOT NULL DEFAULT false,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),
    "widgetContent" TEXT,

    CONSTRAINT "EnergyEntity_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EnergyPatternEntry" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "definition" TEXT NOT NULL,
    "structuralSignature" JSONB NOT NULL,
    "mechanismDescription" TEXT NOT NULL,
    "leveragePoints" TEXT[],
    "realWorldExamples" TEXT NOT NULL,
    "status" "PatternStatus" NOT NULL DEFAULT 'PROPOSED',
    "proposedById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EnergyPatternEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EnergyPatternMatch" (
    "id" TEXT NOT NULL,
    "canvasId" TEXT NOT NULL,
    "patternId" TEXT NOT NULL,
    "confidence" "PatternConfidence" NOT NULL,
    "matchedEntities" TEXT[],
    "matchedRelations" TEXT[],
    "detectedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EnergyPatternMatch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EnergyRelation" (
    "id" TEXT NOT NULL,
    "canvasId" TEXT NOT NULL,
    "fromEntityId" TEXT NOT NULL,
    "toEntityId" TEXT NOT NULL,
    "powerDistance" "PowerDistance" NOT NULL,
    "energyFlow" "EnergyFlowType" NOT NULL,
    "informationFlow" "InformationFlowType" NOT NULL,
    "visibility" "RelationVisibility" NOT NULL DEFAULT 'VISIBLE',
    "consent" "RelationConsent" NOT NULL,
    "energyMagnitude" "EnergyMagnitude" NOT NULL DEFAULT 'MEDIUM',
    "numericValue" DOUBLE PRECISION,
    "numericUnit" TEXT,
    "isCrossScale" BOOLEAN NOT NULL DEFAULT false,
    "patternDetected" TEXT,
    "notes" TEXT,
    "uncertaintyFlag" BOOLEAN NOT NULL DEFAULT false,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "EnergyRelation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EnergySnapshot" (
    "id" TEXT NOT NULL,
    "canvasId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "timestamp" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "data" JSONB NOT NULL,
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EnergySnapshot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EntityDataPoint" (
    "id" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "submittedBy" TEXT NOT NULL,
    "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "value" DOUBLE PRECISION NOT NULL,
    "isQualitative" BOOLEAN NOT NULL DEFAULT false,
    "source" TEXT,

    CONSTRAINT "EntityDataPoint_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Event" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "startDate" TIMESTAMP(3) NOT NULL,
    "endDate" TIMESTAMP(3),
    "isAllDay" BOOLEAN NOT NULL DEFAULT false,
    "timezone" TEXT NOT NULL DEFAULT 'Europe/Budapest',
    "isOnline" BOOLEAN NOT NULL DEFAULT false,
    "onlineLink" TEXT,
    "location" TEXT,
    "address" TEXT,
    "latitude" DOUBLE PRECISION,
    "longitude" DOUBLE PRECISION,
    "type" "EventType" NOT NULL DEFAULT 'PUBLIC',
    "category" "EventCategory" NOT NULL DEFAULT 'MEETUP',
    "capacity" INTEGER,
    "registrationRequired" BOOLEAN NOT NULL DEFAULT false,
    "costType" "CostType" NOT NULL DEFAULT 'FREE',
    "costAmount" DOUBLE PRECISION,
    "costCurrency" TEXT DEFAULT 'HUF',
    "coverImage" TEXT,
    "facebookEventUrl" TEXT,
    "status" "EventStatus" NOT NULL DEFAULT 'UPCOMING',
    "isRecurring" BOOLEAN NOT NULL DEFAULT false,
    "recurrenceRule" TEXT,
    "parentEventId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),
    "hostId" TEXT NOT NULL,
    "communityId" TEXT,
    "moderationStatus" "ModerationStatus" NOT NULL DEFAULT 'APPROVED',
    "source" "EntitySource" NOT NULL DEFAULT 'USER',
    "claimStatus" "ClaimStatus" NOT NULL DEFAULT 'UNCLAIMED',
    "claimRequestById" TEXT,

    CONSTRAINT "Event_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EventRsvp" (
    "id" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "status" "RsvpStatus" NOT NULL DEFAULT 'REGISTERED',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EventRsvp_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EventOrganizer" (
    "id" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "role" "EventRole" NOT NULL DEFAULT 'CO_HOST',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EventOrganizer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EventSocialCause" (
    "id" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "causeId" TEXT NOT NULL,

    CONSTRAINT "EventSocialCause_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EventRdgTag" (
    "id" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "rdgId" TEXT NOT NULL,

    CONSTRAINT "EventRdgTag_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FeedComment" (
    "id" TEXT NOT NULL,
    "postId" TEXT NOT NULL,
    "parentId" TEXT,
    "content" TEXT NOT NULL,
    "plainText" TEXT,
    "authorId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "FeedComment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FeedCommentReaction" (
    "id" TEXT NOT NULL,
    "commentId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "type" "FeedReactionType" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FeedCommentReaction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FeedMention" (
    "id" TEXT NOT NULL,
    "postId" TEXT,
    "commentId" TEXT,
    "mentionedUserId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FeedMention_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FeedPost" (
    "id" TEXT NOT NULL,
    "content" TEXT,
    "plainText" TEXT,
    "attachments" JSONB,
    "youtubeLinks" TEXT[],
    "sourceType" "PostSource" NOT NULL DEFAULT 'USER',
    "authorId" TEXT NOT NULL,
    "communityId" TEXT,
    "rssSourceId" TEXT,
    "visibility" "PostVisibility" NOT NULL DEFAULT 'PUBLIC',
    "commentsCount" INTEGER NOT NULL DEFAULT 0,
    "status" "ModerationStatus" NOT NULL DEFAULT 'APPROVED',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),
    "slug" TEXT NOT NULL,

    CONSTRAINT "FeedPost_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FeedPostReaction" (
    "id" TEXT NOT NULL,
    "postId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "type" "FeedReactionType" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FeedPostReaction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FeedPostRdgAnnotation" (
    "id" TEXT NOT NULL,
    "postId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "source" "FeedAnnotationSource" NOT NULL,
    "rdgSlug" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FeedPostRdgAnnotation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FeedPostTagAnnotation" (
    "id" TEXT NOT NULL,
    "postId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "source" "FeedAnnotationSource" NOT NULL,
    "tagKey" TEXT NOT NULL,
    "tagLabel" TEXT NOT NULL,
    "tagCategory" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FeedPostTagAnnotation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Feedback" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "type" "FeedbackType" NOT NULL,
    "expectation" TEXT NOT NULL,
    "reality" TEXT NOT NULL,
    "improvement" TEXT,
    "otherComment" TEXT,
    "status" "FeedbackStatus" NOT NULL DEFAULT 'NEW',
    "metadata" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Feedback_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "IdeaPost" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "type" "IdeaPostType" NOT NULL,
    "status" "IdeaPostStatus" NOT NULL DEFAULT 'OPEN',
    "rdgTags" TEXT[],
    "tags" TEXT[],
    "voteCount" INTEGER NOT NULL DEFAULT 0,
    "feedbackId" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "IdeaPost_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "IdeaVote" (
    "id" TEXT NOT NULL,
    "ideaPostId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "IdeaVote_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "IdeaComment" (
    "id" TEXT NOT NULL,
    "ideaPostId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "IdeaComment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Initiative" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "why" TEXT NOT NULL,
    "initiativeType" "InitiativeType" NOT NULL DEFAULT 'OTHER',
    "rdgAlignment" TEXT[],
    "state" "InitiativeState" NOT NULL DEFAULT 'IMAGINED',
    "canvasNodeId" TEXT,
    "communityId" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "completedAt" TIMESTAMP(3),
    "archivedAt" TIMESTAMP(3),
    "archiveReason" TEXT,
    "assigneeId" TEXT,
    "boardId" TEXT,

    CONSTRAINT "Initiative_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ResearchMission" (
    "id" TEXT NOT NULL,
    "initiativeId" TEXT NOT NULL,
    "publicSlug" TEXT,
    "question" VARCHAR(500) NOT NULL,
    "whyItMatters" VARCHAR(1000) NOT NULL,
    "whoKnows" VARCHAR(1000),
    "whoIsAffected" VARCHAR(1000),
    "whoMayBeMissing" VARCHAR(1000),
    "askedBy" VARCHAR(500),
    "supportAndResources" VARCHAR(1000),
    "decisionAuthority" VARCHAR(500),
    "responseCommitment" VARCHAR(1000),
    "priorKnowledge" VARCHAR(2000),
    "learningMethods" "ResearchLearningMethod"[],
    "observations" VARCHAR(3000),
    "surprises" VARCHAR(2000),
    "currentConclusion" VARCHAR(2000),
    "confidence" "ResearchConfidence",
    "confidenceRationale" VARCHAR(1000),
    "nextStep" "ResearchNextStep",
    "decision" VARCHAR(2000),
    "decisionMaker" VARCHAR(500),
    "decisionRationale" VARCHAR(1000),
    "consentConfirmed" BOOLEAN,
    "privacyRisk" BOOLEAN,
    "harmRisk" BOOLEAN,
    "powerPressureRisk" BOOLEAN,
    "riskResolution" VARCHAR(2000),
    "riskReviewedAt" TIMESTAMP(3),
    "capabilityGained" VARCHAR(2000),
    "capabilityGainedPublishedAt" TIMESTAMP(3),
    "whatShouldContinue" VARCHAR(2000),
    "whatShouldContinuePublishedAt" TIMESTAMP(3),
    "adaptationForOthers" VARCHAR(2000),
    "adaptationForOthersPublishedAt" TIMESTAMP(3),
    "status" "ResearchMissionStatus" NOT NULL DEFAULT 'FRAMING',
    "closureReason" VARCHAR(500),
    "publishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ResearchMission_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ResearchMembership" (
    "id" TEXT NOT NULL,
    "missionId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "invitedById" TEXT,
    "roleType" "InitiativeRoleType" NOT NULL DEFAULT 'CONTRIBUTOR',
    "status" "ResearchMembershipStatus" NOT NULL DEFAULT 'INVITED',
    "invitedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3),
    "respondedAt" TIMESTAMP(3),
    "validFrom" TIMESTAMP(3),
    "validUntil" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),
    "transitionReason" VARCHAR(500),

    CONSTRAINT "ResearchMembership_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ResearchFinding" (
    "id" TEXT NOT NULL,
    "missionId" TEXT NOT NULL,
    "authorId" TEXT,
    "claim" VARCHAR(2000) NOT NULL,
    "claimType" VARCHAR(40) NOT NULL,
    "scope" VARCHAR(1000) NOT NULL,
    "confidence" "ResearchConfidence" NOT NULL,
    "limitations" VARCHAR(2000),
    "alternativeExplanations" VARCHAR(2000),
    "unknowns" VARCHAR(2000),
    "status" "ResearchFindingStatus" NOT NULL DEFAULT 'DRAFT',
    "publishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ResearchFinding_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ResearchLink" (
    "id" TEXT NOT NULL,
    "missionId" TEXT NOT NULL,
    "findingId" TEXT,
    "createdById" TEXT,
    "targetType" "ResearchLinkType" NOT NULL,
    "targetId" TEXT,
    "targetUrl" VARCHAR(1000),
    "title" VARCHAR(300) NOT NULL,
    "note" VARCHAR(1000),
    "isPublic" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ResearchLink_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InitiativeRetrospective" (
    "id" TEXT NOT NULL,
    "initiativeId" TEXT NOT NULL,
    "publicNarrative" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InitiativeRetrospective_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InitiativeRole" (
    "id" TEXT NOT NULL,
    "initiativeId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "roleType" "InitiativeRoleType" NOT NULL,
    "contributionType" TEXT NOT NULL,
    "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "leftAt" TIMESTAMP(3),

    CONSTRAINT "InitiativeRole_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InitiativeUpdate" (
    "id" TEXT NOT NULL,
    "initiativeId" TEXT NOT NULL,
    "authorId" TEXT NOT NULL,
    "narrative" TEXT NOT NULL,
    "whatShifting" TEXT,
    "whatHard" TEXT,
    "helpNeeded" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "publicConsentAt" TIMESTAMP(3),
    "publishedAt" TIMESTAMP(3),
    "allowPublicAttribution" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "InitiativeUpdate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InterventionRecord" (
    "id" TEXT NOT NULL,
    "nodeId" TEXT NOT NULL,
    "authorId" TEXT NOT NULL,
    "outcome" "InterventionOutcome" NOT NULL,
    "reflection" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InterventionRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Invite" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "recipientEmail" TEXT,
    "recipientId" TEXT,
    "status" "InviteStatus" NOT NULL DEFAULT 'CREATED',
    "isDirect" BOOLEAN NOT NULL DEFAULT false,
    "profileType" "ProfileType",
    "emailSubject" TEXT,
    "resendCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sentAt" TIMESTAMP(3),
    "openedAt" TIMESTAMP(3),
    "acceptedAt" TIMESTAMP(3),
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "revokedAt" TIMESTAMP(3),
    "revokedById" TEXT,
    "revokeReason" TEXT,
    "lastActivityAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "notes" TEXT,
    "campaignId" TEXT,

    CONSTRAINT "Invite_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Campaign" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "createdById" TEXT,
    "targetProfileType" "ProfileType",
    "status" "CampaignStatus" NOT NULL DEFAULT 'DRAFT',
    "startsAt" TIMESTAMP(3),
    "endsAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Campaign_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "IssueDispute" (
    "id" TEXT NOT NULL,
    "issueId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolvedAt" TIMESTAMP(3),

    CONSTRAINT "IssueDispute_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "IssueVouch" (
    "id" TEXT NOT NULL,
    "issueId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "IssueVouch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Appreciate" (
    "id" TEXT NOT NULL,
    "giverId" TEXT NOT NULL,
    "targetType" "AppreciateType" NOT NULL,
    "targetUserId" TEXT,
    "targetCommunityId" TEXT,
    "targetEventId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Appreciate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MatchRejectionLog" (
    "id" TEXT NOT NULL,
    "targetUserId" TEXT NOT NULL,
    "targetUserArchetype" "Archetype" NOT NULL,
    "candidateArchetype" "Archetype" NOT NULL,
    "candidateUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MatchRejectionLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MentorProfile" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "domain" TEXT NOT NULL,
    "yearsExperience" INTEGER NOT NULL,
    "whatCanOffer" TEXT NOT NULL,
    "arcLengthPreference" TEXT NOT NULL,
    "maxConcurrent" INTEGER NOT NULL DEFAULT 2,
    "professionalUrl" TEXT,
    "isArchived" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MentorProfile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MentoringFeedback" (
    "id" TEXT NOT NULL,
    "relationshipId" TEXT NOT NULL,
    "phase" TEXT NOT NULL,
    "reflection" TEXT NOT NULL,
    "authorId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MentoringFeedback_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MentoringRelationship" (
    "id" TEXT NOT NULL,
    "mentorId" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "arcLength" TEXT NOT NULL,
    "checkInRhythm" TEXT NOT NULL,
    "status" "MentoringRelationshipStatus" NOT NULL DEFAULT 'EXPLORING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "closedAt" TIMESTAMP(3),

    CONSTRAINT "MentoringRelationship_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MentoringRequest" (
    "id" TEXT NOT NULL,
    "requesterId" TEXT NOT NULL,
    "domain" TEXT NOT NULL,
    "inflectionPoint" TEXT NOT NULL,
    "guidanceSought" TEXT NOT NULL,
    "isWithdrawn" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MentoringRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Message" (
    "id" TEXT NOT NULL,
    "senderId" TEXT NOT NULL,
    "receiverId" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "isRead" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "editedAt" TIMESTAMP(3),
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "Message_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RefreshTokenSession" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "familyId" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "consumedAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),
    "replacedByHash" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RefreshTokenSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TwoFactorBackupCode" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "codeHash" TEXT NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TwoFactorBackupCode_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Notification" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "type" "NotificationType" NOT NULL,
    "title" TEXT NOT NULL,
    "message" TEXT,
    "link" TEXT,
    "isRead" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "senderId" TEXT,
    "eventId" TEXT,
    "communityId" TEXT,

    CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PageVisitDaily" (
    "id" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "module" "PageModule" NOT NULL DEFAULT 'OTHER',
    "visitCount" INTEGER NOT NULL DEFAULT 0,
    "archetypeBreakdown" JSONB NOT NULL,
    "uniqueVisitors" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "PageVisitDaily_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PageVisitLog" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "path" TEXT NOT NULL,
    "module" "PageModule" NOT NULL DEFAULT 'OTHER',
    "userArchetypes" "Archetype"[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PageVisitLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PageVisitMonthly" (
    "id" TEXT NOT NULL,
    "monthStart" DATE NOT NULL,
    "module" "PageModule" NOT NULL DEFAULT 'OTHER',
    "visitCount" INTEGER NOT NULL DEFAULT 0,
    "archetypeBreakdown" JSONB NOT NULL,
    "uniqueVisitors" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "PageVisitMonthly_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PageVisitWeekly" (
    "id" TEXT NOT NULL,
    "weekStart" DATE NOT NULL,
    "module" "PageModule" NOT NULL DEFAULT 'OTHER',
    "visitCount" INTEGER NOT NULL DEFAULT 0,
    "archetypeBreakdown" JSONB NOT NULL,
    "uniqueVisitors" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "PageVisitWeekly_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PatternLibraryEntry" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "applicableContexts" TEXT[],
    "requirements" TEXT,
    "limitations" TEXT,
    "examples" TEXT,
    "status" "PatternLibraryStatus" NOT NULL DEFAULT 'PROPOSED',
    "proposedById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PatternLibraryEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PeerSupportConnection" (
    "id" TEXT NOT NULL,
    "offerId" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "format" TEXT NOT NULL,
    "arcLength" TEXT,
    "status" "PeerSupportConnectionStatus" NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "closedAt" TIMESTAMP(3),

    CONSTRAINT "PeerSupportConnection_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PeerSupportFeedback" (
    "id" TEXT NOT NULL,
    "connectionId" TEXT NOT NULL,
    "authorId" TEXT NOT NULL,
    "feltMet" BOOLEAN,
    "feltSafe" BOOLEAN,
    "publicNote" TEXT,
    "isPrivate" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PeerSupportFeedback_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PeerSupportOffer" (
    "id" TEXT NOT NULL,
    "offererId" TEXT NOT NULL,
    "situationsNavigated" TEXT[],
    "format" TEXT NOT NULL,
    "capacity" INTEGER NOT NULL DEFAULT 1,
    "boundaryStatement" TEXT NOT NULL,
    "isPaused" BOOLEAN NOT NULL DEFAULT false,
    "isArchived" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PeerSupportOffer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PeerSupportRequest" (
    "id" TEXT NOT NULL,
    "requesterId" TEXT NOT NULL,
    "situationType" TEXT NOT NULL,
    "whatSupportLooks" TEXT NOT NULL,
    "whatNotLooking" TEXT NOT NULL,
    "isWithdrawn" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PeerSupportRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Pitch" (
    "id" TEXT NOT NULL,
    "name" VARCHAR(80) NOT NULL,
    "summary" VARCHAR(200) NOT NULL,
    "location" VARCHAR(120) NOT NULL,
    "website" VARCHAR(500),
    "language" TEXT NOT NULL DEFAULT 'hu',
    "localContext" VARCHAR(500) NOT NULL,
    "systemicChallenge" VARCHAR(300) NOT NULL,
    "vision" VARCHAR(300) NOT NULL,
    "expectedOutcomes" VARCHAR(400) NOT NULL,
    "teamDescription" VARCHAR(300) NOT NULL,
    "experience" VARCHAR(300),
    "evidenceLinks" TEXT[],
    "temporalClass" TEXT NOT NULL DEFAULT 'PROJECT',
    "license" TEXT NOT NULL DEFAULT 'CC-BY-SA-4.0',
    "protocolLabels" TEXT[],
    "casesWithProvenance" BOOLEAN NOT NULL DEFAULT false,
    "notInRoomAck" VARCHAR(500),
    "stage" "PitchStage" NOT NULL DEFAULT 'IDEA',
    "mainObstacles" VARCHAR(400) NOT NULL,
    "needsSkills" TEXT[],
    "needsFunding" BOOLEAN NOT NULL DEFAULT false,
    "fundingAmount" INTEGER,
    "fundingCurrency" VARCHAR(3),
    "needsPartners" BOOLEAN NOT NULL DEFAULT false,
    "needsVolunteers" BOOLEAN NOT NULL DEFAULT false,
    "needsKnowledge" VARCHAR(200),
    "needsOther" VARCHAR(200),
    "callToAction" VARCHAR(200) NOT NULL,
    "contactEmail" VARCHAR(255),
    "usePlatformMessaging" BOOLEAN NOT NULL DEFAULT true,
    "status" "PitchStatus" NOT NULL DEFAULT 'DRAFT',
    "publishedAt" TIMESTAMP(3),
    "topicTags" TEXT[],
    "authorId" TEXT NOT NULL,
    "communityId" TEXT,
    "initiativeId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "archivedAt" TIMESTAMP(3),

    CONSTRAINT "Pitch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CaseWithProvenance" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "title" VARCHAR(140) NOT NULL,
    "summary" VARCHAR(300) NOT NULL,
    "place" VARCHAR(160) NOT NULL,
    "temporalClass" TEXT NOT NULL DEFAULT 'PROJECT',
    "institutionalContext" VARCHAR(500) NOT NULL,
    "outcomeClaims" JSONB NOT NULL,
    "lessons" VARCHAR(1200) NOT NULL,
    "contributorNotes" VARCHAR(800),
    "attribution" VARCHAR(300) NOT NULL,
    "lineageAcknowledgment" VARCHAR(500),
    "pitchId" TEXT,
    "authorId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CaseWithProvenance_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PitchEndorsement" (
    "id" TEXT NOT NULL,
    "pitchId" TEXT NOT NULL,
    "endorserId" TEXT NOT NULL,
    "message" VARCHAR(200),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PitchEndorsement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PitchRDGTag" (
    "id" TEXT NOT NULL,
    "pitchId" TEXT NOT NULL,
    "rdgId" TEXT NOT NULL,

    CONSTRAINT "PitchRDGTag_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProjectReflection" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "projectName" TEXT NOT NULL,
    "phase" "ProjectReflectionPhase" NOT NULL,
    "neededFunctions" TEXT[],
    "presentFunctions" TEXT[],
    "activeFunctions" TEXT[],
    "absentFunctions" TEXT[],
    "privateNotes" TEXT,
    "whatItBecame" TEXT,
    "whatToCarryForward" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProjectReflection_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReflectionRecord" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "level" "ReflectionLevel" NOT NULL,
    "alignmentScore" INTEGER,
    "energyScore" INTEGER,
    "outsideFunctionScore" INTEGER,
    "outsideFunctionByChoice" BOOLEAN,
    "activeFunctions" TEXT[],
    "unavailableFunctions" TEXT[],
    "updatedOfferSentence" TEXT,
    "privateNotes" TEXT,
    "triggerContext" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ReflectionRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RegenerativeGoal" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "labelHu" TEXT,
    "category" TEXT NOT NULL,
    "description" TEXT,
    "parentKey" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "RegenerativeGoal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Report" (
    "id" TEXT NOT NULL,
    "filerId" TEXT NOT NULL,
    "targetId" TEXT NOT NULL,
    "targetType" "ReportTarget" NOT NULL,
    "category" "ReportCategory" NOT NULL,
    "description" TEXT,
    "status" "ReportStatus" NOT NULL DEFAULT 'PENDING',
    "resolution" TEXT,
    "resolvedAt" TIMESTAMP(3),
    "resolvedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Report_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RootCauseDiagnostic" (
    "id" TEXT NOT NULL,
    "canvasId" TEXT NOT NULL,
    "authorId" TEXT NOT NULL,
    "decisionClarity" INTEGER NOT NULL,
    "preDecisionDisagreement" INTEGER NOT NULL,
    "coordinationAwareness" INTEGER NOT NULL,
    "rawResponses" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RootCauseDiagnostic_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RouteConfig" (
    "id" TEXT NOT NULL,
    "routeId" TEXT NOT NULL,
    "path" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "hardDisabled" BOOLEAN NOT NULL DEFAULT false,
    "softDisabled" BOOLEAN NOT NULL DEFAULT false,
    "userCanOverride" BOOLEAN NOT NULL DEFAULT false,
    "levelVisibility" JSONB NOT NULL DEFAULT '{}',
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "updatedBy" TEXT,

    CONSTRAINT "RouteConfig_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExperimentalFeature" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "description" TEXT,
    "globallyEnabled" BOOLEAN NOT NULL DEFAULT false,
    "optInByDefault" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ExperimentalFeature_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RadioStation" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "kind" "RadioStationKind" NOT NULL DEFAULT 'STREAM',
    "embedUrl" TEXT,
    "attribution" TEXT,
    "genre" TEXT,
    "language" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RadioStation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Quote" (
    "id" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "author" TEXT NOT NULL,
    "source" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Quote_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RssSource" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "description" TEXT,
    "lastFetchedAt" TIMESTAMP(3),
    "fetchInterval" INTEGER NOT NULL DEFAULT 3600,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RssSource_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SavedVolunteerOpportunity" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "opportunityId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SavedVolunteerOpportunity_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SchedulingPoll" (
    "id" TEXT NOT NULL,
    "participantToken" TEXT NOT NULL,
    "organizerToken" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "organizerName" TEXT NOT NULL,
    "location" TEXT,
    "timezone" TEXT NOT NULL,
    "confirmedTimeOptionId" TEXT,
    "confirmedAt" TIMESTAMP(3),
    "isArchived" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "expiresAt" TIMESTAMP(3),
    "creatorId" TEXT,

    CONSTRAINT "SchedulingPoll_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SchedulingResponse" (
    "id" TEXT NOT NULL,
    "pollId" TEXT NOT NULL,
    "participantName" TEXT NOT NULL,
    "participantToken" TEXT NOT NULL,
    "userId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SchedulingResponse_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SchedulingTimeOption" (
    "id" TEXT NOT NULL,
    "pollId" TEXT NOT NULL,
    "startTime" TIMESTAMP(3) NOT NULL,
    "endTime" TIMESTAMP(3),
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SchedulingTimeOption_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SchedulingVote" (
    "id" TEXT NOT NULL,
    "responseId" TEXT NOT NULL,
    "timeOptionId" TEXT NOT NULL,
    "vote" "AvailabilityVote" NOT NULL,

    CONSTRAINT "SchedulingVote_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SiteConfig" (
    "key" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "updatedBy" TEXT,

    CONSTRAINT "SiteConfig_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "Announcement" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "type" "AnnouncementType" NOT NULL DEFAULT 'INFO',
    "backgroundColor" TEXT,
    "textColor" TEXT,
    "startDate" TIMESTAMP(3),
    "endDate" TIMESTAMP(3),
    "isPermanent" BOOLEAN NOT NULL DEFAULT false,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "requireAck" BOOLEAN NOT NULL DEFAULT false,
    "sendEmail" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Announcement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AnnouncementAck" (
    "id" TEXT NOT NULL,
    "announcementId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "acknowledgedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AnnouncementAck_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Story" (
    "id" TEXT NOT NULL,
    "authorId" TEXT NOT NULL,
    "storyType" "StoryType" NOT NULL,
    "title" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "context" TEXT NOT NULL,
    "challenge" TEXT NOT NULL,
    "whatHappened" TEXT NOT NULL,
    "outcome" TEXT NOT NULL,
    "lessonsLearned" TEXT NOT NULL,
    "retrospectiveWhatWorked" TEXT,
    "retrospectiveWhatToChange" TEXT,
    "retrospectiveAdvice" TEXT,
    "publishedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "editDeadline" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Story_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StoryComment" (
    "id" TEXT NOT NULL,
    "storyId" TEXT NOT NULL,
    "authorId" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StoryComment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SocialCause" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "description" TEXT,
    "coverImage" TEXT,
    "problems" TEXT,
    "solutions" TEXT,
    "websites" TEXT,
    "taxonomyKind" TEXT NOT NULL DEFAULT 'social-cause',
    "domainId" TEXT,
    "primaryRdgId" TEXT,
    "crossRdgIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "rdgDomains" TEXT[],
    "neededFunctions" TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SocialCause_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SocialIssue" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "category" "SocialIssueCategory" NOT NULL,
    "isLocalizable" BOOLEAN NOT NULL DEFAULT true,
    "latitude" DOUBLE PRECISION,
    "longitude" DOUBLE PRECISION,
    "locationName" TEXT,
    "scope" "IssueScope",
    "severity" "IssueSeverity" NOT NULL DEFAULT 'MODERATE',
    "sources" TEXT[],
    "relatedRdgs" TEXT[],
    "tags" TEXT[],
    "leanWastes" TEXT[],
    "createdById" TEXT NOT NULL,
    "communityId" TEXT,
    "status" "IssueStatus" NOT NULL DEFAULT 'PUBLISHED',
    "visibility" "Visibility" NOT NULL DEFAULT 'PUBLIC',
    "verificationLevel" "VerificationLevel" NOT NULL DEFAULT 'SELF_DECLARED',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "SocialIssue_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WeakSignal" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "context" TEXT,
    "domain" "SignalDomain" NOT NULL,
    "scale" "SignalScale" NOT NULL DEFAULT 'INDIVIDUAL',
    "confidence" "SignalConfidence" NOT NULL DEFAULT 'LOW',
    "novelty" "SignalNovelty" NOT NULL DEFAULT 'COMMON',
    "regenerativeRelevance" INTEGER NOT NULL DEFAULT 50,
    "sourceType" "SignalSourceType" NOT NULL DEFAULT 'FIRSTHAND',
    "sourceUrl" TEXT,
    "isLocalizable" BOOLEAN NOT NULL DEFAULT true,
    "latitude" DOUBLE PRECISION,
    "longitude" DOUBLE PRECISION,
    "locationName" TEXT,
    "tags" TEXT[],
    "status" "IssueStatus" NOT NULL DEFAULT 'PUBLISHED',
    "visibility" "Visibility" NOT NULL DEFAULT 'PUBLIC',
    "verificationLevel" "VerificationLevel" NOT NULL DEFAULT 'SELF_DECLARED',
    "moderationStatus" "ModerationStatus" NOT NULL DEFAULT 'APPROVED',
    "createdById" TEXT NOT NULL,
    "communityId" TEXT,
    "patternId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "WeakSignal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SignalResonanceVote" (
    "id" TEXT NOT NULL,
    "signalId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "vote" "SignalResonance" NOT NULL,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SignalResonanceVote_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WeakSignalPattern" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "trajectory" "PatternTrajectory" NOT NULL DEFAULT 'EMERGING',
    "hypothesis" TEXT,
    "relatedRdgs" TEXT[],
    "status" "PatternLibraryStatus" NOT NULL DEFAULT 'PROPOSED',
    "proposedById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WeakSignalPattern_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SignalCorroboration" (
    "id" TEXT NOT NULL,
    "signalId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "evidence" TEXT NOT NULL,
    "sourceUrl" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SignalCorroboration_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SignalCollection" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "isFeatured" BOOLEAN NOT NULL DEFAULT false,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SignalCollection_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SignalCollectionItem" (
    "id" TEXT NOT NULL,
    "collectionId" TEXT NOT NULL,
    "signalId" TEXT NOT NULL,
    "addedById" TEXT NOT NULL,
    "addedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "note" TEXT,

    CONSTRAINT "SignalCollectionItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Network" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "type" "NetworkType" NOT NULL DEFAULT 'THEME',
    "latitude" DOUBLE PRECISION,
    "longitude" DOUBLE PRECISION,
    "website" TEXT,
    "visibility" "Visibility" NOT NULL DEFAULT 'PUBLIC',
    "moderationStatus" "ModerationStatus" NOT NULL DEFAULT 'APPROVED',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),
    "ownerId" TEXT NOT NULL,

    CONSTRAINT "Network_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NetworkRetrospective" (
    "id" TEXT NOT NULL,
    "networkId" TEXT NOT NULL,
    "authorId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "publicNarrative" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "NetworkRetrospective_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NetworkHealthSnapshot" (
    "id" TEXT NOT NULL,
    "networkId" TEXT NOT NULL,
    "capturedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "memberCommunityCount" INTEGER NOT NULL,
    "coveredCommunityCount" INTEGER NOT NULL,
    "totalActiveMembers" INTEGER NOT NULL,
    "deliveringCount" INTEGER NOT NULL,
    "buildingCount" INTEGER NOT NULL,
    "betweenCount" INTEGER NOT NULL,
    "reflectingCount" INTEGER NOT NULL,
    "restingCount" INTEGER NOT NULL,
    "alertingCommunityCount" INTEGER NOT NULL,

    CONSTRAINT "NetworkHealthSnapshot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NetworkMembership" (
    "id" TEXT NOT NULL,
    "networkId" TEXT NOT NULL,
    "communityId" TEXT,
    "childNetworkId" TEXT,
    "role" "NetworkMemberRole" NOT NULL DEFAULT 'MEMBER',
    "status" "NetworkMembershipStatus" NOT NULL DEFAULT 'PENDING',
    "requestedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "NetworkMembership_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SignalProjectLink" (
    "id" TEXT NOT NULL,
    "signalId" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "linkedById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "note" TEXT,

    CONSTRAINT "SignalProjectLink_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SignalCommunityLink" (
    "id" TEXT NOT NULL,
    "signalId" TEXT NOT NULL,
    "communityId" TEXT NOT NULL,
    "linkedById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "note" TEXT,

    CONSTRAINT "SignalCommunityLink_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SystemFunction" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "labelHu" TEXT NOT NULL,

    CONSTRAINT "SystemFunction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SystemTag" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "category" "TagCategory" NOT NULL,
    "label" TEXT NOT NULL,

    CONSTRAINT "SystemTag_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SystemsCanvas" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "communityId" TEXT,
    "status" "CanvasStatus" NOT NULL DEFAULT 'ACTIVE',
    "visibility" "CanvasVisibility" NOT NULL DEFAULT 'REGISTERED',
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "diagramXml" TEXT,

    CONSTRAINT "SystemsCanvas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SystemsCanvasLink" (
    "id" TEXT NOT NULL,
    "canvasId" TEXT NOT NULL,
    "fromNodeId" TEXT NOT NULL,
    "toNodeId" TEXT NOT NULL,
    "linkType" "CanvasLinkType" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "SystemsCanvasLink_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SystemsCanvasNode" (
    "id" TEXT NOT NULL,
    "canvasId" TEXT NOT NULL,
    "type" "CanvasNodeType" NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "positionX" INTEGER NOT NULL DEFAULT 0,
    "positionY" INTEGER NOT NULL DEFAULT 0,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "SystemsCanvasNode_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TaskMetric" (
    "id" TEXT NOT NULL,
    "initiativeId" TEXT NOT NULL,
    "startedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "cycleTime" INTEGER,
    "leadTime" INTEGER,
    "waitTime" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TaskMetric_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TrainingEngagement" (
    "id" TEXT NOT NULL,
    "offerId" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "status" "TrainingEngagementStatus" NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "completedAt" TIMESTAMP(3),

    CONSTRAINT "TrainingEngagement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TrainingFeedback" (
    "id" TEXT NOT NULL,
    "engagementId" TEXT NOT NULL,
    "learnerReflection" TEXT NOT NULL,
    "trainerObservation" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TrainingFeedback_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TrainingOffer" (
    "id" TEXT NOT NULL,
    "creatorId" TEXT NOT NULL,
    "domain" TEXT NOT NULL,
    "format" "TrainingFormat" NOT NULL,
    "level" "TrainingLevel" NOT NULL,
    "deliveryMode" "DeliveryMode" NOT NULL DEFAULT 'ONLINE',
    "city" TEXT,
    "cityLat" DOUBLE PRECISION,
    "cityLng" DOUBLE PRECISION,
    "professionalUrl" TEXT,
    "isSync" BOOLEAN NOT NULL DEFAULT true,
    "isGroupFormat" BOOLEAN NOT NULL DEFAULT false,
    "timeCommitment" TEXT NOT NULL,
    "capacity" INTEGER,
    "description" TEXT NOT NULL,
    "isArchived" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TrainingOffer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TrainingRequest" (
    "id" TEXT NOT NULL,
    "requesterId" TEXT NOT NULL,
    "domain" TEXT NOT NULL,
    "skillGapDescription" TEXT NOT NULL,
    "formatPreference" "TrainingFormat",
    "levelPreference" "TrainingLevel",
    "isWithdrawn" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TrainingRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT,
    "googleId" TEXT,
    "didPublicKey" TEXT,
    "name" TEXT NOT NULL,
    "displayName" TEXT,
    "pronouns" TEXT,
    "bio" TEXT,
    "motto" TEXT,
    "website" TEXT,
    "socialLinks" JSONB,
    "federationSettings" JSONB,
    "federationConsentAt" TIMESTAMP(3),
    "primaryLanguage" TEXT,
    "spokenLanguages" TEXT[],
    "uiLanguage" TEXT DEFAULT 'en',
    "termsAcceptedAt" TIMESTAMP(3),
    "termsVersion" TEXT,
    "privacyVersion" TEXT,
    "charterAcceptedAt" TIMESTAMP(3),
    "charterVersion" TEXT,
    "confirmedAge16Plus" BOOLEAN NOT NULL DEFAULT false,
    "confirmedAge16PlusAt" TIMESTAMP(3),
    "isRegistrationPending" BOOLEAN NOT NULL DEFAULT false,
    "pendingRegistrationMode" "PendingRegistrationMode",
    "organizationName" TEXT,
    "organizationDescription" TEXT,
    "workingSectors" TEXT[],
    "country" TEXT,
    "region" TEXT,
    "city" TEXT,
    "timezone" TEXT,
    "latitude" DOUBLE PRECISION,
    "longitude" DOUBLE PRECISION,
    "locationPrecision" "LocationPrecision" NOT NULL DEFAULT 'REGION',
    "isRemoteCapable" BOOLEAN NOT NULL DEFAULT false,
    "archetypes" "Archetype"[],
    "changemakeLevel" "ChangemakerLevel" NOT NULL DEFAULT 'LEVEL_2',
    "enjoyDoing" TEXT,
    "currentIntention" TEXT,
    "collaborationPreference" TEXT[],
    "constraints" TEXT,
    "availabilityDetails" JSONB,
    "rdgAreas" TEXT[],
    "dashboardLayout" JSONB,
    "bottomBarSettings" JSONB,
    "mainCommunity" TEXT,
    "profileType" "ProfileType" NOT NULL DEFAULT 'GUEST',
    "profilePhoto" TEXT,
    "coverImage" TEXT,
    "isEmailVerified" BOOLEAN NOT NULL DEFAULT false,
    "verificationToken" TEXT,
    "verificationTokenExpiry" TIMESTAMP(3),
    "magicLinkToken" TEXT,
    "magicLinkTokenExpiry" TIMESTAMP(3),
    "resetToken" TEXT,
    "resetTokenClaimedAt" TIMESTAMP(3),
    "resetTokenExpiry" TIMESTAMP(3),
    "verificationLevel" "VerificationLevel" NOT NULL DEFAULT 'SELF_DECLARED',
    "profileCompleteness" INTEGER NOT NULL DEFAULT 0,
    "availability" "Availability" NOT NULL DEFAULT 'AVAILABLE',
    "seekingConnections" BOOLEAN NOT NULL DEFAULT true,
    "seekingRomance" BOOLEAN NOT NULL DEFAULT false,
    "seekingCoFounders" BOOLEAN NOT NULL DEFAULT false,
    "seekingSupport" BOOLEAN NOT NULL DEFAULT false,
    "seekingLocalEcoCommunity" BOOLEAN NOT NULL DEFAULT false,
    "seekingIntentionalCommunity" BOOLEAN NOT NULL DEFAULT false,
    "highStakesProjectHelp" BOOLEAN NOT NULL DEFAULT false,
    "strictNoRomance" BOOLEAN NOT NULL DEFAULT false,
    "profileVisibility" "Visibility" NOT NULL DEFAULT 'REGISTERED',
    "locationVisibility" "Visibility" NOT NULL DEFAULT 'REGISTERED',
    "showOnMap" BOOLEAN NOT NULL DEFAULT true,
    "isSuspended" BOOLEAN NOT NULL DEFAULT false,
    "processingRestricted" BOOLEAN NOT NULL DEFAULT false,
    "errorTelemetryOptOut" BOOLEAN NOT NULL DEFAULT false,
    "declineAlgorithmicMatching" BOOLEAN NOT NULL DEFAULT false,
    "reflectionReminderOptOut" BOOLEAN NOT NULL DEFAULT false,
    "lastReflectionReminderAt" TIMESTAMP(3),
    "allowSensitiveMatching" BOOLEAN NOT NULL DEFAULT false,
    "specialCategoryConsentAt" TIMESTAMP(3),
    "specialCategoryConsentVersion" TEXT,
    "specialCategoryConsentSource" TEXT,
    "specialCategoryConsentWithdrawnAt" TIMESTAMP(3),
    "scheduledDeletionAt" TIMESTAMP(3),
    "scheduledDeletionReason" "AccountDeletionReason",
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "lastActiveAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastLoginAt" TIMESTAMP(3),
    "failedLoginAttempts" INTEGER NOT NULL DEFAULT 0,
    "lockedUntil" TIMESTAMP(3),
    "isTotpEnabled" BOOLEAN NOT NULL DEFAULT false,
    "totpSecretEncrypted" TEXT,
    "totpEnrolledAt" TIMESTAMP(3),
    "totpLastUsedStep" BIGINT,
    "inactiveAt" TIMESTAMP(3),
    "inactivityWarning30SentAt" TIMESTAMP(3),
    "inactivityWarning15SentAt" TIMESTAMP(3),
    "inactivityWarning3SentAt" TIMESTAMP(3),
    "inactivityFinalNoticeSentAt" TIMESTAMP(3),
    "lastUnreadNotificationAt" TIMESTAMP(3),
    "emailNotificationsEnabled" BOOLEAN NOT NULL DEFAULT true,
    "pendingRegistrationReminderSentAt" TIMESTAMP(3),
    "deletedAt" TIMESTAMP(3),
    "invitationCode" TEXT,
    "invitedById" TEXT,
    "isAdmin" BOOLEAN NOT NULL DEFAULT false,
    "isModerator" BOOLEAN NOT NULL DEFAULT false,
    "inviteSlotsTotal" INTEGER NOT NULL DEFAULT 2,
    "lastInviteSlotGranted" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP,
    "routeOverrides" JSONB,
    "experimentalFeatureOverrides" JSONB,
    "featureVisibilityPreferences" JSONB,
    "usedInviteCode" TEXT,
    "cmapReviewMonth" INTEGER,
    "cmapManualReviewAt" TIMESTAMP(3),
    "tokenInvalidatedAt" TIMESTAMP(3),

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserFunctionalProfile" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "cmapLevel" INTEGER,
    "assessmentResponses" JSONB,
    "networkRoles" "NetworkRole"[],
    "internalExternalFocus" INTEGER,
    "secularSpiritualFocus" INTEGER,
    "decisionMaking" "DecisionMakingType",
    "resourceSharing" "ResourceSharingType",
    "comfortLevel" INTEGER,
    "socialIntimacy" "SocialIntimacyType",
    "communityPresence" "CommunityPresenceType"[],
    "communitySize" "CommunitySizeType",
    "energisingFunctions" TEXT[],
    "drainingFunctions" TEXT[],
    "sustainabilityMap" JSONB,
    "availabilityMode" "AvailabilityMode" NOT NULL DEFAULT 'DELIVERING',
    "currentOffer" TEXT,
    "contributionSeedType" TEXT,
    "contributionSeedText" VARCHAR(300),
    "contributionSeedUpdatedAt" TIMESTAMP(3),
    "focusMode" TEXT,
    "workContextLastEffort" TEXT,
    "workContextOutsideRole" TEXT,
    "workContextScale" "WorkContextScale",
    "rdgMain" TEXT[],
    "rdgInterested" TEXT[],
    "rdgProject" TEXT,
    "rdgPartnership" TEXT,
    "scenarioResponses" JSONB,
    "avoidedFunctions" TEXT[],
    "avoidedFunctionsReason" TEXT,
    "currentProjectDescription" TEXT,
    "momentNeeds" TEXT[],
    "protectionNeeds" TEXT[],
    "developmentGaps" TEXT,
    "systemicExperience" TEXT,
    "currentActivities" TEXT[],
    "desiredActivities" TEXT[],
    "systemicActivities" TEXT[],
    "existentialActivities" TEXT,
    "functionsUpdatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UserFunctionalProfile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ForwardReciprocityPrompt" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "trigger" TEXT NOT NULL,
    "triggerEntityId" TEXT NOT NULL DEFAULT '',
    "responseText" VARCHAR(500),
    "createdOfferId" TEXT,
    "skippedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ForwardReciprocityPrompt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserInterest" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "interest" TEXT NOT NULL,

    CONSTRAINT "UserInterest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserOnboardingState" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "lastStageCompleted" INTEGER NOT NULL DEFAULT 0,
    "agreementsVersion" TEXT,
    "agreementsAcceptedAt" TIMESTAMP(3),
    "charterVersion" TEXT,
    "charterAcceptedAt" TIMESTAMP(3),
    "stage1CompletedAt" TIMESTAMP(3),
    "stage2CompletedAt" TIMESTAMP(3),
    "stage2_5CompletedAt" TIMESTAMP(3),
    "stage3CompletedAt" TIMESTAMP(3),
    "stage4CompletedAt" TIMESTAMP(3),
    "stage4_5CompletedAt" TIMESTAMP(3),
    "stage5CompletedAt" TIMESTAMP(3),
    "stage5_5CompletedAt" TIMESTAMP(3),
    "stage6CompletedAt" TIMESTAMP(3),
    "stage6_5CompletedAt" TIMESTAMP(3),
    "orientationSeenAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UserOnboardingState_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserOnboardingJourneyStep" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "stepId" VARCHAR(80) NOT NULL,
    "completedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UserOnboardingJourneyStep_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserSkill" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "skill" TEXT NOT NULL,
    "skillType" "SkillType" NOT NULL DEFAULT 'OFFERED',

    CONSTRAINT "UserSkill_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserValue" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "value" TEXT NOT NULL,

    CONSTRAINT "UserValue_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VolunteerApplication" (
    "id" TEXT NOT NULL,
    "opportunityId" TEXT NOT NULL,
    "volunteerId" TEXT NOT NULL,
    "message" TEXT,
    "availabilityDetails" TEXT,
    "relevantExperience" TEXT,
    "status" "VolunteerApplicationStatus" NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "respondedAt" TIMESTAMP(3),
    "confirmedAt" TIMESTAMP(3),
    "cancelledAt" TIMESTAMP(3),
    "volunteerFeedback" TEXT,
    "requesterFeedback" TEXT,

    CONSTRAINT "VolunteerApplication_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VolunteerOpportunity" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "description" TEXT,
    "primaryRdgs" TEXT[],
    "additionalRdgs" TEXT[],
    "socialCauseTopics" TEXT[],
    "impactScale" "ImpactScale",
    "format" "VolunteerFormat" NOT NULL DEFAULT 'HYBRID',
    "location" TEXT,
    "region" TEXT,
    "latitude" DOUBLE PRECISION,
    "longitude" DOUBLE PRECISION,
    "isRemoteCapable" BOOLEAN NOT NULL DEFAULT false,
    "commitmentType" "CommitmentType" NOT NULL DEFAULT 'ONE_TIME',
    "startDate" TIMESTAMP(3),
    "endDate" TIMESTAMP(3),
    "eventDate" TIMESTAMP(3),
    "applicationDeadline" TIMESTAMP(3),
    "rollingApplications" BOOLEAN NOT NULL DEFAULT false,
    "weeklyHours" INTEGER,
    "totalHours" INTEGER,
    "shiftLength" TEXT,
    "timePreference" "TimePreference" NOT NULL DEFAULT 'FLEXIBLE',
    "requiredSkills" TEXT[],
    "niceToHaveSkills" TEXT[],
    "experienceLevel" "ExperienceLevel" NOT NULL DEFAULT 'ANY',
    "beginnerFriendly" BOOLEAN NOT NULL DEFAULT true,
    "trainingProvided" BOOLEAN NOT NULL DEFAULT false,
    "ageSuitability" TEXT,
    "languageRequirements" TEXT[],
    "volunteersNeeded" INTEGER NOT NULL DEFAULT 1,
    "teamBased" BOOLEAN NOT NULL DEFAULT false,
    "physicalEffort" "PhysicalEffortLevel" NOT NULL DEFAULT 'LIGHT',
    "physicalRequirements" TEXT[],
    "accessibilitySupported" TEXT[],
    "indoorOutdoor" "IndoorOutdoor" NOT NULL DEFAULT 'BOTH',
    "weatherExposed" BOOLEAN NOT NULL DEFAULT false,
    "travelRequired" BOOLEAN NOT NULL DEFAULT false,
    "transportProvided" BOOLEAN NOT NULL DEFAULT false,
    "equipmentNeeded" TEXT,
    "dressCode" TEXT,
    "expectedImpact" TEXT,
    "impactMeasurement" TEXT,
    "backgroundCheckRequired" BOOLEAN NOT NULL DEFAULT false,
    "referencesRequired" BOOLEAN NOT NULL DEFAULT false,
    "codeOfConduct" BOOLEAN NOT NULL DEFAULT false,
    "workingWithVulnerable" BOOLEAN NOT NULL DEFAULT false,
    "supervisionLevel" "SupervisionLevel" NOT NULL DEFAULT 'DIRECT',
    "riskLevel" "RiskLevel" NOT NULL DEFAULT 'LOW',
    "requesterId" TEXT NOT NULL,
    "requesterType" "RequesterType" NOT NULL DEFAULT 'INDIVIDUAL',
    "organizationName" TEXT,
    "moreInfoUrl" TEXT,
    "status" "VolunteerOpportunityStatus" NOT NULL DEFAULT 'DRAFT',
    "visibility" "Visibility" NOT NULL DEFAULT 'REGISTERED',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),
    "publishedAt" TIMESTAMP(3),
    "closedAt" TIMESTAMP(3),

    CONSTRAINT "VolunteerOpportunity_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PhenomenaDataset" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "publisher" TEXT NOT NULL,
    "canonicalUrl" TEXT,
    "licenseId" TEXT NOT NULL,
    "licenseUrl" TEXT,
    "attribution" TEXT,
    "classification" "PhenomenaDataClassification" NOT NULL DEFAULT 'PUBLIC_NON_PERSONAL',
    "visibility" "Visibility" NOT NULL DEFAULT 'PRIVATE',
    "stewardId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PhenomenaDataset_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PhenomenaDatasetVersion" (
    "id" TEXT NOT NULL,
    "datasetId" TEXT NOT NULL,
    "version" TEXT NOT NULL,
    "sourceVersion" TEXT,
    "contentHash" VARCHAR(128) NOT NULL,
    "schemaHash" VARCHAR(128) NOT NULL,
    "recordCount" INTEGER NOT NULL DEFAULT 0,
    "validFrom" TIMESTAMP(3),
    "validTo" TIMESTAMP(3),
    "importStatus" "PhenomenaImportStatus" NOT NULL DEFAULT 'PENDING',
    "publicationState" "PhenomenaPublicationState" NOT NULL DEFAULT 'DRAFT',
    "importedAt" TIMESTAMP(3),
    "publishedAt" TIMESTAMP(3),
    "withdrawnAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PhenomenaDatasetVersion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PhenomenaFieldDefinition" (
    "id" TEXT NOT NULL,
    "datasetVersionId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "label" TEXT,
    "logicalType" "PhenomenaLogicalType" NOT NULL,
    "unitCode" TEXT,
    "nullMeaning" TEXT,
    "vocabulary" JSONB,
    "geometryRole" "PhenomenaGeometryRole" NOT NULL DEFAULT 'NONE',
    "timeRole" "PhenomenaTimeRole" NOT NULL DEFAULT 'NONE',
    "sensitivity" "PhenomenaSensitivity" NOT NULL DEFAULT 'PUBLIC',
    "ordinal" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PhenomenaFieldDefinition_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PhenomenaImportRun" (
    "id" TEXT NOT NULL,
    "datasetVersionId" TEXT NOT NULL,
    "initiatedById" TEXT,
    "adapterKind" "PhenomenaAdapterKind" NOT NULL,
    "parserVersion" TEXT NOT NULL,
    "idempotencyKey" TEXT NOT NULL,
    "status" "PhenomenaImportStatus" NOT NULL DEFAULT 'PENDING',
    "sourceBytes" BIGINT,
    "rowsSeen" INTEGER NOT NULL DEFAULT 0,
    "rowsAccepted" INTEGER NOT NULL DEFAULT 0,
    "rowsRejected" INTEGER NOT NULL DEFAULT 0,
    "quarantineSummary" JSONB,
    "startedAt" TIMESTAMP(3),
    "finishedAt" TIMESTAMP(3),
    "failureCode" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PhenomenaImportRun_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PhenomenaSourceDefinition" (
    "id" TEXT NOT NULL,
    "datasetId" TEXT NOT NULL,
    "slug" VARCHAR(96) NOT NULL,
    "name" VARCHAR(240) NOT NULL,
    "adapterKind" "PhenomenaSourceAdapterKind" NOT NULL,
    "endpointUrl" VARCHAR(2048),
    "cadenceSeconds" INTEGER NOT NULL,
    "staleAfterSeconds" INTEGER NOT NULL,
    "maxAttempts" INTEGER NOT NULL DEFAULT 3,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "nextRunAt" TIMESTAMP(3),
    "lastAttemptAt" TIMESTAMP(3),
    "lastSuccessAt" TIMESTAMP(3),
    "lastErrorCode" VARCHAR(96),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PhenomenaSourceDefinition_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PhenomenaSourceRun" (
    "id" TEXT NOT NULL,
    "sourceDefinitionId" TEXT NOT NULL,
    "idempotencyKey" VARCHAR(192) NOT NULL,
    "trigger" "PhenomenaSourceRunTrigger" NOT NULL,
    "status" "PhenomenaSourceRunStatus" NOT NULL DEFAULT 'QUEUED',
    "attempt" INTEGER NOT NULL DEFAULT 0,
    "availableAt" TIMESTAMP(3) NOT NULL,
    "leaseToken" VARCHAR(96),
    "leaseExpiresAt" TIMESTAMP(3),
    "startedAt" TIMESTAMP(3),
    "finishedAt" TIMESTAMP(3),
    "datasetVersionId" TEXT,
    "rowsSeen" INTEGER NOT NULL DEFAULT 0,
    "rowsAccepted" INTEGER NOT NULL DEFAULT 0,
    "failureCode" VARCHAR(96),
    "summary" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PhenomenaSourceRun_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PhenomenaObservation" (
    "id" TEXT NOT NULL,
    "datasetVersionId" TEXT NOT NULL,
    "sourceRowKey" TEXT NOT NULL,
    "latitude" DOUBLE PRECISION,
    "longitude" DOUBLE PRECISION,
    "indicator" TEXT NOT NULL,
    "taxonomyCode" TEXT,
    "value" DOUBLE PRECISION,
    "valueText" TEXT,
    "unitCode" TEXT,
    "missingState" "PhenomenaMissingState" NOT NULL DEFAULT 'COMPLETE',
    "validFrom" TIMESTAMP(3),
    "validTo" TIMESTAMP(3),
    "recordedAt" TIMESTAMP(3),
    "evidenceClass" "PhenomenaEvidenceClass" NOT NULL DEFAULT 'OBSERVED',
    "sourceRowLocator" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PhenomenaObservation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PhenomenaEvidenceLocator" (
    "id" TEXT NOT NULL,
    "observationId" TEXT NOT NULL,
    "locator" TEXT NOT NULL,
    "publisher" TEXT,
    "licenseId" TEXT,
    "attribution" TEXT,
    "contentHash" VARCHAR(128),
    "accessConstraint" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PhenomenaEvidenceLocator_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PhenomenaLayerDefinition" (
    "id" TEXT NOT NULL,
    "datasetVersionId" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "renderer" "PhenomenaLayerRenderer" NOT NULL DEFAULT 'POINTS',
    "manifest" JSONB NOT NULL,
    "publicationState" "PhenomenaPublicationState" NOT NULL DEFAULT 'DRAFT',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PhenomenaLayerDefinition_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PhenomenaSavedView" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "datasetVersionId" TEXT NOT NULL,
    "layerSlug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "viewport" JSONB NOT NULL,
    "filterAst" JSONB NOT NULL,
    "style" JSONB,
    "shareRevocationVersion" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PhenomenaSavedView_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PhenomenaShareGrant" (
    "id" TEXT NOT NULL,
    "savedViewId" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "tokenDigest" VARCHAR(64) NOT NULL,
    "audience" "PhenomenaShareAudience" NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "revocationVersion" INTEGER NOT NULL,
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PhenomenaShareGrant_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PhenomenaCanvasEvidenceBinding" (
    "id" TEXT NOT NULL,
    "savedViewId" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "targetCanvas" "PhenomenaCanvasTarget" NOT NULL,
    "targetCanvasId" VARCHAR(192) NOT NULL,
    "reference" JSONB NOT NULL,
    "referenceHash" VARCHAR(64) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PhenomenaCanvasEvidenceBinding_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PhenomenaGraphNode" (
    "id" TEXT NOT NULL,
    "datasetVersionId" TEXT NOT NULL,
    "projectionSlug" VARCHAR(96) NOT NULL,
    "nodeKey" VARCHAR(192) NOT NULL,
    "label" VARCHAR(240) NOT NULL,
    "nodeType" VARCHAR(96) NOT NULL,
    "latitude" DOUBLE PRECISION,
    "longitude" DOUBLE PRECISION,
    "evidenceClass" "PhenomenaEvidenceClass" NOT NULL DEFAULT 'INFERRED',
    "provenance" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PhenomenaGraphNode_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PhenomenaGraphEdge" (
    "id" TEXT NOT NULL,
    "datasetVersionId" TEXT NOT NULL,
    "projectionSlug" VARCHAR(96) NOT NULL,
    "sourceNodeKey" VARCHAR(192) NOT NULL,
    "targetNodeKey" VARCHAR(192) NOT NULL,
    "relationType" VARCHAR(96) NOT NULL,
    "weight" DOUBLE PRECISION,
    "confidence" DOUBLE PRECISION,
    "evidenceClass" "PhenomenaEvidenceClass" NOT NULL DEFAULT 'INFERRED',
    "explanation" VARCHAR(1000),
    "provenance" JSONB NOT NULL,
    "validFrom" TIMESTAMP(3),
    "validTo" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PhenomenaGraphEdge_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "_CommunitySocialCauses" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL,

    CONSTRAINT "_CommunitySocialCauses_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateTable
CREATE TABLE "_UserInterestedCauses" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL,

    CONSTRAINT "_UserInterestedCauses_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateTable
CREATE TABLE "_UserMainCauses" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL,

    CONSTRAINT "_UserMainCauses_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateTable
CREATE TABLE "_UserManagedCauses" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL,

    CONSTRAINT "_UserManagedCauses_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateTable
CREATE TABLE "_UserBackgroundTags" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL,

    CONSTRAINT "_UserBackgroundTags_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateTable
CREATE TABLE "_UserCoalitionNeeds" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL,

    CONSTRAINT "_UserCoalitionNeeds_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateTable
CREATE TABLE "_UserDevelopedSkills" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL,

    CONSTRAINT "_UserDevelopedSkills_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateTable
CREATE TABLE "_UserExistentialRisks" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL,

    CONSTRAINT "_UserExistentialRisks_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateTable
CREATE TABLE "_UserSoughtWorkTags" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL,

    CONSTRAINT "_UserSoughtWorkTags_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateIndex
CREATE INDEX "AuditLog_action_createdAt_idx" ON "AuditLog"("action", "createdAt");

-- CreateIndex
CREATE INDEX "AuditLog_entityType_entityId_idx" ON "AuditLog"("entityType", "entityId");

-- CreateIndex
CREATE INDEX "AuditLog_userId_createdAt_idx" ON "AuditLog"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "BacklogItem_communityId_idx" ON "BacklogItem"("communityId");

-- CreateIndex
CREATE INDEX "BacklogItem_communityResonance_idx" ON "BacklogItem"("communityResonance");

-- CreateIndex
CREATE INDEX "BacklogItem_createdById_idx" ON "BacklogItem"("createdById");

-- CreateIndex
CREATE INDEX "BacklogResonance_backlogItemId_idx" ON "BacklogResonance"("backlogItemId");

-- CreateIndex
CREATE UNIQUE INDEX "BacklogResonance_backlogItemId_userId_key" ON "BacklogResonance"("backlogItemId", "userId");

-- CreateIndex
CREATE INDEX "Board_communityId_idx" ON "Board"("communityId");

-- CreateIndex
CREATE INDEX "Board_ownerId_idx" ON "Board"("ownerId");

-- CreateIndex
CREATE INDEX "Board_scope_idx" ON "Board"("scope");

-- CreateIndex
CREATE INDEX "Board_visibility_idx" ON "Board"("visibility");

-- CreateIndex
CREATE INDEX "BoardCommunityAudience_communityId_idx" ON "BoardCommunityAudience"("communityId");

-- CreateIndex
CREATE UNIQUE INDEX "BoardCommunityAudience_boardId_communityId_key" ON "BoardCommunityAudience"("boardId", "communityId");

-- CreateIndex
CREATE INDEX "CanvasNodeComment_nodeId_idx" ON "CanvasNodeComment"("nodeId");

-- CreateIndex
CREATE INDEX "CanvasNodeComment_parentId_idx" ON "CanvasNodeComment"("parentId");

-- CreateIndex
CREATE UNIQUE INDEX "CoachMeConsent_userId_key" ON "CoachMeConsent"("userId");

-- CreateIndex
CREATE INDEX "CoachMeConsent_userId_idx" ON "CoachMeConsent"("userId");

-- CreateIndex
CREATE INDEX "CoachMeSession_userId_focusTag_idx" ON "CoachMeSession"("userId", "focusTag");

-- CreateIndex
CREATE INDEX "CoachMeSession_userId_idx" ON "CoachMeSession"("userId");

-- CreateIndex
CREATE INDEX "CoachingEngagement_offerId_idx" ON "CoachingEngagement"("offerId");

-- CreateIndex
CREATE INDEX "CoachingEngagement_requestId_idx" ON "CoachingEngagement"("requestId");

-- CreateIndex
CREATE INDEX "CoachingEngagement_status_idx" ON "CoachingEngagement"("status");

-- CreateIndex
CREATE UNIQUE INDEX "CoachingFeedback_engagementId_key" ON "CoachingFeedback"("engagementId");

-- CreateIndex
CREATE INDEX "CoachingOffer_coachId_idx" ON "CoachingOffer"("coachId");

-- CreateIndex
CREATE INDEX "CoachingOffer_isArchived_idx" ON "CoachingOffer"("isArchived");

-- CreateIndex
CREATE INDEX "CoachingRequest_isWithdrawn_idx" ON "CoachingRequest"("isWithdrawn");

-- CreateIndex
CREATE INDEX "CoachingRequest_requesterId_idx" ON "CoachingRequest"("requesterId");

-- CreateIndex
CREATE INDEX "Community_acceptingMembers_idx" ON "Community"("acceptingMembers");

-- CreateIndex
CREATE INDEX "Community_claimStatus_idx" ON "Community"("claimStatus");

-- CreateIndex
CREATE INDEX "Community_deletedAt_idx" ON "Community"("deletedAt");

-- CreateIndex
CREATE INDEX "Community_latitude_longitude_idx" ON "Community"("latitude", "longitude");

-- CreateIndex
CREATE INDEX "Community_moderationStatus_idx" ON "Community"("moderationStatus");

-- CreateIndex
CREATE INDEX "Community_ownerId_idx" ON "Community"("ownerId");

-- CreateIndex
CREATE INDEX "Community_seekingVolunteers_idx" ON "Community"("seekingVolunteers");

-- CreateIndex
CREATE INDEX "Community_source_idx" ON "Community"("source");

-- CreateIndex
CREATE INDEX "Community_type_idx" ON "Community"("type");

-- CreateIndex
CREATE INDEX "Community_updatedAt_idx" ON "Community"("updatedAt");

-- CreateIndex
CREATE INDEX "Community_visibility_idx" ON "Community"("visibility");

-- CreateIndex
CREATE UNIQUE INDEX "CommunityArchetype_title_key" ON "CommunityArchetype"("title");

-- CreateIndex
CREATE UNIQUE INDEX "CommunityArchetype_slug_key" ON "CommunityArchetype"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "CommunityFacility_communityId_facility_key" ON "CommunityFacility"("communityId", "facility");

-- CreateIndex
CREATE UNIQUE INDEX "CommunityFocusArea_communityId_focusArea_key" ON "CommunityFocusArea"("communityId", "focusArea");

-- CreateIndex
CREATE INDEX "CommunityHealthSnapshot_alertTriggered_idx" ON "CommunityHealthSnapshot"("alertTriggered");

-- CreateIndex
CREATE INDEX "CommunityHealthSnapshot_communityId_idx" ON "CommunityHealthSnapshot"("communityId");

-- CreateIndex
CREATE INDEX "CommunityHealthSnapshot_snapshotAt_idx" ON "CommunityHealthSnapshot"("snapshotAt");

-- CreateIndex
CREATE UNIQUE INDEX "CommunityMember_communityId_userId_key" ON "CommunityMember"("communityId", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "CommunityValue_communityId_value_key" ON "CommunityValue"("communityId", "value");

-- CreateIndex
CREATE UNIQUE INDEX "CommunityVolunteerCapability_communityId_capability_key" ON "CommunityVolunteerCapability"("communityId", "capability");

-- CreateIndex
CREATE UNIQUE INDEX "CompassProfile_userId_key" ON "CompassProfile"("userId");

-- CreateIndex
CREATE INDEX "CompassProfile_userId_idx" ON "CompassProfile"("userId");

-- CreateIndex
CREATE INDEX "Connection_receiverId_idx" ON "Connection"("receiverId");

-- CreateIndex
CREATE INDEX "Connection_status_idx" ON "Connection"("status");

-- CreateIndex
CREATE UNIQUE INDEX "Connection_senderId_receiverId_key" ON "Connection"("senderId", "receiverId");

-- CreateIndex
CREATE INDEX "ContributionConnection_offerId_idx" ON "ContributionConnection"("offerId");

-- CreateIndex
CREATE INDEX "ContributionConnection_requestId_idx" ON "ContributionConnection"("requestId");

-- CreateIndex
CREATE INDEX "ContributionConnection_status_idx" ON "ContributionConnection"("status");

-- CreateIndex
CREATE UNIQUE INDEX "ContributionFeedback_connectionId_key" ON "ContributionFeedback"("connectionId");

-- CreateIndex
CREATE INDEX "ContributionOffer_isArchived_idx" ON "ContributionOffer"("isArchived");

-- CreateIndex
CREATE INDEX "ContributionOffer_offererId_idx" ON "ContributionOffer"("offererId");

-- CreateIndex
CREATE INDEX "ContributionOffer_type_idx" ON "ContributionOffer"("type");

-- CreateIndex
CREATE INDEX "ContributionRequest_isWithdrawn_idx" ON "ContributionRequest"("isWithdrawn");

-- CreateIndex
CREATE INDEX "ContributionRequest_requesterId_idx" ON "ContributionRequest"("requesterId");

-- CreateIndex
CREATE INDEX "ContributionRequest_type_idx" ON "ContributionRequest"("type");

-- CreateIndex
CREATE INDEX "EnergyCanvas_communityId_idx" ON "EnergyCanvas"("communityId");

-- CreateIndex
CREATE INDEX "EnergyCanvas_createdById_idx" ON "EnergyCanvas"("createdById");

-- CreateIndex
CREATE INDEX "EnergyCanvas_deletedAt_idx" ON "EnergyCanvas"("deletedAt");

-- CreateIndex
CREATE INDEX "EnergyCanvas_privacy_idx" ON "EnergyCanvas"("privacy");

-- CreateIndex
CREATE INDEX "EnergyEntity_canvasId_idx" ON "EnergyEntity"("canvasId");

-- CreateIndex
CREATE INDEX "EnergyEntity_deletedAt_idx" ON "EnergyEntity"("deletedAt");

-- CreateIndex
CREATE INDEX "EnergyEntity_entityType_idx" ON "EnergyEntity"("entityType");

-- CreateIndex
CREATE INDEX "EnergyEntity_primaryScale_idx" ON "EnergyEntity"("primaryScale");

-- CreateIndex
CREATE INDEX "EnergyPatternEntry_category_idx" ON "EnergyPatternEntry"("category");

-- CreateIndex
CREATE INDEX "EnergyPatternEntry_status_idx" ON "EnergyPatternEntry"("status");

-- CreateIndex
CREATE INDEX "EnergyPatternMatch_canvasId_idx" ON "EnergyPatternMatch"("canvasId");

-- CreateIndex
CREATE INDEX "EnergyPatternMatch_patternId_idx" ON "EnergyPatternMatch"("patternId");

-- CreateIndex
CREATE INDEX "EnergyRelation_canvasId_idx" ON "EnergyRelation"("canvasId");

-- CreateIndex
CREATE INDEX "EnergyRelation_deletedAt_idx" ON "EnergyRelation"("deletedAt");

-- CreateIndex
CREATE INDEX "EnergyRelation_fromEntityId_idx" ON "EnergyRelation"("fromEntityId");

-- CreateIndex
CREATE INDEX "EnergyRelation_toEntityId_idx" ON "EnergyRelation"("toEntityId");

-- CreateIndex
CREATE INDEX "EnergySnapshot_canvasId_idx" ON "EnergySnapshot"("canvasId");

-- CreateIndex
CREATE INDEX "EntityDataPoint_entityId_idx" ON "EntityDataPoint"("entityId");

-- CreateIndex
CREATE INDEX "Event_claimStatus_idx" ON "Event"("claimStatus");

-- CreateIndex
CREATE INDEX "Event_communityId_idx" ON "Event"("communityId");

-- CreateIndex
CREATE INDEX "Event_hostId_idx" ON "Event"("hostId");

-- CreateIndex
CREATE INDEX "Event_latitude_longitude_idx" ON "Event"("latitude", "longitude");

-- CreateIndex
CREATE INDEX "Event_moderationStatus_idx" ON "Event"("moderationStatus");

-- CreateIndex
CREATE INDEX "Event_parentEventId_idx" ON "Event"("parentEventId");

-- CreateIndex
CREATE INDEX "Event_deletedAt_type_moderationStatus_status_startDate_idx" ON "Event"("deletedAt", "type", "moderationStatus", "status", "startDate");

-- CreateIndex
CREATE INDEX "Event_source_idx" ON "Event"("source");

-- CreateIndex
CREATE INDEX "Event_startDate_idx" ON "Event"("startDate");

-- CreateIndex
CREATE INDEX "Event_status_idx" ON "Event"("status");

-- CreateIndex
CREATE INDEX "Event_type_idx" ON "Event"("type");

-- CreateIndex
CREATE INDEX "Event_updatedAt_idx" ON "Event"("updatedAt");

-- CreateIndex
CREATE INDEX "EventRsvp_userId_idx" ON "EventRsvp"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "EventRsvp_eventId_userId_key" ON "EventRsvp"("eventId", "userId");

-- CreateIndex
CREATE INDEX "EventOrganizer_userId_idx" ON "EventOrganizer"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "EventOrganizer_eventId_userId_key" ON "EventOrganizer"("eventId", "userId");

-- CreateIndex
CREATE INDEX "EventSocialCause_causeId_idx" ON "EventSocialCause"("causeId");

-- CreateIndex
CREATE UNIQUE INDEX "EventSocialCause_eventId_causeId_key" ON "EventSocialCause"("eventId", "causeId");

-- CreateIndex
CREATE INDEX "EventRdgTag_rdgId_idx" ON "EventRdgTag"("rdgId");

-- CreateIndex
CREATE UNIQUE INDEX "EventRdgTag_eventId_rdgId_key" ON "EventRdgTag"("eventId", "rdgId");

-- CreateIndex
CREATE INDEX "FeedComment_authorId_idx" ON "FeedComment"("authorId");

-- CreateIndex
CREATE INDEX "FeedComment_createdAt_idx" ON "FeedComment"("createdAt");

-- CreateIndex
CREATE INDEX "FeedComment_parentId_idx" ON "FeedComment"("parentId");

-- CreateIndex
CREATE INDEX "FeedComment_postId_idx" ON "FeedComment"("postId");

-- CreateIndex
CREATE INDEX "FeedCommentReaction_commentId_type_idx" ON "FeedCommentReaction"("commentId", "type");

-- CreateIndex
CREATE INDEX "FeedCommentReaction_userId_idx" ON "FeedCommentReaction"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "FeedCommentReaction_commentId_userId_type_key" ON "FeedCommentReaction"("commentId", "userId", "type");

-- CreateIndex
CREATE INDEX "FeedMention_mentionedUserId_idx" ON "FeedMention"("mentionedUserId");

-- CreateIndex
CREATE UNIQUE INDEX "FeedPost_slug_key" ON "FeedPost"("slug");

-- CreateIndex
CREATE INDEX "FeedPost_authorId_idx" ON "FeedPost"("authorId");

-- CreateIndex
CREATE INDEX "FeedPost_communityId_idx" ON "FeedPost"("communityId");

-- CreateIndex
CREATE INDEX "FeedPost_createdAt_idx" ON "FeedPost"("createdAt");

-- CreateIndex
CREATE INDEX "FeedPost_deletedAt_idx" ON "FeedPost"("deletedAt");

-- CreateIndex
CREATE INDEX "FeedPost_deletedAt_createdAt_idx" ON "FeedPost"("deletedAt", "createdAt");

-- CreateIndex
CREATE INDEX "FeedPost_rssSourceId_idx" ON "FeedPost"("rssSourceId");

-- CreateIndex
CREATE INDEX "FeedPost_sourceType_idx" ON "FeedPost"("sourceType");

-- CreateIndex
CREATE INDEX "FeedPost_visibility_idx" ON "FeedPost"("visibility");

-- CreateIndex
CREATE INDEX "FeedPostReaction_postId_type_idx" ON "FeedPostReaction"("postId", "type");

-- CreateIndex
CREATE INDEX "FeedPostReaction_userId_idx" ON "FeedPostReaction"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "FeedPostReaction_postId_userId_type_key" ON "FeedPostReaction"("postId", "userId", "type");

-- CreateIndex
CREATE INDEX "FeedPostRdgAnnotation_postId_source_idx" ON "FeedPostRdgAnnotation"("postId", "source");

-- CreateIndex
CREATE INDEX "FeedPostRdgAnnotation_userId_idx" ON "FeedPostRdgAnnotation"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "FeedPostRdgAnnotation_postId_userId_source_rdgSlug_key" ON "FeedPostRdgAnnotation"("postId", "userId", "source", "rdgSlug");

-- CreateIndex
CREATE INDEX "FeedPostTagAnnotation_postId_source_idx" ON "FeedPostTagAnnotation"("postId", "source");

-- CreateIndex
CREATE INDEX "FeedPostTagAnnotation_userId_idx" ON "FeedPostTagAnnotation"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "FeedPostTagAnnotation_postId_userId_source_tagKey_key" ON "FeedPostTagAnnotation"("postId", "userId", "source", "tagKey");

-- CreateIndex
CREATE INDEX "Feedback_status_idx" ON "Feedback"("status");

-- CreateIndex
CREATE INDEX "Feedback_userId_idx" ON "Feedback"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "IdeaPost_feedbackId_key" ON "IdeaPost"("feedbackId");

-- CreateIndex
CREATE INDEX "IdeaPost_status_idx" ON "IdeaPost"("status");

-- CreateIndex
CREATE INDEX "IdeaPost_type_idx" ON "IdeaPost"("type");

-- CreateIndex
CREATE INDEX "IdeaPost_voteCount_idx" ON "IdeaPost"("voteCount");

-- CreateIndex
CREATE INDEX "IdeaPost_createdById_idx" ON "IdeaPost"("createdById");

-- CreateIndex
CREATE INDEX "IdeaVote_ideaPostId_idx" ON "IdeaVote"("ideaPostId");

-- CreateIndex
CREATE INDEX "IdeaVote_userId_idx" ON "IdeaVote"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "IdeaVote_ideaPostId_userId_key" ON "IdeaVote"("ideaPostId", "userId");

-- CreateIndex
CREATE INDEX "IdeaComment_ideaPostId_idx" ON "IdeaComment"("ideaPostId");

-- CreateIndex
CREATE INDEX "IdeaComment_userId_idx" ON "IdeaComment"("userId");

-- CreateIndex
CREATE INDEX "Initiative_assigneeId_idx" ON "Initiative"("assigneeId");

-- CreateIndex
CREATE INDEX "Initiative_boardId_idx" ON "Initiative"("boardId");

-- CreateIndex
CREATE INDEX "Initiative_communityId_idx" ON "Initiative"("communityId");

-- CreateIndex
CREATE INDEX "Initiative_createdById_idx" ON "Initiative"("createdById");

-- CreateIndex
CREATE INDEX "Initiative_initiativeType_idx" ON "Initiative"("initiativeType");

-- CreateIndex
CREATE INDEX "Initiative_state_idx" ON "Initiative"("state");

-- CreateIndex
CREATE UNIQUE INDEX "ResearchMission_initiativeId_key" ON "ResearchMission"("initiativeId");

-- CreateIndex
CREATE UNIQUE INDEX "ResearchMission_publicSlug_key" ON "ResearchMission"("publicSlug");

-- CreateIndex
CREATE INDEX "ResearchMission_status_publishedAt_idx" ON "ResearchMission"("status", "publishedAt");

-- CreateIndex
CREATE INDEX "ResearchMission_createdAt_idx" ON "ResearchMission"("createdAt");

-- CreateIndex
CREATE INDEX "ResearchMembership_userId_status_idx" ON "ResearchMembership"("userId", "status");

-- CreateIndex
CREATE INDEX "ResearchMembership_invitedById_idx" ON "ResearchMembership"("invitedById");

-- CreateIndex
CREATE INDEX "ResearchMembership_expiresAt_status_idx" ON "ResearchMembership"("expiresAt", "status");

-- CreateIndex
CREATE UNIQUE INDEX "ResearchMembership_missionId_userId_key" ON "ResearchMembership"("missionId", "userId");

-- CreateIndex
CREATE INDEX "ResearchFinding_missionId_status_publishedAt_idx" ON "ResearchFinding"("missionId", "status", "publishedAt");

-- CreateIndex
CREATE INDEX "ResearchFinding_authorId_idx" ON "ResearchFinding"("authorId");

-- CreateIndex
CREATE INDEX "ResearchLink_missionId_isPublic_idx" ON "ResearchLink"("missionId", "isPublic");

-- CreateIndex
CREATE INDEX "ResearchLink_findingId_idx" ON "ResearchLink"("findingId");

-- CreateIndex
CREATE INDEX "ResearchLink_targetType_targetId_idx" ON "ResearchLink"("targetType", "targetId");

-- CreateIndex
CREATE UNIQUE INDEX "InitiativeRetrospective_initiativeId_key" ON "InitiativeRetrospective"("initiativeId");

-- CreateIndex
CREATE INDEX "InitiativeRole_initiativeId_idx" ON "InitiativeRole"("initiativeId");

-- CreateIndex
CREATE INDEX "InitiativeRole_userId_idx" ON "InitiativeRole"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "InitiativeRole_initiativeId_userId_roleType_key" ON "InitiativeRole"("initiativeId", "userId", "roleType");

-- CreateIndex
CREATE INDEX "InitiativeUpdate_createdAt_idx" ON "InitiativeUpdate"("createdAt");

-- CreateIndex
CREATE INDEX "InitiativeUpdate_initiativeId_idx" ON "InitiativeUpdate"("initiativeId");

-- CreateIndex
CREATE INDEX "InterventionRecord_authorId_idx" ON "InterventionRecord"("authorId");

-- CreateIndex
CREATE INDEX "InterventionRecord_nodeId_idx" ON "InterventionRecord"("nodeId");

-- CreateIndex
CREATE UNIQUE INDEX "Invite_code_key" ON "Invite"("code");

-- CreateIndex
CREATE INDEX "Invite_createdAt_idx" ON "Invite"("createdAt");

-- CreateIndex
CREATE INDEX "Invite_createdById_idx" ON "Invite"("createdById");

-- CreateIndex
CREATE INDEX "Invite_expiresAt_idx" ON "Invite"("expiresAt");

-- CreateIndex
CREATE INDEX "Invite_isDirect_idx" ON "Invite"("isDirect");

-- CreateIndex
CREATE INDEX "Invite_recipientEmail_idx" ON "Invite"("recipientEmail");

-- CreateIndex
CREATE INDEX "Invite_status_idx" ON "Invite"("status");

-- CreateIndex
CREATE INDEX "Invite_campaignId_idx" ON "Invite"("campaignId");

-- CreateIndex
CREATE INDEX "Campaign_status_idx" ON "Campaign"("status");

-- CreateIndex
CREATE INDEX "Campaign_createdById_idx" ON "Campaign"("createdById");

-- CreateIndex
CREATE INDEX "Campaign_createdAt_idx" ON "Campaign"("createdAt");

-- CreateIndex
CREATE INDEX "IssueDispute_issueId_idx" ON "IssueDispute"("issueId");

-- CreateIndex
CREATE INDEX "IssueDispute_userId_idx" ON "IssueDispute"("userId");

-- CreateIndex
CREATE INDEX "IssueVouch_issueId_idx" ON "IssueVouch"("issueId");

-- CreateIndex
CREATE INDEX "IssueVouch_userId_idx" ON "IssueVouch"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "IssueVouch_issueId_userId_key" ON "IssueVouch"("issueId", "userId");

-- CreateIndex
CREATE INDEX "Appreciate_targetCommunityId_idx" ON "Appreciate"("targetCommunityId");

-- CreateIndex
CREATE INDEX "Appreciate_targetEventId_idx" ON "Appreciate"("targetEventId");

-- CreateIndex
CREATE INDEX "Appreciate_targetUserId_idx" ON "Appreciate"("targetUserId");

-- CreateIndex
CREATE UNIQUE INDEX "Appreciate_giverId_targetCommunityId_key" ON "Appreciate"("giverId", "targetCommunityId");

-- CreateIndex
CREATE UNIQUE INDEX "Appreciate_giverId_targetEventId_key" ON "Appreciate"("giverId", "targetEventId");

-- CreateIndex
CREATE UNIQUE INDEX "Appreciate_giverId_targetUserId_key" ON "Appreciate"("giverId", "targetUserId");

-- CreateIndex
CREATE INDEX "MatchRejectionLog_createdAt_idx" ON "MatchRejectionLog"("createdAt");

-- CreateIndex
CREATE INDEX "MatchRejectionLog_targetUserArchetype_candidateArchetype_idx" ON "MatchRejectionLog"("targetUserArchetype", "candidateArchetype");

-- CreateIndex
CREATE INDEX "MatchRejectionLog_targetUserId_createdAt_idx" ON "MatchRejectionLog"("targetUserId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "MentorProfile_userId_key" ON "MentorProfile"("userId");

-- CreateIndex
CREATE INDEX "MentorProfile_domain_idx" ON "MentorProfile"("domain");

-- CreateIndex
CREATE INDEX "MentorProfile_isArchived_idx" ON "MentorProfile"("isArchived");

-- CreateIndex
CREATE INDEX "MentoringFeedback_relationshipId_idx" ON "MentoringFeedback"("relationshipId");

-- CreateIndex
CREATE INDEX "MentoringRelationship_mentorId_idx" ON "MentoringRelationship"("mentorId");

-- CreateIndex
CREATE INDEX "MentoringRelationship_requestId_idx" ON "MentoringRelationship"("requestId");

-- CreateIndex
CREATE INDEX "MentoringRelationship_status_idx" ON "MentoringRelationship"("status");

-- CreateIndex
CREATE INDEX "MentoringRequest_isWithdrawn_idx" ON "MentoringRequest"("isWithdrawn");

-- CreateIndex
CREATE INDEX "MentoringRequest_requesterId_idx" ON "MentoringRequest"("requesterId");

-- CreateIndex
CREATE INDEX "Message_createdAt_idx" ON "Message"("createdAt");

-- CreateIndex
CREATE INDEX "Message_senderId_receiverId_idx" ON "Message"("senderId", "receiverId");

-- CreateIndex
CREATE INDEX "Message_receiverId_isRead_idx" ON "Message"("receiverId", "isRead");

-- CreateIndex
CREATE UNIQUE INDEX "RefreshTokenSession_tokenHash_key" ON "RefreshTokenSession"("tokenHash");

-- CreateIndex
CREATE INDEX "RefreshTokenSession_familyId_idx" ON "RefreshTokenSession"("familyId");

-- CreateIndex
CREATE INDEX "RefreshTokenSession_userId_idx" ON "RefreshTokenSession"("userId");

-- CreateIndex
CREATE INDEX "RefreshTokenSession_expiresAt_idx" ON "RefreshTokenSession"("expiresAt");

-- CreateIndex
CREATE INDEX "RefreshTokenSession_consumedAt_idx" ON "RefreshTokenSession"("consumedAt");

-- CreateIndex
CREATE INDEX "RefreshTokenSession_revokedAt_idx" ON "RefreshTokenSession"("revokedAt");

-- CreateIndex
CREATE INDEX "TwoFactorBackupCode_userId_usedAt_idx" ON "TwoFactorBackupCode"("userId", "usedAt");

-- CreateIndex
CREATE UNIQUE INDEX "TwoFactorBackupCode_userId_codeHash_key" ON "TwoFactorBackupCode"("userId", "codeHash");

-- CreateIndex
CREATE INDEX "Notification_isRead_idx" ON "Notification"("isRead");

-- CreateIndex
CREATE INDEX "Notification_userId_idx" ON "Notification"("userId");

-- CreateIndex
CREATE INDEX "Notification_userId_isRead_createdAt_idx" ON "Notification"("userId", "isRead", "createdAt");

-- CreateIndex
CREATE INDEX "PageVisitDaily_date_idx" ON "PageVisitDaily"("date");

-- CreateIndex
CREATE INDEX "PageVisitDaily_module_idx" ON "PageVisitDaily"("module");

-- CreateIndex
CREATE UNIQUE INDEX "PageVisitDaily_date_module_key" ON "PageVisitDaily"("date", "module");

-- CreateIndex
CREATE INDEX "PageVisitLog_createdAt_idx" ON "PageVisitLog"("createdAt");

-- CreateIndex
CREATE INDEX "PageVisitLog_module_idx" ON "PageVisitLog"("module");

-- CreateIndex
CREATE INDEX "PageVisitLog_userId_idx" ON "PageVisitLog"("userId");

-- CreateIndex
CREATE INDEX "PageVisitMonthly_module_idx" ON "PageVisitMonthly"("module");

-- CreateIndex
CREATE INDEX "PageVisitMonthly_monthStart_idx" ON "PageVisitMonthly"("monthStart");

-- CreateIndex
CREATE UNIQUE INDEX "PageVisitMonthly_monthStart_module_key" ON "PageVisitMonthly"("monthStart", "module");

-- CreateIndex
CREATE INDEX "PageVisitWeekly_module_idx" ON "PageVisitWeekly"("module");

-- CreateIndex
CREATE INDEX "PageVisitWeekly_weekStart_idx" ON "PageVisitWeekly"("weekStart");

-- CreateIndex
CREATE UNIQUE INDEX "PageVisitWeekly_weekStart_module_key" ON "PageVisitWeekly"("weekStart", "module");

-- CreateIndex
CREATE INDEX "PatternLibraryEntry_category_idx" ON "PatternLibraryEntry"("category");

-- CreateIndex
CREATE INDEX "PatternLibraryEntry_status_idx" ON "PatternLibraryEntry"("status");

-- CreateIndex
CREATE INDEX "PeerSupportConnection_offerId_idx" ON "PeerSupportConnection"("offerId");

-- CreateIndex
CREATE INDEX "PeerSupportConnection_requestId_idx" ON "PeerSupportConnection"("requestId");

-- CreateIndex
CREATE INDEX "PeerSupportConnection_status_idx" ON "PeerSupportConnection"("status");

-- CreateIndex
CREATE INDEX "PeerSupportFeedback_connectionId_idx" ON "PeerSupportFeedback"("connectionId");

-- CreateIndex
CREATE INDEX "PeerSupportOffer_isArchived_idx" ON "PeerSupportOffer"("isArchived");

-- CreateIndex
CREATE INDEX "PeerSupportOffer_isPaused_idx" ON "PeerSupportOffer"("isPaused");

-- CreateIndex
CREATE INDEX "PeerSupportOffer_offererId_idx" ON "PeerSupportOffer"("offererId");

-- CreateIndex
CREATE INDEX "PeerSupportRequest_isWithdrawn_idx" ON "PeerSupportRequest"("isWithdrawn");

-- CreateIndex
CREATE INDEX "PeerSupportRequest_requesterId_idx" ON "PeerSupportRequest"("requesterId");

-- CreateIndex
CREATE UNIQUE INDEX "Pitch_initiativeId_key" ON "Pitch"("initiativeId");

-- CreateIndex
CREATE INDEX "Pitch_authorId_idx" ON "Pitch"("authorId");

-- CreateIndex
CREATE INDEX "Pitch_communityId_idx" ON "Pitch"("communityId");

-- CreateIndex
CREATE INDEX "Pitch_initiativeId_idx" ON "Pitch"("initiativeId");

-- CreateIndex
CREATE INDEX "Pitch_language_idx" ON "Pitch"("language");

-- CreateIndex
CREATE INDEX "Pitch_publishedAt_idx" ON "Pitch"("publishedAt");

-- CreateIndex
CREATE INDEX "Pitch_stage_idx" ON "Pitch"("stage");

-- CreateIndex
CREATE INDEX "Pitch_status_idx" ON "Pitch"("status");

-- CreateIndex
CREATE UNIQUE INDEX "CaseWithProvenance_slug_key" ON "CaseWithProvenance"("slug");

-- CreateIndex
CREATE INDEX "CaseWithProvenance_authorId_idx" ON "CaseWithProvenance"("authorId");

-- CreateIndex
CREATE INDEX "CaseWithProvenance_pitchId_idx" ON "CaseWithProvenance"("pitchId");

-- CreateIndex
CREATE INDEX "CaseWithProvenance_temporalClass_idx" ON "CaseWithProvenance"("temporalClass");

-- CreateIndex
CREATE INDEX "CaseWithProvenance_createdAt_idx" ON "CaseWithProvenance"("createdAt");

-- CreateIndex
CREATE INDEX "PitchEndorsement_pitchId_idx" ON "PitchEndorsement"("pitchId");

-- CreateIndex
CREATE UNIQUE INDEX "PitchEndorsement_pitchId_endorserId_key" ON "PitchEndorsement"("pitchId", "endorserId");

-- CreateIndex
CREATE INDEX "PitchRDGTag_pitchId_idx" ON "PitchRDGTag"("pitchId");

-- CreateIndex
CREATE INDEX "PitchRDGTag_rdgId_idx" ON "PitchRDGTag"("rdgId");

-- CreateIndex
CREATE UNIQUE INDEX "PitchRDGTag_pitchId_rdgId_key" ON "PitchRDGTag"("pitchId", "rdgId");

-- CreateIndex
CREATE INDEX "ProjectReflection_phase_idx" ON "ProjectReflection"("phase");

-- CreateIndex
CREATE INDEX "ProjectReflection_userId_idx" ON "ProjectReflection"("userId");

-- CreateIndex
CREATE INDEX "ReflectionRecord_userId_createdAt_idx" ON "ReflectionRecord"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "ReflectionRecord_userId_level_idx" ON "ReflectionRecord"("userId", "level");

-- CreateIndex
CREATE UNIQUE INDEX "RegenerativeGoal_key_key" ON "RegenerativeGoal"("key");

-- CreateIndex
CREATE INDEX "RegenerativeGoal_category_idx" ON "RegenerativeGoal"("category");

-- CreateIndex
CREATE INDEX "RegenerativeGoal_key_idx" ON "RegenerativeGoal"("key");

-- CreateIndex
CREATE INDEX "Report_filerId_idx" ON "Report"("filerId");

-- CreateIndex
CREATE INDEX "Report_status_idx" ON "Report"("status");

-- CreateIndex
CREATE INDEX "Report_targetId_idx" ON "Report"("targetId");

-- CreateIndex
CREATE INDEX "RootCauseDiagnostic_authorId_idx" ON "RootCauseDiagnostic"("authorId");

-- CreateIndex
CREATE INDEX "RootCauseDiagnostic_canvasId_idx" ON "RootCauseDiagnostic"("canvasId");

-- CreateIndex
CREATE UNIQUE INDEX "RouteConfig_routeId_key" ON "RouteConfig"("routeId");

-- CreateIndex
CREATE INDEX "RouteConfig_hardDisabled_idx" ON "RouteConfig"("hardDisabled");

-- CreateIndex
CREATE INDEX "RouteConfig_softDisabled_idx" ON "RouteConfig"("softDisabled");

-- CreateIndex
CREATE UNIQUE INDEX "ExperimentalFeature_slug_key" ON "ExperimentalFeature"("slug");

-- CreateIndex
CREATE INDEX "RadioStation_isActive_isDefault_idx" ON "RadioStation"("isActive", "isDefault");

-- CreateIndex
CREATE INDEX "Quote_isActive_idx" ON "Quote"("isActive");

-- CreateIndex
CREATE UNIQUE INDEX "RssSource_url_key" ON "RssSource"("url");

-- CreateIndex
CREATE INDEX "RssSource_isActive_idx" ON "RssSource"("isActive");

-- CreateIndex
CREATE INDEX "SavedVolunteerOpportunity_opportunityId_idx" ON "SavedVolunteerOpportunity"("opportunityId");

-- CreateIndex
CREATE INDEX "SavedVolunteerOpportunity_userId_idx" ON "SavedVolunteerOpportunity"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "SavedVolunteerOpportunity_userId_opportunityId_key" ON "SavedVolunteerOpportunity"("userId", "opportunityId");

-- CreateIndex
CREATE UNIQUE INDEX "SchedulingPoll_participantToken_key" ON "SchedulingPoll"("participantToken");

-- CreateIndex
CREATE UNIQUE INDEX "SchedulingPoll_organizerToken_key" ON "SchedulingPoll"("organizerToken");

-- CreateIndex
CREATE UNIQUE INDEX "SchedulingPoll_confirmedTimeOptionId_key" ON "SchedulingPoll"("confirmedTimeOptionId");

-- CreateIndex
CREATE INDEX "SchedulingPoll_createdAt_idx" ON "SchedulingPoll"("createdAt");

-- CreateIndex
CREATE INDEX "SchedulingPoll_creatorId_idx" ON "SchedulingPoll"("creatorId");

-- CreateIndex
CREATE INDEX "SchedulingPoll_organizerToken_idx" ON "SchedulingPoll"("organizerToken");

-- CreateIndex
CREATE INDEX "SchedulingPoll_participantToken_idx" ON "SchedulingPoll"("participantToken");

-- CreateIndex
CREATE UNIQUE INDEX "SchedulingResponse_participantToken_key" ON "SchedulingResponse"("participantToken");

-- CreateIndex
CREATE INDEX "SchedulingResponse_participantToken_idx" ON "SchedulingResponse"("participantToken");

-- CreateIndex
CREATE INDEX "SchedulingResponse_pollId_idx" ON "SchedulingResponse"("pollId");

-- CreateIndex
CREATE INDEX "SchedulingResponse_userId_idx" ON "SchedulingResponse"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "SchedulingResponse_pollId_participantToken_key" ON "SchedulingResponse"("pollId", "participantToken");

-- CreateIndex
CREATE INDEX "SchedulingTimeOption_pollId_idx" ON "SchedulingTimeOption"("pollId");

-- CreateIndex
CREATE INDEX "SchedulingTimeOption_startTime_idx" ON "SchedulingTimeOption"("startTime");

-- CreateIndex
CREATE INDEX "SchedulingVote_responseId_idx" ON "SchedulingVote"("responseId");

-- CreateIndex
CREATE INDEX "SchedulingVote_timeOptionId_idx" ON "SchedulingVote"("timeOptionId");

-- CreateIndex
CREATE UNIQUE INDEX "SchedulingVote_responseId_timeOptionId_key" ON "SchedulingVote"("responseId", "timeOptionId");

-- CreateIndex
CREATE INDEX "AnnouncementAck_userId_idx" ON "AnnouncementAck"("userId");

-- CreateIndex
CREATE INDEX "AnnouncementAck_announcementId_idx" ON "AnnouncementAck"("announcementId");

-- CreateIndex
CREATE UNIQUE INDEX "AnnouncementAck_announcementId_userId_key" ON "AnnouncementAck"("announcementId", "userId");

-- CreateIndex
CREATE INDEX "Story_authorId_publishedAt_idx" ON "Story"("authorId", "publishedAt");

-- CreateIndex
CREATE INDEX "Story_publishedAt_idx" ON "Story"("publishedAt");

-- CreateIndex
CREATE INDEX "Story_storyType_publishedAt_idx" ON "Story"("storyType", "publishedAt");

-- CreateIndex
CREATE INDEX "StoryComment_authorId_createdAt_idx" ON "StoryComment"("authorId", "createdAt");

-- CreateIndex
CREATE INDEX "StoryComment_storyId_createdAt_idx" ON "StoryComment"("storyId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "SocialCause_title_key" ON "SocialCause"("title");

-- CreateIndex
CREATE UNIQUE INDEX "SocialCause_slug_key" ON "SocialCause"("slug");

-- CreateIndex
CREATE INDEX "SocialCause_slug_idx" ON "SocialCause"("slug");

-- CreateIndex
CREATE INDEX "SocialIssue_category_idx" ON "SocialIssue"("category");

-- CreateIndex
CREATE INDEX "SocialIssue_communityId_idx" ON "SocialIssue"("communityId");

-- CreateIndex
CREATE INDEX "SocialIssue_createdById_idx" ON "SocialIssue"("createdById");

-- CreateIndex
CREATE INDEX "SocialIssue_isLocalizable_idx" ON "SocialIssue"("isLocalizable");

-- CreateIndex
CREATE INDEX "SocialIssue_latitude_longitude_idx" ON "SocialIssue"("latitude", "longitude");

-- CreateIndex
CREATE INDEX "SocialIssue_status_idx" ON "SocialIssue"("status");

-- CreateIndex
CREATE INDEX "SocialIssue_verificationLevel_idx" ON "SocialIssue"("verificationLevel");

-- CreateIndex
CREATE INDEX "WeakSignal_domain_idx" ON "WeakSignal"("domain");

-- CreateIndex
CREATE INDEX "WeakSignal_scale_idx" ON "WeakSignal"("scale");

-- CreateIndex
CREATE INDEX "WeakSignal_confidence_idx" ON "WeakSignal"("confidence");

-- CreateIndex
CREATE INDEX "WeakSignal_novelty_idx" ON "WeakSignal"("novelty");

-- CreateIndex
CREATE INDEX "WeakSignal_status_idx" ON "WeakSignal"("status");

-- CreateIndex
CREATE INDEX "WeakSignal_verificationLevel_idx" ON "WeakSignal"("verificationLevel");

-- CreateIndex
CREATE INDEX "WeakSignal_createdById_idx" ON "WeakSignal"("createdById");

-- CreateIndex
CREATE INDEX "WeakSignal_communityId_idx" ON "WeakSignal"("communityId");

-- CreateIndex
CREATE INDEX "WeakSignal_patternId_idx" ON "WeakSignal"("patternId");

-- CreateIndex
CREATE INDEX "WeakSignal_isLocalizable_idx" ON "WeakSignal"("isLocalizable");

-- CreateIndex
CREATE INDEX "WeakSignal_latitude_longitude_idx" ON "WeakSignal"("latitude", "longitude");

-- CreateIndex
CREATE INDEX "WeakSignal_createdAt_idx" ON "WeakSignal"("createdAt");

-- CreateIndex
CREATE INDEX "SignalResonanceVote_signalId_idx" ON "SignalResonanceVote"("signalId");

-- CreateIndex
CREATE INDEX "SignalResonanceVote_userId_idx" ON "SignalResonanceVote"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "SignalResonanceVote_signalId_userId_key" ON "SignalResonanceVote"("signalId", "userId");

-- CreateIndex
CREATE INDEX "WeakSignalPattern_trajectory_idx" ON "WeakSignalPattern"("trajectory");

-- CreateIndex
CREATE INDEX "WeakSignalPattern_status_idx" ON "WeakSignalPattern"("status");

-- CreateIndex
CREATE INDEX "WeakSignalPattern_proposedById_idx" ON "WeakSignalPattern"("proposedById");

-- CreateIndex
CREATE INDEX "SignalCorroboration_signalId_idx" ON "SignalCorroboration"("signalId");

-- CreateIndex
CREATE UNIQUE INDEX "SignalCorroboration_signalId_userId_key" ON "SignalCorroboration"("signalId", "userId");

-- CreateIndex
CREATE INDEX "SignalCollection_isFeatured_idx" ON "SignalCollection"("isFeatured");

-- CreateIndex
CREATE INDEX "SignalCollection_createdById_idx" ON "SignalCollection"("createdById");

-- CreateIndex
CREATE INDEX "SignalCollectionItem_collectionId_idx" ON "SignalCollectionItem"("collectionId");

-- CreateIndex
CREATE UNIQUE INDEX "SignalCollectionItem_collectionId_signalId_key" ON "SignalCollectionItem"("collectionId", "signalId");

-- CreateIndex
CREATE INDEX "Network_deletedAt_idx" ON "Network"("deletedAt");

-- CreateIndex
CREATE INDEX "Network_moderationStatus_idx" ON "Network"("moderationStatus");

-- CreateIndex
CREATE INDEX "Network_ownerId_idx" ON "Network"("ownerId");

-- CreateIndex
CREATE INDEX "Network_type_idx" ON "Network"("type");

-- CreateIndex
CREATE INDEX "Network_updatedAt_idx" ON "Network"("updatedAt");

-- CreateIndex
CREATE INDEX "Network_visibility_idx" ON "Network"("visibility");

-- CreateIndex
CREATE INDEX "NetworkRetrospective_networkId_idx" ON "NetworkRetrospective"("networkId");

-- CreateIndex
CREATE INDEX "NetworkRetrospective_authorId_idx" ON "NetworkRetrospective"("authorId");

-- CreateIndex
CREATE INDEX "NetworkRetrospective_createdAt_idx" ON "NetworkRetrospective"("createdAt");

-- CreateIndex
CREATE INDEX "NetworkHealthSnapshot_networkId_idx" ON "NetworkHealthSnapshot"("networkId");

-- CreateIndex
CREATE INDEX "NetworkHealthSnapshot_capturedAt_idx" ON "NetworkHealthSnapshot"("capturedAt");

-- CreateIndex
CREATE INDEX "NetworkMembership_networkId_idx" ON "NetworkMembership"("networkId");

-- CreateIndex
CREATE INDEX "NetworkMembership_communityId_idx" ON "NetworkMembership"("communityId");

-- CreateIndex
CREATE INDEX "NetworkMembership_childNetworkId_idx" ON "NetworkMembership"("childNetworkId");

-- CreateIndex
CREATE INDEX "NetworkMembership_status_idx" ON "NetworkMembership"("status");

-- CreateIndex
CREATE UNIQUE INDEX "NetworkMembership_networkId_communityId_key" ON "NetworkMembership"("networkId", "communityId");

-- CreateIndex
CREATE UNIQUE INDEX "NetworkMembership_networkId_childNetworkId_key" ON "NetworkMembership"("networkId", "childNetworkId");

-- CreateIndex
CREATE INDEX "SignalProjectLink_signalId_idx" ON "SignalProjectLink"("signalId");

-- CreateIndex
CREATE UNIQUE INDEX "SignalProjectLink_signalId_projectId_key" ON "SignalProjectLink"("signalId", "projectId");

-- CreateIndex
CREATE INDEX "SignalCommunityLink_signalId_idx" ON "SignalCommunityLink"("signalId");

-- CreateIndex
CREATE UNIQUE INDEX "SignalCommunityLink_signalId_communityId_key" ON "SignalCommunityLink"("signalId", "communityId");

-- CreateIndex
CREATE UNIQUE INDEX "SystemFunction_key_key" ON "SystemFunction"("key");

-- CreateIndex
CREATE UNIQUE INDEX "SystemTag_key_key" ON "SystemTag"("key");

-- CreateIndex
CREATE INDEX "SystemsCanvas_communityId_idx" ON "SystemsCanvas"("communityId");

-- CreateIndex
CREATE INDEX "SystemsCanvas_createdById_idx" ON "SystemsCanvas"("createdById");

-- CreateIndex
CREATE INDEX "SystemsCanvas_status_idx" ON "SystemsCanvas"("status");

-- CreateIndex
CREATE INDEX "SystemsCanvas_visibility_idx" ON "SystemsCanvas"("visibility");

-- CreateIndex
CREATE INDEX "SystemsCanvasLink_canvasId_idx" ON "SystemsCanvasLink"("canvasId");

-- CreateIndex
CREATE INDEX "SystemsCanvasLink_deletedAt_idx" ON "SystemsCanvasLink"("deletedAt");

-- CreateIndex
CREATE INDEX "SystemsCanvasLink_fromNodeId_idx" ON "SystemsCanvasLink"("fromNodeId");

-- CreateIndex
CREATE INDEX "SystemsCanvasLink_toNodeId_idx" ON "SystemsCanvasLink"("toNodeId");

-- CreateIndex
CREATE INDEX "SystemsCanvasNode_canvasId_idx" ON "SystemsCanvasNode"("canvasId");

-- CreateIndex
CREATE INDEX "SystemsCanvasNode_deletedAt_idx" ON "SystemsCanvasNode"("deletedAt");

-- CreateIndex
CREATE INDEX "SystemsCanvasNode_type_idx" ON "SystemsCanvasNode"("type");

-- CreateIndex
CREATE UNIQUE INDEX "TaskMetric_initiativeId_key" ON "TaskMetric"("initiativeId");

-- CreateIndex
CREATE INDEX "TaskMetric_completedAt_idx" ON "TaskMetric"("completedAt");

-- CreateIndex
CREATE INDEX "TaskMetric_startedAt_idx" ON "TaskMetric"("startedAt");

-- CreateIndex
CREATE INDEX "TrainingEngagement_offerId_idx" ON "TrainingEngagement"("offerId");

-- CreateIndex
CREATE INDEX "TrainingEngagement_requestId_idx" ON "TrainingEngagement"("requestId");

-- CreateIndex
CREATE INDEX "TrainingEngagement_status_idx" ON "TrainingEngagement"("status");

-- CreateIndex
CREATE UNIQUE INDEX "TrainingFeedback_engagementId_key" ON "TrainingFeedback"("engagementId");

-- CreateIndex
CREATE INDEX "TrainingOffer_creatorId_idx" ON "TrainingOffer"("creatorId");

-- CreateIndex
CREATE INDEX "TrainingOffer_domain_idx" ON "TrainingOffer"("domain");

-- CreateIndex
CREATE INDEX "TrainingOffer_isArchived_idx" ON "TrainingOffer"("isArchived");

-- CreateIndex
CREATE INDEX "TrainingRequest_isWithdrawn_idx" ON "TrainingRequest"("isWithdrawn");

-- CreateIndex
CREATE INDEX "TrainingRequest_requesterId_idx" ON "TrainingRequest"("requesterId");

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE UNIQUE INDEX "User_googleId_key" ON "User"("googleId");

-- CreateIndex
CREATE UNIQUE INDEX "User_didPublicKey_key" ON "User"("didPublicKey");

-- CreateIndex
CREATE UNIQUE INDEX "User_verificationToken_key" ON "User"("verificationToken");

-- CreateIndex
CREATE UNIQUE INDEX "User_magicLinkToken_key" ON "User"("magicLinkToken");

-- CreateIndex
CREATE UNIQUE INDEX "User_resetToken_key" ON "User"("resetToken");

-- CreateIndex
CREATE UNIQUE INDEX "User_invitationCode_key" ON "User"("invitationCode");

-- CreateIndex
CREATE INDEX "User_lastActiveAt_idx" ON "User"("lastActiveAt");

-- CreateIndex
CREATE INDEX "User_inactiveAt_idx" ON "User"("inactiveAt");

-- CreateIndex
CREATE INDEX "User_scheduledDeletionAt_idx" ON "User"("scheduledDeletionAt");

-- CreateIndex
CREATE INDEX "User_deletedAt_idx" ON "User"("deletedAt");

-- CreateIndex
CREATE INDEX "User_email_idx" ON "User"("email");

-- CreateIndex
CREATE INDEX "User_invitedById_idx" ON "User"("invitedById");

-- CreateIndex
CREATE INDEX "User_latitude_longitude_idx" ON "User"("latitude", "longitude");

-- CreateIndex
CREATE INDEX "User_profileType_idx" ON "User"("profileType");

-- CreateIndex
CREATE INDEX "User_profileVisibility_idx" ON "User"("profileVisibility");

-- CreateIndex
CREATE INDEX "User_isRegistrationPending_idx" ON "User"("isRegistrationPending");

-- CreateIndex
CREATE INDEX "User_pendingRegistrationMode_idx" ON "User"("pendingRegistrationMode");

-- CreateIndex
CREATE INDEX "User_name_passwordHash_createdAt_idx" ON "User"("name", "passwordHash", "createdAt");

-- CreateIndex
CREATE INDEX "User_pendingRegistrationReminderSentAt_idx" ON "User"("pendingRegistrationReminderSentAt");

-- CreateIndex
CREATE INDEX "User_updatedAt_idx" ON "User"("updatedAt");

-- CreateIndex
CREATE UNIQUE INDEX "UserFunctionalProfile_userId_key" ON "UserFunctionalProfile"("userId");

-- CreateIndex
CREATE INDEX "UserFunctionalProfile_availabilityMode_idx" ON "UserFunctionalProfile"("availabilityMode");

-- CreateIndex
CREATE INDEX "UserFunctionalProfile_userId_idx" ON "UserFunctionalProfile"("userId");

-- CreateIndex
CREATE INDEX "ForwardReciprocityPrompt_userId_idx" ON "ForwardReciprocityPrompt"("userId");

-- CreateIndex
CREATE INDEX "ForwardReciprocityPrompt_trigger_idx" ON "ForwardReciprocityPrompt"("trigger");

-- CreateIndex
CREATE UNIQUE INDEX "ForwardReciprocityPrompt_userId_trigger_triggerEntityId_key" ON "ForwardReciprocityPrompt"("userId", "trigger", "triggerEntityId");

-- CreateIndex
CREATE UNIQUE INDEX "UserInterest_userId_interest_key" ON "UserInterest"("userId", "interest");

-- CreateIndex
CREATE UNIQUE INDEX "UserOnboardingState_userId_key" ON "UserOnboardingState"("userId");

-- CreateIndex
CREATE INDEX "UserOnboardingState_lastStageCompleted_idx" ON "UserOnboardingState"("lastStageCompleted");

-- CreateIndex
CREATE INDEX "UserOnboardingState_userId_idx" ON "UserOnboardingState"("userId");

-- CreateIndex
CREATE INDEX "UserOnboardingJourneyStep_userId_idx" ON "UserOnboardingJourneyStep"("userId");

-- CreateIndex
CREATE INDEX "UserOnboardingJourneyStep_stepId_idx" ON "UserOnboardingJourneyStep"("stepId");

-- CreateIndex
CREATE UNIQUE INDEX "UserOnboardingJourneyStep_userId_stepId_key" ON "UserOnboardingJourneyStep"("userId", "stepId");

-- CreateIndex
CREATE UNIQUE INDEX "UserSkill_userId_skill_skillType_key" ON "UserSkill"("userId", "skill", "skillType");

-- CreateIndex
CREATE UNIQUE INDEX "UserValue_userId_value_key" ON "UserValue"("userId", "value");

-- CreateIndex
CREATE INDEX "VolunteerApplication_opportunityId_idx" ON "VolunteerApplication"("opportunityId");

-- CreateIndex
CREATE INDEX "VolunteerApplication_status_idx" ON "VolunteerApplication"("status");

-- CreateIndex
CREATE INDEX "VolunteerApplication_volunteerId_idx" ON "VolunteerApplication"("volunteerId");

-- CreateIndex
CREATE UNIQUE INDEX "VolunteerApplication_opportunityId_volunteerId_key" ON "VolunteerApplication"("opportunityId", "volunteerId");

-- CreateIndex
CREATE INDEX "VolunteerOpportunity_commitmentType_idx" ON "VolunteerOpportunity"("commitmentType");

-- CreateIndex
CREATE INDEX "VolunteerOpportunity_createdAt_idx" ON "VolunteerOpportunity"("createdAt");

-- CreateIndex
CREATE INDEX "VolunteerOpportunity_deletedAt_idx" ON "VolunteerOpportunity"("deletedAt");

-- CreateIndex
CREATE INDEX "VolunteerOpportunity_format_idx" ON "VolunteerOpportunity"("format");

-- CreateIndex
CREATE INDEX "VolunteerOpportunity_latitude_longitude_idx" ON "VolunteerOpportunity"("latitude", "longitude");

-- CreateIndex
CREATE INDEX "VolunteerOpportunity_requesterId_idx" ON "VolunteerOpportunity"("requesterId");

-- CreateIndex
CREATE INDEX "VolunteerOpportunity_status_idx" ON "VolunteerOpportunity"("status");

-- CreateIndex
CREATE UNIQUE INDEX "PhenomenaDataset_slug_key" ON "PhenomenaDataset"("slug");

-- CreateIndex
CREATE INDEX "PhenomenaDataset_classification_idx" ON "PhenomenaDataset"("classification");

-- CreateIndex
CREATE INDEX "PhenomenaDataset_visibility_idx" ON "PhenomenaDataset"("visibility");

-- CreateIndex
CREATE INDEX "PhenomenaDataset_stewardId_idx" ON "PhenomenaDataset"("stewardId");

-- CreateIndex
CREATE INDEX "PhenomenaDatasetVersion_datasetId_publicationState_validFro_idx" ON "PhenomenaDatasetVersion"("datasetId", "publicationState", "validFrom");

-- CreateIndex
CREATE INDEX "PhenomenaDatasetVersion_contentHash_idx" ON "PhenomenaDatasetVersion"("contentHash");

-- CreateIndex
CREATE UNIQUE INDEX "PhenomenaDatasetVersion_datasetId_version_key" ON "PhenomenaDatasetVersion"("datasetId", "version");

-- CreateIndex
CREATE INDEX "PhenomenaFieldDefinition_datasetVersionId_ordinal_idx" ON "PhenomenaFieldDefinition"("datasetVersionId", "ordinal");

-- CreateIndex
CREATE UNIQUE INDEX "PhenomenaFieldDefinition_datasetVersionId_name_key" ON "PhenomenaFieldDefinition"("datasetVersionId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "PhenomenaImportRun_idempotencyKey_key" ON "PhenomenaImportRun"("idempotencyKey");

-- CreateIndex
CREATE INDEX "PhenomenaImportRun_datasetVersionId_status_idx" ON "PhenomenaImportRun"("datasetVersionId", "status");

-- CreateIndex
CREATE INDEX "PhenomenaImportRun_createdAt_idx" ON "PhenomenaImportRun"("createdAt");

-- CreateIndex
CREATE INDEX "PhenomenaSourceDefinition_enabled_nextRunAt_idx" ON "PhenomenaSourceDefinition"("enabled", "nextRunAt");

-- CreateIndex
CREATE INDEX "PhenomenaSourceDefinition_datasetId_updatedAt_idx" ON "PhenomenaSourceDefinition"("datasetId", "updatedAt");

-- CreateIndex
CREATE UNIQUE INDEX "PhenomenaSourceDefinition_datasetId_slug_key" ON "PhenomenaSourceDefinition"("datasetId", "slug");

-- CreateIndex
CREATE UNIQUE INDEX "PhenomenaSourceRun_idempotencyKey_key" ON "PhenomenaSourceRun"("idempotencyKey");

-- CreateIndex
CREATE INDEX "PhenomenaSourceRun_status_availableAt_idx" ON "PhenomenaSourceRun"("status", "availableAt");

-- CreateIndex
CREATE INDEX "PhenomenaSourceRun_sourceDefinitionId_status_createdAt_idx" ON "PhenomenaSourceRun"("sourceDefinitionId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "PhenomenaSourceRun_leaseExpiresAt_idx" ON "PhenomenaSourceRun"("leaseExpiresAt");

-- CreateIndex
CREATE INDEX "PhenomenaObservation_datasetVersionId_indicator_validFrom_idx" ON "PhenomenaObservation"("datasetVersionId", "indicator", "validFrom");

-- CreateIndex
CREATE INDEX "PhenomenaObservation_datasetVersionId_indicator_value_idx" ON "PhenomenaObservation"("datasetVersionId", "indicator", "value");

-- CreateIndex
CREATE INDEX "PhenomenaObservation_datasetVersionId_taxonomyCode_idx" ON "PhenomenaObservation"("datasetVersionId", "taxonomyCode");

-- CreateIndex
CREATE INDEX "PhenomenaObservation_datasetVersionId_unitCode_missingState_idx" ON "PhenomenaObservation"("datasetVersionId", "unitCode", "missingState");

-- CreateIndex
CREATE INDEX "PhenomenaObservation_datasetVersionId_validFrom_validTo_idx" ON "PhenomenaObservation"("datasetVersionId", "validFrom", "validTo");

-- CreateIndex
CREATE INDEX "PhenomenaObservation_datasetVersionId_latitude_longitude_idx" ON "PhenomenaObservation"("datasetVersionId", "latitude", "longitude");

-- CreateIndex
CREATE INDEX "PhenomenaObservation_recordedAt_idx" ON "PhenomenaObservation"("recordedAt");

-- CreateIndex
CREATE UNIQUE INDEX "PhenomenaObservation_datasetVersionId_sourceRowKey_key" ON "PhenomenaObservation"("datasetVersionId", "sourceRowKey");

-- CreateIndex
CREATE INDEX "PhenomenaEvidenceLocator_observationId_idx" ON "PhenomenaEvidenceLocator"("observationId");

-- CreateIndex
CREATE UNIQUE INDEX "PhenomenaEvidenceLocator_observationId_locator_key" ON "PhenomenaEvidenceLocator"("observationId", "locator");

-- CreateIndex
CREATE INDEX "PhenomenaLayerDefinition_datasetVersionId_publicationState_idx" ON "PhenomenaLayerDefinition"("datasetVersionId", "publicationState");

-- CreateIndex
CREATE UNIQUE INDEX "PhenomenaLayerDefinition_datasetVersionId_slug_key" ON "PhenomenaLayerDefinition"("datasetVersionId", "slug");

-- CreateIndex
CREATE INDEX "PhenomenaSavedView_ownerId_updatedAt_idx" ON "PhenomenaSavedView"("ownerId", "updatedAt");

-- CreateIndex
CREATE INDEX "PhenomenaSavedView_datasetVersionId_layerSlug_idx" ON "PhenomenaSavedView"("datasetVersionId", "layerSlug");

-- CreateIndex
CREATE UNIQUE INDEX "PhenomenaShareGrant_tokenDigest_key" ON "PhenomenaShareGrant"("tokenDigest");

-- CreateIndex
CREATE INDEX "PhenomenaShareGrant_savedViewId_expiresAt_idx" ON "PhenomenaShareGrant"("savedViewId", "expiresAt");

-- CreateIndex
CREATE INDEX "PhenomenaShareGrant_ownerId_createdAt_idx" ON "PhenomenaShareGrant"("ownerId", "createdAt");

-- CreateIndex
CREATE INDEX "PhenomenaShareGrant_audience_expiresAt_idx" ON "PhenomenaShareGrant"("audience", "expiresAt");

-- CreateIndex
CREATE INDEX "PhenomenaCanvasEvidenceBinding_ownerId_createdAt_idx" ON "PhenomenaCanvasEvidenceBinding"("ownerId", "createdAt");

-- CreateIndex
CREATE INDEX "PhenomenaCanvasEvidenceBinding_targetCanvas_targetCanvasId_idx" ON "PhenomenaCanvasEvidenceBinding"("targetCanvas", "targetCanvasId");

-- CreateIndex
CREATE UNIQUE INDEX "PhenCanvasBinding_view_target_hash_key" ON "PhenomenaCanvasEvidenceBinding"("savedViewId", "targetCanvas", "targetCanvasId", "referenceHash");

-- CreateIndex
CREATE INDEX "PhenomenaGraphNode_datasetVersionId_projectionSlug_nodeType_idx" ON "PhenomenaGraphNode"("datasetVersionId", "projectionSlug", "nodeType");

-- CreateIndex
CREATE INDEX "PhenGraphNode_dataset_projection_coordinates_idx" ON "PhenomenaGraphNode"("datasetVersionId", "projectionSlug", "latitude", "longitude");

-- CreateIndex
CREATE UNIQUE INDEX "PhenomenaGraphNode_datasetVersionId_projectionSlug_nodeKey_key" ON "PhenomenaGraphNode"("datasetVersionId", "projectionSlug", "nodeKey");

-- CreateIndex
CREATE INDEX "PhenGraphEdge_dataset_projection_source_idx" ON "PhenomenaGraphEdge"("datasetVersionId", "projectionSlug", "sourceNodeKey");

-- CreateIndex
CREATE INDEX "PhenGraphEdge_dataset_projection_target_idx" ON "PhenomenaGraphEdge"("datasetVersionId", "projectionSlug", "targetNodeKey");

-- CreateIndex
CREATE INDEX "PhenGraphEdge_dataset_projection_relation_idx" ON "PhenomenaGraphEdge"("datasetVersionId", "projectionSlug", "relationType");

-- CreateIndex
CREATE INDEX "PhenGraphEdge_dataset_projection_validity_idx" ON "PhenomenaGraphEdge"("datasetVersionId", "projectionSlug", "validFrom", "validTo");

-- CreateIndex
CREATE UNIQUE INDEX "PhenGraphEdge_dataset_projection_edge_relation_key" ON "PhenomenaGraphEdge"("datasetVersionId", "projectionSlug", "sourceNodeKey", "targetNodeKey", "relationType");

-- CreateIndex
CREATE INDEX "_CommunitySocialCauses_B_index" ON "_CommunitySocialCauses"("B");

-- CreateIndex
CREATE INDEX "_UserInterestedCauses_B_index" ON "_UserInterestedCauses"("B");

-- CreateIndex
CREATE INDEX "_UserMainCauses_B_index" ON "_UserMainCauses"("B");

-- CreateIndex
CREATE INDEX "_UserManagedCauses_B_index" ON "_UserManagedCauses"("B");

-- CreateIndex
CREATE INDEX "_UserBackgroundTags_B_index" ON "_UserBackgroundTags"("B");

-- CreateIndex
CREATE INDEX "_UserCoalitionNeeds_B_index" ON "_UserCoalitionNeeds"("B");

-- CreateIndex
CREATE INDEX "_UserDevelopedSkills_B_index" ON "_UserDevelopedSkills"("B");

-- CreateIndex
CREATE INDEX "_UserExistentialRisks_B_index" ON "_UserExistentialRisks"("B");

-- CreateIndex
CREATE INDEX "_UserSoughtWorkTags_B_index" ON "_UserSoughtWorkTags"("B");

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BacklogItem" ADD CONSTRAINT "BacklogItem_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BacklogResonance" ADD CONSTRAINT "BacklogResonance_backlogItemId_fkey" FOREIGN KEY ("backlogItemId") REFERENCES "BacklogItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BacklogResonance" ADD CONSTRAINT "BacklogResonance_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Board" ADD CONSTRAINT "Board_communityId_fkey" FOREIGN KEY ("communityId") REFERENCES "Community"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Board" ADD CONSTRAINT "Board_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BoardCommunityAudience" ADD CONSTRAINT "BoardCommunityAudience_boardId_fkey" FOREIGN KEY ("boardId") REFERENCES "Board"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BoardCommunityAudience" ADD CONSTRAINT "BoardCommunityAudience_communityId_fkey" FOREIGN KEY ("communityId") REFERENCES "Community"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CanvasNodeComment" ADD CONSTRAINT "CanvasNodeComment_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CanvasNodeComment" ADD CONSTRAINT "CanvasNodeComment_nodeId_fkey" FOREIGN KEY ("nodeId") REFERENCES "SystemsCanvasNode"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CanvasNodeComment" ADD CONSTRAINT "CanvasNodeComment_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "CanvasNodeComment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CoachMeConsent" ADD CONSTRAINT "CoachMeConsent_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CoachMeSession" ADD CONSTRAINT "CoachMeSession_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CoachingEngagement" ADD CONSTRAINT "CoachingEngagement_offerId_fkey" FOREIGN KEY ("offerId") REFERENCES "CoachingOffer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CoachingEngagement" ADD CONSTRAINT "CoachingEngagement_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "CoachingRequest"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CoachingFeedback" ADD CONSTRAINT "CoachingFeedback_engagementId_fkey" FOREIGN KEY ("engagementId") REFERENCES "CoachingEngagement"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CoachingOffer" ADD CONSTRAINT "CoachingOffer_coachId_fkey" FOREIGN KEY ("coachId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CoachingRequest" ADD CONSTRAINT "CoachingRequest_requesterId_fkey" FOREIGN KEY ("requesterId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Community" ADD CONSTRAINT "Community_claimRequestById_fkey" FOREIGN KEY ("claimRequestById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Community" ADD CONSTRAINT "Community_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CommunityFacility" ADD CONSTRAINT "CommunityFacility_communityId_fkey" FOREIGN KEY ("communityId") REFERENCES "Community"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CommunityFocusArea" ADD CONSTRAINT "CommunityFocusArea_communityId_fkey" FOREIGN KEY ("communityId") REFERENCES "Community"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CommunityMember" ADD CONSTRAINT "CommunityMember_communityId_fkey" FOREIGN KEY ("communityId") REFERENCES "Community"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CommunityMember" ADD CONSTRAINT "CommunityMember_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CommunityValue" ADD CONSTRAINT "CommunityValue_communityId_fkey" FOREIGN KEY ("communityId") REFERENCES "Community"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CommunityVolunteerCapability" ADD CONSTRAINT "CommunityVolunteerCapability_communityId_fkey" FOREIGN KEY ("communityId") REFERENCES "Community"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompassProfile" ADD CONSTRAINT "CompassProfile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Connection" ADD CONSTRAINT "Connection_receiverId_fkey" FOREIGN KEY ("receiverId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Connection" ADD CONSTRAINT "Connection_senderId_fkey" FOREIGN KEY ("senderId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContributionConnection" ADD CONSTRAINT "ContributionConnection_offerId_fkey" FOREIGN KEY ("offerId") REFERENCES "ContributionOffer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContributionConnection" ADD CONSTRAINT "ContributionConnection_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "ContributionRequest"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContributionFeedback" ADD CONSTRAINT "ContributionFeedback_connectionId_fkey" FOREIGN KEY ("connectionId") REFERENCES "ContributionConnection"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContributionOffer" ADD CONSTRAINT "ContributionOffer_offererId_fkey" FOREIGN KEY ("offererId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContributionRequest" ADD CONSTRAINT "ContributionRequest_requesterId_fkey" FOREIGN KEY ("requesterId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EnergyCanvas" ADD CONSTRAINT "EnergyCanvas_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EnergyEntity" ADD CONSTRAINT "EnergyEntity_canvasId_fkey" FOREIGN KEY ("canvasId") REFERENCES "EnergyCanvas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EnergyEntity" ADD CONSTRAINT "EnergyEntity_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EnergyPatternEntry" ADD CONSTRAINT "EnergyPatternEntry_proposedById_fkey" FOREIGN KEY ("proposedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EnergyPatternMatch" ADD CONSTRAINT "EnergyPatternMatch_patternId_fkey" FOREIGN KEY ("patternId") REFERENCES "EnergyPatternEntry"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EnergyRelation" ADD CONSTRAINT "EnergyRelation_canvasId_fkey" FOREIGN KEY ("canvasId") REFERENCES "EnergyCanvas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EnergyRelation" ADD CONSTRAINT "EnergyRelation_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EnergyRelation" ADD CONSTRAINT "EnergyRelation_fromEntityId_fkey" FOREIGN KEY ("fromEntityId") REFERENCES "EnergyEntity"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EnergyRelation" ADD CONSTRAINT "EnergyRelation_toEntityId_fkey" FOREIGN KEY ("toEntityId") REFERENCES "EnergyEntity"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EnergySnapshot" ADD CONSTRAINT "EnergySnapshot_canvasId_fkey" FOREIGN KEY ("canvasId") REFERENCES "EnergyCanvas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EntityDataPoint" ADD CONSTRAINT "EntityDataPoint_entityId_fkey" FOREIGN KEY ("entityId") REFERENCES "EnergyEntity"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Event" ADD CONSTRAINT "Event_claimRequestById_fkey" FOREIGN KEY ("claimRequestById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Event" ADD CONSTRAINT "Event_communityId_fkey" FOREIGN KEY ("communityId") REFERENCES "Community"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Event" ADD CONSTRAINT "Event_hostId_fkey" FOREIGN KEY ("hostId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Event" ADD CONSTRAINT "Event_parentEventId_fkey" FOREIGN KEY ("parentEventId") REFERENCES "Event"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EventRsvp" ADD CONSTRAINT "EventRsvp_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EventRsvp" ADD CONSTRAINT "EventRsvp_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EventOrganizer" ADD CONSTRAINT "EventOrganizer_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EventOrganizer" ADD CONSTRAINT "EventOrganizer_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EventSocialCause" ADD CONSTRAINT "EventSocialCause_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EventSocialCause" ADD CONSTRAINT "EventSocialCause_causeId_fkey" FOREIGN KEY ("causeId") REFERENCES "SocialCause"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EventRdgTag" ADD CONSTRAINT "EventRdgTag_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EventRdgTag" ADD CONSTRAINT "EventRdgTag_rdgId_fkey" FOREIGN KEY ("rdgId") REFERENCES "RegenerativeGoal"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FeedComment" ADD CONSTRAINT "FeedComment_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FeedComment" ADD CONSTRAINT "FeedComment_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "FeedComment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FeedComment" ADD CONSTRAINT "FeedComment_postId_fkey" FOREIGN KEY ("postId") REFERENCES "FeedPost"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FeedCommentReaction" ADD CONSTRAINT "FeedCommentReaction_commentId_fkey" FOREIGN KEY ("commentId") REFERENCES "FeedComment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FeedCommentReaction" ADD CONSTRAINT "FeedCommentReaction_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FeedMention" ADD CONSTRAINT "FeedMention_commentId_fkey" FOREIGN KEY ("commentId") REFERENCES "FeedComment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FeedMention" ADD CONSTRAINT "FeedMention_mentionedUserId_fkey" FOREIGN KEY ("mentionedUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FeedMention" ADD CONSTRAINT "FeedMention_postId_fkey" FOREIGN KEY ("postId") REFERENCES "FeedPost"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FeedPost" ADD CONSTRAINT "FeedPost_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FeedPost" ADD CONSTRAINT "FeedPost_communityId_fkey" FOREIGN KEY ("communityId") REFERENCES "Community"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FeedPost" ADD CONSTRAINT "FeedPost_rssSourceId_fkey" FOREIGN KEY ("rssSourceId") REFERENCES "RssSource"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FeedPostReaction" ADD CONSTRAINT "FeedPostReaction_postId_fkey" FOREIGN KEY ("postId") REFERENCES "FeedPost"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FeedPostReaction" ADD CONSTRAINT "FeedPostReaction_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FeedPostRdgAnnotation" ADD CONSTRAINT "FeedPostRdgAnnotation_postId_fkey" FOREIGN KEY ("postId") REFERENCES "FeedPost"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FeedPostRdgAnnotation" ADD CONSTRAINT "FeedPostRdgAnnotation_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FeedPostTagAnnotation" ADD CONSTRAINT "FeedPostTagAnnotation_postId_fkey" FOREIGN KEY ("postId") REFERENCES "FeedPost"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FeedPostTagAnnotation" ADD CONSTRAINT "FeedPostTagAnnotation_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Feedback" ADD CONSTRAINT "Feedback_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IdeaPost" ADD CONSTRAINT "IdeaPost_feedbackId_fkey" FOREIGN KEY ("feedbackId") REFERENCES "Feedback"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IdeaPost" ADD CONSTRAINT "IdeaPost_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IdeaVote" ADD CONSTRAINT "IdeaVote_ideaPostId_fkey" FOREIGN KEY ("ideaPostId") REFERENCES "IdeaPost"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IdeaVote" ADD CONSTRAINT "IdeaVote_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IdeaComment" ADD CONSTRAINT "IdeaComment_ideaPostId_fkey" FOREIGN KEY ("ideaPostId") REFERENCES "IdeaPost"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IdeaComment" ADD CONSTRAINT "IdeaComment_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Initiative" ADD CONSTRAINT "Initiative_assigneeId_fkey" FOREIGN KEY ("assigneeId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Initiative" ADD CONSTRAINT "Initiative_boardId_fkey" FOREIGN KEY ("boardId") REFERENCES "Board"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Initiative" ADD CONSTRAINT "Initiative_communityId_fkey" FOREIGN KEY ("communityId") REFERENCES "Community"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Initiative" ADD CONSTRAINT "Initiative_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ResearchMission" ADD CONSTRAINT "ResearchMission_initiativeId_fkey" FOREIGN KEY ("initiativeId") REFERENCES "Initiative"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ResearchMembership" ADD CONSTRAINT "ResearchMembership_missionId_fkey" FOREIGN KEY ("missionId") REFERENCES "ResearchMission"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ResearchMembership" ADD CONSTRAINT "ResearchMembership_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ResearchMembership" ADD CONSTRAINT "ResearchMembership_invitedById_fkey" FOREIGN KEY ("invitedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ResearchFinding" ADD CONSTRAINT "ResearchFinding_missionId_fkey" FOREIGN KEY ("missionId") REFERENCES "ResearchMission"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ResearchFinding" ADD CONSTRAINT "ResearchFinding_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ResearchLink" ADD CONSTRAINT "ResearchLink_missionId_fkey" FOREIGN KEY ("missionId") REFERENCES "ResearchMission"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ResearchLink" ADD CONSTRAINT "ResearchLink_findingId_fkey" FOREIGN KEY ("findingId") REFERENCES "ResearchFinding"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ResearchLink" ADD CONSTRAINT "ResearchLink_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InitiativeRetrospective" ADD CONSTRAINT "InitiativeRetrospective_initiativeId_fkey" FOREIGN KEY ("initiativeId") REFERENCES "Initiative"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InitiativeRole" ADD CONSTRAINT "InitiativeRole_initiativeId_fkey" FOREIGN KEY ("initiativeId") REFERENCES "Initiative"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InitiativeRole" ADD CONSTRAINT "InitiativeRole_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InitiativeUpdate" ADD CONSTRAINT "InitiativeUpdate_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InitiativeUpdate" ADD CONSTRAINT "InitiativeUpdate_initiativeId_fkey" FOREIGN KEY ("initiativeId") REFERENCES "Initiative"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InterventionRecord" ADD CONSTRAINT "InterventionRecord_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InterventionRecord" ADD CONSTRAINT "InterventionRecord_nodeId_fkey" FOREIGN KEY ("nodeId") REFERENCES "SystemsCanvasNode"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Invite" ADD CONSTRAINT "Invite_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Invite" ADD CONSTRAINT "Invite_recipientId_fkey" FOREIGN KEY ("recipientId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Invite" ADD CONSTRAINT "Invite_revokedById_fkey" FOREIGN KEY ("revokedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Invite" ADD CONSTRAINT "Invite_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "Campaign"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Campaign" ADD CONSTRAINT "Campaign_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IssueDispute" ADD CONSTRAINT "IssueDispute_issueId_fkey" FOREIGN KEY ("issueId") REFERENCES "SocialIssue"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IssueDispute" ADD CONSTRAINT "IssueDispute_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IssueVouch" ADD CONSTRAINT "IssueVouch_issueId_fkey" FOREIGN KEY ("issueId") REFERENCES "SocialIssue"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IssueVouch" ADD CONSTRAINT "IssueVouch_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Appreciate" ADD CONSTRAINT "Appreciate_giverId_fkey" FOREIGN KEY ("giverId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Appreciate" ADD CONSTRAINT "Appreciate_targetCommunityId_fkey" FOREIGN KEY ("targetCommunityId") REFERENCES "Community"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Appreciate" ADD CONSTRAINT "Appreciate_targetEventId_fkey" FOREIGN KEY ("targetEventId") REFERENCES "Event"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Appreciate" ADD CONSTRAINT "Appreciate_targetUserId_fkey" FOREIGN KEY ("targetUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MatchRejectionLog" ADD CONSTRAINT "MatchRejectionLog_targetUserId_fkey" FOREIGN KEY ("targetUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MentorProfile" ADD CONSTRAINT "MentorProfile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MentoringFeedback" ADD CONSTRAINT "MentoringFeedback_relationshipId_fkey" FOREIGN KEY ("relationshipId") REFERENCES "MentoringRelationship"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MentoringRelationship" ADD CONSTRAINT "MentoringRelationship_mentorId_fkey" FOREIGN KEY ("mentorId") REFERENCES "MentorProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MentoringRelationship" ADD CONSTRAINT "MentoringRelationship_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "MentoringRequest"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MentoringRequest" ADD CONSTRAINT "MentoringRequest_requesterId_fkey" FOREIGN KEY ("requesterId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Message" ADD CONSTRAINT "Message_receiverId_fkey" FOREIGN KEY ("receiverId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Message" ADD CONSTRAINT "Message_senderId_fkey" FOREIGN KEY ("senderId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RefreshTokenSession" ADD CONSTRAINT "RefreshTokenSession_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TwoFactorBackupCode" ADD CONSTRAINT "TwoFactorBackupCode_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_senderId_fkey" FOREIGN KEY ("senderId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PageVisitLog" ADD CONSTRAINT "PageVisitLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PatternLibraryEntry" ADD CONSTRAINT "PatternLibraryEntry_proposedById_fkey" FOREIGN KEY ("proposedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PeerSupportConnection" ADD CONSTRAINT "PeerSupportConnection_offerId_fkey" FOREIGN KEY ("offerId") REFERENCES "PeerSupportOffer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PeerSupportConnection" ADD CONSTRAINT "PeerSupportConnection_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "PeerSupportRequest"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PeerSupportFeedback" ADD CONSTRAINT "PeerSupportFeedback_connectionId_fkey" FOREIGN KEY ("connectionId") REFERENCES "PeerSupportConnection"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PeerSupportOffer" ADD CONSTRAINT "PeerSupportOffer_offererId_fkey" FOREIGN KEY ("offererId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PeerSupportRequest" ADD CONSTRAINT "PeerSupportRequest_requesterId_fkey" FOREIGN KEY ("requesterId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Pitch" ADD CONSTRAINT "Pitch_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Pitch" ADD CONSTRAINT "Pitch_communityId_fkey" FOREIGN KEY ("communityId") REFERENCES "Community"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Pitch" ADD CONSTRAINT "Pitch_initiativeId_fkey" FOREIGN KEY ("initiativeId") REFERENCES "Initiative"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CaseWithProvenance" ADD CONSTRAINT "CaseWithProvenance_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CaseWithProvenance" ADD CONSTRAINT "CaseWithProvenance_pitchId_fkey" FOREIGN KEY ("pitchId") REFERENCES "Pitch"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PitchEndorsement" ADD CONSTRAINT "PitchEndorsement_endorserId_fkey" FOREIGN KEY ("endorserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PitchEndorsement" ADD CONSTRAINT "PitchEndorsement_pitchId_fkey" FOREIGN KEY ("pitchId") REFERENCES "Pitch"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PitchRDGTag" ADD CONSTRAINT "PitchRDGTag_pitchId_fkey" FOREIGN KEY ("pitchId") REFERENCES "Pitch"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PitchRDGTag" ADD CONSTRAINT "PitchRDGTag_rdgId_fkey" FOREIGN KEY ("rdgId") REFERENCES "RegenerativeGoal"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProjectReflection" ADD CONSTRAINT "ProjectReflection_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReflectionRecord" ADD CONSTRAINT "ReflectionRecord_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Report" ADD CONSTRAINT "Report_filerId_fkey" FOREIGN KEY ("filerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Report" ADD CONSTRAINT "Report_targetId_fkey" FOREIGN KEY ("targetId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RootCauseDiagnostic" ADD CONSTRAINT "RootCauseDiagnostic_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SavedVolunteerOpportunity" ADD CONSTRAINT "SavedVolunteerOpportunity_opportunityId_fkey" FOREIGN KEY ("opportunityId") REFERENCES "VolunteerOpportunity"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SavedVolunteerOpportunity" ADD CONSTRAINT "SavedVolunteerOpportunity_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SchedulingPoll" ADD CONSTRAINT "SchedulingPoll_confirmedTimeOptionId_fkey" FOREIGN KEY ("confirmedTimeOptionId") REFERENCES "SchedulingTimeOption"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SchedulingPoll" ADD CONSTRAINT "SchedulingPoll_creatorId_fkey" FOREIGN KEY ("creatorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SchedulingResponse" ADD CONSTRAINT "SchedulingResponse_pollId_fkey" FOREIGN KEY ("pollId") REFERENCES "SchedulingPoll"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SchedulingResponse" ADD CONSTRAINT "SchedulingResponse_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SchedulingTimeOption" ADD CONSTRAINT "SchedulingTimeOption_pollId_fkey" FOREIGN KEY ("pollId") REFERENCES "SchedulingPoll"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SchedulingVote" ADD CONSTRAINT "SchedulingVote_responseId_fkey" FOREIGN KEY ("responseId") REFERENCES "SchedulingResponse"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SchedulingVote" ADD CONSTRAINT "SchedulingVote_timeOptionId_fkey" FOREIGN KEY ("timeOptionId") REFERENCES "SchedulingTimeOption"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AnnouncementAck" ADD CONSTRAINT "AnnouncementAck_announcementId_fkey" FOREIGN KEY ("announcementId") REFERENCES "Announcement"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AnnouncementAck" ADD CONSTRAINT "AnnouncementAck_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Story" ADD CONSTRAINT "Story_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoryComment" ADD CONSTRAINT "StoryComment_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoryComment" ADD CONSTRAINT "StoryComment_storyId_fkey" FOREIGN KEY ("storyId") REFERENCES "Story"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SocialIssue" ADD CONSTRAINT "SocialIssue_communityId_fkey" FOREIGN KEY ("communityId") REFERENCES "Community"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SocialIssue" ADD CONSTRAINT "SocialIssue_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WeakSignal" ADD CONSTRAINT "WeakSignal_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WeakSignal" ADD CONSTRAINT "WeakSignal_communityId_fkey" FOREIGN KEY ("communityId") REFERENCES "Community"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WeakSignal" ADD CONSTRAINT "WeakSignal_patternId_fkey" FOREIGN KEY ("patternId") REFERENCES "WeakSignalPattern"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SignalResonanceVote" ADD CONSTRAINT "SignalResonanceVote_signalId_fkey" FOREIGN KEY ("signalId") REFERENCES "WeakSignal"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SignalResonanceVote" ADD CONSTRAINT "SignalResonanceVote_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WeakSignalPattern" ADD CONSTRAINT "WeakSignalPattern_proposedById_fkey" FOREIGN KEY ("proposedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SignalCorroboration" ADD CONSTRAINT "SignalCorroboration_signalId_fkey" FOREIGN KEY ("signalId") REFERENCES "WeakSignal"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SignalCorroboration" ADD CONSTRAINT "SignalCorroboration_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SignalCollection" ADD CONSTRAINT "SignalCollection_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SignalCollectionItem" ADD CONSTRAINT "SignalCollectionItem_collectionId_fkey" FOREIGN KEY ("collectionId") REFERENCES "SignalCollection"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SignalCollectionItem" ADD CONSTRAINT "SignalCollectionItem_signalId_fkey" FOREIGN KEY ("signalId") REFERENCES "WeakSignal"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SignalCollectionItem" ADD CONSTRAINT "SignalCollectionItem_addedById_fkey" FOREIGN KEY ("addedById") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Network" ADD CONSTRAINT "Network_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NetworkRetrospective" ADD CONSTRAINT "NetworkRetrospective_networkId_fkey" FOREIGN KEY ("networkId") REFERENCES "Network"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NetworkRetrospective" ADD CONSTRAINT "NetworkRetrospective_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NetworkHealthSnapshot" ADD CONSTRAINT "NetworkHealthSnapshot_networkId_fkey" FOREIGN KEY ("networkId") REFERENCES "Network"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NetworkMembership" ADD CONSTRAINT "NetworkMembership_networkId_fkey" FOREIGN KEY ("networkId") REFERENCES "Network"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NetworkMembership" ADD CONSTRAINT "NetworkMembership_communityId_fkey" FOREIGN KEY ("communityId") REFERENCES "Community"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NetworkMembership" ADD CONSTRAINT "NetworkMembership_childNetworkId_fkey" FOREIGN KEY ("childNetworkId") REFERENCES "Network"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NetworkMembership" ADD CONSTRAINT "NetworkMembership_requestedById_fkey" FOREIGN KEY ("requestedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SignalProjectLink" ADD CONSTRAINT "SignalProjectLink_signalId_fkey" FOREIGN KEY ("signalId") REFERENCES "WeakSignal"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SignalProjectLink" ADD CONSTRAINT "SignalProjectLink_linkedById_fkey" FOREIGN KEY ("linkedById") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SignalCommunityLink" ADD CONSTRAINT "SignalCommunityLink_signalId_fkey" FOREIGN KEY ("signalId") REFERENCES "WeakSignal"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SignalCommunityLink" ADD CONSTRAINT "SignalCommunityLink_communityId_fkey" FOREIGN KEY ("communityId") REFERENCES "Community"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SignalCommunityLink" ADD CONSTRAINT "SignalCommunityLink_linkedById_fkey" FOREIGN KEY ("linkedById") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SystemsCanvas" ADD CONSTRAINT "SystemsCanvas_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SystemsCanvasLink" ADD CONSTRAINT "SystemsCanvasLink_canvasId_fkey" FOREIGN KEY ("canvasId") REFERENCES "SystemsCanvas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SystemsCanvasLink" ADD CONSTRAINT "SystemsCanvasLink_fromNodeId_fkey" FOREIGN KEY ("fromNodeId") REFERENCES "SystemsCanvasNode"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SystemsCanvasLink" ADD CONSTRAINT "SystemsCanvasLink_toNodeId_fkey" FOREIGN KEY ("toNodeId") REFERENCES "SystemsCanvasNode"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SystemsCanvasNode" ADD CONSTRAINT "SystemsCanvasNode_canvasId_fkey" FOREIGN KEY ("canvasId") REFERENCES "SystemsCanvas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SystemsCanvasNode" ADD CONSTRAINT "SystemsCanvasNode_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TaskMetric" ADD CONSTRAINT "TaskMetric_initiativeId_fkey" FOREIGN KEY ("initiativeId") REFERENCES "Initiative"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TrainingEngagement" ADD CONSTRAINT "TrainingEngagement_offerId_fkey" FOREIGN KEY ("offerId") REFERENCES "TrainingOffer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TrainingEngagement" ADD CONSTRAINT "TrainingEngagement_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "TrainingRequest"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TrainingFeedback" ADD CONSTRAINT "TrainingFeedback_engagementId_fkey" FOREIGN KEY ("engagementId") REFERENCES "TrainingEngagement"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TrainingOffer" ADD CONSTRAINT "TrainingOffer_creatorId_fkey" FOREIGN KEY ("creatorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TrainingRequest" ADD CONSTRAINT "TrainingRequest_requesterId_fkey" FOREIGN KEY ("requesterId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_invitedById_fkey" FOREIGN KEY ("invitedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserFunctionalProfile" ADD CONSTRAINT "UserFunctionalProfile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ForwardReciprocityPrompt" ADD CONSTRAINT "ForwardReciprocityPrompt_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserInterest" ADD CONSTRAINT "UserInterest_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserOnboardingState" ADD CONSTRAINT "UserOnboardingState_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserOnboardingJourneyStep" ADD CONSTRAINT "UserOnboardingJourneyStep_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserSkill" ADD CONSTRAINT "UserSkill_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserValue" ADD CONSTRAINT "UserValue_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VolunteerApplication" ADD CONSTRAINT "VolunteerApplication_opportunityId_fkey" FOREIGN KEY ("opportunityId") REFERENCES "VolunteerOpportunity"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VolunteerApplication" ADD CONSTRAINT "VolunteerApplication_volunteerId_fkey" FOREIGN KEY ("volunteerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VolunteerOpportunity" ADD CONSTRAINT "VolunteerOpportunity_requesterId_fkey" FOREIGN KEY ("requesterId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PhenomenaDataset" ADD CONSTRAINT "PhenomenaDataset_stewardId_fkey" FOREIGN KEY ("stewardId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PhenomenaDatasetVersion" ADD CONSTRAINT "PhenomenaDatasetVersion_datasetId_fkey" FOREIGN KEY ("datasetId") REFERENCES "PhenomenaDataset"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PhenomenaFieldDefinition" ADD CONSTRAINT "PhenomenaFieldDefinition_datasetVersionId_fkey" FOREIGN KEY ("datasetVersionId") REFERENCES "PhenomenaDatasetVersion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PhenomenaImportRun" ADD CONSTRAINT "PhenomenaImportRun_datasetVersionId_fkey" FOREIGN KEY ("datasetVersionId") REFERENCES "PhenomenaDatasetVersion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PhenomenaImportRun" ADD CONSTRAINT "PhenomenaImportRun_initiatedById_fkey" FOREIGN KEY ("initiatedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PhenomenaSourceDefinition" ADD CONSTRAINT "PhenomenaSourceDefinition_datasetId_fkey" FOREIGN KEY ("datasetId") REFERENCES "PhenomenaDataset"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PhenomenaSourceRun" ADD CONSTRAINT "PhenomenaSourceRun_sourceDefinitionId_fkey" FOREIGN KEY ("sourceDefinitionId") REFERENCES "PhenomenaSourceDefinition"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PhenomenaSourceRun" ADD CONSTRAINT "PhenomenaSourceRun_datasetVersionId_fkey" FOREIGN KEY ("datasetVersionId") REFERENCES "PhenomenaDatasetVersion"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PhenomenaObservation" ADD CONSTRAINT "PhenomenaObservation_datasetVersionId_fkey" FOREIGN KEY ("datasetVersionId") REFERENCES "PhenomenaDatasetVersion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PhenomenaEvidenceLocator" ADD CONSTRAINT "PhenomenaEvidenceLocator_observationId_fkey" FOREIGN KEY ("observationId") REFERENCES "PhenomenaObservation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PhenomenaLayerDefinition" ADD CONSTRAINT "PhenomenaLayerDefinition_datasetVersionId_fkey" FOREIGN KEY ("datasetVersionId") REFERENCES "PhenomenaDatasetVersion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PhenomenaSavedView" ADD CONSTRAINT "PhenomenaSavedView_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PhenomenaSavedView" ADD CONSTRAINT "PhenomenaSavedView_datasetVersionId_fkey" FOREIGN KEY ("datasetVersionId") REFERENCES "PhenomenaDatasetVersion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PhenomenaShareGrant" ADD CONSTRAINT "PhenomenaShareGrant_savedViewId_fkey" FOREIGN KEY ("savedViewId") REFERENCES "PhenomenaSavedView"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PhenomenaShareGrant" ADD CONSTRAINT "PhenomenaShareGrant_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PhenomenaCanvasEvidenceBinding" ADD CONSTRAINT "PhenomenaCanvasEvidenceBinding_savedViewId_fkey" FOREIGN KEY ("savedViewId") REFERENCES "PhenomenaSavedView"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PhenomenaCanvasEvidenceBinding" ADD CONSTRAINT "PhenomenaCanvasEvidenceBinding_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PhenomenaGraphNode" ADD CONSTRAINT "PhenomenaGraphNode_datasetVersionId_fkey" FOREIGN KEY ("datasetVersionId") REFERENCES "PhenomenaDatasetVersion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PhenomenaGraphEdge" ADD CONSTRAINT "PhenomenaGraphEdge_datasetVersionId_fkey" FOREIGN KEY ("datasetVersionId") REFERENCES "PhenomenaDatasetVersion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_CommunitySocialCauses" ADD CONSTRAINT "_CommunitySocialCauses_A_fkey" FOREIGN KEY ("A") REFERENCES "Community"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_CommunitySocialCauses" ADD CONSTRAINT "_CommunitySocialCauses_B_fkey" FOREIGN KEY ("B") REFERENCES "SocialCause"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_UserInterestedCauses" ADD CONSTRAINT "_UserInterestedCauses_A_fkey" FOREIGN KEY ("A") REFERENCES "SocialCause"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_UserInterestedCauses" ADD CONSTRAINT "_UserInterestedCauses_B_fkey" FOREIGN KEY ("B") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_UserMainCauses" ADD CONSTRAINT "_UserMainCauses_A_fkey" FOREIGN KEY ("A") REFERENCES "SocialCause"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_UserMainCauses" ADD CONSTRAINT "_UserMainCauses_B_fkey" FOREIGN KEY ("B") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_UserManagedCauses" ADD CONSTRAINT "_UserManagedCauses_A_fkey" FOREIGN KEY ("A") REFERENCES "SocialCause"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_UserManagedCauses" ADD CONSTRAINT "_UserManagedCauses_B_fkey" FOREIGN KEY ("B") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_UserBackgroundTags" ADD CONSTRAINT "_UserBackgroundTags_A_fkey" FOREIGN KEY ("A") REFERENCES "SystemTag"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_UserBackgroundTags" ADD CONSTRAINT "_UserBackgroundTags_B_fkey" FOREIGN KEY ("B") REFERENCES "UserFunctionalProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_UserCoalitionNeeds" ADD CONSTRAINT "_UserCoalitionNeeds_A_fkey" FOREIGN KEY ("A") REFERENCES "SystemTag"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_UserCoalitionNeeds" ADD CONSTRAINT "_UserCoalitionNeeds_B_fkey" FOREIGN KEY ("B") REFERENCES "UserFunctionalProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_UserDevelopedSkills" ADD CONSTRAINT "_UserDevelopedSkills_A_fkey" FOREIGN KEY ("A") REFERENCES "SystemTag"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_UserDevelopedSkills" ADD CONSTRAINT "_UserDevelopedSkills_B_fkey" FOREIGN KEY ("B") REFERENCES "UserFunctionalProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_UserExistentialRisks" ADD CONSTRAINT "_UserExistentialRisks_A_fkey" FOREIGN KEY ("A") REFERENCES "SystemTag"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_UserExistentialRisks" ADD CONSTRAINT "_UserExistentialRisks_B_fkey" FOREIGN KEY ("B") REFERENCES "UserFunctionalProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_UserSoughtWorkTags" ADD CONSTRAINT "_UserSoughtWorkTags_A_fkey" FOREIGN KEY ("A") REFERENCES "SystemTag"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_UserSoughtWorkTags" ADD CONSTRAINT "_UserSoughtWorkTags_B_fkey" FOREIGN KEY ("B") REFERENCES "UserFunctionalProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Hand-carried PostgreSQL CHECK constraints from frozen legacy migration SQL.
-- Prisma schema cannot represent these invariants; retain them in every fresh baseline.
ALTER TABLE "PhenomenaObservation"
  ADD CONSTRAINT "PhenomenaObservation_latitude_check" CHECK ("latitude" IS NULL OR "latitude" BETWEEN -90 AND 90),
  ADD CONSTRAINT "PhenomenaObservation_longitude_check" CHECK ("longitude" IS NULL OR "longitude" BETWEEN -180 AND 180),
  ADD CONSTRAINT "PhenomenaObservation_coordinate_pair_check" CHECK (("latitude" IS NULL) = ("longitude" IS NULL)),
  ADD CONSTRAINT "PhenomenaObservation_interval_check" CHECK ("validFrom" IS NULL OR "validTo" IS NULL OR "validFrom" < "validTo");

ALTER TABLE "PhenomenaGraphNode"
  ADD CONSTRAINT "PhenomenaGraphNode_latitude_check" CHECK ("latitude" IS NULL OR "latitude" BETWEEN -90 AND 90),
  ADD CONSTRAINT "PhenomenaGraphNode_longitude_check" CHECK ("longitude" IS NULL OR "longitude" BETWEEN -180 AND 180),
  ADD CONSTRAINT "PhenomenaGraphNode_coordinate_pair_check" CHECK (("latitude" IS NULL) = ("longitude" IS NULL));

ALTER TABLE "PhenomenaGraphEdge"
  ADD CONSTRAINT "PhenomenaGraphEdge_confidence_check" CHECK ("confidence" IS NULL OR "confidence" BETWEEN 0 AND 1),
  ADD CONSTRAINT "PhenomenaGraphEdge_interval_check" CHECK ("validFrom" IS NULL OR "validTo" IS NULL OR "validFrom" < "validTo"),
  ADD CONSTRAINT "PhenomenaGraphEdge_distinct_endpoint_check" CHECK ("sourceNodeKey" <> "targetNodeKey");

ALTER TABLE "NetworkMembership"
  ADD CONSTRAINT "NetworkMembership_member_xor" CHECK (("communityId" IS NOT NULL) <> ("childNetworkId" IS NOT NULL)),
  ADD CONSTRAINT "NetworkMembership_no_self_nest" CHECK ("childNetworkId" IS NULL OR "childNetworkId" <> "networkId");
