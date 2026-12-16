import { EventEmitter } from "events";

const globalForBus = globalThis;

if (!globalForBus.__libraryProNotificationBus) {
  const emitter = new EventEmitter();
  emitter.setMaxListeners(200);
  globalForBus.__libraryProNotificationBus = emitter;
}

export const notificationBus = globalForBus.__libraryProNotificationBus;

export function publishRealtimeNotification(payload) {
  notificationBus.emit("notification", payload);
}
