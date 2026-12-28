/** Starts the game server and the Vite dev server together. */
import { spawn } from 'node:child_process'

const run = (args: string[]) => spawn(process.execPath, args, { stdio: 'inherit' })
const jobs = [run(['--watch', '--env-file-if-exists=.env', 'server/index.ts']), run(['node_modules/vite/bin/vite.js', 'client'])]
const stop = () => jobs.forEach((j) => j.kill())
for (const j of jobs) j.on('exit', () => { stop(); process.exit() })
process.on('SIGINT', stop)
process.on('SIGTERM', stop)
