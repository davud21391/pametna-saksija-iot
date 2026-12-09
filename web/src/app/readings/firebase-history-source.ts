import { Injectable } from '@angular/core';
import {
  equalTo,
  getDatabase,
  limitToLast,
  onValue,
  orderByChild,
  orderByKey,
  query,
  ref,
  startAt,
  type Query,
} from 'firebase/database';
import { Observable } from 'rxjs';

import { firebaseApp } from './firebase-app';
import { isReading } from './firebase-readings-source';
import type { LedEvent } from './led';
import type { DeviceId, Reading } from './reading';

const DAY_MS = 24 * 60 * 60_000;

function watchCollection<T>(
  collection: Query,
  parse: (key: string, value: unknown) => T | undefined,
): Observable<readonly T[]> {
  return new Observable((subscriber) =>
    onValue(
      collection,
      (snapshot) => {
        const entries: T[] = [];
        snapshot.forEach((child) => {
          const entry = parse(child.key, child.val());
          if (entry !== undefined) entries.push(entry);
        });
        subscriber.next(entries);
      },
      (error) => subscriber.error(error),
    ),
  );
}

@Injectable({ providedIn: 'root' })
export class FirebaseHistorySource {
  private readonly database = getDatabase(firebaseApp);

  watchReadings(deviceId: DeviceId): Observable<readonly Reading[]> {
    const history = ref(this.database, `devices/${deviceId}/history`);
    return watchCollection(
      query(history, orderByChild('updatedAt'), startAt(Date.now() - DAY_MS), limitToLast(2_000)),
      (_, value) => (isReading(value) ? value : undefined),
    );
  }

  watchLedEvents(
    deviceId: DeviceId,
    limit: number,
    ledOn: boolean | null,
  ): Observable<readonly LedEvent[]> {
    const history = ref(this.database, `devices/${deviceId}/ledHistory`);
    return watchCollection(
      ledOn === null
        ? query(history, orderByKey(), limitToLast(limit))
        : query(history, orderByChild('ledOn'), equalTo(ledOn), limitToLast(limit)),
      (id, value) => {
        if (!value || typeof value !== 'object') return undefined;
        const event = value as Partial<LedEvent>;
        if (
          typeof event.ledOn !== 'boolean' ||
          (event.source !== 'manual' && event.source !== 'automatic') ||
          typeof event.timestamp !== 'number' ||
          !Number.isFinite(event.timestamp) ||
          event.timestamp <= 0 ||
          event.timestamp > 8.64e15
        )
          return undefined;

        return { id, ledOn: event.ledOn, source: event.source, timestamp: event.timestamp };
      },
    );
  }
}
