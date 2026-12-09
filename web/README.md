# Pametna saksija — Angular

From the repository root:

```sh
npm --prefix web ci
npm --prefix web start
npm --prefix web run build
```

Open http://localhost:4200 for the local app.

- `src/app/dashboard/` holds the dashboard layout, device selector and current readings section.
- `src/app/readings/` holds the shared reading model and the data-source contract. Add the Firebase adapter here when the project is connected.
- `src/app/statistics/` will display the chart, aggregate readings and period/sensor filters.
- `src/app/alerts/` will display watering warnings and a filterable list of state changes.

The initial scaffold shows empty states. The Firebase adapter will read `devices/demo/latest` and `devices/pot-01/latest` through the same contract.

## Firebase simulator

The web configuration is shared with the simulator in `src/firebase-config.json`.
Publish the repository's `database.rules.json` from the repository root with
`firebase deploy --only database --project pametna-saksija-iot` once the CLI is
authenticated to the project. The Firebase Console Rules tab can publish the
same file.

Copy `web/.env.example` to `web/.env` and enter the Firebase simulator account
email and password. From the repository root, run:

```sh
npm --prefix web run simulate -- --once
npm --prefix web run simulate
```

The first command publishes one reading. The second publishes every ten seconds
until stopped. Open the local dashboard and select **Demo podaci** to see the
latest reading. Do not commit `web/.env`. Statistics still use labeled mock
history. LED commands and persisted history are separate integration steps.

## Firebase LED commands

Publish the updated database rules before starting the continuous simulator.
In the dashboard, select **Demo podaci** and sign in with the owner account.
Run `npm --prefix web run simulate`, then select **Uključi**, **Isključi** or
**Auto**. Check `devices/demo/ledCommand` and `devices/demo/ledState` in the
Firebase Console. The command ID in `ledState.appliedCommandId` should match
`ledCommand.id`. Stop the simulator to verify the confirmation timeout. The
real-device controls remain disabled until an ESP32 is provisioned.
