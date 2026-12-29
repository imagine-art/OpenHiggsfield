// Leave the renderer and storage source updateable. These are the host's
// lifecycle hooks and codec selection, including for FreeCut's render workers.
export default function studio() {
  return {
    name: 'studio-editing-room',
    enforce: 'pre',
    transform(source, id) {
      if (!id.includes('/vendor/freecut/src/')) return
      const path = id.split('?')[0]
      if (path.endsWith('/index.css')) {
        return source.replace("@import 'tailwindcss';", "@import 'tailwindcss' source('./');")
      }
      if (path.endsWith('/audio-encoder-support.ts')) {
        return source.replace(/let aacRegistrationPromise[\s\S]*?export async function ensureAudioEncoderSupport/, 'export async function ensureAudioEncoderSupport')
          .replace(/if \(codec !== 'aac'\)[\s\S]*?return await canEncodeAudio\(codec, config\)/, 'return false')
      }
      if (path.endsWith('/ac3-decoder.ts')) {
        return source.replace(/export async function ensureAc3DecoderRegistered[\s\S]*$/, `
          export async function ensureAc3DecoderRegistered() {
            throw new Error('This browser cannot decode Dolby audio. Import a copy with AAC or PCM sound.')
          }`)
      }
      if (path.endsWith('/canvas-render-orchestrator.ts')) {
        return source.replace(/async function registerMp3EncoderIfNeeded[\s\S]*?async function assertAudioOnlyEncoderSupported/, 'async function assertAudioOnlyEncoderSupported')
          .replace('await registerMp3EncoderIfNeeded(settings.container)', '')
      }
      if (path.endsWith('/export-dialog.tsx')) return source.replaceAll("'mp3'", "'wav'")
      if (path.endsWith('/export-audio-settings.tsx')) return source.replace(/^.*value: 'mp3'.*$/m, '')
      if (path.endsWith('/media-library-service.ts')) {
        return source.replace('private async importMediaFileToOpfs(', 'async importMediaFileToOpfs(')
      }
      if (path.endsWith('/features/editor/components/editor.tsx')) {
        return source.replace('await loadTimeline(projectId, { allowProjectUpgrade: migration.requiresUpgrade })',
          `$&
           if (!cancelled) window.dispatchEvent(new Event('room:loaded'))`)
          .replace("logger.error('Failed to load timeline:', error)", "window.dispatchEvent(new CustomEvent('room:failed', { detail: error }))")
      }
      if (path.endsWith('/timeline-persistence.ts')) {
        return source.replace('event.success({ updatedAt, thumbnailId })',
          "window.dispatchEvent(new Event('room:saved')); $&")
      }
      if (path.endsWith('/use-client-render.ts')) {
        return source.replace('setResult(finalResult)', "$&; window.dispatchEvent(new CustomEvent('room:rendered', { detail: finalResult.blob }))")
      }
      if (path.endsWith('/use-render-queue-runner.ts')) {
        return source.replace(/const saved = await saveExportFile\(job.projectId, job.fileName, ([\w.]+)\)/g,
          "$&; window.dispatchEvent(new CustomEvent('room:rendered', { detail: $1 }))")
      }
    },
  }
}
