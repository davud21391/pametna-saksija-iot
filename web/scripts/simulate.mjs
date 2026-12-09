import { readFile } from 'node:fs/promises';
import { setTimeout as wait } from 'node:timers/promises';
import { deleteApp, initializeApp } from 'firebase/app';
import { getAuth, signInWithEmailAndPassword } from 'firebase/auth';
import { getDatabase, ref, serverTimestamp, set } from 'firebase/database';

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
  const latest = ref(getDatabase(app), 'devices/demo/latest');

  for (let index = 0; ; index = (index + 1) % samples.length) {
    const sample = samples[index];
    await set(latest, { ...sample, updatedAt: serverTimestamp() });
    console.log('Upisano u Firebase:', sample);
    if (process.argv.includes('--once')) break;
    await wait(10_000);
  }
} catch (error) {
  console.error('Simulator nije mogao poslati očitanje:', error.code ?? error.message);
  process.exitCode = 1;
} finally {
  await deleteApp(app);
}
