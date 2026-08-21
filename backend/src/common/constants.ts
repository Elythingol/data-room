export const ZERO_UUID = '00000000-0000-0000-0000-000000000000';

export const MAX_FOLDER_DEPTH = 10;
export const MAX_DIRECT_FILES_PER_FOLDER = 250;
export const MAX_DIRECT_FOLDERS_PER_FOLDER = 25;
export const MAX_ACTIVE_FOLDERS_PER_OWNER = 1000;

export const MAX_FILE_SIZE_BYTES = 26_214_400; // 25 MiB
export const ALLOWED_MEDIA_TYPE = 'application/pdf';

/**
 * Total stored bytes one account may hold across every Data Room it owns.
 * 150 MiB, matching the 1024-based units the rest of the app displays.
 */
export const MAX_ACCOUNT_STORAGE_BYTES = 157_286_400n;

export const MAX_UPLOAD_BATCH = 10;

export const DEFAULT_PAGE_SIZE = 50;
export const SEARCH_RESULT_CAP = 50;

export const STORAGE_BUCKET = 'data-room-files';

export const UPLOAD_SESSION_TTL_MS = 15 * 60 * 1000; // 15 minutes
export const VIEW_URL_TTL_SECONDS = 60; // short-lived signed view URL

export const DEFAULT_DATA_ROOM_NAME = 'My Data Room';
