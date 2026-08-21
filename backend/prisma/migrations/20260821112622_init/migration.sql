-- CreateEnum
CREATE TYPE "NodeKind" AS ENUM ('FOLDER', 'FILE');

-- CreateEnum
CREATE TYPE "FileStatus" AS ENUM ('PENDING', 'UPLOADING', 'READY', 'FAILED');

-- CreateEnum
CREATE TYPE "UploadSessionStatus" AS ENUM ('PENDING', 'COMPLETED', 'FAILED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "ShareSubjectType" AS ENUM ('USER', 'LINK');

-- CreateEnum
CREATE TYPE "ShareRole" AS ENUM ('VIEWER', 'EDITOR');

-- CreateEnum
CREATE TYPE "RecoveryStatus" AS ENUM ('REQUESTED', 'SUPERSEDED', 'COMPLETED', 'DELIVERY_FAILED');

-- CreateTable
CREATE TABLE "app_users" (
    "id" UUID NOT NULL,
    "display_name" TEXT,
    "email" TEXT NOT NULL,
    "email_key" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "app_users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "auth_recovery_requests" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID,
    "email_hash" TEXT NOT NULL,
    "provider_token_hash" TEXT NOT NULL,
    "status" "RecoveryStatus" NOT NULL DEFAULT 'REQUESTED',
    "requested_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "superseded_at" TIMESTAMP(3),
    "completed_at" TIMESTAMP(3),

    CONSTRAINT "auth_recovery_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "data_rooms" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "owner_user_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "is_default" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "data_rooms_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "nodes" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "data_room_id" UUID NOT NULL,
    "parent_node_id" UUID,
    "kind" "NodeKind" NOT NULL,
    "name" TEXT NOT NULL,
    "name_key" TEXT NOT NULL,
    "blocks_inherited_shares" BOOLEAN NOT NULL DEFAULT false,
    "created_by" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "nodes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "file_objects" (
    "node_id" UUID NOT NULL,
    "bucket" TEXT NOT NULL DEFAULT 'data-room-files',
    "object_key" TEXT NOT NULL,
    "media_type" TEXT NOT NULL,
    "size_bytes" BIGINT NOT NULL,
    "checksum" TEXT,
    "status" "FileStatus" NOT NULL DEFAULT 'PENDING',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "file_objects_pkey" PRIMARY KEY ("node_id")
);

-- CreateTable
CREATE TABLE "upload_sessions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "file_node_id" UUID NOT NULL,
    "created_by" UUID NOT NULL,
    "expected_size" BIGINT NOT NULL,
    "expected_type" TEXT NOT NULL,
    "status" "UploadSessionStatus" NOT NULL DEFAULT 'PENDING',
    "expires_at" TIMESTAMP(3) NOT NULL,
    "completed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "upload_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "share_grants" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "data_room_id" UUID NOT NULL,
    "scope_node_id" UUID,
    "subject_type" "ShareSubjectType" NOT NULL,
    "recipient_user_id" UUID,
    "token_hash" TEXT,
    "role" "ShareRole" NOT NULL DEFAULT 'VIEWER',
    "expires_at" TIMESTAMP(3),
    "revoked_at" TIMESTAMP(3),
    "created_by" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "share_grants_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "folder_stats" (
    "folder_node_id" UUID NOT NULL,
    "direct_file_count" INTEGER NOT NULL DEFAULT 0,
    "direct_folder_count" INTEGER NOT NULL DEFAULT 0,
    "descendant_file_count" INTEGER NOT NULL DEFAULT 0,
    "descendant_folder_count" INTEGER NOT NULL DEFAULT 0,
    "descendant_size_bytes" BIGINT NOT NULL DEFAULT 0,
    "revision" INTEGER NOT NULL DEFAULT 0,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "folder_stats_pkey" PRIMARY KEY ("folder_node_id")
);

-- CreateTable
CREATE TABLE "data_room_stats" (
    "data_room_id" UUID NOT NULL,
    "direct_file_count" INTEGER NOT NULL DEFAULT 0,
    "direct_folder_count" INTEGER NOT NULL DEFAULT 0,
    "descendant_file_count" INTEGER NOT NULL DEFAULT 0,
    "descendant_folder_count" INTEGER NOT NULL DEFAULT 0,
    "descendant_size_bytes" BIGINT NOT NULL DEFAULT 0,
    "revision" INTEGER NOT NULL DEFAULT 0,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "data_room_stats_pkey" PRIMARY KEY ("data_room_id")
);

-- CreateTable
CREATE TABLE "owner_usage" (
    "owner_user_id" UUID NOT NULL,
    "active_folder_count" INTEGER NOT NULL DEFAULT 0,
    "revision" INTEGER NOT NULL DEFAULT 0,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "owner_usage_pkey" PRIMARY KEY ("owner_user_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "app_users_email_key_key" ON "app_users"("email_key");

-- CreateIndex
CREATE UNIQUE INDEX "auth_recovery_requests_provider_token_hash_key" ON "auth_recovery_requests"("provider_token_hash");

-- CreateIndex
CREATE INDEX "auth_recovery_requests_user_id_requested_at_idx" ON "auth_recovery_requests"("user_id", "requested_at" DESC);

-- CreateIndex
CREATE INDEX "auth_recovery_requests_email_hash_requested_at_idx" ON "auth_recovery_requests"("email_hash", "requested_at" DESC);

-- CreateIndex
CREATE INDEX "data_rooms_owner_user_id_created_at_id_idx" ON "data_rooms"("owner_user_id", "created_at" DESC, "id");

-- CreateIndex
CREATE INDEX "nodes_data_room_id_parent_node_id_kind_name_key_id_idx" ON "nodes"("data_room_id", "parent_node_id", "kind", "name_key", "id");

-- CreateIndex
CREATE INDEX "nodes_parent_node_id_idx" ON "nodes"("parent_node_id");

-- CreateIndex
CREATE UNIQUE INDEX "nodes_id_data_room_id_key" ON "nodes"("id", "data_room_id");

-- CreateIndex
CREATE UNIQUE INDEX "file_objects_object_key_key" ON "file_objects"("object_key");

-- CreateIndex
CREATE INDEX "upload_sessions_status_expires_at_idx" ON "upload_sessions"("status", "expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "share_grants_token_hash_key" ON "share_grants"("token_hash");

-- CreateIndex
CREATE INDEX "share_grants_recipient_user_id_data_room_id_scope_node_id_idx" ON "share_grants"("recipient_user_id", "data_room_id", "scope_node_id");

-- AddForeignKey
ALTER TABLE "auth_recovery_requests" ADD CONSTRAINT "auth_recovery_requests_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "app_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "data_rooms" ADD CONSTRAINT "data_rooms_owner_user_id_fkey" FOREIGN KEY ("owner_user_id") REFERENCES "app_users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "nodes" ADD CONSTRAINT "nodes_data_room_id_fkey" FOREIGN KEY ("data_room_id") REFERENCES "data_rooms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "nodes" ADD CONSTRAINT "nodes_parent_node_id_data_room_id_fkey" FOREIGN KEY ("parent_node_id", "data_room_id") REFERENCES "nodes"("id", "data_room_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "nodes" ADD CONSTRAINT "nodes_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "app_users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "file_objects" ADD CONSTRAINT "file_objects_node_id_fkey" FOREIGN KEY ("node_id") REFERENCES "nodes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "upload_sessions" ADD CONSTRAINT "upload_sessions_file_node_id_fkey" FOREIGN KEY ("file_node_id") REFERENCES "nodes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "upload_sessions" ADD CONSTRAINT "upload_sessions_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "app_users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "share_grants" ADD CONSTRAINT "share_grants_data_room_id_fkey" FOREIGN KEY ("data_room_id") REFERENCES "data_rooms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "share_grants" ADD CONSTRAINT "share_grants_scope_node_id_fkey" FOREIGN KEY ("scope_node_id") REFERENCES "nodes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "share_grants" ADD CONSTRAINT "share_grants_recipient_user_id_fkey" FOREIGN KEY ("recipient_user_id") REFERENCES "app_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "share_grants" ADD CONSTRAINT "share_grants_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "app_users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "folder_stats" ADD CONSTRAINT "folder_stats_folder_node_id_fkey" FOREIGN KEY ("folder_node_id") REFERENCES "nodes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "data_room_stats" ADD CONSTRAINT "data_room_stats_data_room_id_fkey" FOREIGN KEY ("data_room_id") REFERENCES "data_rooms"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "owner_usage" ADD CONSTRAINT "owner_usage_owner_user_id_fkey" FOREIGN KEY ("owner_user_id") REFERENCES "app_users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- =====================================================================
-- Hand-authored additions: extensions, expression/partial indexes, and
-- tree-integrity triggers not expressible in the Prisma schema DSL.
-- See docs/technical_decisions/ADR-004-data-room-database-schema.md
-- =====================================================================

-- pg_trgm powers case-insensitive contains search over nodes.name_key.
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- One active sibling name per (data_room, parent-or-root, canonical name).
-- COALESCE maps a NULL parent (root children) to a fixed sentinel UUID so the
-- expression index can treat "no parent" as a single comparable value.
CREATE UNIQUE INDEX "nodes_sibling_name_key" ON "nodes" (
  "data_room_id",
  COALESCE("parent_node_id", '00000000-0000-0000-0000-000000000000'::uuid),
  "name_key"
);

-- GIN trigram index for global, case-insensitive contains matching (FUNCTION-002).
CREATE INDEX "nodes_name_key_trgm_idx" ON "nodes" USING GIN ("name_key" gin_trgm_ops);

-- At most one default Data Room per owner.
CREATE UNIQUE INDEX "data_rooms_one_default_per_owner" ON "data_rooms" ("owner_user_id") WHERE "is_default";

-- One active USER grant per (recipient, data room, scope). A later re-share
-- after revocation is still permitted because revoked rows are excluded.
CREATE UNIQUE INDEX "share_grants_active_user_scope_key" ON "share_grants" (
  "recipient_user_id",
  "data_room_id",
  COALESCE("scope_node_id", '00000000-0000-0000-0000-000000000000'::uuid)
) WHERE "subject_type" = 'USER' AND "revoked_at" IS NULL;

-- Tree integrity: parent must be a folder, no self-ancestry, max depth 10.
CREATE OR REPLACE FUNCTION enforce_node_tree_integrity() RETURNS TRIGGER AS $$
DECLARE
  parent_kind "NodeKind";
  ancestor_depth INT := 0;
  cur UUID;
BEGIN
  IF NEW.parent_node_id IS NOT NULL THEN
    SELECT kind INTO parent_kind FROM nodes WHERE id = NEW.parent_node_id;
    IF parent_kind IS NULL THEN
      RAISE EXCEPTION 'Parent node % does not exist', NEW.parent_node_id;
    END IF;
    IF parent_kind <> 'FOLDER' THEN
      RAISE EXCEPTION 'Parent node % is not a folder', NEW.parent_node_id;
    END IF;

    cur := NEW.parent_node_id;
    WHILE cur IS NOT NULL LOOP
      IF cur = NEW.id THEN
        RAISE EXCEPTION 'A folder cannot become its own ancestor';
      END IF;
      ancestor_depth := ancestor_depth + 1;
      IF ancestor_depth > 20 THEN
        RAISE EXCEPTION 'Node hierarchy exceeded a safety bound; possible cycle';
      END IF;
      SELECT parent_node_id INTO cur FROM nodes WHERE id = cur;
    END LOOP;

    IF ancestor_depth + 1 > 10 THEN
      RAISE EXCEPTION 'Folders can be nested at most 10 levels deep';
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_nodes_tree_integrity
BEFORE INSERT OR UPDATE OF parent_node_id ON nodes
FOR EACH ROW EXECUTE FUNCTION enforce_node_tree_integrity();

-- Cross-table type rules: file_objects only for FILE nodes, folder_stats only for FOLDER nodes.
CREATE OR REPLACE FUNCTION enforce_file_object_node_kind() RETURNS TRIGGER AS $$
DECLARE
  node_kind "NodeKind";
BEGIN
  SELECT kind INTO node_kind FROM nodes WHERE id = NEW.node_id;
  IF node_kind IS NULL THEN
    RAISE EXCEPTION 'Node % does not exist', NEW.node_id;
  END IF;
  IF node_kind <> 'FILE' THEN
    RAISE EXCEPTION 'file_objects row requires a FILE node';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_file_objects_kind_check
BEFORE INSERT ON file_objects
FOR EACH ROW EXECUTE FUNCTION enforce_file_object_node_kind();

CREATE OR REPLACE FUNCTION enforce_folder_stats_node_kind() RETURNS TRIGGER AS $$
DECLARE
  node_kind "NodeKind";
BEGIN
  SELECT kind INTO node_kind FROM nodes WHERE id = NEW.folder_node_id;
  IF node_kind IS NULL THEN
    RAISE EXCEPTION 'Node % does not exist', NEW.folder_node_id;
  END IF;
  IF node_kind <> 'FOLDER' THEN
    RAISE EXCEPTION 'folder_stats row requires a FOLDER node';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_folder_stats_kind_check
BEFORE INSERT ON folder_stats
FOR EACH ROW EXECUTE FUNCTION enforce_folder_stats_node_kind();
