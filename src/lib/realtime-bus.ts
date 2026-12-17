import { EventEmitter } from 'node:events';
import type { RealtimeEvent } from '@/types';

const globalForBus = globalThis as unknown as {
  __supiOmmiBus?: EventEmitter;
};

function getBus(): EventEmitter {
  if (!globalForBus.__supiOmmiBus) {
    const emitter = new EventEmitter();
    emitter.setMaxListeners(100);
    globalForBus.__supiOmmiBus = emitter;
  }
  return globalForBus.__supiOmmiBus;
}

export function publishRoomEvent(event: Omit<RealtimeEvent, 'timestamp'>): void {
  const payload: RealtimeEvent = {
    ...event,
    timestamp: new Date().toISOString(),
  };
  getBus().emit('room-event', payload);
}

export function subscribeRoomEvents(listener: (event: RealtimeEvent) => void): () => void {
  const bus = getBus();
  bus.on('room-event', listener);
  return () => {
    bus.off('room-event', listener);
  };
}
