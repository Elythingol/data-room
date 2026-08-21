import { Provider } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createClient } from '@supabase/supabase-js';
import { SUPABASE_ADMIN_CLIENT, SUPABASE_PUBLIC_CLIENT } from './supabase.tokens';

/**
 * Public-key client. Used only to verify a caller's bearer token
 * (`auth.getClaims`) — never for storage or admin operations.
 */
export const supabasePublicClientProvider: Provider = {
  provide: SUPABASE_PUBLIC_CLIENT,
  useFactory: (config: ConfigService) =>
    createClient(
      config.getOrThrow<string>('SUPABASE_URL'),
      config.getOrThrow<string>('SUPABASE_PUBLISHABLE_KEY'),
      {
        auth: { persistSession: false, autoRefreshToken: false },
      },
    ),
  inject: [ConfigService],
};

/**
 * Secret/service-role client. Never exposed to the frontend. Used only inside
 * the storage and recovery-link services for signed URLs and admin.generateLink.
 */
export const supabaseAdminClientProvider: Provider = {
  provide: SUPABASE_ADMIN_CLIENT,
  useFactory: (config: ConfigService) =>
    createClient(
      config.getOrThrow<string>('SUPABASE_URL'),
      config.getOrThrow<string>('SUPABASE_SECRET_KEY'),
      {
        auth: { persistSession: false, autoRefreshToken: false },
      },
    ),
  inject: [ConfigService],
};
