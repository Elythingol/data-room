import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC_KEY = 'isPublic';

/** Marks a route as exempt from the global Supabase auth guard (health checks, public-link reads). */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
