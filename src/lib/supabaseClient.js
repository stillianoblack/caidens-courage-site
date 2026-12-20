import { createClient } from '@supabase/supabase-js';
import { resolveBrowserSupabaseContext } from './supabaseRuntimeContext';

const supabaseUrl = process.env.REACT_APP_SUPABASE_URL;
const supabaseAnonKey = process.env.REACT_APP_SUPABASE_ANON_KEY;
const runtimeContext = resolveBrowserSupabaseContext();

const hasSupabaseEnv = Boolean(
  supabaseUrl &&
    supabaseAnonKey &&
    (
      (supabaseUrl.startsWith('https://') && supabaseUrl.includes('.supabase.co')) ||
      (process.env.REACT_APP_LOCAL_SUPABASE_ISOLATED === 'true' &&
        (supabaseUrl.startsWith('http://127.0.0.1') || supabaseUrl.startsWith('http://localhost')))
    ) &&
    runtimeContext.valid,
);

if (process.env.NODE_ENV === 'development') {
  console.log('SUPABASE_CONFIG_READY', hasSupabaseEnv);
  if (!hasSupabaseEnv) {
    console.warn(
      '[LOCAL_DATA_DEBUG] Supabase env missing. Localhost may not show production data. Set REACT_APP_SUPABASE_URL and REACT_APP_SUPABASE_ANON_KEY in .env.local.',
    );
  }
}

/** @type {import('@supabase/supabase-js').SupabaseClient | null} */
export const supabase = hasSupabaseEnv ? createClient(supabaseUrl, supabaseAnonKey) : null;

export function isSupabaseConfigured() {
  return supabase !== null;
}

/** True when REACT_APP_SUPABASE_URL + REACT_APP_SUPABASE_ANON_KEY are present and valid. */
export function isSupabaseConfigReady() {
  return hasSupabaseEnv;
}
