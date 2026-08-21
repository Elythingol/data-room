import { Inject, Injectable, Logger } from '@nestjs/common';
import type { SupabaseClient } from '@supabase/supabase-js';
import { randomUUID } from 'node:crypto';
import { STORAGE_BUCKET, VIEW_URL_TTL_SECONDS } from '../common/constants';
import { SUPABASE_ADMIN_CLIENT } from '../common/supabase.tokens';

export interface SignedUploadTarget {
  objectKey: string;
  signedUrl: string;
  token: string;
}

export interface StoredObjectMetadata {
  sizeBytes: number;
  mediaType: string | null;
}

@Injectable()
export class StorageService {
  private readonly logger = new Logger(StorageService.name);

  constructor(@Inject(SUPABASE_ADMIN_CLIENT) private readonly supabase: SupabaseClient) {}

  /** Opaque, UUID-based object key. Never encodes the user-visible name or folder path. */
  buildObjectKey(fileNodeId: string, uploadSessionId: string): string {
    return `objects/${fileNodeId}/${uploadSessionId}.pdf`;
  }

  async createSignedUploadUrl(objectKey: string): Promise<SignedUploadTarget> {
    const { data, error } = await this.supabase.storage
      .from(STORAGE_BUCKET)
      .createSignedUploadUrl(objectKey);
    if (error || !data) {
      this.logger.error(`Failed to create signed upload URL for ${objectKey}: ${error?.message}`);
      throw new Error('Could not reserve a Storage upload URL');
    }
    return { objectKey, signedUrl: data.signedUrl, token: data.token };
  }

  async createSignedViewUrl(
    objectKey: string,
    expiresInSeconds = VIEW_URL_TTL_SECONDS,
  ): Promise<string> {
    const { data, error } = await this.supabase.storage
      .from(STORAGE_BUCKET)
      .createSignedUrl(objectKey, expiresInSeconds);
    if (error || !data) {
      this.logger.error(`Failed to create signed view URL for ${objectKey}: ${error?.message}`);
      throw new Error('Could not issue a Storage view URL');
    }
    return data.signedUrl;
  }

  /** Confirms the uploaded object exists and returns its observed size/type. */
  async getObjectMetadata(objectKey: string): Promise<StoredObjectMetadata | null> {
    const lastSlash = objectKey.lastIndexOf('/');
    const dir = objectKey.slice(0, lastSlash);
    const fileName = objectKey.slice(lastSlash + 1);

    const { data, error } = await this.supabase.storage.from(STORAGE_BUCKET).list(dir, {
      search: fileName,
      limit: 1,
    });
    if (error || !data || data.length === 0) {
      return null;
    }
    const object = data.find((entry) => entry.name === fileName);
    if (!object) return null;
    return {
      sizeBytes: Number(object.metadata?.size ?? 0),
      mediaType: (object.metadata?.mimetype as string | undefined) ?? null,
    };
  }

  async deleteObject(objectKey: string): Promise<void> {
    const { error } = await this.supabase.storage.from(STORAGE_BUCKET).remove([objectKey]);
    if (error) {
      // Documented manual-cleanup path: log and move on, no background retry queue for this MVP.
      this.logger.error(`Failed to delete Storage object ${objectKey}: ${error.message}`);
    }
  }

  newUploadSessionId(): string {
    return randomUUID();
  }
}
