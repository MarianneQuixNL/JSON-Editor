import { Job, JobStatus } from '../types';
import { logger } from './logger.service';
import { geminiService } from './gemini.service';

interface JobOptions {
    enableSearch?: boolean;
    onSuccess?: (result: string) => void;
    onFailure?: (error: string) => void;
}

class JobManager {
  private jobs: Job[] = [];
  private listeners: (() => void)[] = [];
  private maxConcurrent = 5;

  createJob(name: string, systemPrompt: string, userPrompt: string, contextFileId?: string, options: JobOptions = {}): Job {
    const job: Job = {
      id: Math.random().toString(36).substr(2, 9),
      name,
      status: JobStatus.PENDING,
      timestamp: Date.now(),
      prompts: { system: systemPrompt, user: userPrompt },
      context: { fileId: contextFileId }, // Store file context for locking
      request: { systemPrompt, userPrompt, options },
      response: null,
      result: null,
      onSuccess: options.onSuccess,
      onFailure: options.onFailure
    };
    this.jobs.push(job);
    this.notify();
    this.processQueue();
    return job;
  }

  async processQueue() {
    const runningJobs = this.jobs.filter(j => j.status === JobStatus.RUNNING);
    
    // Identify files currently being modified to prevent concurrent modifications
    const lockedFileIds = new Set(
        runningJobs.map(j => j.context?.fileId).filter(id => id !== undefined)
    );

    if (runningJobs.length >= this.maxConcurrent) return;

    // Find the first pending job that is NOT blocked by a file lock
    const nextJob = this.jobs.find(j => 
        j.status === JobStatus.PENDING && 
        (!j.context?.fileId || !lockedFileIds.has(j.context.fileId))
    );

    if (!nextJob) return;

    nextJob.status = JobStatus.RUNNING;
    this.notify();

    try {
      const options = nextJob.request.options || {};
      const response = await geminiService.generateContent(
        nextJob.prompts.user, 
        'gemini-3-flash-preview', 
        nextJob.prompts.system,
        options.enableSearch
      );

      nextJob.result = response.text;
      nextJob.groundingMetadata = response.groundingMetadata;
      nextJob.response = { text: response.text, groundingMetadata: response.groundingMetadata };
      nextJob.status = JobStatus.FINISHED;

      if (nextJob.onSuccess) {
          try {
              nextJob.onSuccess(nextJob.result);
          } catch (callbackError) {
              console.error("Job Success Callback Failed", callbackError);
          }
      }

    } catch (e: any) {
      nextJob.error = e.message;
      nextJob.status = JobStatus.FAILED;
      if (nextJob.onFailure) {
        try {
            nextJob.onFailure(e.message);
        } catch (callbackError) {
            console.error("Job Failure Callback Failed", callbackError);
        }
      }
    } finally {
      this.notify();
      this.processQueue();
    }
  }

  cancelJob(id: string) {
    const job = this.jobs.find(j => j.id === id);
    if (job && job.status === JobStatus.PENDING) {
        this.jobs = this.jobs.filter(j => j.id !== id);
        this.notify();
    }
  }

  deleteJob(id: string) {
      this.jobs = this.jobs.filter(j => j.id !== id);
      this.notify();
  }

  retryJob(id: string) {
      const job = this.jobs.find(j => j.id === id);
      if (job && job.status === JobStatus.FAILED) {
          job.status = JobStatus.PENDING;
          job.error = undefined;
          this.notify();
          this.processQueue();
      }
  }

  speedUpJob(id: string) {
      const index = this.jobs.findIndex(j => j.id === id);
      if (index > 0 && this.jobs[index].status === JobStatus.PENDING) {
          const job = this.jobs[index];
          // Remove from current position
          this.jobs.splice(index, 1);
          // Add to front of queue
          this.jobs.unshift(job);
          this.notify();
          this.processQueue();
      }
  }

  retryAllFailed() {
      let changed = false;
      this.jobs.forEach(job => {
          if (job.status === JobStatus.FAILED) {
              job.status = JobStatus.PENDING;
              job.error = undefined;
              changed = true;
          }
      });
      if (changed) {
          this.notify();
          this.processQueue();
      }
  }

  deleteAll(status?: JobStatus) {
      if (status) {
          this.jobs = this.jobs.filter(j => j.status !== status);
      } else {
          this.jobs = [];
      }
      this.notify();
  }

  clear() {
      this.jobs = [];
      this.notify();
  }

  getJobs() {
    return this.jobs;
  }

  subscribe(listener: () => void) {
    this.listeners.push(listener);
    return () => {
      this.listeners = this.listeners.filter(l => l !== listener);
    };
  }

  private notify() {
    this.listeners.forEach(l => l());
  }
}

export const jobManager = new JobManager();