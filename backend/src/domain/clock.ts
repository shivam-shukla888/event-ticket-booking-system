/** Provides the current timestamp so time-sensitive rules stay deterministic in tests. */
export interface Clock {
  now(): Date;
}

export class SystemClock implements Clock {
  now(): Date {
    return new Date();
  }
}
