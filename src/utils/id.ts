import { randomUUID } from 'node:crypto';

export const uid = () => randomUUID();
export const guestName = () => `guest_sr_${Math.floor(1000 + Math.random() * 9000)}`;
export const now = () => new Date().toISOString();
