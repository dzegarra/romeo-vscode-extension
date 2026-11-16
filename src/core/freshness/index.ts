// Watermarks, refresh schedule and the fetch shared by the windows of a project (spec 006).
export { Watermarks } from "./watermark";
export { RefreshSchedule, type CycleKind, type ScheduleOptions } from "./schedule";
export { tryLock, type LockFs, type LockOptions, type Release } from "./dirLock";
export {
  SharedRecords,
  SHARED_RECORD_VERSION,
  isFresh,
  recordPaths,
  type RecordFs,
  type SharedRecord,
  type ThrottleRecord,
} from "./sharedRecord";
export {
  SharedFetch,
  type FetchedAnswer,
  type SharedAnswer,
  type SharedFetchDeps,
  type SharedFetchRequest,
} from "./sharedFetch";
export { RecordFollower, ThrottleShare, type PauseHolder } from "./follow";
