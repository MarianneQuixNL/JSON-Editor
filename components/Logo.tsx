import React from 'react';

const Logo: React.FC = () => {
  return (
    <div className="flex items-center justify-center w-10 h-10 mr-2">
      <svg viewBox="0 0 100 100" className="w-full h-full text-lavender-400 fill-current">
        {/* K shape abstract with cat features */}
        <path d="M 20 10 L 20 90 L 35 90 L 35 60 L 60 90 L 80 90 L 50 50 L 80 10 L 60 10 L 35 40 L 35 10 Z" />
        {/* Ears */}
        <path d="M 20 10 L 10 0 L 30 0 Z" />
        <path d="M 80 10 L 90 0 L 70 0 Z" />
        {/* Tail hint */}
        <path d="M 20 90 Q 5 95 10 80" stroke="currentColor" strokeWidth="5" fill="none" />
      </svg>
    </div>
  );
};

export default Logo;
