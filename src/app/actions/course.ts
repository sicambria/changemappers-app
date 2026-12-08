'use server';

import { flattenError } from 'zod';
import { revalidateTag } from 'next/cache';
import prisma from '@/lib/prisma';
import { getCurrentUser } from '@/lib/get-current-user';
import crypto from 'node:crypto';
import { runAction } from '@/lib/server-action-wrapper';
import { redactHiddenCardFields } from '@/lib/profile-exposure';
import {
  createCourseSchema,
  editCourseSchema,
  createLessonSchema,
  editLessonSchema,
  type CreateCourseInput,
  type EditCourseInput,
} from '@/lib/validations/course';
import {
  CACHE_TAG_COURSES,
  courseTag,
  courseLessonsTag,
} from '@/lib/cache-tags';
import type { ApiResponse } from '@/types/common';

// ─── COURSE CRUD ───

export async function createCourseAction(input: CreateCourseInput): Promise<ApiResponse<{ id: string; slug: string }>> {
  return runAction('createCourseAction', async () => {
    const auth = await getCurrentUser();
    if (!auth.success || !auth.data) return { success: false, error: 'Unauthorized' };

    const parsed = createCourseSchema.safeParse(input);
    if (!parsed.success) return { success: false, errors: flattenError(parsed.error).fieldErrors };

    const slug = parsed.data.slug || parsed.data.title.toLowerCase().replaceAll(/[^a-z0-9]+/g, '-').replaceAll(/^-/g, '').replaceAll(/-$/g, '').slice(0, 80);
    const course = await prisma.course.create({
      data: {
        title: parsed.data.title,
        // SAFE: non-security jitter for slug uniqueness
        slug: slug + '-' + crypto.randomBytes(2).toString('hex'),
        description: parsed.data.description || null,
        coverImage: parsed.data.coverImage || null,
        status: parsed.data.status ?? 'DRAFT',
        creatorId: auth.data.id,
      },
      select: { id: true, slug: true },
    });

    revalidateTag(CACHE_TAG_COURSES, 'default');
    return { success: true, data: course };
  });
}

export async function editCourseAction(id: string, input: Partial<EditCourseInput>): Promise<ApiResponse<{ id: string }>> {
  return runAction('editCourseAction', async () => {
    const auth = await getCurrentUser();
    if (!auth.success || !auth.data) return { success: false, error: 'Unauthorized' };

    const parsed = editCourseSchema.safeParse({ ...input, id });
    if (!parsed.success) return { success: false, errors: flattenError(parsed.error).fieldErrors };

    const existing = await prisma.course.findUnique({ where: { id }, select: { creatorId: true } });
    if (!existing) return { success: false, error: 'Not found' };
    if (existing.creatorId !== auth.data.id) return { success: false, error: 'Forbidden' };

    await prisma.course.update({
      where: { id },
      data: {
        ...(parsed.data.title !== undefined && { title: parsed.data.title }),
        ...(parsed.data.description !== undefined && { description: parsed.data.description || null }),
        ...(parsed.data.coverImage !== undefined && { coverImage: parsed.data.coverImage || null }),
        ...(parsed.data.status !== undefined && { status: parsed.data.status }),
      },
    });

    revalidateTag(CACHE_TAG_COURSES, 'default');
    revalidateTag(courseTag(id), 'default');
    return { success: true, data: { id } };
  });
}

export async function getCourseBySlugAction(slug: string) {
  return runAction('getCourseBySlugAction', async () => {
    const course = await prisma.course.findUnique({
      where: { slug },
      include: {
        creator: { select: { id: true, name: true, displayName: true, profilePhoto: true, federationSettings: true } },
        modules: {
          orderBy: { order: 'asc' },
          include: {
            lessons: { orderBy: { order: 'asc' }, include: { resources: { orderBy: { order: 'asc' } } } },
          },
        },
        _count: { select: { enrollments: true } },
      },
    });
    if (!course) return { success: false, error: 'Not found' };
    if (course.status === 'PUBLISHED' && !course.isArchived) {
      // AUDIT-20261205-006: clear the card fields the creator hid. Public reads never consult
      // the session, so the creator sees their own public course as everyone else does.
      return { success: true, data: { ...course, creator: redactHiddenCardFields(course.creator) } };
    }
    // Non-public course (DRAFT or ARCHIVED): creator preview only. Every other
    // viewer gets `Not found` (never `Forbidden`) so the slug is not an
    // existence oracle for unpublished content.
    const auth = await getCurrentUser();
    if (auth.success && auth.data && course.creatorId === auth.data.id) {
      return { success: true, data: { ...course, creator: redactHiddenCardFields(course.creator, auth.data.id) } };
    }
    return { success: false, error: 'Not found' };
  });
}

export async function listCoursesAction() {
  return runAction('listCoursesAction', async () => {
    const courses = await prisma.course.findMany({
      where: { status: 'PUBLISHED', isArchived: false },
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: {
        creator: { select: { id: true, name: true, displayName: true, profilePhoto: true, federationSettings: true } },
        _count: { select: { enrollments: true, modules: true } },
      },
    });
    // AUDIT-20261205-006: clear the card fields each creator hid (public read, no session).
    return { success: true, data: courses.map((c) => ({ ...c, creator: redactHiddenCardFields(c.creator) })) };
  });
}

// ─── MODULE CRUD ───

export async function createModuleAction(input: unknown) {
  return runAction('createModuleAction', async () => {
    const auth = await getCurrentUser();
    if (!auth.success || !auth.data) return { success: false, error: 'Unauthorized' };

    const { createModuleSchema } = await import('@/lib/validations/course');
    const parsed = createModuleSchema.safeParse(input);
    if (!parsed.success) return { success: false, errors: flattenError(parsed.error).fieldErrors };

    const course = await prisma.course.findUnique({ where: { id: parsed.data.courseId }, select: { creatorId: true } });
    if (!course) return { success: false, error: 'Course not found' };
    if (course.creatorId !== auth.data.id) return { success: false, error: 'Forbidden' };

    const mod = await prisma.courseModule.create({
      data: { courseId: parsed.data.courseId, title: parsed.data.title, order: parsed.data.order },
      select: { id: true },
    });

    revalidateTag(courseTag(parsed.data.courseId), 'default');
    revalidateTag(courseLessonsTag(parsed.data.courseId), 'default');
    return { success: true, data: mod };
  });
}

export async function editModuleAction(input: unknown) {
  return runAction('editModuleAction', async () => {
    const auth = await getCurrentUser();
    if (!auth.success || !auth.data) return { success: false, error: 'Unauthorized' };

    const { editModuleSchema } = await import('@/lib/validations/course');
    const parsed = editModuleSchema.safeParse(input);
    if (!parsed.success) return { success: false, errors: flattenError(parsed.error).fieldErrors };

    const mod = await prisma.courseModule.findUnique({ where: { id: parsed.data.id }, include: { course: { select: { creatorId: true, id: true } } } });
    if (!mod) return { success: false, error: 'Not found' };
    if (mod.course.creatorId !== auth.data.id) return { success: false, error: 'Forbidden' };

    await prisma.courseModule.update({
      where: { id: parsed.data.id },
      data: {
        ...(parsed.data.title !== undefined && { title: parsed.data.title }),
        ...(parsed.data.order !== undefined && { order: parsed.data.order }),
      },
    });

    revalidateTag(courseTag(mod.course.id), 'default');
    return { success: true, data: { id: parsed.data.id } };
  });
}

export async function deleteModuleAction(id: string) {
  return runAction('deleteModuleAction', async () => {
    const auth = await getCurrentUser();
    if (!auth.success || !auth.data) return { success: false, error: 'Unauthorized' };

    const mod = await prisma.courseModule.findUnique({ where: { id }, include: { course: { select: { creatorId: true, id: true } } } });
    if (!mod) return { success: false, error: 'Not found' };
    if (mod.course.creatorId !== auth.data.id) return { success: false, error: 'Forbidden' };

    await prisma.courseModule.delete({ where: { id } });
    revalidateTag(courseTag(mod.course.id), 'default');
    return { success: true, data: { id } };
  });
}

// ─── LESSON CRUD ───

export async function createLessonAction(input: unknown) {
  return runAction('createLessonAction', async () => {
    const auth = await getCurrentUser();
    if (!auth.success || !auth.data) return { success: false, error: 'Unauthorized' };

    const parsed = createLessonSchema.safeParse(input);
    if (!parsed.success) return { success: false, errors: flattenError(parsed.error).fieldErrors };

    const mod = await prisma.courseModule.findUnique({ where: { id: parsed.data.moduleId }, include: { course: { select: { creatorId: true, id: true } } } });
    if (!mod) return { success: false, error: 'Module not found' };
    if (mod.course.creatorId !== auth.data.id) return { success: false, error: 'Forbidden' };

    const slug = parsed.data.slug || parsed.data.title.toLowerCase().replaceAll(/[^a-z0-9]+/g, '-').replaceAll(/^-/g, '').replaceAll(/-$/g, '').slice(0, 80);
    const lesson = await prisma.lesson.create({
      data: {
        moduleId: parsed.data.moduleId,
        title: parsed.data.title,
        // SAFE: non-security jitter for slug uniqueness
        slug: slug + '-' + crypto.randomBytes(2).toString('hex'),
        content: parsed.data.content || null,
        order: parsed.data.order,
        videoLinks: parsed.data.videoLinks ?? [],
        rdgSlugs: parsed.data.rdgSlugs ?? [],
        canvasId: parsed.data.canvasId || null,
        reflectionPromptId: parsed.data.reflectionPromptId || null,
      },
      select: { id: true, slug: true },
    });

    revalidateTag(courseTag(mod.course.id), 'default');
    revalidateTag(courseLessonsTag(mod.course.id), 'default');
    return { success: true, data: lesson };
  });
}

export async function editLessonAction(input: unknown) {
  return runAction('editLessonAction', async () => {
    const auth = await getCurrentUser();
    if (!auth.success || !auth.data) return { success: false, error: 'Unauthorized' };

    const parsed = editLessonSchema.safeParse(input);
    if (!parsed.success) return { success: false, errors: flattenError(parsed.error).fieldErrors };

    const lesson = await prisma.lesson.findUnique({ where: { id: parsed.data.id }, include: { module: { include: { course: { select: { creatorId: true, id: true } } } } } });
    if (!lesson) return { success: false, error: 'Not found' };
    if (lesson.module.course.creatorId !== auth.data.id) return { success: false, error: 'Forbidden' };

    await prisma.lesson.update({
      where: { id: parsed.data.id },
      data: {
        ...(parsed.data.title !== undefined && { title: parsed.data.title }),
        ...(parsed.data.content !== undefined && { content: parsed.data.content || null }),
        ...(parsed.data.order !== undefined && { order: parsed.data.order }),
        ...(parsed.data.videoLinks !== undefined && { videoLinks: parsed.data.videoLinks }),
        ...(parsed.data.rdgSlugs !== undefined && { rdgSlugs: parsed.data.rdgSlugs }),
        ...(parsed.data.canvasId !== undefined && { canvasId: parsed.data.canvasId || null }),
        ...(parsed.data.reflectionPromptId !== undefined && { reflectionPromptId: parsed.data.reflectionPromptId || null }),
      },
    });

    revalidateTag(courseTag(lesson.module.course.id), 'default');
    return { success: true, data: { id: parsed.data.id } };
  });
}

export async function deleteLessonAction(id: string) {
  return runAction('deleteLessonAction', async () => {
    const auth = await getCurrentUser();
    if (!auth.success || !auth.data) return { success: false, error: 'Unauthorized' };

    const lesson = await prisma.lesson.findUnique({ where: { id }, include: { module: { include: { course: { select: { creatorId: true, id: true } } } } } });
    if (!lesson) return { success: false, error: 'Not found' };
    if (lesson.module.course.creatorId !== auth.data.id) return { success: false, error: 'Forbidden' };

    await prisma.lesson.delete({ where: { id } });
    revalidateTag(courseTag(lesson.module.course.id), 'default');
    return { success: true, data: { id } };
  });
}

// ─── ENROLLMENT & PROGRESS ───

// Enrollment preconditions: the course must be published and unarchived, and an
// explicitly-sent cohort must belong to that course. Extracted so the action
// body stays inside the complexity budget.
async function resolveEnrollableCourse(courseId: string, cohortId?: string) {
  const course = await prisma.course.findUnique({ where: { id: courseId }, select: { id: true, status: true, isArchived: true } });
  if (course?.status !== 'PUBLISHED' || course?.isArchived) return { error: 'Course not available' as const };

  if (cohortId) {
    const cohort = await prisma.cohort.findUnique({ where: { id: cohortId }, select: { courseId: true } });
    if (cohort?.courseId !== courseId) return { error: 'Invalid cohort' as const };
  }
  return { course };
}

export async function enrollAction(input: unknown) {
  return runAction('enrollAction', async () => {
    const auth = await getCurrentUser();
    if (!auth.success || !auth.data) return { success: false, error: 'Unauthorized' };

    const { enrollSchema } = await import('@/lib/validations/course');
    const parsed = enrollSchema.safeParse(input);
    if (!parsed.success) return { success: false, errors: flattenError(parsed.error).fieldErrors };

    const resolved = await resolveEnrollableCourse(parsed.data.courseId, parsed.data.cohortId);
    if ('error' in resolved) return { success: false, error: resolved.error };

    const existing = await prisma.enrollment.findUnique({ where: { courseId_userId: { courseId: parsed.data.courseId, userId: auth.data.id } }, select: { id: true } });
    if (existing) return { success: true, data: { id: existing.id } };

    const enrollment = await prisma.enrollment.create({
      data: { courseId: parsed.data.courseId, userId: auth.data.id, cohortId: parsed.data.cohortId || null },
      select: { id: true },
    });

    revalidateTag(courseTag(parsed.data.courseId), 'default');
    return { success: true, data: enrollment };
  });
}

export async function markLessonCompleteAction(input: unknown) {
  return runAction('markLessonCompleteAction', async () => {
    const auth = await getCurrentUser();
    if (!auth.success || !auth.data) return { success: false, error: 'Unauthorized' };

    const { markLessonCompleteSchema } = await import('@/lib/validations/course');
    const parsed = markLessonCompleteSchema.safeParse(input);
    if (!parsed.success) return { success: false, errors: flattenError(parsed.error).fieldErrors };

    const enrollment = await prisma.enrollment.findUnique({ where: { id: parsed.data.enrollmentId }, select: { userId: true, courseId: true } });
    if (!enrollment || enrollment.userId !== auth.data.id) return { success: false, error: 'Forbidden' };

    const lesson = await prisma.lesson.findUnique({ where: { id: parsed.data.lessonId }, select: { id: true, module: { select: { courseId: true } } } });
    if (!lesson || lesson.module.courseId !== enrollment.courseId) return { success: false, error: 'Forbidden' };

    await prisma.lessonProgress.upsert({
      where: { enrollmentId_lessonId: { enrollmentId: parsed.data.enrollmentId, lessonId: parsed.data.lessonId } },
      create: { enrollmentId: parsed.data.enrollmentId, lessonId: parsed.data.lessonId, completedAt: new Date() },
      update: { completedAt: new Date() },
    });

    return { success: true, data: { id: parsed.data.lessonId } };
  });
}

// ─── CERTIFICATE ───

export async function issueCertificateAction(input: unknown) {
  return runAction('issueCertificateAction', async () => {
    const auth = await getCurrentUser();
    if (!auth.success || !auth.data) return { success: false, error: 'Unauthorized' };

    const { issueCertificateSchema } = await import('@/lib/validations/course');
    const parsed = issueCertificateSchema.safeParse(input);
    if (!parsed.success) return { success: false, errors: flattenError(parsed.error).fieldErrors };

    const { courseId, userId } = parsed.data;
    if (userId !== auth.data.id) return { success: false, error: 'Forbidden' };

    const enrollment = await prisma.enrollment.findUnique({ where: { courseId_userId: { courseId, userId } }, select: { id: true } });
    if (!enrollment) return { success: false, error: 'Not enrolled' };

    const existing = await prisma.certificate.findUnique({ where: { courseId_userId: { courseId, userId } }, select: { id: true } });
    if (existing) return { success: true, data: { id: existing.id } };

    // Completion gate: every lesson in the course must have a completed
    // progress row for this enrollment. Checked after idempotency so
    // pre-fix certificate holders can still re-request their certificate.
    // ALLOW_UNPAGINATED_ADMIN_QUERY(2027-05-15,@reviewmax-route-coverage-cadence) — bounded by course size (author-controlled lesson set, ids only); a take cap would undercount lessons and wrongly refuse certificates.
    const lessons = await prisma.lesson.findMany({ where: { module: { courseId } }, select: { id: true } });
    if (lessons.length === 0) return { success: false, error: 'Complete all lessons before requesting a certificate' };
    const lessonIds = lessons.map((lesson) => lesson.id);
    const completed = await prisma.lessonProgress.count({
      where: { enrollmentId: enrollment.id, lessonId: { in: lessonIds }, completedAt: { not: null } },
    });
    if (completed < lessonIds.length) return { success: false, error: 'Complete all lessons before requesting a certificate' };

    const cert = await prisma.certificate.create({ data: { courseId, userId }, select: { id: true } });
    return { success: true, data: cert };
  });
}

// ─── COHORT ───

export async function createCohortAction(input: unknown) {
  return runAction('createCohortAction', async () => {
    const auth = await getCurrentUser();
    if (!auth.success || !auth.data) return { success: false, error: 'Unauthorized' };

    const { createCohortSchema } = await import('@/lib/validations/course');
    const parsed = createCohortSchema.safeParse(input);
    if (!parsed.success) return { success: false, errors: flattenError(parsed.error).fieldErrors };

    const course = await prisma.course.findUnique({ where: { id: parsed.data.courseId }, select: { creatorId: true } });
    if (!course) return { success: false, error: 'Course not found' };
    if (course.creatorId !== auth.data.id) return { success: false, error: 'Forbidden' };

    const cohort = await prisma.cohort.create({
      data: { courseId: parsed.data.courseId, name: parsed.data.name, startDate: parsed.data.startDate, capacity: parsed.data.capacity },
      select: { id: true },
    });
    return { success: true, data: cohort };
  });
}

// ─── ASSIGNMENT ───

export async function createAssignmentAction(input: unknown) {
  return runAction('createAssignmentAction', async () => {
    const auth = await getCurrentUser();
    if (!auth.success || !auth.data) return { success: false, error: 'Unauthorized' };

    const { createAssignmentSchema } = await import('@/lib/validations/course');
    const parsed = createAssignmentSchema.safeParse(input);
    if (!parsed.success) return { success: false, errors: flattenError(parsed.error).fieldErrors };

    const lesson = await prisma.lesson.findUnique({ where: { id: parsed.data.lessonId }, include: { module: { include: { course: { select: { creatorId: true } } } } } });
    if (!lesson) return { success: false, error: 'Lesson not found' };
    if (lesson.module.course.creatorId !== auth.data.id) return { success: false, error: 'Forbidden' };

    const assignment = await prisma.assignment.create({
      data: { lessonId: parsed.data.lessonId, title: parsed.data.title, description: parsed.data.description || null, type: parsed.data.type, rubric: parsed.data.rubric || null },
      select: { id: true },
    });
    return { success: true, data: assignment };
  });
}

export async function submitAssignmentAction(input: unknown) {
  return runAction('submitAssignmentAction', async () => {
    const auth = await getCurrentUser();
    if (!auth.success || !auth.data) return { success: false, error: 'Unauthorized' };

    const { submitAssignmentSchema } = await import('@/lib/validations/course');
    const parsed = submitAssignmentSchema.safeParse(input);
    if (!parsed.success) return { success: false, errors: flattenError(parsed.error).fieldErrors };

    const enrollment = await prisma.enrollment.findUnique({ where: { id: parsed.data.enrollmentId }, select: { userId: true, courseId: true } });
    if (!enrollment || enrollment.userId !== auth.data.id) return { success: false, error: 'Forbidden' };

    const assignment = await prisma.assignment.findUnique({
      where: { id: parsed.data.assignmentId },
      select: { id: true, lesson: { select: { module: { select: { courseId: true } } } } },
    });
    if (!assignment || assignment.lesson.module.courseId !== enrollment.courseId) return { success: false, error: 'Forbidden' };

    const submission = await prisma.submission.upsert({
      where: { assignmentId_enrollmentId: { assignmentId: parsed.data.assignmentId, enrollmentId: parsed.data.enrollmentId } },
      create: { assignmentId: parsed.data.assignmentId, enrollmentId: parsed.data.enrollmentId, content: parsed.data.content, status: 'SUBMITTED', submittedAt: new Date() },
      update: { content: parsed.data.content, status: 'SUBMITTED', submittedAt: new Date() },
      select: { id: true },
    });
    return { success: true, data: submission };
  });
}

export async function reviewSubmissionAction(input: unknown) {
  return runAction('reviewSubmissionAction', async () => {
    const auth = await getCurrentUser();
    if (!auth.success || !auth.data) return { success: false, error: 'Unauthorized' };

    const { reviewSubmissionSchema } = await import('@/lib/validations/course');
    const parsed = reviewSubmissionSchema.safeParse(input);
    if (!parsed.success) return { success: false, errors: flattenError(parsed.error).fieldErrors };

    const submission = await prisma.submission.findUnique({ where: { id: parsed.data.submissionId }, include: { assignment: { include: { lesson: { include: { module: { include: { course: { select: { creatorId: true } } } } } } } } } });
    if (!submission) return { success: false, error: 'Not found' };
    if (submission.assignment.lesson.module.course.creatorId !== auth.data.id) return { success: false, error: 'Forbidden' };

    await prisma.submission.update({
      where: { id: parsed.data.submissionId },
      data: {
        status: parsed.data.status,
        feedback: parsed.data.feedback || null,
        score: parsed.data.score ?? null,
        reviewedAt: new Date(),
      },
    });
    return { success: true, data: { id: parsed.data.submissionId } };
  });
}

// ─── LESSON RESOURCE ───

export async function createLessonResourceAction(input: unknown) {
  return runAction('createLessonResourceAction', async () => {
    const auth = await getCurrentUser();
    if (!auth.success || !auth.data) return { success: false, error: 'Unauthorized' };

    const { createLessonResourceSchema } = await import('@/lib/validations/course');
    const parsed = createLessonResourceSchema.safeParse(input);
    if (!parsed.success) return { success: false, errors: flattenError(parsed.error).fieldErrors };

    const lesson = await prisma.lesson.findUnique({ where: { id: parsed.data.lessonId }, include: { module: { include: { course: { select: { creatorId: true } } } } } });
    if (!lesson) return { success: false, error: 'Lesson not found' };
    if (lesson.module.course.creatorId !== auth.data.id) return { success: false, error: 'Forbidden' };

    const res = await prisma.lessonResource.create({
      data: { lessonId: parsed.data.lessonId, title: parsed.data.title, url: parsed.data.url, type: parsed.data.type, order: parsed.data.order },
      select: { id: true },
    });
    return { success: true, data: res };
  });
}

