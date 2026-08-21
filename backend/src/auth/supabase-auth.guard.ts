import {
  CanActivate,
  ExecutionContext,
  Inject,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { SupabaseClient } from '@supabase/supabase-js';
import { IS_PUBLIC_KEY } from './public.decorator';
import { SUPABASE_PUBLIC_CLIENT } from '../common/supabase.tokens';
import { BootstrapService } from './bootstrap.service';

@Injectable()
export class SupabaseAuthGuard implements CanActivate {
  private readonly logger = new Logger(SupabaseAuthGuard.name);

  constructor(
    private readonly reflector: Reflector,
    @Inject(SUPABASE_PUBLIC_CLIENT) private readonly supabase: SupabaseClient,
    private readonly bootstrap: BootstrapService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest();
    const authHeader: string | undefined = request.headers.authorization;
    const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : undefined;

    if (!token) {
      throw new UnauthorizedException('Missing bearer token');
    }

    const { data, error } = await this.supabase.auth.getClaims(token);
    if (error || !data?.claims?.sub) {
      throw new UnauthorizedException('Invalid or expired session');
    }

    const userId = data.claims.sub as string;
    const email = (data.claims.email as string | undefined) ?? '';

    await this.bootstrap.ensureProfile(userId, email);

    request.user = { id: userId, email };
    return true;
  }
}
