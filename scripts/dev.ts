/** Starts the game server and the Vite dev server together. */
import { spawn } from 'node:child_process'

// Prepared packs would hide changes to the matching code, so they are off here.
const env = { ...process.env, READY_PACKS: 'off' }
const run = (args: string[]) => spawn(process.execPath, args, { stdio: 'inherit', env })
const jobs = [run(['--watch', '--env-file-if-exists=.env', 'server/index.ts']), run(['node_modules/vite/bin/vite.js', 'client'])]
const stop = () => jobs.forEach((j) => j.kill())
for (const j of jobs) j.on('exit', () => { stop(); process.exit() })
process.on('SIGINT', stop)
process.on('SIGTERM', stop)
