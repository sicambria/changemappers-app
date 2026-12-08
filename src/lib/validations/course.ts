import { z } from 'zod';
import { isHttpUrl } from '@/lib/url-safety';

export const courseStatusSchema = z.enum(['DRAFT', 'PUBLISHED', 'ARCHIVED']);

export const assignmentTypeSchema = z.enum(['REFLECTION', 'EVIDENCE', 'CAPSTONE', 'PEER_REVIEW', 'QUIZ']);

export const submissionStatusSchema = z.enum(['DRAFT', 'SUBMITTED', 'REVIEWED', 'REVISED']);

const baseCourseSchema = z.object({
  title: z.string().min(3, 'Title is required').max(200),
  slug: z.string().min(3).max(120).regex(/^[a-z0-9-]+$/, 'Slug must be lowercase alphanumeric with hyphens').optional(),
  description: z.string().max(5000).optional().or(z.literal('')),
  coverImage: z.url().refine((v) => isHttpUrl(v), 'Only HTTP or HTTPS URLs are allowed').optional().or(z.literal('')),
  status: courseStatusSchema.default('DRAFT'),
});

export const createCourseSchema = baseCourseSchema;
export const editCourseSchema = baseCourseSchema
  .partial()
  // No `.default()` survives on an edit schema: zod `.partial()` preserves
  // defaults, which would re-inject `status: 'DRAFT'` on a title-only edit
  // and silently unpublish the course. Status is explicit-only here.
  .extend({ id: z.cuid(), status: courseStatusSchema.optional() });

export const createModuleSchema = z.object({
  courseId: z.cuid(),
  title: z.string().min(2).max(200),
  order: z.number().int().nonnegative().default(0),
});

export const editModuleSchema = z.object({
  id: z.cuid(),
  title: z.string().min(2).max(200).optional(),
  order: z.number().int().nonnegative().optional(),
});

export const createLessonSchema = z.object({
  moduleId: z.cuid(),
  title: z.string().min(2).max(200),
  slug: z.string().min(2).max(120).regex(/^[a-z0-9-]+$/, 'Slug must be lowercase alphanumeric with hyphens').optional(),
  content: z.string().max(50000).optional().or(z.literal('')),
  order: z.number().int().nonnegative().default(0),
  videoLinks: z.array(z.string().url().refine((v) => isHttpUrl(v), 'Only HTTP or HTTPS URLs are allowed')).default([]),
  rdgSlugs: z.array(z.string()).default([]),
  canvasId: z.cuid().optional().or(z.literal('')),
  reflectionPromptId: z.string().max(200).optional().or(z.literal('')),
});

export const editLessonSchema = createLessonSchema
  .partial()
  // Same default-stripping as editCourseSchema: an empty lesson edit must be
  // a no-op, not a reset of order/videoLinks/rdgSlugs to their create-time
  // defaults (which would wipe existing links and slugs).
  .extend({
    id: z.cuid(),
    order: z.number().int().nonnegative().optional(),
    videoLinks: z.array(z.string().url().refine((v) => isHttpUrl(v), 'Only HTTP or HTTPS URLs are allowed')).optional(),
    rdgSlugs: z.array(z.string()).optional(),
  });

export const enrollSchema = z.object({
  courseId: z.cuid(),
  cohortId: z.cuid().optional(),
});

export const markLessonCompleteSchema = z.object({
  enrollmentId: z.cuid(),
  lessonId: z.cuid(),
});

export const createLessonResourceSchema = z.object({
  lessonId: z.cuid(),
  title: z.string().min(2).max(200),
  url: z.url().refine((v) => isHttpUrl(v), 'Only HTTP or HTTPS URLs are allowed'),
  type: z.enum(['link', 'pdf', 'video']).default('link'),
  order: z.number().int().nonnegative().default(0),
});

export const createAssignmentSchema = z.object({
  lessonId: z.cuid(),
  title: z.string().min(2).max(200),
  description: z.string().max(2000).optional().or(z.literal('')),
  type: assignmentTypeSchema.default('REFLECTION'),
  rubric: z.string().max(10000).optional().or(z.literal('')),
});

export const submitAssignmentSchema = z.object({
  assignmentId: z.cuid(),
  enrollmentId: z.cuid(),
  content: z.string().min(1).max(20000),
});

export const reviewSubmissionSchema = z.object({
  submissionId: z.cuid(),
  status: submissionStatusSchema,
  feedback: z.string().max(3000).optional().or(z.literal('')),
  score: z.number().int().min(0).max(100).optional(),
});

export const createCohortSchema = z.object({
  courseId: z.cuid(),
  name: z.string().min(2).max(120),
  startDate: z.coerce.date().optional(),
  capacity: z.number().int().positive().optional(),
});

export const issueCertificateSchema = z.object({
  courseId: z.cuid(),
  userId: z.cuid(),
});

export type CreateCourseInput = z.infer<typeof createCourseSchema>;
export type EditCourseInput = z.infer<typeof editCourseSchema>;
export type CreateModuleInput = z.infer<typeof createModuleSchema>;
export type EditModuleInput = z.infer<typeof editModuleSchema>;
export type CreateLessonInput = z.infer<typeof createLessonSchema>;
export type EditLessonInput = z.infer<typeof editLessonSchema>;
export type EnrollInput = z.infer<typeof enrollSchema>;
export type MarkLessonCompleteInput = z.infer<typeof markLessonCompleteSchema>;
export type CreateLessonResourceInput = z.infer<typeof createLessonResourceSchema>;
export type CreateAssignmentInput = z.infer<typeof createAssignmentSchema>;
export type SubmitAssignmentInput = z.infer<typeof submitAssignmentSchema>;
export type ReviewSubmissionInput = z.infer<typeof reviewSubmissionSchema>;
export type CreateCohortInput = z.infer<typeof createCohortSchema>;
export type IssueCertificateInput = z.infer<typeof issueCertificateSchema>;
