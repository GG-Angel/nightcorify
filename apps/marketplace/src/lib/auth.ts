import { betterAuth } from 'better-auth';
import { prismaAdapter } from 'better-auth/adapters/prisma';
import { nextCookies } from 'better-auth/next-js';
import { after } from 'next/server';
import { sendEmail } from '@/lib/email';
import { prisma } from '@/lib/prisma';

export const auth = betterAuth({
  database: prismaAdapter(prisma, { provider: 'postgresql' }),
  emailAndPassword: { enabled: true, requireEmailVerification: true },
  emailVerification: {
    sendOnSignIn: true,
    autoSignInAfterVerification: true,
    sendVerificationEmail: ({ user, url }) => {
      after(() =>
        sendEmail({
          to: user.email,
          subject: 'Verify your email for Nightcorify',
          text: `Open this link to verify your email address:\n\n${url}\n\nThe link works for one hour. If you did not create a Nightcorify account, ignore this email.`,
        }),
      );

      return Promise.resolve();
    },
  },
  plugins: [nextCookies()],
});
