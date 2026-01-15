import React from 'react';
import { TooltipData } from '../types';

interface TooltipProps {
  data: TooltipData | null;
}

const Tooltip: React.FC<TooltipProps> = ({ data }) => {
  if (!data) return null;

  // Ensure tooltip stays on screen
  const style: React.CSSProperties = {
      position: 'fixed',
      left: data.x + 15,
      top: data.y + 15,
      maxWidth: '300px',
      zIndex: 9999
  };

  return (
    <div style={style} className="bg-dark-surface border border-lavender-500 rounded shadow-2xl p-3 pointer-events-none">
      <div className="font-bold text-lavender-300 text-sm mb-1">{data.title}</div>
      <div className="text-gray-300 text-xs font-sans whitespace-pre-wrap break-words max-h-40 overflow-hidden">
        {data.details}
      </div>
    </div>
  );
};

export default Tooltip;
