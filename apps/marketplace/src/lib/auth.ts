import { betterAuth } from 'better-auth';
import { prismaAdapter } from 'better-auth/adapters/prisma';
import { nextCookies } from 'better-auth/next-js';
import { sendEmailAfterResponse } from '@/lib/email';
import { env } from '@/lib/env';
import { prisma } from '@/lib/prisma';

export const auth = betterAuth({
  database: prismaAdapter(prisma, { provider: 'postgresql' }),
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: true,
    revokeSessionsOnPasswordReset: true,
    sendResetPassword: ({ user, url }) =>
      sendEmailAfterResponse({
        to: user.email,
        subject: 'Reset your Nightcorify password',
        text: `Open this link to choose a new password:\n\n${url}\n\nThe link works for one hour. If you did not ask to reset your password, ignore this email. Your password has not changed.`,
      }),
  },
  emailVerification: {
    sendOnSignIn: true,
    autoSignInAfterVerification: true,
    sendVerificationEmail: ({ user, url }) =>
      sendEmailAfterResponse({
        to: user.email,
        subject: 'Verify your email for Nightcorify',
        text: `Open this link to verify your email address:\n\n${url}\n\nThe link works for one hour. If you did not create a Nightcorify account, ignore this email.`,
      }),
  },
  account: { encryptOAuthTokens: true },
  socialProviders: {
    google: {
      clientId: env.googleClientId,
      clientSecret: env.googleClientSecret,
      requireEmailVerification: true,
    },
    discord: {
      clientId: env.discordClientId,
      clientSecret: env.discordClientSecret,
      requireEmailVerification: true,
    },
    github: {
      clientId: env.githubClientId,
      clientSecret: env.githubClientSecret,
      requireEmailVerification: true,
    },
  },
  plugins: [nextCookies()],
});
