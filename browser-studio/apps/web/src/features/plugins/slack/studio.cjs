'use strict'

// Slack Bolt JS, MIT. See bolt-LICENSE.txt and https://github.com/slackapi/bolt-js
const { App } = require('@slack/bolt')
const { randomBytes } = require('node:crypto')
const fs = require('node:fs/promises')
const path = require('node:path')
const readline = require('node:readline/promises')

const { SLACK_BOT_TOKEN: token, SLACK_APP_TOKEN: appToken, STUDIO_MEMBER_ID: owner } = process.env
const inbox = path.join(__dirname, 'inbox')
const limit = 100 * 1024 * 1024
const kinds = new Map([['image/png', 'png'], ['image/jpeg', 'jpg'], ['image/webp', 'webp'], ['video/mp4', 'mp4']])
const id = () => randomBytes(8).toString('hex')
const plain = text => ({ type: 'plain_text', text })
const section = text => ({ type: 'section', text: plain(text) })
const write = (name, data) => fs.writeFile(name, data, { flag: 'wx', mode: 0o600 })
const read = async name => JSON.parse(await fs.readFile(name, 'utf8'))

function fail(message) {
  process.exitCode = 1
  console.error(message)
}

function explain(error, fallback) {
  // Only show our own messages. The SDK error can include private request data.
  switch (error?.data?.error) {
    case 'invalid_auth':
    case 'token_expired':
    case 'token_revoked':
    case 'account_inactive':
      return 'Slack access has ended. Check the installation and replace the affected token before restarting.'
    case 'missing_scope':
      return 'Slack needs additional permissions. Compare the app with manifest.json and reinstall it in your workspace.'
    case 'channel_not_found':
    case 'not_in_channel':
    case 'message_not_found':
    case 'thread_not_found':
      return 'Check that the original thread still exists and invite Studio Inbox to that channel.'
    default:
      return fallback
  }
}

function kind(data) {
  if (data.subarray(0, 8).toString('hex') === '89504e470d0a1a0a') return 'png'
  if (data.subarray(0, 3).toString('hex') === 'ffd8ff') return 'jpg'
  if (data.toString('latin1', 0, 4) === 'RIFF' && data.toString('latin1', 8, 12) === 'WEBP') return 'webp'
  if (data.toString('latin1', 4, 8) === 'ftyp') return 'mp4'
}

async function download(client, fileID) {
  const { file } = await client.files.info({ file: fileID })
  const url = new URL(file.url_private_download || file.url_private)
  if (url.origin !== 'https://files.slack.com' || file.size > limit || !kinds.has(file.mimetype)) {
    throw new Error('Unsupported Slack attachment')
  }
  const response = await fetch(url, {
    redirect: 'error', headers: { authorization: 'Bearer ' + token }, signal: AbortSignal.timeout(90000),
  })
  if (!response.ok || Number(response.headers.get('content-length')) > limit) throw new Error()
  const chunks = []
  let size = 0
  for await (const chunk of response.body) {
    size += chunk.length
    if (size > limit) throw new Error()
    chunks.push(chunk)
  }
  const data = Buffer.concat(chunks)
  if (kind(data) !== kinds.get(file.mimetype)) throw new Error()
  return data
}

async function listen(app, account) {
  const pending = new Map()
  const allowed = body => body.team?.id === account.team && body.user.id === owner
  app.shortcut({ type: 'message_action', callback_id: 'studio_select' }, async ({ shortcut, client, ack }) => {
    await ack()
    const modal = { type: 'modal', title: plain('Studio Inbox'), close: plain('Close') }
    const open = view => client.views.open({ trigger_id: shortcut.trigger_id, view: { ...modal, ...view } })
    if (!allowed(shortcut)) {
      await open({ blocks: [section('Only the member who set up this connector can use it.')] })
      return
    }
    const { message, channel } = shortcut
    const brief = message.text?.trim()
    const choices = []
    if (brief) choices.push({ label: 'Message text only', text: brief })
    for (const file of message.files || []) {
      if (!file.id || file.size > limit || (file.mimetype && !kinds.has(file.mimetype))) continue
      const label = (file.name || file.id).slice(0, 50)
      choices.push({ label: 'File only · ' + label, file: file.id })
      if (brief) choices.push({ label: 'Text and file · ' + label, file: file.id, text: brief })
    }
    const help = 'Choose message text or a PNG, JPEG, WebP or MP4 up to 100 MiB. The app must have access to the file.'
    if (!choices.length) {
      await open({ blocks: [section(help)] })
      return
    }
    const key = id()
    const destination = { ...account, channel: channel.id, thread: message.thread_ts || message.ts }
    pending.set(key, { choices, destination })
    setTimeout(() => pending.delete(key), 300000).unref()
    await open({
      callback_id: 'studio_save', private_metadata: key, submit: plain('Save locally'),
      blocks: [
        section('Save on your studio computer. Check its terminal for the folder. Nothing will be posted.'),
        ...(brief ? [section(brief.slice(0, 500))] : []),
        { type: 'input', block_id: 'source', label: plain('What to save'), element: {
          type: 'static_select', action_id: 'choice', placeholder: plain('Choose one'),
          options: choices.slice(0, 100).map(({ label }, i) => ({ text: plain(label), value: String(i) })),
        } },
        section(help),
      ],
    })
  })

  app.view('studio_save', async ({ body, view, client, ack }) => {
    const key = view.private_metadata
    const item = pending.get(key)
    const choice = item?.choices[view.state.values.source.choice.selected_option?.value]
    if (!allowed(body) || !choice) {
      await ack({ response_action: 'errors', errors: { source: 'Selection expired. Reopen the message menu.' } })
      return
    }
    pending.delete(key)
    await ack()
    try {
      const data = choice.file && await download(client, choice.file)
      const dir = path.join(inbox, key)
      await fs.mkdir(inbox, { recursive: true, mode: 0o700 })
      await fs.mkdir(dir, { mode: 0o700 })
      if (data) await write(path.join(dir, 'source.' + kind(data)), data)
      if (choice.text) await write(path.join(dir, 'prompt.txt'), choice.text)
      await write(path.join(dir, 'thread.json'), JSON.stringify(item.destination))
      console.log('Saved in', dir, '\nSelection ID', key)
    } catch (error) {
      console.error(explain(error, 'Could not save the selection. Check disk space, file type, size and channel access, then select again.'))
    }
  })
  app.error(async error => console.error(explain(error, 'Slack could not open this selection. Check your connection and try again.')))
  await app.start()
  console.log('Ready. Choose Select for Studio from a Slack message menu. Press Ctrl+C to stop.')
}

async function approve(phrase) {
  if (!process.stdin.isTTY || !process.stdout.isTTY) return false
  const prompt = readline.createInterface({ input: process.stdin, output: process.stdout })
  try {
    return await prompt.question('Type ' + phrase + ' to confirm. Enter cancels.\n> ') === phrase
  } finally {
    prompt.close()
  }
}

async function send(client, destination, dir, filename) {
  const file = await fs.stat(filename)
  if (!file.isFile() || file.size > limit) return fail('Choose a PNG or MP4 up to 100 MiB.')
  const { permalink } = await client.chat.getPermalink({ channel: destination.channel, message_ts: destination.thread })
  if (!permalink) return fail('Slack could not find the original thread. Select the message again.')
  console.log('Check this thread before posting.\n', permalink)
  const data = await fs.readFile(filename)
  const ext = kind(data)
  if (data.length > limit || !['png', 'mp4'].includes(ext)) return fail('Choose the exported PNG or MP4 up to 100 MiB.')
  const preview = path.join(dir, 'review-' + id() + '.' + ext)
  await write(preview, data)
  try {
    console.log('Open this local copy and check what everyone in the channel will see.\n', preview)
    if (!await approve('POST ' + destination.channel + ' ' + destination.thread)) return console.log('Cancelled.')
  } finally {
    await fs.unlink(preview)
  }
  const name = 'artwork.' + ext
  const { upload_url, file_id } = await client.files.getUploadURLExternal({ filename: name, length: data.length })
  if (new URL(upload_url).protocol !== 'https:' || !/^F[A-Z0-9]+$/.test(file_id)) throw new Error()
  const result = await fetch(upload_url, {
    method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: data,
    redirect: 'error', signal: AbortSignal.timeout(120000),
  })
  if (!result.ok) throw new Error()
  // Keep the file ID even if Slack's completion response is interrupted.
  await write(path.join(dir, file_id + '.json'), JSON.stringify({ ...destination, file: file_id }))
  console.log('To remove this upload use node studio.cjs undo', path.basename(dir), file_id)
  await client.files.completeUploadExternal({
    files: [{ id: file_id, title: name }], channel_id: destination.channel, thread_ts: destination.thread,
  })
  console.log('Shared in the selected thread.')
}

async function main() {
  const [command, selection, value] = process.argv.slice(2)
  if (!['listen', 'send', 'undo', 'revoke'].includes(command)) return fail('Use listen, send, undo or revoke. See README.txt.')
  if (!token || !appToken || !/^[UW][A-Z0-9]+$/.test(owner)) return fail('Set the three environment variables shown in README.txt.')
  const app = new App({
    token, appToken, socketMode: true, deferInitialization: true,
    clientOptions: { retryConfig: { retries: 0 } },
  })
  const { client } = app
  const auth = await client.auth.test()
  if (!auth.bot_id || !auth.team_id) return fail('Use the installed workspace app’s bot token.')
  const account = { team: auth.team_id, bot: auth.bot_id, owner }
  if (command === 'listen') {
    await app.init()
    return listen(app, account)
  }
  console.log('Workspace', auth.team, auth.team_id)
  if (command === 'revoke') {
    console.log('This disables the bot token. Undo any uploads first.')
    if (!await approve('REVOKE ' + account.team)) return console.log('Cancelled.')
    const response = await client.auth.revoke()
    console.log(response.revoked ? 'Bot token revoked. Revoke the app-level token in Slack too.' : 'Revoke both tokens in Slack.')
    return
  }
  if (!/^[a-f0-9]{16}$/.test(selection) || !value) return fail('Use a saved selection ID and artwork path or upload ID. See README.txt.')
  const dir = path.join(inbox, selection)
  const dest = await read(path.join(dir, 'thread.json'))
  if (Object.keys(account).some(key => account[key] !== dest[key]) ||
      !/^[CDG][A-Z0-9]+$/.test(dest.channel) || !/^\d+\.\d+$/.test(dest.thread)) {
    return fail('Select the original message again with this account.')
  }
  console.log('Channel', dest.channel, '· Thread', dest.thread)
  if (command === 'send') return send(client, dest, dir, value)
  if (!/^F[A-Z0-9]+$/.test(value)) return fail('Use the file ID printed for your upload.')
  const receipt = path.join(dir, value + '.json')
  const record = await read(receipt)
  if (record.file !== value || Object.keys(dest).some(key => record[key] !== dest[key])) throw new Error()
  console.log('This removes the shared file from Slack, including any other shares of that file.')
  if (!await approve('DELETE ' + value)) return console.log('Cancelled.')
  await client.files.delete({ file: value })
  await fs.unlink(receipt)
  console.log('Shared file deleted.')
}

main().catch(error => {
  fail(explain(error, 'Could not finish. Check the file path, saved IDs, connection, tokens and channel access. Check the thread before retrying a post.'))
})
