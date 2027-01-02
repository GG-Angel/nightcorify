import { after } from 'next/server';
import { Resend } from 'resend';
import { env } from '@/lib/env';

interface Email {
  to: string;
  subject: string;
  text: string;
}

const resend = new Resend(env.resendApiKey);

async function sendEmail(email: Email): Promise<void> {
  const { error } = await resend.emails.send({ from: env.resendEmailFrom, ...email });

  if (error) {
    throw new Error(`Resend rejected the email: ${error.message}`);
  }
}

export function sendEmailAfterResponse(email: Email): Promise<void> {
  after(() => sendEmail(email));

  return Promise.resolve();
}
