import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtemp, rm, symlink } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { plan, waitForEngine } from '../setup-gpu.mjs'

const mac = { unified: true, memoryGB: 24, diskGB: 32 }
const pc = { unified: false, memoryGB: 16, vramGB: 8, diskGB: 40 }
test('chooses the task pack only if memory and disk allow it', () => {
  assert.equal(plan('image', pc, 12.2e9, false), 'Z-Image Turbo')
  assert.equal(plan('video', mac, 4.4e9, false), 'Wan 2.1 Compact')
  assert.throws(() => plan('video', pc, 4.4e9, true), /12 GB VRAM/)
  assert.throws(() => plan('image', { ...mac, memoryGB: 16 }, 0, true), /24 GB/)
  assert.throws(() => plan('image', { ...mac, diskGB: 4 }, 12e9, false), /Free at least/)
  assert.throws(() => plan('any', mac, 0, false), /Choose/)
  assert.equal(plan('image', { ...mac, diskGB: 4 }, 0, true), 'Z-Image Turbo')
})
test('requires verified readiness and stops waiting if the managed server quits', async () => {
  const child = { exitCode: null }
  let n = 0
  await waitForEngine(child, async () => ++n === 2, 1, 3)
  assert.equal(n, 2)
  await assert.rejects(waitForEngine(child, async () => false, 1, 1), /could not load/)
  await assert.rejects(waitForEngine({ exitCode: 1 }, async () => true), /stopped/)
})

test('runs from a linked checkout and checks arguments without installing anything', async t => {
  const home = await mkdtemp(join(tmpdir(), 'studio-check-'))
  t.after(() => rm(home, { recursive: true, force: true }))
  await symlink(fileURLToPath(new URL('..', import.meta.url)), join(home, 'runtime'), 'junction')
  const child = spawnSync(process.execPath, ['runtime/setup-gpu.mjs', 'invalid', '--check'], {
    cwd: home, env: { HOME: home, USERPROFILE: home }, encoding: 'utf8'
  })
  assert.equal(child.status, 1)
  assert.match(child.stderr, /Choose image or video/)
})
