'use server';

import { execFileSync } from 'node:child_process';
import { getCurrentUser } from '@/app/actions/auth';
import { logActionError } from '@/lib/action-logger';

export interface BuildInfo {
  commitHash: string;
  builtAt: string | null;
}

function toIsoOrNull(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString();
}

function tryExec(args: string[]): string | null {
  try {
    return execFileSync('git', args, { encoding: 'utf8', timeout: 5000 }).trim();
  } catch {
    return null;
  }
}

function readGitBuildInfo(): BuildInfo | null {
  const hash = tryExec(['rev-parse', 'HEAD']);
  if (!hash || !/^[0-9a-f]{40}$/.test(hash)) return null;
  const builtAt = toIsoOrNull(tryExec(['log', '-1', '--format=%cI']) ?? undefined)
    ?? toIsoOrNull(process.env.BUILD_TIME);
  return { commitHash: hash, builtAt };
}

export async function getBuildInfoAction(): Promise<BuildInfo> {
  try {
    const userResult = await getCurrentUser();
    if (!userResult.success || !userResult.data?.user?.isAdmin) {
      return { commitHash: 'unknown', builtAt: null };
    }
    const gitInfo = readGitBuildInfo();
    if (gitInfo) return gitInfo;
    const envHash = process.env.SOURCE_COMMIT ?? '';
    if (/^[0-9a-f]{7,40}$/.test(envHash)) {
      return { commitHash: envHash, builtAt: toIsoOrNull(process.env.BUILD_TIME) };
    }
    return { commitHash: 'dev-local', builtAt: null };
  } catch (e: unknown) {
    logActionError('Admin build info error', e);
    return { commitHash: 'dev-local', builtAt: null };
  }
}
