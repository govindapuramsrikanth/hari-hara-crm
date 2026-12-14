declare namespace Cloudflare {
  interface Env {
    CRM_LOCAL_SETUP?: string;
    OPENAI_API_KEY?: string;
    BREVO_API_KEY?: string;
    RECOVERY_FROM?: string;
    DB?: D1Database;
    BUCKET?: R2Bucket;
  }
}
