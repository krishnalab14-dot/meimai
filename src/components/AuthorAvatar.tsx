import React, { useState, useEffect } from 'react';
import { MeimaiLogo } from './MeimaiLogo';

export const EDITORIAL_TEAM_NAME = 'மெய்மை ஆசிரியர் குழு';

interface AuthorAvatarProps {
  name: string;
  avatar?: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'w-6 h-6',
  md: 'w-10 h-10',
  lg: 'w-11 h-11',
};

export const AuthorAvatar: React.FC<AuthorAvatarProps> = ({
  name,
  avatar,
  size = 'sm',
  className = '',
}) => {
  const [imgError, setImgError] = useState(false);
  const trimmedAvatar = (avatar || '').trim();
  const isEditorialTeam = (name || '').trim() === EDITORIAL_TEAM_NAME;

  useEffect(() => {
    setImgError(false);
  }, [trimmedAvatar]);

  const box = SIZE_CLASSES[size];

  if (isEditorialTeam || !trimmedAvatar || imgError) {
    return (
      <div
        role="img"
        aria-label={name || EDITORIAL_TEAM_NAME}
        title={name || EDITORIAL_TEAM_NAME}
        className={`${box} rounded-full overflow-hidden flex items-center justify-center shadow-xs shrink-0 ${className}`}
      >
        <MeimaiLogo className="w-full h-full" />
      </div>
    );
  }

  return (
    <img
      src={trimmedAvatar}
      alt={name}
      referrerPolicy="no-referrer"
      onError={() => setImgError(true)}
      className={`${box} rounded-full object-cover shrink-0 ${className}`}
    />
  );
};
