function required(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing required env var: ${name}`);
  return v;
}

function optional(name: string): string | undefined {
  return process.env[name] || undefined;
}

export function getAppUrl() {
  return (
    optional("APP_URL") ||
    optional("NEXTAUTH_URL") ||
    "http://localhost:3000"
  ).replace(/\/$/, "");
}

export const env = {
  databaseUrl: () => optional("DATABASE_URL"),
  nextAuthSecret: () => optional("NEXTAUTH_SECRET"),
  appUrl: getAppUrl,
  groqApiKey: () => optional("GROQ_API_KEY"),
  geminiApiKey: () => optional("GEMINI_API_KEY"),
  cloudflareAccountId: () => optional("CLOUDFLARE_ACCOUNT_ID"),
  cloudflareApiToken: () => optional("CLOUDFLARE_API_TOKEN"),
  metaAppId: () => optional("META_APP_ID"),
  metaAppSecret: () => optional("META_APP_SECRET"),
  metaRedirectUri: () =>
    optional("META_REDIRECT_URI") || `${getAppUrl()}/api/meta/oauth/callback`,
  metaWebhookVerifyToken: () => optional("META_WEBHOOK_VERIFY_TOKEN"),
  metaGraphVersion: () => optional("META_GRAPH_VERSION") || "v21.0",
  telegramBotToken: () => optional("TELEGRAM_BOT_TOKEN"),
  resendApiKey: () => optional("RESEND_API_KEY"),
  reportFromEmail: () =>
    optional("REPORT_FROM_EMAIL") || "BrandOps <onboarding@resend.dev>",
  encryptionKey: () => optional("ENCRYPTION_KEY"),
  cronSecret: () => optional("CRON_SECRET"),
  require: required,
};
