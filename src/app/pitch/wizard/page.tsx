import fs from 'node:fs';
import path from 'node:path';
import { redirect } from 'next/navigation';
import { getLocale } from '@/lib/get-locale';
import { getCurrentUser } from '@/lib/get-current-user';
import { listRegenerativeGoalsAction } from '@/app/actions/pitch';
import { getCauses } from '@/app/actions/causes';
import type { PatternSummary } from '@/lib/pitch/pattern-recommendations';
import PitchWizardShell from '@/components/features/pitch/wizard/PitchWizardShell';

function loadPatternSummaries(lang: string): PatternSummary[] {
  for (const candidate of [lang, 'en']) {
    try {
      const raw = fs.readFileSync(path.join(process.cwd(), 'docs', 'data', candidate, 'grassroots-change-patterns.json'), 'utf8');
      const parsed = JSON.parse(raw) as PatternSummary[];
      return parsed.map(({ id, abbr, name, definition, bestContext, mechanism }) => ({ id, abbr, name, definition, bestContext, mechanism }));
    } catch {
      // Fall through to the English catalogue; an empty list simply hides the recommendations card.
    }
  }
  return [];
}

export default async function PitchWizardPage() {
  const auth = await getCurrentUser();
  if (!auth.success || !auth.data) {
    redirect('/login?redirect=/pitch/wizard');
  }

  const [rdgResult, causesResult] = await Promise.all([
    listRegenerativeGoalsAction(),
    getCauses(),
  ]);

  const rdgOptions = rdgResult.success ? rdgResult.data : [];
  const causeSlugs = causesResult && 'data' in causesResult && Array.isArray(causesResult.data)
    ? causesResult.data.map((c: { slug: string }) => c.slug).filter(Boolean)
    : [];
  const rdgKeys = rdgOptions.map(r => r.key);
  const tagSuggestions = [...new Set([...rdgKeys, ...causeSlugs])];
  const patterns = loadPatternSummaries(await getLocale());

  return (
    <main className="min-h-screen bg-white dark:bg-gray-950 px-4 py-12">
      <div className="max-w-3xl mx-auto">
        <PitchWizardShell rdgOptions={rdgOptions} tagSuggestions={tagSuggestions} patterns={patterns} />
      </div>
    </main>
  );
}
