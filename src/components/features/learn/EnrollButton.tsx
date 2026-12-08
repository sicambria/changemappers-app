'use client';

// Course enrollment button for the course detail page.
// Anonymous visitors are sent to login; enrolled learners see a static badge.

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Button } from '@/components/ui';
import { useAuth } from '@/components/providers';
import { enrollAction } from '@/app/actions/course';

export interface EnrollButtonLabels {
  enroll: string;
  enrolled: string;
  failed: string;
}

interface EnrollButtonProps {
  courseId: string;
  enrolled: boolean;
  labels: EnrollButtonLabels;
}

export function EnrollButton({ courseId, enrolled: initiallyEnrolled, labels }: Readonly<EnrollButtonProps>) {
  const router = useRouter();
  const { user } = useAuth();
  const [enrolled, setEnrolled] = useState(initiallyEnrolled);
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (enrolled) {
    return (
      <span className="inline-block rounded-lg bg-emerald-100 px-4 py-2 text-sm font-medium text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200">
        {labels.enrolled}
      </span>
    );
  }

  const handleEnroll = async () => {
    if (!user) {
      router.push('/login');
      return;
    }
    setIsSubmitting(true);
    try {
      const result = await enrollAction({ courseId });
      if (result.success) {
        setEnrolled(true);
        router.refresh();
      } else {
        toast.error(result.error || labels.failed);
      }
    } catch (error) {
      console.error('Enroll error:', error);
      toast.error(labels.failed);
      return; // flow ends here; finally still resets submitting state
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Button onClick={handleEnroll} disabled={isSubmitting} isLoading={isSubmitting}>
      {labels.enroll}
    </Button>
  );
}
