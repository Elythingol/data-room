import { createTheme } from '@mui/material/styles';

export const theme = createTheme({
  cssVariables: { colorSchemeSelector: 'data' },
  colorSchemes: {
    light: {
      palette: {
        primary: { main: '#2454FF' },
        background: { default: '#F6F7FB', paper: '#FFFFFF' },
      },
    },
    dark: {
      palette: {
        primary: { main: '#AAB4FF' },
        background: { default: '#12131A', paper: '#1B1D27' },
        text: { primary: '#F4F5FA', secondary: '#C3C6D4' },
      },
    },
  },
  shape: { borderRadius: 8 },
  typography: {
    fontFamily: [
      '-apple-system',
      'BlinkMacSystemFont',
      '"Segoe UI"',
      'Roboto',
      'Helvetica',
      'Arial',
      'sans-serif',
    ].join(','),
  },
  components: {
    MuiButton: {
      defaultProps: { disableElevation: true },
      styleOverrides: { root: { textTransform: 'none' } },
    },
  },
});
