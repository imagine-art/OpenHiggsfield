// Only these reviewed operations can be submitted. Keep endpoint IDs and provider credentials server-side.
export const endpoints = {
  recast: 'fal-ai/kling-video/o1/video-to-video/edit',
  lipsync: 'fal-ai/sync-lipsync/v2',
  film: 'minimax/h3-max/text-to-video',
  animate: 'minimax/h3-max-turbo/image-to-video',
  speech: 'fal-ai/kokoro/american-english',
  train: 'fal-ai/flux-lora-fast-training',
  mesh: 'fal-ai/trellis',
  remove: 'fal-ai/birefnet/v2',
  style: 'fal-ai/flux-lora',
}

// The task contract keeps its 16 fps frame counts and sizes; H3 Max takes seconds and its own size names.
const clipSizes = { '480p': '480P', '580p': '768P', '720p': '768P' }

function dataFile(data, pattern) {
  if (typeof data !== 'string' || !pattern.test(data)) throw Error('Select a compatible file.')
  const [prefix, payload] = data.split(',')
  return new Blob([Buffer.from(payload, 'base64')], { type: prefix.slice(5, -7) })
}
function buildInput({
  kind,
  prompt,
  source,
  ratio,
  voice,
  trigger,
  steps,
  rights,
  path,
  frames,
  resolution,
  video,
  audio,
  people,
}) {
  if (kind === 'recast' || kind === 'lipsync') {
    if (rights !== true) throw Error('Confirm permission for all faces and voices in the clip.')
    const video_url = dataFile(
      video,
      kind === 'recast'
        ? /^data:video\/(?:mp4|quicktime);base64,/
        : /^data:video\/(?:mp4|quicktime|webm);base64,/,
    )
    if (kind === 'lipsync') {
      return { video_url, audio_url: dataFile(audio, /^data:audio\/(?:wav|mpeg|mp4|ogg|aac);base64,/) }
    }
    if (!Array.isArray(people) || !people.length || people.length > 3)
      throw Error('Select one to three people.')
    if (typeof prompt !== 'string' || prompt.length > 1000) throw Error('Use up to 1,000 extra characters.')
    const lines = []
    const image_urls = people.map((person, index) => {
      if (person?.rights !== true) throw Error('Confirm permission for every reference portrait.')
      if (typeof person.target !== 'string' || !person.target.trim() || person.target.length > 300)
        throw Error('Describe who to replace in up to 300 characters.')
      lines.push('Replace ' + person.target.trim() + ' with the person in @Image' + (index + 1) + '.')
      return dataFile(person.image, /^data:image\/(?:png|jpeg|webp);base64,/)
    })
    return { video_url, image_urls, prompt: [...lines, prompt].join(' ').trim(), keep_audio: true }
  }
  if (
    ['film', 'animate', 'speech', 'style'].includes(kind) &&
    (typeof prompt !== 'string' || !prompt.trim() || prompt.length > 2000)
  )
    throw Error('Write a prompt of up to 2000 characters.')
  if (kind === 'train') {
    if (rights !== true || !/^[a-z0-9_]{2,32}$/i.test(trigger || '') || ![500, 1000, 1500].includes(steps))
      throw Error('Check dataset rights, trigger and training steps.')
    return {
      images_data_url: dataFile(source, /^data:application\/zip;base64,UEs/),
      trigger_word: trigger,
      is_style: true,
      steps,
    }
  }
  if (kind === 'speech') {
    if (!['af_heart', 'af_bella', 'am_michael', 'am_echo'].includes(voice)) throw Error('Select a voice.')
    return { prompt, voice }
  }
  if (kind === 'style') {
    if (typeof path !== 'string' || !/^https:\/\/(?:[\w-]+\.)*fal\.media\//.test(path))
      throw Error('Use the fal.media weights link from your training job.')
    return { prompt, loras: [{ path, scale: 1 }] }
  }
  const image = kind !== 'film' ? dataFile(source, /^data:image\/(?:png|jpeg|webp);base64,/) : null
  if (kind === 'remove' || kind === 'mesh') return { image_url: image }
  if (!['16:9', '9:16', '1:1'].includes(ratio)) throw Error('Invalid ratio.')
  const sizes = image ? ['580p', '720p'] : ['480p', '580p', '720p']
  if (resolution !== undefined && !sizes.includes(resolution)) throw Error('Unsupported resolution.')
  if (frames !== undefined && ![49, 81, 129, 161].includes(frames)) throw Error('Unsupported frame count.')
  return {
    prompt,
    // An animated picture keeps its own shape: only text-to-video takes a ratio.
    ...(image ? { image_url: image } : { aspect_ratio: ratio }),
    ...(frames && { duration: (frames - 1) / 16 }),
    ...(resolution && { resolution: clipSizes[resolution] }),
    generate_audio: false,
  }
}

export async function runMedia(request, client) {
  const { kind, action, requestId } = request
  if (!Object.hasOwn(endpoints, kind) || typeof kind !== 'string') throw Error('Unsupported media task.')
  const endpoint = endpoints[kind]
  if (action === 'submit') {
    if (request.confirmed !== true) throw Error('Confirm provider charges before sending.')
    const input = buildInput(request)
    const { request_id } = await client.queue.submit(endpoint, { input })
    return { requestId: request_id }
  }
  if (!/^[a-z0-9_-]{1,128}$/i.test(requestId || '')) throw Error('Invalid request ID.')
  const params = { requestId }
  if (action === 'cancel') {
    await client.queue.cancel(endpoint, params)
    return { status: 'Cancellation requested' }
  }
  if (action !== 'status') throw Error('Unknown media action.')
  const { status } = await client.queue.status(endpoint, params)
  if (status !== 'COMPLETED') return { status }
  const { data } = await client.queue.result(endpoint, params)
  const output = {
    train: data.diffusers_lora_file,
    mesh: data.model_mesh,
    film: data.video,
    recast: data.video,
    lipsync: data.video,
    animate: data.video,
    speech: data.audio,
    remove: data.image,
    style: data.images?.[0],
  }[kind]
  if (!/^https:\/\//.test(output?.url)) throw Error('Result unavailable. Check the provider queue.')
  return { status, url: output.url }
}
export default {
  id: 'media',
  contract: 'fal-media/1',
  version: '1.0.0',
  async run(input, env) {
    if (!env.FAL_KEY) throw Error('Set FAL_KEY on your paired runner.')
    const { createFalClient } = await import('@fal-ai/client')
    return runMedia(input, createFalClient({ credentials: env.FAL_KEY, retry: { maxRetries: 0 } }))
  },
}
