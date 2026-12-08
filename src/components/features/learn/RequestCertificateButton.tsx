'use client';

// Certificate request button for the course detail page.
// Issues (or reuses) the learner certificate, then links the PDF download.

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Button } from '@/components/ui';
import { useAuth } from '@/components/providers';
import { issueCertificateAction } from '@/app/actions/course';

export interface RequestCertificateButtonLabels {
  request: string;
  ready: string;
  download: string;
  failed: string;
}

interface RequestCertificateButtonProps {
  courseId: string;
  issued: boolean;
  labels: RequestCertificateButtonLabels;
}

export function RequestCertificateButton({ courseId, issued: initiallyIssued, labels }: Readonly<RequestCertificateButtonProps>) {
  const router = useRouter();
  const { user } = useAuth();
  const [issued, setIssued] = useState(initiallyIssued);
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (issued) {
    return (
      <div className="flex flex-wrap items-center gap-3">
        <span className="inline-block rounded-lg bg-emerald-100 px-4 py-2 text-sm font-medium text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200">
          {labels.ready}
        </span>
        <a
          href={`/api/certificates/${courseId}`}
          className="inline-block rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700"
        >
          {labels.download}
        </a>
      </div>
    );
  }

  const handleRequest = async () => {
    if (!user) {
      router.push('/login');
      return;
    }
    setIsSubmitting(true);
    try {
      const result = await issueCertificateAction({ courseId, userId: user.id });
      if (result.success) {
        setIssued(true);
        router.refresh();
      } else {
        toast.error(result.error || labels.failed);
      }
    } catch (error) {
      console.error('Certificate request error:', error);
      toast.error(labels.failed);
      return; // flow ends here; finally still resets submitting state
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Button onClick={handleRequest} disabled={isSubmitting} isLoading={isSubmitting} variant="outline">
      {labels.request}
    </Button>
  );
}
