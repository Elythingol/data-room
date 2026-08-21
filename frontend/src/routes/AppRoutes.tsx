import { Routes, Route } from 'react-router';
import { ProtectedRoute } from './ProtectedRoute';
import { PublicOnlyRoute } from './PublicOnlyRoute';
import { RootRedirectPage } from '../pages/RootRedirectPage';
import { LoginPage } from '../pages/LoginPage';
import { ForgotPasswordPage } from '../pages/ForgotPasswordPage';
import { AuthConfirmPage } from '../pages/AuthConfirmPage';
import { AuthRecoveryPage } from '../pages/AuthRecoveryPage';
import { DataRoomHomePage } from '../pages/DataRoomHomePage';
import { SharedDataRoomPage } from '../pages/SharedDataRoomPage';
import { FolderPage } from '../pages/FolderPage';
import { FileViewerPage } from '../pages/FileViewerPage';
import { SettingsPage } from '../pages/SettingsPage';
import { PublicResolvePage } from '../pages/PublicResolvePage';
import { PublicRootPage } from '../pages/PublicRootPage';
import { PublicFolderPage } from '../pages/PublicFolderPage';
import { PublicFileViewerPage } from '../pages/PublicFileViewerPage';
import { NotFoundPage } from '../pages/NotFoundPage';

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<RootRedirectPage />} />

      <Route
        path="/login"
        element={
          <PublicOnlyRoute>
            <LoginPage />
          </PublicOnlyRoute>
        }
      />
      <Route
        path="/forgot-password"
        element={
          <PublicOnlyRoute>
            <ForgotPasswordPage />
          </PublicOnlyRoute>
        }
      />
      <Route path="/auth/confirm" element={<AuthConfirmPage />} />
      <Route path="/auth/recovery" element={<AuthRecoveryPage />} />

      <Route
        path="/data-rooms"
        element={
          <ProtectedRoute>
            <DataRoomHomePage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/data-rooms/:dataRoomId"
        element={
          <ProtectedRoute>
            <SharedDataRoomPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/data-rooms/:dataRoomId/folders/:folderId"
        element={
          <ProtectedRoute>
            <FolderPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/files/:fileId"
        element={
          <ProtectedRoute>
            <FileViewerPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/settings"
        element={
          <ProtectedRoute>
            <SettingsPage />
          </ProtectedRoute>
        }
      />

      <Route path="/public/:token" element={<PublicResolvePage />} />
      <Route path="/public/:token/root" element={<PublicRootPage />} />
      <Route path="/public/:token/folders/:nodeId" element={<PublicFolderPage />} />
      <Route path="/public/:token/files/:nodeId" element={<PublicFileViewerPage />} />

      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
