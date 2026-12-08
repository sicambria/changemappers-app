import { Resend } from 'resend';
import type { EmailOptions } from '../types';
import { BaseEmailProvider } from './base';

export class ResendProvider extends BaseEmailProvider {
  private readonly resend: Resend;

  constructor() {
    const apiKey = process.env.RESEND_API_KEY;
    if (!apiKey) {
      throw new Error('RESEND_API_KEY is not configured');
    }
    super();
    this.resend = new Resend(apiKey);
  }

  async send(options: EmailOptions): Promise<void> {
    const { to, subject, html, text, replyTo } = options;

    try {
      const result = await this.resend.emails.send({
        from: this.getSenderEmail(),
        to,
        subject,
        html,
        text,
        replyTo,
      });

      if (result.error) {
        throw new Error(result.error.message);
      }
    } catch (error) {
      this.handleError('Resend', error);
    }
  }

  getName(): string {
    return 'resend';
  }

  // Resend batch endpoint: up to 100 individually-addressed messages per call.
  // Chunked so larger announcement audiences stay within the provider limit.
  override async sendBatch(emails: EmailOptions[]): Promise<void> {
    const CHUNK_SIZE = 100;
    try {
      for (let i = 0; i < emails.length; i += CHUNK_SIZE) {
        const chunk = emails.slice(i, i + CHUNK_SIZE).map((options) => ({
          from: this.getSenderEmail(),
          to: options.to,
          subject: options.subject,
          html: options.html,
          text: options.text,
          replyTo: options.replyTo,
        }));
        const result = await this.resend.batch.send(chunk);
        if (result.error) {
          throw new Error(result.error.message);
        }
      }
    } catch (error) {
      this.handleError('Resend batch', error);
    }
  }
}
