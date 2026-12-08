import Link from 'next/link';
import { GraduationCapIcon, ArrowRightIcon, BookOpenIcon } from 'lucide-react';
import { getServerTranslation } from '@/lib/server-i18n';
import { listCoursesAction } from '@/app/actions/course';

export const dynamic = 'force-dynamic';

export async function generateMetadata() {
  return {
    title: `Courses | Changemappers`,
    description: 'Online courses for changemakers',
  };
}

type CourseCard = {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  coverImage: string | null;
  _count: { modules: number; enrollments: number };
};

export default async function CoursesPage() {
  const result = await listCoursesAction();
  const courses: CourseCard[] = result.success && result.data ? result.data : [];
  const { t } = await getServerTranslation('course');
  const title = t('title') === 'title' ? 'Courses' : t('title');

  return (
    <div className="min-h-screen bg-gradient-to-br from-teal-50/50 via-white to-emerald-50/30">
      <main className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="mb-12 text-center">
          <div className="mb-6 inline-flex items-center gap-2 rounded-full bg-teal-100 px-4 py-1.5 text-sm font-medium text-teal-700">
            <GraduationCapIcon className="h-4 w-4" />
            {t('heroBadge')}
          </div>
          <h1 className="mb-4 text-4xl font-extrabold tracking-tight text-gray-900 sm:text-5xl">{title}</h1>
          <p className="mx-auto max-w-2xl text-lg text-gray-600">{t('description')}</p>
        </div>

        {courses.length === 0 ? (
          <div className="mx-auto max-w-md rounded-2xl border border-gray-200 bg-white p-8 text-center">
            <BookOpenIcon className="mx-auto h-10 w-10 text-gray-300" />
            <p className="mt-4 text-gray-500">{t('noCourses')}</p>
          </div>
        ) : (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {courses.map((c) => (
              <Link
                key={c.id}
                href={`/courses/${c.slug}`}
                className="group flex flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white transition-all duration-200 hover:border-teal-300 hover:shadow-md"
              >
                {c.coverImage ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={c.coverImage} alt={c.title} className="h-40 w-full object-cover" />
                ) : (
                  <div className="flex h-40 w-full items-center justify-center bg-teal-50">
                    <GraduationCapIcon className="h-12 w-12 text-teal-200" />
                  </div>
                )}
                <div className="flex flex-1 flex-col p-5">
                  <h2 className="font-bold text-gray-900 transition-colors group-hover:text-teal-700">{c.title}</h2>
                  {c.description && <p className="mt-1 line-clamp-2 text-sm leading-relaxed text-gray-500">{c.description}</p>}
                  <div className="mt-auto flex items-center justify-between gap-2 pt-4">
                    <p className="text-xs text-gray-500">
                      {t('statsLine', { modules: c._count.modules, enrolled: c._count.enrollments })}
                    </p>
                    <span className="inline-flex flex-shrink-0 items-center gap-1 text-sm font-medium text-teal-700">
                      {t('viewCourse')}
                      <ArrowRightIcon className="h-4 w-4" />
                    </span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
