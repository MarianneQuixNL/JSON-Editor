import React from 'react';
import { DialogProps } from '../types';

const Dialog: React.FC<DialogProps> = ({
  isOpen,
  onClose,
  title,
  children,
  level = 1,
  onOk,
  okText = "OK",
  onClear,
  hideOk = false
}) => {
  if (!isOpen) return null;

  const widthClass = level === 1 ? 'w-[95vw]' : 'w-[90vw]';
  const heightClass = level === 1 ? 'h-[95vh]' : 'h-[90vh]';
  const zIndex = level === 1 ? 'z-40' : 'z-50';

  return (
    <div className={`fixed inset-0 bg-black/50 flex items-center justify-center ${zIndex}`}>
      <div className={`${widthClass} ${heightClass} bg-dark-surface border border-lavender-700/50 shadow-2xl flex flex-col rounded-lg overflow-hidden`}>
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-2 bg-lavender-900/30 border-b border-lavender-700/50">
          <div className="flex items-center gap-4">
            <h2 className="text-xl font-bold text-lavender-100">{title}</h2>
            {!hideOk && onOk && (
               <button
                 onClick={onOk}
                 className="px-4 py-1 bg-lavender-600 hover:bg-lavender-500 text-white rounded text-sm font-semibold transition-colors"
               >
                 {okText}
               </button>
            )}
          </div>
          <div className="flex items-center gap-2">
            {onClear && (
              <button
                onClick={onClear}
                className="px-3 py-1 bg-gray-700 hover:bg-gray-600 text-gray-200 rounded text-sm"
              >
                &lt;Clear&gt;
              </button>
            )}
            <button
               onClick={onClose}
               className="w-8 h-8 flex items-center justify-center bg-red-900/50 hover:bg-red-600 text-white rounded-full transition-colors"
               title="Close"
            >
              ✕
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-auto bg-dark-bg p-4 text-lavender-50">
          {children}
        </div>
      </div>
    </div>
  );
};

export default Dialog;
