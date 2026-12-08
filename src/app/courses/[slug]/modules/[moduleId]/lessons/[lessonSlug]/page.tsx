import { getCourseBySlugAction } from '@/app/actions/course';
import { getCurrentUser } from '@/lib/get-current-user';
import { sanitizeLessonContent } from '@/lib/lesson-content';
import { getServerTranslation } from '@/lib/server-i18n';
import prisma from '@/lib/prisma';
import { VideoEmbed } from '@/components/ui/VideoEmbed';
import { MarkCompleteButton } from '@/components/features/learn/MarkCompleteButton';
import { safeExternalHref } from '@/lib/url-safety';
import Link from 'next/link';
import { notFound } from 'next/navigation';

export const dynamic = 'force-dynamic';

async function getLearnerProgress(courseId: string, lessonId: string) {
  const auth = await getCurrentUser();
  const enrollment = auth.success && auth.data
    ? await prisma.enrollment.findUnique({
        where: { courseId_userId: { courseId, userId: auth.data.id } },
        select: { id: true },
      })
    : null;
  const progress = enrollment
    ? await prisma.lessonProgress.findUnique({
        where: { enrollmentId_lessonId: { enrollmentId: enrollment.id, lessonId } },
        select: { completedAt: true },
      })
    : null;
  return { enrollment, progress };
}

function LessonCrossLinks({ rdgSlugs, canvasId, reflectionPromptId }: Readonly<{
  rdgSlugs?: string[];
  canvasId?: string | null;
  reflectionPromptId?: string | null;
}>) {
  if (!rdgSlugs?.length && !canvasId && !reflectionPromptId) return null;
  return (
    <section className="mt-6 rounded-xl border border-gray-200 p-4 dark:border-gray-800">
      <h2 className="text-lg font-semibold">Cross-links</h2>
      <div className="mt-2 flex flex-wrap gap-2">
        {rdgSlugs?.map((slug: string) => (
          <span key={slug} className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-medium text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200">
            {slug}
          </span>
        ))}
        {canvasId && (
          <Link href={`/canvas/${canvasId}`} className="rounded-full bg-blue-100 px-3 py-1 text-xs font-medium text-blue-800 hover:underline dark:bg-blue-900/40 dark:text-blue-200">
            Open canvas
          </Link>
        )}
        {reflectionPromptId && (
          <Link href={`/reflect?prompt=${reflectionPromptId}`} className="rounded-full bg-purple-100 px-3 py-1 text-xs font-medium text-purple-800 hover:underline dark:bg-purple-900/40 dark:text-purple-200">
            Reflect
          </Link>
        )}
        <Link href="/glossary" className="rounded-full bg-gray-100 px-3 py-1 text-xs font-medium text-gray-800 hover:underline dark:bg-gray-800 dark:text-gray-200">
          Glossary
        </Link>
        <Link href="/coach" className="rounded-full bg-amber-100 px-3 py-1 text-xs font-medium text-amber-800 hover:underline dark:bg-amber-900/40 dark:text-amber-200">
          Coaching
        </Link>
        <Link href="/pitch" className="rounded-full bg-rose-100 px-3 py-1 text-xs font-medium text-rose-800 hover:underline dark:bg-rose-900/40 dark:text-rose-200">
          Pitch / Action research
        </Link>
      </div>
    </section>
  );
}

export default async function LessonPage({
  params,
}: Readonly<{
  params: Promise<{ slug: string; moduleId: string; lessonSlug: string }>;
}>) {
  const { slug, moduleId, lessonSlug } = await params;
  const result = await getCourseBySlugAction(slug);
  if (!result.success || !result.data) notFound();
  const course = result.data;
  const mod = course.modules.find((m) => m.id === moduleId);
  const lesson = mod?.lessons.find((l) => l.slug === lessonSlug);
  if (!mod || !lesson) notFound();
  const { t } = await getServerTranslation('course');

  const { enrollment, progress } = await getLearnerProgress(course.id, lesson.id);

  return (
    <main className="mx-auto max-w-3xl px-4 py-8">
      <h1 className="text-2xl font-bold">{lesson.title}</h1>
      {enrollment && (
        <div className="mt-4">
          <MarkCompleteButton
            enrollmentId={enrollment.id}
            lessonId={lesson.id}
            completed={!!progress}
            labels={{ complete: t('markComplete'), completed: t('completed'), failed: t('progressFailed') }}
          />
        </div>
      )}
      <div className="mt-4 space-y-4">
        {lesson.videoLinks?.map((url: string) => (
          <VideoEmbed key={url} embedUrl={url} title={lesson.title} />
        ))}
        {lesson.content && (
          <div
            className="prose dark:prose-invert max-w-none"
            // SAFE: lesson.content is author-supplied HTML with no write-path
            // sanitization — scrubbed at render via sanitizeLessonContent
            // (script/style/iframe/form dropped, links forced noopener).
            dangerouslySetInnerHTML={{ __html: sanitizeLessonContent(lesson.content) }}
          />
        )}
        {lesson.resources?.length > 0 && (
          <section className="mt-6">
            <h2 className="text-lg font-semibold">Resources</h2>
            <ul className="mt-2 space-y-1">
              {lesson.resources.map((r: { id: string; title: string; url: string }) => (
                <li key={r.id}>
                  <a href={safeExternalHref(r.url)} target="_blank" rel="noopener noreferrer" className="text-emerald-600 hover:underline">
                    {r.title}
                  </a>
                </li>
              ))}
            </ul>
          </section>
        )}

        <LessonCrossLinks rdgSlugs={lesson.rdgSlugs} canvasId={lesson.canvasId} reflectionPromptId={lesson.reflectionPromptId} />
      </div>
    </main>
  );
}
