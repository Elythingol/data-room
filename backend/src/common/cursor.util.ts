import { NodeKind } from '@prisma/client';

export interface NodeListCursor {
  kind: NodeKind;
  nameKey: string;
  id: string;
}

export function encodeCursor(cursor: NodeListCursor): string {
  return Buffer.from(JSON.stringify(cursor), 'utf8').toString('base64url');
}

export function decodeCursor(value: string): NodeListCursor {
  try {
    const parsed = JSON.parse(Buffer.from(value, 'base64url').toString('utf8'));
    if (
      typeof parsed !== 'object' ||
      parsed === null ||
      typeof parsed.nameKey !== 'string' ||
      typeof parsed.id !== 'string' ||
      (parsed.kind !== 'FOLDER' && parsed.kind !== 'FILE')
    ) {
      throw new Error('Malformed cursor payload');
    }
    return parsed as NodeListCursor;
  } catch {
    throw new Error('Invalid pagination cursor');
  }
}
