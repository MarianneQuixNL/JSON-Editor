import { useState, useEffect } from 'react';
import { jobManager } from '../services/jobManager.service';
import { Job, JobStatus } from '../types';

export const useJobs = () => {
  const [jobs, setJobs] = useState<Job[]>(jobManager.getJobs());

  useEffect(() => {
    return jobManager.subscribe(() => {
      setJobs([...jobManager.getJobs()]);
    });
  }, []);

  return {
    jobs,
    createJob: jobManager.createJob.bind(jobManager),
    cancelJob: jobManager.cancelJob.bind(jobManager),
    deleteJob: jobManager.deleteJob.bind(jobManager),
    retryJob: jobManager.retryJob.bind(jobManager),
    speedUpJob: jobManager.speedUpJob.bind(jobManager),
    retryAllFailed: jobManager.retryAllFailed.bind(jobManager),
    deleteAll: jobManager.deleteAll.bind(jobManager)
  };
};