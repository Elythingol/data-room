-- CreateIndex
CREATE INDEX "upload_sessions_created_by_status_expires_at_idx" ON "upload_sessions"("created_by", "status", "expires_at");
