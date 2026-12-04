export interface AttendanceStreamEvent {
  type: 'CLOCK_IN' | 'CLOCK_OUT' | 'CORRECTION_APPROVED' | 'HEARTBEAT';
  wibDate: string;
  employeeId?: string;
  employeeName?: string;
  projectId?: string | null;
  timestampIso: string;
}

type Listener = (event: AttendanceStreamEvent) => void;

const globalBus = globalThis as unknown as {
  __ssaAttendanceListeners?: Set<Listener>;
};

const listeners: Set<Listener> =
  globalBus.__ssaAttendanceListeners ?? new Set<Listener>();
globalBus.__ssaAttendanceListeners = listeners;

export function subscribeAttendanceEvents(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function publishAttendanceEvent(event: AttendanceStreamEvent): void {
  for (const listener of listeners) {
    try {
      listener(event);
    } catch {
      // Ignore closed subscriber errors
    }
  }
}
