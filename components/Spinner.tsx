import React from 'react';
import { SpinnerColor, SpinnerSize } from '../types';

interface SpinnerProps {
  color?: SpinnerColor;
  size?: SpinnerSize;
}

const Spinner: React.FC<SpinnerProps> = ({ color = 'violet', size = 50 }) => {
  const getColor = (c: SpinnerColor) => {
    switch (c) {
      case 'white': return '#ffffff';
      case 'black': return '#000000';
      case 'red': return '#ef4444';
      case 'green': return '#22c55e';
      case 'blue': return '#3b82f6';
      case 'yellow': return '#eab308';
      case 'violet': return '#8b5cf6';
      case 'brown': return '#78350f';
      case 'orange': return '#f97316';
      case 'rainbow': return 'url(#rainbow)';
      default: return '#8b5cf6';
    }
  };

  return (
    <svg width={size} height={size} viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="rainbow" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" style={{ stopColor: 'red', stopOpacity: 1 }} />
          <stop offset="20%" style={{ stopColor: 'orange', stopOpacity: 1 }} />
          <stop offset="40%" style={{ stopColor: 'yellow', stopOpacity: 1 }} />
          <stop offset="60%" style={{ stopColor: 'green', stopOpacity: 1 }} />
          <stop offset="80%" style={{ stopColor: 'blue', stopOpacity: 1 }} />
          <stop offset="100%" style={{ stopColor: 'violet', stopOpacity: 1 }} />
        </linearGradient>
      </defs>
      <circle
        cx="50"
        cy="50"
        r="40"
        stroke={getColor(color as SpinnerColor)}
        strokeWidth="8"
        fill="none"
        strokeDasharray="180"
        strokeDashoffset="0"
      >
        <animateTransform
          attributeName="transform"
          type="rotate"
          from="0 50 50"
          to="360 50 50"
          dur="1s"
          repeatCount="indefinite"
        />
      </circle>
    </svg>
  );
};

export default Spinner;