import { Injectable } from '@angular/core';
import { getDatabase, onValue, ref } from 'firebase/database';
import { Observable } from 'rxjs';

import { firebaseApp } from './firebase-app';
import type { DeviceId, Reading } from './reading';
import type { ReadingsSource } from './readings-source';

function isPercentage(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 100;
}

export function isReading(value: unknown): value is Reading {
  if (!value || typeof value !== 'object') return false;

  const reading = value as Partial<Reading>;
  return (
    (reading.moisturePct === undefined
      ? reading.needsWater === undefined
      : isPercentage(reading.moisturePct) && typeof reading.needsWater === 'boolean') &&
    isPercentage(reading.lightPct) &&
    (reading.isDark === undefined || typeof reading.isDark === 'boolean') &&
    typeof reading.ledOn === 'boolean' &&
    typeof reading.updatedAt === 'number' &&
    Number.isFinite(reading.updatedAt) &&
    reading.updatedAt > 0 &&
    reading.updatedAt <= 8.64e15
  );
}

@Injectable({ providedIn: 'root' })
export class FirebaseReadingsSource implements ReadingsSource {
  private readonly database = getDatabase(firebaseApp);

  watchLatest(deviceId: DeviceId): Observable<Reading | null> {
    return new Observable((subscriber) =>
      onValue(
        ref(this.database, `devices/${deviceId}/latest`),
        (snapshot) => {
          const value: unknown = snapshot.val();
          if (value === null || isReading(value)) {
            subscriber.next(value);
          } else {
            subscriber.error(new Error('Invalid sensor reading'));
          }
        },
        (error) => subscriber.error(error),
      ),
    );
  }
}
