/** Der kleine Ausschnitt der Cloudflare-Typen, den der Worker braucht. */
export interface DurableStorage {
  get<T>(key: string): Promise<T | undefined>
  put<T>(key: string, value: T): Promise<void>
  deleteAll(): Promise<void>
  getAlarm(): Promise<number | null>
  setAlarm(at: number): Promise<void>
  deleteAlarm(): Promise<void>
}
interface Stub {
  fetch(url: string, init?: RequestInit): Promise<Response>
}
interface Namespace {
  idFromName(name: string): unknown
  get(id: unknown): Stub
}
interface Exports {
  RestTimer: Namespace
  VapidStore: Namespace
}
export interface DurableState {
  storage: DurableStorage
  exports: Exports
  blockConcurrencyWhile<T>(fn: () => Promise<T>): Promise<T>
}
export interface Context {
  exports: Exports
}
export interface Env {
  ASSETS: { fetch(request: Request): Promise<Response> }
}
