import { getCourseBySlugAction } from '@/app/actions/course';
import { getCurrentUser } from '@/lib/get-current-user';
import { getServerTranslation } from '@/lib/server-i18n';
import prisma from '@/lib/prisma';
import { notFound } from 'next/navigation';
import { EnrollButton } from '@/components/features/learn/EnrollButton';
import { RequestCertificateButton } from '@/components/features/learn/RequestCertificateButton';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const result = await getCourseBySlugAction(slug);
  const title = result.success && result.data ? result.data.title : 'Course';
  return { title: `${title} | Changemappers` };
}

export default async function CourseDetailPage({ params }: Readonly<{ params: Promise<{ slug: string }> }>) {
  const { slug } = await params;
  const result = await getCourseBySlugAction(slug);
  if (!result.success || !result.data) notFound();
  const course = result.data;
  const { t } = await getServerTranslation('course');

  const auth = await getCurrentUser();
  const enrollment = auth.success && auth.data
    ? await prisma.enrollment.findUnique({
        where: { courseId_userId: { courseId: course.id, userId: auth.data.id } },
        select: { id: true },
      })
    : null;
  const certificate = enrollment && auth.success && auth.data
    ? await prisma.certificate.findUnique({
        where: { courseId_userId: { courseId: course.id, userId: auth.data.id } },
        select: { id: true },
      })
    : null;

  return (
    <main className="mx-auto max-w-4xl px-4 py-8">
      <h1 className="text-2xl font-bold">{course.title}</h1>
      {course.description && <p className="mt-2 text-gray-600 dark:text-gray-400">{course.description}</p>}
      <p className="mt-2 text-sm text-gray-500">{course._count.enrollments} enrolled · {course.modules.length} modules</p>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <EnrollButton
          courseId={course.id}
          enrolled={!!enrollment}
          labels={{ enroll: t('enroll'), enrolled: t('enrolled'), failed: t('enrollFailed') }}
        />
        {enrollment && (
          <RequestCertificateButton
            courseId={course.id}
            issued={!!certificate}
            labels={{
              request: t('requestCertificate'),
              ready: t('certificateReady'),
              download: t('downloadCertificate'),
              failed: t('certificateFailed'),
            }}
          />
        )}
      </div>

      <section className="mt-8 space-y-6">
        {course.modules.map((m: { id: string; title: string; lessons: Array<{ id: string; slug: string; title: string }> }) => (
          <div key={m.id} className="rounded-xl border border-gray-200 p-4 dark:border-gray-800">
            <h2 className="text-lg font-semibold">{m.title}</h2>
            <ul className="mt-2 space-y-1">
              {m.lessons.map((l: { id: string; slug: string; title: string }) => (
                <li key={l.id}>
                  <a href={`/courses/${course.slug}/modules/${m.id}/lessons/${l.slug}`} className="text-emerald-600 hover:underline">
                    {l.title}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>
    </main>
  );
}
