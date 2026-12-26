// `npm test`: every *.test.ts here. The files are listed in code because Windows' shell doesn't expand *.
import { spawnSync } from 'node:child_process'
import { readdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const dir = fileURLToPath(new URL('.', import.meta.url))
const files = readdirSync(dir).filter((f) => f.endsWith('.test.ts')).map((f) => join(dir, f))
process.exitCode = spawnSync(process.execPath, ['--import', 'tsx', '--test', ...files], { stdio: 'inherit', cwd: join(dir, '..') }).status ?? 1
