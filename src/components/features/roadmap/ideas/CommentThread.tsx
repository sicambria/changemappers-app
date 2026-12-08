'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Trash2Icon, SendIcon, Loader2Icon } from 'lucide-react';
import { getIdeaComments, addIdeaComment, deleteIdeaComment } from '@/app/actions/idea-post';
import { IDEA_LIMITS } from '@/lib/validations/idea-post';
import { authorDisplayName, type IdeaCommentItem } from './types';

interface CommentThreadProps {
  ideaPostId: string;
  currentUserId: string;
  isAdmin: boolean;
}

function CommentComposer({ ideaPostId, onAdded }: Readonly<{
  ideaPostId: string; onAdded: (comment: IdeaCommentItem) => void;
}>) {
  const { t } = useTranslation('roadmap');
  const [draft, setDraft] = useState('');
  const [isSending, setIsSending] = useState(false);

  const handleAdd = async () => {
    const content = draft.trim();
    if (!content || isSending) return;
    setIsSending(true);
    try {
      const result = await addIdeaComment({ ideaPostId, content });
      if (result.success) {
        onAdded(result.data as IdeaCommentItem);
        setDraft('');
      } else {
        toast.error(result.error || t('ideas.commentFailed'));
      }
    } catch {
      toast.error(t('ideas.commentFailed'));
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className="flex items-center gap-2">
      <input
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter') handleAdd(); }}
        maxLength={IDEA_LIMITS.comment}
        placeholder={t('ideas.commentPlaceholder')}
        className="flex-1 rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-emerald-500"
      />
      <button
        type="button"
        onClick={handleAdd}
        disabled={isSending || !draft.trim()}
        aria-label={t('ideas.submitComment')}
        className="rounded-lg bg-emerald-600 p-2 text-white disabled:opacity-50 hover:bg-emerald-700"
      >
        <SendIcon className="h-4 w-4" />
      </button>
    </div>
  );
}
function CommentRow({ comment, canDelete, disabled, onDelete }: Readonly<{
  comment: IdeaCommentItem; canDelete: boolean; disabled: boolean; onDelete: () => void;
}>) {
  const { t, i18n } = useTranslation('roadmap');
  return (
    <div className="flex items-start justify-between gap-3 rounded-lg bg-gray-50 dark:bg-gray-800/50 px-3 py-2">
      <div className="min-w-0">
        <p className="text-xs font-semibold text-gray-700 dark:text-gray-300">
          {authorDisplayName(comment.user, t('ideas.anonymous'))}
          <span className="ml-2 font-normal text-gray-400">
            {new Date(comment.createdAt).toLocaleDateString(i18n.resolvedLanguage)}
          </span>
        </p>
        <p className="whitespace-pre-wrap break-words text-sm text-gray-600 dark:text-gray-400">{comment.content}</p>
      </div>
      {canDelete && (
        <button type="button" onClick={onDelete} disabled={disabled} aria-label={t('ideas.deleteComment')} className="shrink-0 text-gray-400 hover:text-red-500 disabled:opacity-50">
          <Trash2Icon className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}

export function CommentThread({ ideaPostId, currentUserId, isAdmin }: Readonly<CommentThreadProps>) {
  const { t } = useTranslation('roadmap');
  const translateRef = useRef(t);
  useEffect(() => { translateRef.current = t; });
  const [comments, setComments] = useState<IdeaCommentItem[]>([]);
  // Total thread size from the action; the banner derives from it live so
  // local add/delete keeps it exact (truncated = total exceeds shown).
  // Legacy shape: responses without totalCount leave this null — the banner
  // stays hidden and local add/delete keep it hidden (fail-safe: no disclosure
  // claim is made rather than a wrong one).
  const [total, setTotal] = useState<number | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isDeletingId, setIsDeletingId] = useState<string | null>(null);
  // Synchronous guard: state closes over the render snapshot, so two
  // dispatches in the same tick would both see null. The ref flips
  // immediately; the state mirrors it for the disabled affordance.
  const isDeletingRef = useRef(false);
  const fetchGenerationRef = useRef(0);

  const fetchComments = useCallback(async () => {
    // Latest-request-wins: a slow response must not overwrite a newer one.
    const generation = ++fetchGenerationRef.current;
    setIsLoading(true);
    try {
      const result = await getIdeaComments(ideaPostId);
      if (generation !== fetchGenerationRef.current) return;
      if (result.success) {
        const list = result.data as IdeaCommentItem[];
        setComments(list);
        setTotal(result.totalCount ?? null);
      }
      else toast.error(result.error || translateRef.current('ideas.fetchFailed'));
    } catch {
      if (generation !== fetchGenerationRef.current) return;
      toast.error(translateRef.current('ideas.fetchFailed'));
    } finally {
      if (generation === fetchGenerationRef.current) setIsLoading(false);
    }
  }, [ideaPostId]);

  useEffect(() => { fetchComments(); }, [fetchComments]);

  const handleAdded = useCallback((comment: IdeaCommentItem) => {
    setComments((prev) => [...prev, comment]);
    setTotal((prev) => (prev == null ? prev : prev + 1));
  }, []);

  const handleDelete = async (commentId: string) => {
    if (isDeletingRef.current) return;
    isDeletingRef.current = true;
    setIsDeletingId(commentId);
    try {
      const result = await deleteIdeaComment(commentId);
      if (result.success) {
        setComments((prev) => prev.filter((c) => c.id !== commentId));
        setTotal((prev) => (prev == null ? prev : Math.max(0, prev - 1)));
      }
      else toast.error(result.error || t('ideas.commentDeleteFailed'));
    } catch {
      toast.error(t('ideas.commentDeleteFailed'));
    } finally {
      isDeletingRef.current = false;
      setIsDeletingId(null);
    }
  };

  return (
    <div className="mt-4 space-y-3 border-t border-gray-100 dark:border-gray-800 pt-4">
      {(() => {
        if (isLoading) return <div className="flex justify-center py-4"><Loader2Icon className="h-5 w-5 animate-spin text-gray-400" /></div>;
        if (comments.length === 0) return <p className="text-center text-sm text-gray-400">{t('ideas.noComments')}</p>;
        return (
          <>
            {total != null && total > comments.length && (
              <p className="text-center text-xs text-gray-400">
                {t('ideas.commentsTruncated', { shown: comments.length, total })}
              </p>
            )}
            {comments.map((c) => (
              <CommentRow key={c.id} comment={c} canDelete={isAdmin || c.userId === currentUserId} disabled={isDeletingId !== null} onDelete={() => handleDelete(c.id)} />
            ))}
          </>
        );
      })()}
      <CommentComposer ideaPostId={ideaPostId} onAdded={handleAdded} />
    </div>
  );
}
