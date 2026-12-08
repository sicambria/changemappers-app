'use client';

// Lesson completion button for the lesson page.
// Persists progress through markLessonCompleteAction for the owning enrollment.

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Button } from '@/components/ui';
import { useAuth } from '@/components/providers';
import { markLessonCompleteAction } from '@/app/actions/course';

export interface MarkCompleteButtonLabels {
  complete: string;
  completed: string;
  failed: string;
}

interface MarkCompleteButtonProps {
  enrollmentId: string;
  lessonId: string;
  completed: boolean;
  labels: MarkCompleteButtonLabels;
}

export function MarkCompleteButton({ enrollmentId, lessonId, completed: initiallyCompleted, labels }: Readonly<MarkCompleteButtonProps>) {
  const router = useRouter();
  const { user } = useAuth();
  const [completed, setCompleted] = useState(initiallyCompleted);
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (completed) {
    return (
      <span className="inline-block rounded-lg bg-emerald-100 px-4 py-2 text-sm font-medium text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200">
        {labels.completed}
      </span>
    );
  }

  const handleComplete = async () => {
    if (!user) {
      router.push('/login');
      return;
    }
    setIsSubmitting(true);
    try {
      const result = await markLessonCompleteAction({ enrollmentId, lessonId });
      if (result.success) {
        setCompleted(true);
        router.refresh();
      } else {
        toast.error(result.error || labels.failed);
      }
    } catch (error) {
      console.error('Mark-complete error:', error);
      toast.error(labels.failed);
      return; // flow ends here; finally still resets submitting state
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Button onClick={handleComplete} disabled={isSubmitting} isLoading={isSubmitting} variant="secondary">
      {labels.complete}
    </Button>
  );
}
