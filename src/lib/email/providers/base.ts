import type { EmailProvider, EmailOptions } from '../types';

export abstract class BaseEmailProvider implements EmailProvider {
  abstract send(options: EmailOptions): Promise<void>;
  abstract getName(): string;

  // Default bulk path: sequential per-recipient sends. Providers with a native
  // batch endpoint (e.g. Resend) override this with a single-call implementation.
  async sendBatch(emails: EmailOptions[]): Promise<void> {
    for (const options of emails) {
      await this.send(options);
    }
  }

  protected getSenderEmail(): string {
    return process.env.EMAIL_FROM_EMAIL ?? process.env.RESEND_FROM_EMAIL ?? 'noreply@changemappers.example';
  }

  protected formatRecipients(to: string): string {
    return to;
  }

  protected handleError(providerName: string, error: unknown): never {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`${providerName} email failed: ${message}`);
  }
}
