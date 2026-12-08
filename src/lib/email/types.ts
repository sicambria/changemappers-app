export interface EmailOptions {
  to: string;
  subject: string;
  html: string;
  text?: string;
  replyTo?: string;
}

export interface EmailProvider {
  send(options: EmailOptions): Promise<void>;
  /**
   * Bulk path: individually-addressed messages in as few provider calls
   * as possible (privacy-safe — never BCC). Providers without a native batch API
   * inherit the sequential default from BaseEmailProvider.
   */
  sendBatch(emails: EmailOptions[]): Promise<void>;
  getName(): string;
}

export type EmailProviderType = 'local' | 'resend' | 'brevo' | 'mailgun' | 'smtp';

export interface SendEmailResult {
  success: boolean;
  messageId?: string;
  error?: string;
}
