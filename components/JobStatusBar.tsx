import React, { useState, useRef, useEffect } from 'react';
import { useJobs } from '../hooks/useJobs';
import { Job, JobStatus } from '../types';

interface JobStatusBarProps {
  onOpenJob: (job: Job) => void;
}

const JobStatusBar: React.FC<JobStatusBarProps> = ({ onOpenJob }) => {
  const { jobs, cancelJob, deleteJob, retryJob, speedUpJob } = useJobs();
  const [activeMenu, setActiveMenu] = useState<JobStatus | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setActiveMenu(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const getJobsByStatus = (status: JobStatus) => jobs.filter(j => j.status === status);

  const renderCounter = (status: JobStatus, colorClass: string, label: string) => {
    const count = getJobsByStatus(status).length;
    return (
      <div 
        className={`flex items-center gap-2 px-3 py-1 cursor-pointer hover:bg-white/10 rounded transition-colors ${activeMenu === status ? 'bg-white/20' : ''}`}
        onClick={() => setActiveMenu(activeMenu === status ? null : status)}
      >
        <span className={`w-2 h-2 rounded-full ${colorClass}`}></span>
        <span className={`${colorClass} font-bold`}>{count}</span>
        <span className="text-gray-400 hidden sm:inline">{label}</span>
      </div>
    );
  };

  const renderMenu = () => {
    if (!activeMenu) return null;
    
    // Sort by newest first
    const list = getJobsByStatus(activeMenu).sort((a, b) => b.timestamp - a.timestamp).slice(0, 10);

    return (
      <div 
        ref={menuRef}
        className="absolute bottom-10 left-4 w-72 bg-dark-surface border border-lavender-700 shadow-2xl rounded-lg overflow-hidden flex flex-col z-50"
      >
        <div className="bg-lavender-900/50 px-3 py-2 border-b border-lavender-700 flex justify-between items-center">
          <span className="font-bold text-lavender-200 text-sm">{activeMenu} JOBS (Top 10)</span>
          <button onClick={() => setActiveMenu(null)} className="text-gray-400 hover:text-white">✕</button>
        </div>
        
        <div className="max-h-[60vh] overflow-y-auto p-1">
          {list.length === 0 && (
            <div className="text-center p-4 text-gray-500 text-xs italic">No jobs in this section.</div>
          )}
          
          {list.map(job => (
            <div key={job.id} className="group relative p-2 hover:bg-white/5 rounded text-xs border-b border-white/5 last:border-0">
              <div className="flex justify-between items-start mb-1">
                <span className="font-bold text-lavender-300 truncate w-3/4" title={job.name}>{job.name}</span>
                <span className="text-gray-500">{new Date(job.timestamp).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit', second: '2-digit'})}</span>
              </div>
              <div className="text-gray-400 truncate mb-1" title={job.prompts.user}>{job.prompts.user}</div>
              
              {/* Actions Submenu (Appears on Hover) */}
              <div className="hidden group-hover:flex gap-2 justify-end mt-2 pt-2 border-t border-white/10 bg-dark-surface/90">
                 {/* Common Actions */}
                 <button 
                    onClick={() => { onOpenJob(job); setActiveMenu(null); }}
                    className="text-lavender-400 hover:text-white hover:underline"
                 >
                    Show
                 </button>

                 {/* Pending Actions */}
                 {activeMenu === JobStatus.PENDING && (
                    <>
                        <button 
                            onClick={() => speedUpJob(job.id)}
                            className="text-blue-400 hover:text-white hover:underline"
                        >
                            Speed Up
                        </button>
                        <button 
                            onClick={() => cancelJob(job.id)}
                            className="text-red-400 hover:text-white hover:underline"
                        >
                            Cancel
                        </button>
                    </>
                 )}

                 {/* Finished Actions */}
                 {activeMenu === JobStatus.FINISHED && (
                    <button 
                        onClick={() => deleteJob(job.id)}
                        className="text-red-400 hover:text-white hover:underline"
                    >
                        Delete
                    </button>
                 )}

                 {/* Failed Actions */}
                 {activeMenu === JobStatus.FAILED && (
                    <>
                        <button 
                            onClick={() => retryJob(job.id)}
                            className="text-green-400 hover:text-white hover:underline"
                        >
                            Retry
                        </button>
                        <button 
                            onClick={() => deleteJob(job.id)}
                            className="text-red-400 hover:text-white hover:underline"
                        >
                            Delete
                        </button>
                    </>
                 )}
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  };

  return (
    <div className="flex items-center gap-4 relative">
      {renderCounter(JobStatus.PENDING, 'text-yellow-400 bg-yellow-400', 'Pending')}
      {renderCounter(JobStatus.RUNNING, 'text-blue-400 bg-blue-400', 'Running')}
      {renderCounter(JobStatus.FINISHED, 'text-green-400 bg-green-400', 'Finished')}
      {renderCounter(JobStatus.FAILED, 'text-red-400 bg-red-400', 'Failed')}
      
      {renderMenu()}
    </div>
  );
};

export default JobStatusBar;