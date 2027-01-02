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
};
