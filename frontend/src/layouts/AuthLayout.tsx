import type { ReactNode } from 'react';
import { Box, Paper, Typography } from '@mui/material';
import { ThemeModeToggle } from '../components/ThemeModeToggle';

export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <Box
      sx={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        bgcolor: 'background.default',
        px: 2,
        position: 'relative',
      }}
    >
      <Box sx={{ position: 'absolute', top: 12, right: 12 }}>
        <ThemeModeToggle />
      </Box>
      <Paper elevation={2} sx={{ p: 4, width: '100%', maxWidth: 420 }}>
        <Typography
          variant="h5"
          component="h1"
          sx={{ mb: 3, textAlign: 'center', fontWeight: 700 }}
        >
          Data Room
        </Typography>
        {children}
      </Paper>
    </Box>
  );
}
