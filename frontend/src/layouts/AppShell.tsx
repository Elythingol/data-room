import type { ReactNode } from 'react';
import { AppBar, Box, Button, Toolbar, Typography } from '@mui/material';
import { Link as RouterLink } from 'react-router';
import { ThemeModeToggle } from '../components/ThemeModeToggle';
import { SearchBar } from '../features/search/SearchBar';
import { supabase } from '../api/supabase-client';

const APP_BAR_HEIGHT = 64;

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <Box sx={{ minHeight: '100vh', bgcolor: 'background.default' }}>
      <AppBar
        position="fixed"
        color="inherit"
        elevation={0}
        sx={{ borderBottom: '1px solid', borderColor: 'divider' }}
      >
        <Toolbar sx={{ gap: 3, height: APP_BAR_HEIGHT }}>
          <Typography
            variant="h6"
            component={RouterLink}
            to="/data-rooms"
            sx={{ textDecoration: 'none', color: 'text.primary', fontWeight: 700, flexShrink: 0 }}
          >
            Data Room
          </Typography>
          <Box sx={{ flexGrow: 1, display: 'flex', justifyContent: 'center' }}>
            <SearchBar />
          </Box>
          <ThemeModeToggle />
          <Button component={RouterLink} to="/settings" size="small">
            Settings
          </Button>
          <Button size="small" onClick={() => supabase.auth.signOut()}>
            Sign out
          </Button>
        </Toolbar>
      </AppBar>
      <Box component="main" sx={{ pt: `${APP_BAR_HEIGHT}px` }}>
        {children}
      </Box>
    </Box>
  );
}
