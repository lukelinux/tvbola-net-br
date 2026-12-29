/// <reference types="astro/client" />

interface ImportMetaEnv {
  readonly PUBLIC_SITE_MODE?: 'preview' | 'production';
  readonly INDEX_ELIGIBLE?: string;
  readonly ALLOW_MISSING_CONTENT?: string;
}
interface ImportMeta {
  readonly env: ImportMetaEnv;
}
