function requiredEnv(name: string): string {
  const value = process.env[name];

  if (!value) {
    throw new Error(`${name} is not set`);
  }

  return value;
}

export const env = {
  databaseUrl: requiredEnv('DATABASE_URL'),

  resendApiKey: requiredEnv('RESEND_API_KEY'),
  resendEmailFrom: requiredEnv('RESEND_EMAIL_FROM'),

  googleClientId: requiredEnv('GOOGLE_CLIENT_ID'),
  googleClientSecret: requiredEnv('GOOGLE_CLIENT_SECRET'),

  discordClientId: requiredEnv('DISCORD_CLIENT_ID'),
  discordClientSecret: requiredEnv('DISCORD_CLIENT_SECRET'),

  githubClientId: requiredEnv('GITHUB_CLIENT_ID'),
  githubClientSecret: requiredEnv('GITHUB_CLIENT_SECRET'),
};
