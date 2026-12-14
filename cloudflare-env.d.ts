declare namespace Cloudflare {
  interface Env {
    CRM_LOCAL_SETUP?: string;
    OPENAI_API_KEY?: string;
    DB?: D1Database;
    BUCKET?: R2Bucket;
  }
}
