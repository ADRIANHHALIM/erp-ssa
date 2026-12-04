import { requireApiSession } from '@/lib/auth';
import {
  subscribeAttendanceEvents,
  type AttendanceStreamEvent,
} from '@/lib/attendanceEvents';
import { getWibParts } from '@/lib/worldTime';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const auth = await requireApiSession(['HR_ADMIN', 'DIRECTOR']);
  if (auth.errorResponse) return auth.errorResponse;

  const encoder = new TextEncoder();
  let cleanup: (() => void) | null = null;

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const send = (event: AttendanceStreamEvent) => {
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
        } catch {
          // Stream closed
        }
      };

      send({
        type: 'HEARTBEAT',
        wibDate: getWibParts().isoDate,
        timestampIso: new Date().toISOString(),
      });

      const unsubscribe = subscribeAttendanceEvents(send);
      const heartbeat = setInterval(() => {
        send({
          type: 'HEARTBEAT',
          wibDate: getWibParts().isoDate,
          timestampIso: new Date().toISOString(),
        });
      }, 25_000);

      const close = () => {
        clearInterval(heartbeat);
        unsubscribe();
        try {
          controller.close();
        } catch {
          // Already closed
        }
      };

      cleanup = close;
      request.signal.addEventListener('abort', close);
    },
    cancel() {
      if (cleanup) cleanup();
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
    },
  });
}
