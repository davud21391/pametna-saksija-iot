import { readFile } from 'node:fs/promises';
import { setTimeout as wait } from 'node:timers/promises';
import { deleteApp, initializeApp } from 'firebase/app';
import { getAuth, signInWithEmailAndPassword } from 'firebase/auth';
import { get, getDatabase, onValue, ref, serverTimestamp, set, update } from 'firebase/database';

const { SIM_EMAIL: email, SIM_PASSWORD: password } = process.env;
if (!email || !password) {
  console.error('Podesi SIM_EMAIL i SIM_PASSWORD u web/.env.');
  process.exit(1);
}

const firebaseConfig = JSON.parse(
  await readFile(new URL('../src/firebase-config.json', import.meta.url), 'utf8'),
);
const app = initializeApp(firebaseConfig);

const samples = [
  { moisturePct: 28, lightPct: 72, needsWater: true, ledOn: false },
  { moisturePct: 25, lightPct: 12, needsWater: true, ledOn: true },
  { moisturePct: 62, lightPct: 16, needsWater: false, ledOn: true },
  { moisturePct: 60, lightPct: 75, needsWater: false, ledOn: false },
];

try {
  await signInWithEmailAndPassword(getAuth(app), email, password);
  const database = getDatabase(app);
  const device = ref(database, 'devices/demo');
  const latest = ref(database, 'devices/demo/latest');
  const commandRef = ref(database, 'devices/demo/ledCommand');
  const stateRef = ref(database, 'devices/demo/ledState');
  let state = (await get(stateRef)).val();
  if (process.argv.includes('--once')) {
    await publish(samples[0]);
  } else {
    await runDevice();
  }

  async function publish(sample, command = null) {
    const mode = command?.mode ?? state?.mode ?? 'auto';
    const ledOn = mode === 'auto' ? sample.ledOn : mode === 'on';
    const reading = { ...sample, ledOn, updatedAt: serverTimestamp() };

    if (command || state) {
      const nextState = {
        appliedCommandId: command?.id ?? state.appliedCommandId,
        mode,
        ledOn,
      };
      await update(device, { latest: reading, ledState: nextState });
      state = nextState;
    } else {
      await set(latest, reading);
    }

    if (command) {
      console.log('Potvrđena LED komanda:', mode, ledOn);
    } else {
      console.log('Upisano u Firebase:', { ...sample, ledOn });
    }
  }

  async function runDevice() {
    let serverOffset = 0;
    onValue(ref(database, '.info/serverTimeOffset'), (snapshot) => {
      serverOffset = snapshot.val() ?? 0;
    });
    let tick = 0;
    let index = 0;

    for (;;) {
      const command = (await get(commandRef)).val();
      const isNewCommand =
        command &&
        command.id !== state?.appliedCommandId &&
        Date.now() + serverOffset - command.issuedAt <= 15_000;

      if (isNewCommand || tick % 5 === 0) {
        if (tick > 0 && tick % 5 === 0) index = (index + 1) % samples.length;
        await publish(samples[index], isNewCommand ? command : null);
      }

      tick++;
      await wait(2_000);
    }
  }
} catch (error) {
  console.error('Simulator nije mogao poslati očitanje:', error.code ?? error.message);
  process.exitCode = 1;
} finally {
  await deleteApp(app);
}
