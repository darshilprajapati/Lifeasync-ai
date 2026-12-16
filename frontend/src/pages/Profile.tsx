import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Box,
  Typography,
  TextField,
  Button,
  Grid,
  Stack,
  Avatar,
  Chip,
  MenuItem,
  Select,
  FormControl,
  InputLabel,
  CircularProgress,
  IconButton,
  Tooltip,
  Switch
} from '@mui/material';
import PhotoCameraIcon from '@mui/icons-material/PhotoCamera';
import DeleteIcon from '@mui/icons-material/Delete';
import SaveIcon from '@mui/icons-material/Save';
import PersonIcon from '@mui/icons-material/Person';
import QueryStatsIcon from '@mui/icons-material/QueryStats';
import PaletteIcon from '@mui/icons-material/Palette';
import LightModeIcon from '@mui/icons-material/LightMode';
import DarkModeIcon from '@mui/icons-material/DarkMode';
import ViewInArIcon from '@mui/icons-material/ViewInAr';
import CropSquareIcon from '@mui/icons-material/CropSquare';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import LocationOnIcon from '@mui/icons-material/LocationOn';
import EmojiEventsIcon from '@mui/icons-material/EmojiEvents';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import PageWrapper from '../components/PageWrapper';
import LogoLoader from '../components/LogoLoader';
import apiClient from '../api/apiClient';
import { useAuth } from '../context/AuthContext';
import { useThemeSystem, type DesignSystem, type ThemeMode } from '../context/ThemeContext';
import { useNotification } from '../context/NotificationContext';
import { trackAction } from '../utils/analytics';
import { TiltCard } from '../components/modern3d/TiltCard';
import { getAllCountries, getStatesOfCountry, normalizeCity, type LocationCountry, type LocationState } from '../utils/locationData';

interface Dictionary<T> {
  [key: string]: T;
}

const Profile: React.FC = () => {
  const { user, updateUser } = useAuth();
  const { designSystem, setDesignSystem, mode, setMode, creativeCursorEffect, setCreativeCursorEffect, isCreativeCursorSupported } = useThemeSystem();
  const { notify } = useNotification();

  // Account details state
  const [fullName, setFullName] = useState(user?.fullName || '');
  const [email] = useState(user?.email || '');
  const [profilePhoto, setProfilePhoto] = useState<string | null>(user?.profilePhoto || null);
  const [savingProfile, setSavingProfile] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  // Location state
  const [country, setCountry] = useState(user?.country || '');
  const [state, setState] = useState(user?.state || '');
  const [city, setCity] = useState(user?.city || '');
  const [savingLocation, setSavingLocation] = useState(false);

  const allCountries = useMemo(() => getAllCountries(), []);
  const availableStates = useMemo(() => getStatesOfCountry(country), [country]);

  const isDark = mode === 'dark';
  const isProf = designSystem === 'professional';

  // Appearance preference state
  const [prefDesign, setPrefDesign] = useState<DesignSystem>(designSystem);
  const [prefMode, setPrefMode] = useState<ThemeMode>(mode);

  // General & Stats state
  const [stats, setStats] = useState<Dictionary<number>>({});
  const [cumulativeScore, setCumulativeScore] = useState<number>(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setPrefDesign(designSystem);
    setPrefMode(mode);
  }, [designSystem, mode]);

  const fetchProfileData = useCallback(async () => {
    try {
      setLoading(true);
      const [statsRes, scoreRes] = await Promise.all([
        apiClient.get('/api/auth/profile/stats'),
        apiClient.get('/api/lifescore/cumulative').catch(() => null)
      ]);

      if (statsRes.data.isSuccess) {
        setStats(statsRes.data.data);
      }
      if (scoreRes && scoreRes.data?.isSuccess) {
        setCumulativeScore(scoreRes.data.data);
      }
    } catch (err: any) {
      notify.error(err.response?.data?.message || err.message || 'Failed to load profile data.');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    if (user) {
      setFullName(user.fullName);
      setProfilePhoto(user.profilePhoto || null);
      setCountry(user.country || '');
      setState(user.state || '');
      setCity(user.city || '');
      fetchProfileData();
    }
  }, [user, fetchProfileData]);

  const handleSelectDesign = (ds: DesignSystem) => {
    setPrefDesign(ds);
    setDesignSystem(ds);
    localStorage.setItem('lifesync_design_system', ds);
    trackAction('design_system_changed', { designSystem: ds });
    notify.success(`Switched to ${ds === 'professional' ? 'Professional' : 'Modern 3D'} design system.`);
  };

  const handleSelectMode = (m: ThemeMode) => {
    setPrefMode(m);
    setMode(m);
    localStorage.setItem('lifesync_theme', m);
    trackAction('theme_mode_changed', { mode: m });
    notify.success(`Switched to ${m === 'dark' ? 'Dark' : 'Light'} mode.`);
  };

  const handleToggleCreativeCursor = (e: React.ChangeEvent<HTMLInputElement>) => {
    const next = e.target.checked;
    setCreativeCursorEffect(next);
    trackAction('creative_cursor_changed', { enabled: next });
    notify.success(next ? 'Creative Cursor Effect enabled.' : 'Creative Cursor Effect disabled.');
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      notify.warning('Image size must be less than 5 MB.');
      e.target.value = '';
      return;
    }

    const validTypes = ['image/jpeg', 'image/png', 'image/webp'];
    const ext = file.name.split('.').pop()?.toLowerCase();
    const validExts = ['jpg', 'jpeg', 'png', 'webp'];
    if (!validTypes.includes(file.type) && (!ext || !validExts.includes(ext))) {
      notify.warning('Unsupported image format. Please select a JPEG, PNG, or WebP image.');
      e.target.value = '';
      return;
    }

    const previousPhoto = profilePhoto;
    const previewUrl = URL.createObjectURL(file);
    setProfilePhoto(previewUrl);
    setUploadingPhoto(true);

    try {
      const formData = new FormData();
      formData.append('file', file);

      const res = await apiClient.post('/api/auth/profile/photo', formData, {
        headers: {
          'Content-Type': 'multipart/form-data'
        }
      });

      if (res.data.isSuccess) {
        trackAction('profile_photo_uploaded', { module: 'profile', provider: 'supabase' });
        notify.success('Profile photo updated successfully!');
        setProfilePhoto(res.data.data.profilePhoto || null);
        updateUser(res.data.data);
      } else {
        setProfilePhoto(previousPhoto);
        notify.error(res.data.message || 'Failed to upload profile photo.');
      }
    } catch (err: any) {
      setProfilePhoto(previousPhoto);
      notify.error(err.response?.data?.message || err.message || 'Failed to upload profile photo.');
    } finally {
      setUploadingPhoto(false);
      URL.revokeObjectURL(previewUrl);
      e.target.value = '';
    }
  };

  const handleRemovePhoto = async () => {
    if (!profilePhoto) return;
    const previousPhoto = profilePhoto;
    setUploadingPhoto(true);

    try {
      const res = await apiClient.delete('/api/auth/profile/photo');
      if (res.data.isSuccess) {
        trackAction('profile_photo_removed', { module: 'profile' });
        notify.success('Profile photo removed successfully.');
        setProfilePhoto(null);
        updateUser(res.data.data);
      } else {
        notify.error(res.data.message || 'Failed to remove profile photo.');
      }
    } catch (err: any) {
      setProfilePhoto(previousPhoto);
      notify.error(err.response?.data?.message || err.message || 'Failed to remove profile photo.');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim()) {
      notify.warning('Name cannot be empty.');
      return;
    }

    setSavingProfile(true);

    try {
      const payload: {
        fullName: string;
        country: string | null;
        state: string | null;
        city: string | null;
        profilePhoto?: string | null;
      } = {
        fullName: fullName.trim(),
        country: country.trim() || null,
        state: state.trim() || null,
        city: city.trim() || null
      };

      // Only pass profilePhoto if it's a valid remote URL; raw base64 data URIs should never be sent
      if (profilePhoto && !profilePhoto.startsWith('data:')) {
        payload.profilePhoto = profilePhoto;
      }

      const res = await apiClient.put('/api/auth/profile', payload);

      if (res.data.isSuccess) {
        trackAction('profile_updated', { module: 'profile', action: 'update' });
        notify.success('Account profile updated successfully!');
        updateUser(res.data.data);
      }
    } catch (err: any) {
      notify.error(err.response?.data?.message || err.message || 'Failed to update profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSaveLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!country.trim()) {
      notify.warning('Please select your Country.');
      return;
    }
    if (!city.trim()) {
      notify.warning('Please enter your City name.');
      return;
    }

    setSavingLocation(true);

    try {
      const res = await apiClient.put('/api/auth/profile', {
        fullName: fullName.trim() || user?.fullName,
        country: country.trim(),
        state: state.trim() || null,
        city: normalizeCity(city)
      });

      if (res.data.isSuccess) {
        trackAction('location_saved', { module: 'profile', country, state, city });
        notify.success('Location saved! Competition eligibility is now active.');
        updateUser(res.data.data);
      }
    } catch (err: any) {
      notify.error(err.response?.data?.message || err.message || 'Failed to save location.');
    } finally {
      setSavingLocation(false);
    }
  };

  const handleClearLocation = async () => {
    setSavingLocation(true);

    try {
      const res = await apiClient.put('/api/auth/profile', {
        fullName: fullName.trim() || user?.fullName,
        country: null,
        state: null,
        city: null
      });

      if (res.data.isSuccess) {
        setCountry('');
        setState('');
        setCity('');
        trackAction('location_cleared', { module: 'profile' });
        notify.success('Location cleared.');
        updateUser(res.data.data);
      }
    } catch (err: any) {
      notify.error(err.response?.data?.message || err.message || 'Failed to clear location.');
    } finally {
      setSavingLocation(false);
    }
  };

  const isLocationComplete = Boolean(country.trim() && city.trim());
  const isCursorOptionVisible = prefDesign === 'modern3d' && prefMode === 'dark' && isCreativeCursorSupported;

  return (
    <PageWrapper>
      <Box
        sx={{
          p: { xs: 2, sm: 2.5, md: 3 },
          pb: { xs: 4, sm: 3, md: 3 },
          maxWidth: '1440px',
          mx: 'auto',
          width: '100%',
          boxSizing: 'border-box',
        }}
      >
        {/* Page Header */}
        <Stack
          direction="row"
          sx={{
            justifyContent: 'space-between',
            alignItems: 'center',
            mb: { xs: 2, sm: 2.5 },
            flexWrap: 'wrap',
            gap: 1.5,
          }}
        >
          <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
            <Box
              sx={{
                width: 42,
                height: 42,
                borderRadius: isProf ? '0px' : '12px',
                bgcolor: isDark ? 'rgba(255, 107, 91, 0.14)' : 'rgba(232, 90, 79, 0.1)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'var(--accent-primary)',
              }}
            >
              <PersonIcon sx={{ fontSize: 24 }} />
            </Box>
            <Box>
              <Typography variant="h6" sx={{ fontWeight: 800, color: 'var(--text-primary)', fontSize: { xs: '18px', sm: '20px' }, lineHeight: 1.2 }}>
                My Account Profile
              </Typography>
              <Typography variant="caption" sx={{ color: 'var(--text-secondary)', fontSize: '12px' }}>
                Account settings, regional eligibility, and appearance preferences.
              </Typography>
            </Box>
          </Stack>

          {/* Quick Cumulative Score Pill */}
          <Chip
            icon={<EmojiEventsIcon sx={{ fontSize: '16px !important', color: '#FFD700 !important' }} />}
            label={`Life Score: ${cumulativeScore.toFixed(1)} points`}
            sx={{
              fontWeight: 800,
              fontSize: '11.5px',
              height: 28,
              px: 0.5,
              bgcolor: isDark ? 'rgba(255, 111, 38, 0.15)' : 'rgba(232, 90, 79, 0.1)',
              color: 'var(--accent-primary)',
              border: '1px solid rgba(255, 111, 38, 0.35)',
              borderRadius: isProf ? '0px !important' : '10px'
            }}
          />
        </Stack>

        {loading ? (
          <LogoLoader />
        ) : (
          <Grid container spacing={{ xs: 2, sm: 2.5 }} sx={{ alignItems: 'stretch' }}>
            {/* 1. Personal Information Card */}
            <Grid size={{ xs: 12, md: 6 }}>
              <TiltCard
                sx={{
                  borderRadius: isProf ? '0px !important' : '16px',
                  p: { xs: 2, sm: 2.5 },
                  height: '100%',
                  display: 'flex',
                  flexDirection: 'column'
                }}
              >
                <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
                  <Typography variant="subtitle1" sx={{ fontWeight: 800, color: 'var(--text-primary)', fontSize: '15px' }}>
                    Personal Information
                  </Typography>
                  <Stack direction="row" spacing={0.75}>
                    <Chip
                      label={user?.role || 'User'}
                      size="small"
                      color={user?.role === 'Admin' ? 'primary' : 'default'}
                      sx={{ height: 22, fontSize: '10.5px', fontWeight: 700, borderRadius: isProf ? '0px !important' : '6px' }}
                    />
                    <Chip
                      label={user?.status || 'Active'}
                      size="small"
                      color="success"
                      variant="outlined"
                      sx={{ height: 22, fontSize: '10.5px', fontWeight: 700, borderRadius: isProf ? '0px !important' : '6px' }}
                    />
                  </Stack>
                </Stack>

                <form onSubmit={handleSaveProfile} style={{ display: 'flex', flexDirection: 'column', flex: 1 }}>
                  <Stack
                    direction={{ xs: 'column', sm: 'row' }}
                    spacing={{ xs: 2, sm: 2.5 }}
                    sx={{ alignItems: { xs: 'center', sm: 'flex-start' }, mb: 2 }}
                  >
                    {/* Generous & Polished Profile Avatar */}
                    <Box sx={{ position: 'relative', flexShrink: 0 }}>
                      <Avatar
                        src={profilePhoto || undefined}
                        slotProps={{
                          img: {
                            onError: () => setProfilePhoto(null)
                          }
                        }}
                        sx={{
                          width: 76,
                          height: 76,
                          bgcolor: 'var(--accent-secondary)',
                          fontSize: '26px',
                          fontWeight: 800,
                          border: isDark ? '2.5px solid rgba(255, 107, 91, 0.4)' : '2.5px solid var(--accent-primary)',
                          boxShadow: '0 4px 14px rgba(0,0,0,0.15)'
                        }}
                      >
                        {!profilePhoto && (fullName.charAt(0).toUpperCase() || 'U')}
                      </Avatar>

                      {uploadingPhoto && (
                        <Box
                          sx={{
                            position: 'absolute',
                            top: 0,
                            left: 0,
                            width: 76,
                            height: 76,
                            borderRadius: '50%',
                            bgcolor: 'rgba(0,0,0,0.5)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            zIndex: 2
                          }}
                        >
                          <CircularProgress size={26} sx={{ color: 'white' }} />
                        </Box>
                      )}

                      {/* Photo Upload Action Button */}
                      <Tooltip title="Upload / change photo (Max 5MB)">
                        <span>
                          <Button
                            component="label"
                            size="small"
                            disabled={uploadingPhoto}
                            sx={{
                              position: 'absolute',
                              bottom: -3,
                              right: -3,
                              minWidth: 28,
                              width: 28,
                              height: 28,
                              borderRadius: '50%',
                              bgcolor: 'var(--accent-primary)',
                              color: 'white',
                              p: 0,
                              zIndex: 3,
                              boxShadow: '0 2px 6px rgba(0,0,0,0.3)',
                              '&:hover': { bgcolor: 'var(--accent-secondary)' }
                            }}
                          >
                            <PhotoCameraIcon sx={{ fontSize: 15 }} />
                            <input
                              type="file"
                              accept="image/jpeg,image/png,image/webp"
                              hidden
                              onChange={handlePhotoUpload}
                              disabled={uploadingPhoto}
                            />
                          </Button>
                        </span>
                      </Tooltip>

                      {/* Photo Remove Action Button */}
                      {profilePhoto && (
                        <Tooltip title="Remove photo">
                          <span>
                            <IconButton
                              size="small"
                              onClick={handleRemovePhoto}
                              disabled={uploadingPhoto}
                              sx={{
                                position: 'absolute',
                                top: -3,
                                right: -3,
                                width: 22,
                                height: 22,
                                bgcolor: '#EF4444',
                                color: 'white',
                                p: 0,
                                zIndex: 3,
                                boxShadow: '0 2px 6px rgba(0,0,0,0.3)',
                                '&:hover': { bgcolor: '#DC2626' }
                              }}
                            >
                              <DeleteIcon sx={{ fontSize: 13 }} />
                            </IconButton>
                          </span>
                        </Tooltip>
                      )}
                    </Box>

                    {/* Well-proportioned Form Fields */}
                    <Stack spacing={1.5} sx={{ flex: 1, width: '100%', minWidth: 0 }}>
                      <TextField
                        label="Full Name"
                        required
                        fullWidth
                        size="small"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Enter your full name"
                        slotProps={{
                          input: {
                            sx: {
                              fontSize: '13.5px',
                              height: 40,
                              borderRadius: isProf ? '0px !important' : '10px',
                              bgcolor: isProf ? 'transparent' : (isDark ? 'rgba(255, 255, 255, 0.04)' : 'rgba(255, 255, 255, 0.6)'),
                            }
                          },
                          inputLabel: { sx: { fontSize: '13px' } }
                        }}
                      />
                      <TextField
                        label="Email Address"
                        disabled
                        fullWidth
                        size="small"
                        value={email}
                        slotProps={{
                          input: {
                            readOnly: true,
                            sx: {
                              fontSize: '13.5px',
                              height: 40,
                              borderRadius: isProf ? '0px !important' : '10px',
                              bgcolor: isProf ? 'transparent' : (isDark ? 'rgba(255, 255, 255, 0.02)' : 'rgba(0, 0, 0, 0.02)'),
                            }
                          },
                          inputLabel: { sx: { fontSize: '13px' } }
                        }}
                      />
                    </Stack>
                  </Stack>

                  <Box sx={{ display: 'flex', justifyContent: 'flex-end', mt: 'auto', pt: 1 }}>
                    <Button
                      type="submit"
                      variant="contained"
                      size="small"
                      disabled={savingProfile || fullName.trim() === (user?.fullName || '') || !fullName.trim()}
                      startIcon={<SaveIcon sx={{ fontSize: '15px !important' }} />}
                      sx={{
                        bgcolor: 'var(--accent-primary)',
                        borderRadius: isProf ? '0px !important' : '10px',
                        fontWeight: 700,
                        fontSize: '12.5px',
                        py: 0.8,
                        px: 2.5,
                        textTransform: 'none',
                        boxShadow: isProf ? 'none' : '0 2px 10px rgba(255, 111, 38, 0.28)',
                        '&:hover': { bgcolor: 'var(--accent-secondary)' }
                      }}
                    >
                      {savingProfile ? 'Saving...' : 'Update Profile'}
                    </Button>
                  </Box>
                </form>
              </TiltCard>
            </Grid>

            {/* 2. Location (Optional) Card */}
            <Grid size={{ xs: 12, md: 6 }}>
              <TiltCard
                id="profile-location-section"
                sx={{
                  p: { xs: 2, sm: 2.5 },
                  borderRadius: isProf ? '0px !important' : '16px',
                  height: '100%',
                  display: 'flex',
                  flexDirection: 'column'
                }}
              >
                <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
                  <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                    <LocationOnIcon sx={{ color: 'var(--accent-primary)', fontSize: 20 }} />
                    <Typography variant="subtitle1" sx={{ fontWeight: 800, color: 'var(--text-primary)', fontSize: '15px' }}>
                      Location (Optional)
                    </Typography>
                  </Stack>
                  <Chip
                    label={isLocationComplete ? 'LifeSync Arena Active' : 'Location Incomplete'}
                    size="small"
                    color={isLocationComplete ? 'success' : 'warning'}
                    sx={{ height: 22, fontSize: '10.5px', fontWeight: 800, borderRadius: isProf ? '0px !important' : '6px' }}
                  />
                </Stack>

                <Typography variant="caption" sx={{ color: 'var(--text-secondary)', display: 'block', mb: 2, fontSize: '12px', lineHeight: 1.4 }}>
                  Add your Country and City to participate in the local, state, and national LifeSync Arena leaderboards.
                </Typography>

                <form onSubmit={handleSaveLocation} style={{ display: 'flex', flexDirection: 'column', flex: 1 }}>
                  <Grid container spacing={1.5} sx={{ mb: 2 }}>
                    {/* Country Selection */}
                    <Grid size={{ xs: 12, sm: 6 }}>
                      <FormControl fullWidth size="small">
                        <InputLabel sx={{ fontSize: '13px' }}>Country</InputLabel>
                        <Select
                          value={country}
                          label="Country"
                          onChange={(e) => {
                            setCountry(e.target.value);
                            setState(''); // Reset state on country change
                          }}
                          sx={{
                            fontSize: '13.5px',
                            height: 40,
                            borderRadius: isProf ? '0px !important' : '10px',
                            bgcolor: isProf ? 'transparent' : (isDark ? 'rgba(255, 255, 255, 0.04)' : 'rgba(255, 255, 255, 0.6)'),
                          }}
                        >
                          <MenuItem value="" sx={{ fontSize: '13px' }}>
                            <em>None / Clear</em>
                          </MenuItem>
                          {allCountries.map((c: LocationCountry) => (
                            <MenuItem key={c.isoCode} value={c.name} sx={{ fontSize: '13px' }}>
                              {c.name}
                            </MenuItem>
                          ))}
                        </Select>
                      </FormControl>
                    </Grid>

                    {/* State/Region Selection */}
                    <Grid size={{ xs: 12, sm: 6 }}>
                      {availableStates.length > 0 ? (
                        <FormControl fullWidth size="small">
                          <InputLabel sx={{ fontSize: '13px' }}>State / Region</InputLabel>
                          <Select
                            value={state}
                            label="State / Region"
                            onChange={(e) => setState(e.target.value)}
                            sx={{
                              fontSize: '13.5px',
                              height: 40,
                              borderRadius: isProf ? '0px !important' : '10px',
                              bgcolor: isProf ? 'transparent' : (isDark ? 'rgba(255, 255, 255, 0.04)' : 'rgba(255, 255, 255, 0.6)'),
                            }}
                          >
                            <MenuItem value="" sx={{ fontSize: '13px' }}>
                              <em>None / Clear</em>
                            </MenuItem>
                            {availableStates.map((s: LocationState) => (
                              <MenuItem key={s.isoCode || s.name} value={s.name} sx={{ fontSize: '13px' }}>
                                {s.name}
                              </MenuItem>
                            ))}
                          </Select>
                        </FormControl>
                      ) : (
                        <TextField
                          label="State / Region"
                          fullWidth
                          size="small"
                          value={state}
                          onChange={(e) => setState(e.target.value)}
                          placeholder={country ? "Enter State / Region" : "Select country first"}
                          disabled={!country}
                          slotProps={{
                            input: {
                              sx: {
                                fontSize: '13.5px',
                                height: 40,
                                borderRadius: isProf ? '0px !important' : '10px',
                                bgcolor: isProf ? 'transparent' : (isDark ? 'rgba(255, 255, 255, 0.04)' : 'rgba(255, 255, 255, 0.6)'),
                              }
                            },
                            inputLabel: { sx: { fontSize: '13px' } }
                          }}
                        />
                      )}
                    </Grid>

                    {/* City Input */}
                    <Grid size={{ xs: 12 }}>
                      <TextField
                        label="City"
                        fullWidth
                        size="small"
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                        placeholder="e.g. Ahmedabad, New York, London"
                        slotProps={{
                          input: {
                            sx: {
                              fontSize: '13.5px',
                              height: 40,
                              borderRadius: isProf ? '0px !important' : '10px',
                              bgcolor: isProf ? 'transparent' : (isDark ? 'rgba(255, 255, 255, 0.04)' : 'rgba(255, 255, 255, 0.6)'),
                            }
                          },
                          inputLabel: { sx: { fontSize: '13px' } }
                        }}
                      />
                    </Grid>
                  </Grid>

                  <Stack direction="row" spacing={1.25} sx={{ justifyContent: 'flex-end', alignItems: 'center', mt: 'auto', pt: 1 }}>
                    {(user?.country || user?.city || user?.state || country || city || state) && (
                      <Button
                        id="btn-clear-location"
                        type="button"
                        variant="outlined"
                        size="small"
                        disabled={savingLocation}
                        onClick={handleClearLocation}
                        sx={{
                          borderColor: 'var(--card-border)',
                          color: 'var(--text-secondary)',
                          borderRadius: isProf ? '0px !important' : '10px',
                          fontWeight: 600,
                          fontSize: '12px',
                          py: 0.8,
                          px: 2,
                          textTransform: 'none',
                          bgcolor: isProf ? 'transparent' : (isDark ? 'rgba(255, 255, 255, 0.03)' : 'rgba(255, 255, 255, 0.5)'),
                          '&:hover': {
                            borderColor: 'var(--accent-primary)',
                            bgcolor: isProf ? 'transparent' : (isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(255, 255, 255, 0.8)')
                          }
                        }}
                      >
                        Clear Location
                      </Button>
                    )}
                    <Button
                      id="btn-save-location"
                      type="submit"
                      variant="contained"
                      size="small"
                      disabled={savingLocation || !country.trim() || !city.trim()}
                      startIcon={<LocationOnIcon sx={{ fontSize: '15px !important' }} />}
                      sx={{
                        bgcolor: 'var(--accent-primary)',
                        borderRadius: isProf ? '0px !important' : '10px',
                        fontWeight: 700,
                        fontSize: '12.5px',
                        py: 0.8,
                        px: 2.5,
                        textTransform: 'none',
                        boxShadow: isProf ? 'none' : '0 2px 10px rgba(255, 111, 38, 0.28)',
                        '&:hover': { bgcolor: 'var(--accent-secondary)' }
                      }}
                    >
                      {savingLocation ? 'Saving...' : 'Save Location'}
                    </Button>
                  </Stack>
                </form>
              </TiltCard>
            </Grid>

            {/* 3. Workspace Activity Statistics */}
            <Grid size={{ xs: 12, md: 6 }}>
              <TiltCard
                sx={{
                  p: { xs: 2, sm: 2.5 },
                  borderRadius: isProf ? '0px !important' : '16px',
                  height: '100%',
                  display: 'flex',
                  flexDirection: 'column'
                }}
              >
                <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: 2 }}>
                  <QueryStatsIcon sx={{ color: 'var(--accent-primary)', fontSize: 20 }} />
                  <Typography variant="subtitle1" sx={{ fontWeight: 800, color: 'var(--text-primary)', fontSize: '15px' }}>
                    Workspace Activity Statistics
                  </Typography>
                </Stack>

                {/* Prominent Life Score Showcase Banner */}
                <Box
                  sx={{
                    p: 1.5,
                    mb: 2,
                    borderRadius: isProf ? '0px !important' : '12px',
                    bgcolor: isDark
                      ? 'linear-gradient(135deg, rgba(255, 107, 91, 0.16) 0%, rgba(255, 138, 124, 0.06) 100%)'
                      : 'linear-gradient(135deg, rgba(232, 90, 79, 0.12) 0%, rgba(232, 90, 79, 0.04) 100%)',
                    background: isDark
                      ? 'linear-gradient(135deg, rgba(255, 107, 91, 0.16) 0%, rgba(255, 138, 124, 0.06) 100%)'
                      : 'linear-gradient(135deg, rgba(232, 90, 79, 0.12) 0%, rgba(232, 90, 79, 0.04) 100%)',
                    border: isProf
                      ? '1px solid rgba(255, 111, 38, 0.35)'
                      : (isDark ? '1px solid rgba(255, 111, 38, 0.35)' : '1px solid rgba(232, 90, 79, 0.3)'),
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    boxShadow: isProf ? 'none' : '0 4px 16px rgba(255, 111, 38, 0.12)',
                  }}
                >
                  <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
                    <Box
                      sx={{
                        width: 40,
                        height: 40,
                        borderRadius: isProf ? '0px' : '10px',
                        bgcolor: isDark ? 'rgba(255, 215, 0, 0.16)' : 'rgba(255, 215, 0, 0.22)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: '#FFD700',
                      }}
                    >
                      <EmojiEventsIcon sx={{ fontSize: 22 }} />
                    </Box>
                    <Box>
                      <Typography variant="body2" sx={{ fontWeight: 800, color: 'var(--text-primary)', fontSize: '13.5px' }}>
                        Cumulative Life Score
                      </Typography>
                      <Typography variant="caption" sx={{ color: 'var(--text-secondary)', fontSize: '11px' }}>
                        Workspace activity & engagement index
                      </Typography>
                    </Box>
                  </Stack>
                  <Typography
                    variant="h6"
                    sx={{
                      fontWeight: 800,
                      color: 'var(--accent-primary)',
                      fontSize: { xs: '18px', sm: '22px' },
                      letterSpacing: '0.02em',
                    }}
                  >
                    {cumulativeScore.toFixed(1)} <Typography component="span" sx={{ fontSize: '12px', fontWeight: 700 }}>pts</Typography>
                  </Typography>
                </Box>

                {/* Highly Readable Responsive Statistics Grid */}
                <Grid container spacing={1.25}>
                  {Object.keys(stats).map((key) => (
                    <Grid key={key} size={{ xs: 6, sm: 4 }}>
                      <Box
                        sx={{
                          p: 1.25,
                          borderRadius: isProf ? '0px !important' : '10px',
                          bgcolor: isDark ? 'rgba(255, 255, 255, 0.04)' : 'rgba(255, 255, 255, 0.65)',
                          backdropFilter: isProf ? 'none' : 'blur(8px)',
                          border: isProf
                            ? '1px solid var(--card-border)'
                            : isDark
                              ? '1px solid rgba(255, 255, 255, 0.08)'
                              : '1px solid rgba(255, 255, 255, 0.75)',
                          boxShadow: isProf ? 'none' : '0 2px 6px rgba(0, 0, 0, 0.03)',
                          textAlign: 'center',
                          transition: 'all 0.2s ease',
                          '&:hover': {
                            borderColor: 'var(--accent-primary)',
                            transform: isProf ? 'none' : 'translateY(-2px)',
                          }
                        }}
                      >
                        <Typography
                          variant="caption"
                          sx={{
                            color: 'var(--text-secondary)',
                            fontSize: '10.5px',
                            fontWeight: 700,
                            letterSpacing: '0.03em',
                            textTransform: 'uppercase',
                            display: 'block',
                            mb: 0.5,
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap'
                          }}
                        >
                          {key}
                        </Typography>
                        <Typography
                          variant="h6"
                          sx={{
                            fontWeight: 800,
                            color: 'var(--text-primary)',
                            fontSize: '20px',
                            lineHeight: 1.2
                          }}
                        >
                          {stats[key]}
                        </Typography>
                      </Box>
                    </Grid>
                  ))}
                </Grid>
              </TiltCard>
            </Grid>

            {/* 4. Appearance Settings Card */}
            <Grid size={{ xs: 12, md: 6 }}>
              <TiltCard
                id="profile-appearance-card"
                sx={{
                  p: { xs: 2, sm: 2.5 },
                  borderRadius: isProf ? '0px !important' : '16px',
                  height: '100%',
                  display: 'flex',
                  flexDirection: 'column'
                }}
              >
                <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: 2 }}>
                  <PaletteIcon sx={{ color: 'var(--accent-primary)', fontSize: 20 }} />
                  <Typography variant="subtitle1" sx={{ fontWeight: 800, color: 'var(--text-primary)', fontSize: '15px' }}>
                    Appearance & Design Preferences
                  </Typography>
                </Stack>

                {/* Design System Choices: Professional vs Modern 3D */}
                <Typography variant="caption" sx={{ color: 'var(--text-secondary)', fontWeight: 800, textTransform: 'uppercase', fontSize: '10.5px', letterSpacing: '0.05em', display: 'block', mb: 1 }}>
                  Design System
                </Typography>
                <Grid container spacing={1.25} sx={{ mb: 2 }}>
                  {/* Professional */}
                  <Grid size={{ xs: 6 }}>
                    <Box
                      id="profile-pref-professional"
                      onClick={() => handleSelectDesign('professional')}
                      sx={{
                        p: { xs: 1, sm: 1.25 },
                        borderRadius: isProf ? '0px !important' : '10px',
                        cursor: 'pointer',
                        border: prefDesign === 'professional' ? '2px solid var(--accent-primary)' : '1px solid var(--card-border)',
                        bgcolor: prefDesign === 'professional'
                          ? (isDark ? 'rgba(217, 83, 30, 0.16)' : 'rgba(217, 83, 30, 0.08)')
                          : 'transparent',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 0.5,
                        height: '100%',
                        boxSizing: 'border-box',
                        minHeight: 52,
                        minWidth: 0,
                        transition: 'all 0.15s ease'
                      }}
                    >
                      <Stack direction="row" spacing={{ xs: 0.75, sm: 1 }} sx={{ alignItems: 'center', minWidth: 0 }}>
                        <CropSquareIcon sx={{ color: 'var(--accent-primary)', fontSize: 18, flexShrink: 0 }} />
                        <Box sx={{ minWidth: 0 }}>
                          <Typography variant="body2" sx={{ fontWeight: 700, fontSize: { xs: '11.5px', sm: '12.5px' }, color: 'var(--text-primary)' }}>
                            Professional
                          </Typography>
                          <Typography variant="caption" sx={{ fontSize: { xs: '9.5px', sm: '10.5px' }, color: 'var(--text-secondary)', display: 'block', lineHeight: 1.2 }}>
                            Clean & Sharp
                          </Typography>
                        </Box>
                      </Stack>
                      {prefDesign === 'professional' && <CheckCircleIcon sx={{ color: 'var(--accent-primary)', fontSize: 17, flexShrink: 0 }} />}
                    </Box>
                  </Grid>

                  {/* Modern 3D */}
                  <Grid size={{ xs: 6 }}>
                    <Box
                      id="profile-pref-modern3d"
                      onClick={() => handleSelectDesign('modern3d')}
                      sx={{
                        p: { xs: 1, sm: 1.25 },
                        borderRadius: isProf ? '0px !important' : '10px',
                        cursor: 'pointer',
                        border: prefDesign === 'modern3d'
                          ? '2px solid var(--accent-primary)'
                          : isProf ? '1px solid var(--card-border)' : '1px solid rgba(255, 111, 38, 0.25)',
                        bgcolor: prefDesign === 'modern3d'
                          ? (isDark ? 'rgba(255, 111, 38, 0.2)' : 'rgba(255, 111, 38, 0.12)')
                          : (isDark ? 'rgba(255, 255, 255, 0.03)' : 'rgba(255, 255, 255, 0.5)'),
                        backdropFilter: isProf ? 'none' : 'blur(8px)',
                        boxShadow: prefDesign === 'modern3d'
                          ? (isProf ? 'none' : '0 4px 14px rgba(255, 111, 38, 0.25)')
                          : 'none',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 0.5,
                        height: '100%',
                        boxSizing: 'border-box',
                        minHeight: 52,
                        minWidth: 0,
                        transition: 'all 0.2s ease'
                      }}
                    >
                      <Stack direction="row" spacing={{ xs: 0.75, sm: 1 }} sx={{ alignItems: 'center', minWidth: 0 }}>
                        <ViewInArIcon sx={{ color: 'var(--accent-primary)', fontSize: 18, flexShrink: 0 }} />
                        <Box sx={{ minWidth: 0 }}>
                          <Typography variant="body2" sx={{ fontWeight: 700, fontSize: { xs: '11.5px', sm: '12.5px' }, color: 'var(--text-primary)' }}>
                            Modern 3D
                          </Typography>
                          <Typography variant="caption" sx={{ fontSize: { xs: '9.5px', sm: '10.5px' }, color: 'var(--text-secondary)', display: 'block', lineHeight: 1.2 }}>
                            Dimensional & Glow
                          </Typography>
                        </Box>
                      </Stack>
                      {prefDesign === 'modern3d' && <CheckCircleIcon sx={{ color: 'var(--accent-primary)', fontSize: 17, flexShrink: 0 }} />}
                    </Box>
                  </Grid>
                </Grid>

                {/* Mode Selector: Light vs Dark */}
                <Typography variant="caption" sx={{ color: 'var(--text-secondary)', fontWeight: 800, textTransform: 'uppercase', fontSize: '10.5px', letterSpacing: '0.05em', display: 'block', mb: 1 }}>
                  Theme Mode
                </Typography>
                <Stack direction="row" spacing={1.25}>
                  <Button
                    id="profile-mode-light"
                    variant={prefMode === 'light' ? 'contained' : 'outlined'}
                    startIcon={<LightModeIcon sx={{ fontSize: '16px !important' }} />}
                    onClick={() => handleSelectMode('light')}
                    size="small"
                    sx={{
                      flex: 1,
                      height: 40,
                      px: { xs: 1, sm: 2 },
                      fontSize: { xs: '12px', sm: '12.5px' },
                      fontWeight: 700,
                      whiteSpace: 'nowrap',
                      borderRadius: isProf ? '0px !important' : '10px',
                      bgcolor: prefMode === 'light' ? 'var(--accent-primary)' : 'transparent',
                      color: prefMode === 'light' ? '#FFFFFF' : 'var(--text-primary)',
                      borderColor: prefMode === 'light' ? 'transparent' : 'var(--card-border)',
                      boxShadow: prefMode === 'light' && !isProf ? '0 2px 10px rgba(255, 111, 38, 0.25)' : 'none',
                      textTransform: 'none'
                    }}
                  >
                    Light Mode
                  </Button>
                  <Button
                    id="profile-mode-dark"
                    variant={prefMode === 'dark' ? 'contained' : 'outlined'}
                    startIcon={<DarkModeIcon sx={{ fontSize: '16px !important' }} />}
                    onClick={() => handleSelectMode('dark')}
                    size="small"
                    sx={{
                      flex: 1,
                      height: 40,
                      px: { xs: 1, sm: 2 },
                      fontSize: { xs: '12px', sm: '12.5px' },
                      fontWeight: 700,
                      whiteSpace: 'nowrap',
                      borderRadius: isProf ? '0px !important' : '10px',
                      bgcolor: prefMode === 'dark' ? 'var(--accent-primary)' : 'transparent',
                      color: prefMode === 'dark' ? '#FFFFFF' : 'var(--text-primary)',
                      borderColor: prefMode === 'dark' ? 'transparent' : 'var(--card-border)',
                      boxShadow: prefMode === 'dark' && !isProf ? '0 2px 10px rgba(255, 111, 38, 0.25)' : 'none',
                      textTransform: 'none'
                    }}
                  >
                    Dark Mode
                  </Button>
                </Stack>

                {/* Creative Cursor Focus Effect Toggle (Visible ONLY when Modern 3D AND Dark Mode are active) */}
                {isCursorOptionVisible && (
                  <Box
                    id="profile-creative-cursor-box"
                    sx={{
                      mt: 2,
                      p: 1.5,
                      borderRadius: isProf ? '0px !important' : '12px',
                      bgcolor: creativeCursorEffect
                        ? (isDark ? 'rgba(255, 107, 91, 0.1)' : 'rgba(255, 107, 91, 0.06)')
                        : (isDark ? 'rgba(255, 255, 255, 0.03)' : 'rgba(0, 0, 0, 0.02)'),
                      border: creativeCursorEffect
                        ? '1.5px solid var(--accent-primary)'
                        : '1px solid var(--card-border)',
                      boxShadow: creativeCursorEffect && !isProf
                        ? '0 4px 16px rgba(255, 107, 91, 0.2)'
                        : 'none',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      transition: 'all 0.25s ease',
                    }}
                  >
                    <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center', minWidth: 0 }}>
                      <Box
                        sx={{
                          width: 36,
                          height: 36,
                          borderRadius: isProf ? '0px' : '8px',
                          bgcolor: creativeCursorEffect
                            ? 'rgba(255, 107, 91, 0.2)'
                            : (isDark ? 'rgba(255, 255, 255, 0.06)' : 'rgba(0, 0, 0, 0.04)'),
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          color: creativeCursorEffect ? 'var(--accent-primary)' : 'var(--text-secondary)',
                          flexShrink: 0
                        }}
                      >
                        <AutoAwesomeIcon sx={{ fontSize: 18 }} />
                      </Box>
                      <Box sx={{ minWidth: 0 }}>
                        <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                          <Typography variant="body2" sx={{ fontWeight: 800, color: 'var(--text-primary)', fontSize: '13px' }}>
                            Creative Cursor Effect
                          </Typography>
                          <Chip
                            label={creativeCursorEffect ? 'ON' : 'OFF'}
                            size="small"
                            sx={{
                              height: 18,
                              fontSize: '9.5px',
                              fontWeight: 800,
                              borderRadius: isProf ? '0px !important' : '6px',
                              bgcolor: creativeCursorEffect ? 'var(--accent-primary)' : 'transparent',
                              color: creativeCursorEffect ? '#FFFFFF' : 'var(--text-secondary)',
                              border: creativeCursorEffect ? 'none' : '1px solid var(--card-border)',
                            }}
                          />
                        </Stack>
                        <Typography variant="caption" sx={{ color: 'var(--text-secondary)', fontSize: '11px', display: 'block', mt: 0.2 }}>
                          Cursor-following radial spotlight & ambient surface glow
                        </Typography>
                      </Box>
                    </Stack>

                    <Switch
                      id="profile-creative-cursor-toggle"
                      checked={creativeCursorEffect}
                      onChange={handleToggleCreativeCursor}
                      sx={{
                        '& .MuiSwitch-switchBase.Mui-checked': {
                          color: 'var(--accent-primary)',
                          '&:hover': {
                            backgroundColor: 'rgba(255, 107, 91, 0.08)',
                          },
                        },
                        '& .MuiSwitch-switchBase.Mui-checked + .MuiSwitch-track': {
                          backgroundColor: 'var(--accent-primary)',
                        },
                      }}
                    />
                  </Box>
                )}
              </TiltCard>
            </Grid>
          </Grid>
        )}
      </Box>
    </PageWrapper>
  );
};

export default Profile;
