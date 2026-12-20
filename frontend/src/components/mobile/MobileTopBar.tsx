import React from 'react';
import { Box, Typography, Avatar } from '@mui/material';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';

export const MobileTopBar: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();

  const userInitials = user?.fullName
    ? user.fullName
        .split(' ')
        .map((n) => n[0])
        .join('')
        .slice(0, 2)
        .toUpperCase()
    : 'U';

  return (
    <Box
      component="header"
      aria-label="Mobile Header"
      className="lifesync-mobile-glass-header"
      sx={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        height: '58px',
        zIndex: 1100,
        display: { xs: 'flex', md: 'none' },
        alignItems: 'center',
        justifyContent: 'space-between',
        px: 2,
      }}
    >
      {/* Left: Brand Logo + LIFESYNC AI */}
      <Box
        onClick={() => navigate('/')}
        sx={{
          display: 'flex',
          alignItems: 'center',
          gap: 1.2,
          cursor: 'pointer',
          userSelect: 'none',
          minHeight: '44px',
        }}
      >
        <Box
          component="img"
          src="/logo.jpg"
          alt="LifeSync AI"
          sx={{
            width: 28,
            height: 28,
            borderRadius: '50%',
            objectFit: 'cover',
            border: '1.5px solid var(--accent-primary)',
            boxShadow: '0 2px 8px rgba(255, 111, 38, 0.35)',
          }}
        />
        <Typography
          variant="subtitle1"
          sx={{
            fontWeight: 800,
            fontSize: '16px',
            color: 'var(--text-primary)',
            letterSpacing: '0.04em',
            textTransform: 'uppercase',
          }}
        >
          LifeSync AI
        </Typography>
      </Box>

      {/* Right: Profile Avatar */}
      <Box sx={{ display: 'flex', alignItems: 'center' }}>
        <Avatar
          src={user?.profilePhoto || undefined}
          onClick={() => navigate('/profile')}
          aria-label="Open profile"
          sx={{
            width: 36,
            height: 36,
            fontSize: '12px',
            fontWeight: 700,
            bgcolor: 'var(--accent-primary)',
            color: '#FFFFFF',
            cursor: 'pointer',
            border: '2px solid rgba(255, 255, 255, 0.25)',
            boxShadow: '0 2px 8px rgba(0, 0, 0, 0.16)',
          }}
        >
          {!user?.profilePhoto && userInitials}
        </Avatar>
      </Box>
    </Box>
  );
};
