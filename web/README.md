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
