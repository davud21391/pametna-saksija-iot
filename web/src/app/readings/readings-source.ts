import type { Observable } from 'rxjs';

import type { DeviceId, Reading } from './reading';

/** Contract for the simulator and future Firebase data sources. */
export interface ReadingsSource {
  watchLatest(deviceId: DeviceId): Observable<Reading | null>;
}
