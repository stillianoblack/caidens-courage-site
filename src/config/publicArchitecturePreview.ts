import { ENABLE_DEVELOPMENT_PREVIEWS } from './developmentPreview';

/** Consolidated Academy and Courage Club routes stay on preview builds until creative approval. */
export const ENABLE_PUBLIC_ARCHITECTURE_PREVIEW =
  ENABLE_DEVELOPMENT_PREVIEWS || process.env.NODE_ENV === 'test';
