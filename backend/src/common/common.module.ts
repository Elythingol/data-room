import { Global, Module } from '@nestjs/common';
import { supabaseAdminClientProvider, supabasePublicClientProvider } from './supabase.providers';
import { SUPABASE_ADMIN_CLIENT, SUPABASE_PUBLIC_CLIENT } from './supabase.tokens';

@Global()
@Module({
  providers: [supabasePublicClientProvider, supabaseAdminClientProvider],
  exports: [SUPABASE_PUBLIC_CLIENT, SUPABASE_ADMIN_CLIENT],
})
export class CommonModule {}
