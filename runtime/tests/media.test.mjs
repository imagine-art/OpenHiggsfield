import test from 'node:test'
import assert from 'node:assert/strict'
import { runMedia, endpoints } from '../adapters/media.mjs'
import { modules } from '../modules.mjs'

test('all hosted tasks submit fixed endpoints and only expected fields to the SDK', async () => {
  const calls = []
  const client = {
    queue: {
      submit: async (endpoint, { input }) => {
        calls.push({ endpoint, input })
        return { request_id: 'sample' }
      },
    },
  }
  for (const [kind, endpoint] of Object.entries(endpoints)) {
    const data = {
      action: 'submit',
      kind,
      prompt: 'A bird',
      ratio: '16:9',
      voice: 'af_heart',
      confirmed: true,
      trigger: 'MY_STYLE',
      rights: true,
      steps: 500,
      path: 'https://fal.media/weights.safetensors',
      source: kind === 'train' ? 'data:application/zip;base64,UEsDBA==' : 'data:image/png;base64,YQ==',
      video: 'data:video/mp4;base64,YQ==',
      audio: 'data:audio/wav;base64,YQ==',
      people: [{ target: 'the speaker', image: 'data:image/png;base64,YQ==', rights: true }],
      arbitrary: 'discard',
    }
    assert.deepEqual(await runMedia(data, client), { requestId: 'sample' })
    assert.equal(calls.at(-1).endpoint, endpoint)
    assert.equal(calls.at(-1).input.arbitrary, undefined)
    if (kind === 'train') assert.equal(calls.at(-1).input.images_data_url.type, 'application/zip')
  }
  assert.equal(calls.length, 9)
})
test('media rejects unknown tasks, missing consent, invalid files and missing provider keys', async () => {
  const client = { queue: { submit: () => assert.fail('Unexpected submission') } }
  await assert.rejects(runMedia({ kind: 'unknown' }, client), /Unsupported/)
  await assert.rejects(runMedia({ kind: 'film', action: 'submit' }, client), /Confirm/)
  await assert.rejects(runMedia({ kind: 'train', action: 'submit', confirmed: true }, client), /rights/)
  await assert.rejects(
    runMedia({ kind: 'mesh', action: 'submit', confirmed: true, source: 'https://example.org' }, client),
    /compatible/,
  )
  await assert.rejects(modules.media.run({}, {}), /FAL_KEY/)
  assert.equal(typeof (await import('@fal-ai/client')).createFalClient, 'function')
})
test('status and cancellation preserve request ID without resubmitting', async () => {
  const calls = []
  const client = {
    queue: {
      status: async (endpoint, { requestId }) => {
        calls.push(requestId)
        return { status: 'COMPLETED' }
      },
      result: async (endpoint, { requestId }) => {
        calls.push(requestId)
        return { data: { video: { url: 'https://fal.media/a.mp4' } } }
      },
      cancel: async (endpoint, { requestId }) => calls.push(requestId),
    },
  }
  const job = { kind: 'film', requestId: 'job-3' }
  assert.equal((await runMedia({ ...job, action: 'status' }, client)).url, 'https://fal.media/a.mp4')
  await runMedia({ ...job, action: 'cancel' }, client)
  assert.deepEqual(calls, ['job-3', 'job-3', 'job-3'])
})
test('Ollama uses the local service and only a selected chat model', async (t) => {
  const requests = []
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    assert.equal(new URL(url).origin, 'http://127.0.0.1:11434')
    requests.push(init.body)
    return Response.json(
      url.endsWith('tags')
        ? { models: [{ name: 'local' }, { name: 'other-cloud' }] }
        : { message: { content: 'A sunset' } },
    )
  })
  assert.deepEqual(await modules.agent.run({}), { models: ['local'] })
  const messages = [{ role: 'user', content: 'Make a prompt' }]
  await assert.rejects(modules.agent.run({ model: 'other-cloud', messages }), /installed/)
  assert.deepEqual(await modules.agent.run({ model: 'local', messages }), { text: 'A sunset' })
  assert.deepEqual(JSON.parse(requests.at(-1)).messages.at(-1), messages[0])
})

test('hosted video turns the task contract into the fields H3 Max accepts', async () => {
  const sent = []
  const client = {
    queue: {
      submit: async (endpoint, { input }) => {
        sent.push({ endpoint, input })
        return { request_id: 'job' }
      },
    },
  }
  const film = {
    action: 'submit',
    confirmed: true,
    kind: 'film',
    prompt: 'Autumn leaves',
    ratio: '9:16',
    frames: 129,
    resolution: '480p',
  }
  const animate = { ...film, kind: 'animate', resolution: '720p', source: 'data:image/png;base64,YQ==' }
  await runMedia(film, client)
  assert.deepEqual(sent[0], {
    endpoint: 'minimax/h3-max/text-to-video',
    input: {
      prompt: 'Autumn leaves',
      aspect_ratio: '9:16',
      duration: 8,
      resolution: '480P',
      generate_audio: false,
    },
  })
  await runMedia(animate, client)
  assert.equal(sent[1].endpoint, 'minimax/h3-max-turbo/image-to-video')
  const { image_url, ...settings } = sent[1].input
  assert.equal(image_url.type, 'image/png')
  assert.deepEqual(settings, {
    prompt: 'Autumn leaves',
    duration: 8,
    resolution: '768P',
    generate_audio: false,
  })
  for (const frames of [49, 81, 161]) await runMedia({ ...film, frames }, client)
  assert.deepEqual(
    sent.slice(2).map(({ input }) => input.duration),
    [3, 5, 10],
  )
  await assert.rejects(runMedia({ ...animate, resolution: '480p' }, client), /resolution/)
  await assert.rejects(runMedia({ ...film, frames: 200 }, client), /frame count/)
})

test('face edits require consent for both original and references, then submit only SDK blobs', async () => {
  const sent = []
  const client = {
    queue: {
      submit: async (_, { input }) => {
        sent.push(input)
        return { request_id: 'sample' }
      },
    },
  }
  const portrait = { target: 'the speaker', image: 'data:image/png;base64,YQ==', rights: true }
  const task = {
    action: 'submit',
    kind: 'recast',
    video: 'data:video/mp4;base64,YQ==',
    prompt: '',
    confirmed: true,
    people: [portrait],
  }
  await assert.rejects(runMedia(task, client), /permission/)
  await assert.rejects(runMedia({ ...task, kind: 'lipsync' }, client), /permission/)
  await assert.rejects(
    runMedia({ ...task, rights: true, people: [{ ...portrait, rights: false }] }, client),
    /permission/,
  )
  await assert.rejects(runMedia({ ...task, rights: true, people: Array(4).fill(portrait) }, client), /three/)
  assert.equal(sent.length, 0)
  await runMedia({ ...task, rights: true }, client)
  assert.equal(sent[0].video_url.type, 'video/mp4')
  assert.equal(sent[0].image_urls[0].type, 'image/png')
  assert.match(sent[0].prompt, /speaker.*@Image1/)
  await runMedia({ ...task, kind: 'lipsync', rights: true, audio: 'data:audio/wav;base64,YQ==' }, client)
  assert.equal(sent[1].audio_url.type, 'audio/wav')
})
