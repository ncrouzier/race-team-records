export interface Job { _id: string; eventName?: string; jobDate: string; description?: string; race?: { _id?: string } | null }

const yearOf = (job: Job) => new Date(job.jobDate).getUTCFullYear();

// Latest first
export const yearsOf = (jobs: readonly Job[]): number[] => [...new Set(jobs.map(yearOf))].sort((a, b) => b - a);

// This year, or the last one with a job; null for all of them
export const firstYear = (years: readonly number[], thisYear: number): number | null => years.includes(thisYear) ? thisYear : years[0] ?? null;

export function jobsShown(jobs: readonly Job[], year: number | null, search: string): Job[] {
    const wanted = search.trim().toLowerCase();
    return jobs.filter(job => (year === null || yearOf(job) === year) &&
        [job.eventName, job.description].some(text => (text ?? '').toLowerCase().includes(wanted)))
        .sort((a, b) => new Date(b.jobDate).getTime() - new Date(a.jobDate).getTime());
}
