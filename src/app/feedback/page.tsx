import type { Metadata } from 'next';
import { FeedbackPageClient } from './FeedbackPageClient';

export const metadata: Metadata = {
  title: 'Feedback | Changemappers',
  description: 'Share what you like or what could be better on Changemappers.',
};

export default function FeedbackPage() {
  return <FeedbackPageClient />;
}
