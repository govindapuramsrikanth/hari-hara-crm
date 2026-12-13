declare namespace Cloudflare {
  interface Env {
    CRM_LOCAL_SETUP?: string;
    DB?: D1Database;
    BUCKET?: R2Bucket;
  }
}
