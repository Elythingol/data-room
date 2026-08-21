import { useEffect, useRef, useState } from 'react';
import {
  Box,
  ClickAwayListener,
  IconButton,
  InputAdornment,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Paper,
  Popper,
  TextField,
  Typography,
  CircularProgress,
  Chip,
} from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import ClearIcon from '@mui/icons-material/Close';
import FolderIcon from '@mui/icons-material/Folder';
import PictureAsPdfIcon from '@mui/icons-material/PictureAsPdf';
import { useNavigate } from 'react-router';
import { search as searchApi } from '../../api/search.api';
import { getApiErrorMessage } from '../../api/http-client';
import type { SearchResponse } from '../../types/api';
import { SEARCH_DEBOUNCE_MS, SEARCH_MIN_CHARS } from '../../utils/constants';

type PanelState = 'idle' | 'waiting' | 'loading' | 'results' | 'error';

export function SearchBar() {
  const [query, setQuery] = useState('');
  const [panelState, setPanelState] = useState<PanelState>('idle');
  const [response, setResponse] = useState<SearchResponse | null>(null);
  const [errorMessage, setErrorMessage] = useState('');
  const anchorRef = useRef<HTMLDivElement | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const navigate = useNavigate();

  const qualifies = query.trim().replace(/\s/g, '').length >= SEARCH_MIN_CHARS;

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    abortRef.current?.abort();

    if (!qualifies) {
      setPanelState('idle');
      setResponse(null);
      return;
    }

    setPanelState('waiting');
    debounceRef.current = setTimeout(() => {
      const controller = new AbortController();
      abortRef.current = controller;
      setPanelState('loading');
      searchApi(query, controller.signal)
        .then((data) => {
          setResponse(data);
          setPanelState('results');
        })
        .catch((err) => {
          if (controller.signal.aborted) return;
          setErrorMessage(getApiErrorMessage(err));
          setPanelState('error');
        });
    }, SEARCH_DEBOUNCE_MS);

    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  const closePanel = () => {
    abortRef.current?.abort();
    if (debounceRef.current) clearTimeout(debounceRef.current);
    setPanelState('idle');
    setResponse(null);
  };

  const clear = () => {
    setQuery('');
    closePanel();
  };

  const handleSelect = (item: SearchResponse['items'][number]) => {
    closePanel();
    setQuery('');
    if (item.kind === 'FOLDER') {
      navigate(`/data-rooms/${item.dataRoomId}/folders/${item.nodeId}`);
    } else {
      navigate(`/files/${item.nodeId}`);
    }
  };

  const panelOpen = panelState !== 'idle';

  return (
    <ClickAwayListener onClickAway={closePanel}>
      <Box ref={anchorRef} sx={{ position: 'relative', width: '100%', maxWidth: 560 }}>
        <TextField
          fullWidth
          size="small"
          value={query}
          placeholder="Search files and folders"
          aria-label="Search files and folders"
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') closePanel();
          }}
          slotProps={{
            input: {
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon fontSize="small" />
                </InputAdornment>
              ),
              endAdornment: query && (
                <InputAdornment position="end">
                  <IconButton size="small" aria-label="Clear search" onClick={clear}>
                    <ClearIcon fontSize="small" />
                  </IconButton>
                </InputAdornment>
              ),
            },
          }}
          sx={{ bgcolor: 'background.paper', borderRadius: 1 }}
        />
        <Popper
          open={panelOpen}
          anchorEl={anchorRef.current}
          placement="bottom-start"
          style={{ width: anchorRef.current?.clientWidth, zIndex: 1300 }}
        >
          <Paper elevation={4} sx={{ mt: 1, maxHeight: 420, overflowY: 'auto' }}>
            {panelState === 'waiting' && (
              <Box sx={{ p: 2 }}>
                <Typography variant="body2" color="text.secondary">
                  Searching starts after you stop typing…
                </Typography>
              </Box>
            )}
            {!qualifies && panelState !== 'idle' && (
              <Box sx={{ p: 2 }}>
                <Typography variant="body2" color="text.secondary">
                  Type at least {SEARCH_MIN_CHARS} characters to search.
                </Typography>
              </Box>
            )}
            {panelState === 'loading' && (
              <Box sx={{ p: 2, display: 'flex', alignItems: 'center', gap: 1 }}>
                <CircularProgress size={16} />
                <Typography variant="body2" color="text.secondary">
                  Searching…
                </Typography>
              </Box>
            )}
            {panelState === 'error' && (
              <Box sx={{ p: 2 }}>
                <Typography variant="body2" color="error">
                  {errorMessage}
                </Typography>
              </Box>
            )}
            {panelState === 'results' && response && response.items.length === 0 && (
              <Box sx={{ p: 2 }}>
                <Typography variant="body2" color="text.secondary">
                  No files or folders match this search
                </Typography>
              </Box>
            )}
            {panelState === 'results' && response && response.items.length > 0 && (
              <List dense disablePadding>
                {response.items.map((item) => (
                  <ListItemButton key={item.nodeId} onClick={() => handleSelect(item)}>
                    <ListItemIcon sx={{ minWidth: 36 }}>
                      {item.kind === 'FOLDER' ? (
                        <FolderIcon fontSize="small" />
                      ) : (
                        <PictureAsPdfIcon fontSize="small" />
                      )}
                    </ListItemIcon>
                    <ListItemText
                      primary={
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                          <Typography variant="body2" component="span">
                            {item.name}
                          </Typography>
                          <Chip
                            label={item.kind === 'FOLDER' ? 'Folder' : 'PDF'}
                            size="small"
                            variant="outlined"
                          />
                        </Box>
                      }
                      secondary={`${item.dataRoomName} › ${item.breadcrumb.map((b) => b.name).join(' › ')}`}
                    />
                  </ListItemButton>
                ))}
                {response.truncated && (
                  <Box sx={{ p: 1.5 }}>
                    <Typography variant="caption" color="text.secondary">
                      Showing the first 50 results. Refine your search.
                    </Typography>
                  </Box>
                )}
              </List>
            )}
          </Paper>
        </Popper>
      </Box>
    </ClickAwayListener>
  );
}
