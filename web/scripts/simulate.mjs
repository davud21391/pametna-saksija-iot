import { readFile } from 'node:fs/promises';
import { setTimeout as wait } from 'node:timers/promises';
import { deleteApp, initializeApp } from 'firebase/app';
import { getAuth, signInWithEmailAndPassword } from 'firebase/auth';
import { get, getDatabase, onValue, push, ref, serverTimestamp, update } from 'firebase/database';

const SIMULATOR_UID = 'I5QPLuQCtthuLKEolY8rOdsSvit2';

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
  const { user } = await signInWithEmailAndPassword(getAuth(app), email, password);
  if (user.uid !== SIMULATOR_UID) {
    throw new Error('SIM_EMAIL i SIM_PASSWORD moraju pripadati nalogu simulatora, ne vlasniku.');
  }
  const database = getDatabase(app);
  const device = ref(database, 'devices/demo');
  const latest = ref(database, 'devices/demo/latest');
  const history = ref(database, 'devices/demo/history');
  const ledHistory = ref(database, 'devices/demo/ledHistory');
  const commandRef = ref(database, 'devices/demo/ledCommand');
  const stateRef = ref(database, 'devices/demo/ledState');
  let state = (await get(stateRef)).val();
  let previousLed = state?.ledOn ?? (await get(latest)).val()?.ledOn;
  if (process.argv.includes('--once')) {
    await publish(samples[0], null, true);
  } else {
    await runDevice();
  }

  async function publish(sample, command, saveSample) {
    const mode = command?.mode ?? state?.mode ?? 'auto';
    const ledOn = mode === 'auto' ? sample.ledOn : mode === 'on';
    const reading = { ...sample, ledOn, updatedAt: serverTimestamp() };

    const changes = { latest: reading };
    if (command || state) {
      changes.ledState = {
        appliedCommandId: command?.id ?? state.appliedCommandId,
        mode,
        ledOn,
      };
    }

    if (saveSample) {
      changes[`history/${push(history).key}`] = reading;
    }

    if (typeof previousLed === 'boolean' && previousLed !== ledOn) {
      changes[`ledHistory/${push(ledHistory).key}`] = {
        ledOn,
        source: mode === 'auto' ? 'automatic' : 'manual',
        timestamp: serverTimestamp(),
      };
    }

    await update(device, changes);
    state = changes.ledState ?? state;
    previousLed = ledOn;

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
        await publish(samples[index], isNewCommand ? command : null, tick % 30 === 0);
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
