import { useEffect, useState } from 'react';
import { asset, creations, edits, moveName, projects } from '@openhiggsfield/studio-core';
import { Button, Dialog, Field, LinkButton, toast } from '@openhiggsfield/ui';
import { connectCommunity, defaultCommunity, disconnectCommunity, useCommunityHost } from '../../kit/community-host.ts';
import { useAsset, useLive } from '../../kit/live.ts';
import { go } from '../../kit/router.ts';
import { Pager, ReadNotice, useAction } from './actions.tsx';
import { portfolio } from './shot.ts';
import { ReviewReports, Following } from './feed.tsx';
import { CloudLibrary } from './cloud-library.tsx';
import { creditOf, STUDIO_HANDLE } from './credit.ts';
import type { Permission } from './project-links.ts';
import {
  acceptedMedia, backup, creatorUrl, maxPost, memberFilter, postUrl, publishPost, restore, useRemote,
  type Copy, type MemberProps, type Profile, type Post
} from './hosted.ts';

function Connection() {
  const { pb, account } = useCommunityHost();
  const [address, setAddress] = useState(defaultCommunity);
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [otp, setOtp] = useState('');
  const { run, error, busy } = useAction();
  function clear() {
    setOtp(''); setCode(''); setEmail('');
    pb?.authStore.clear();
  }
  return <section className="panel stack">
    <div className="row wrap between"><h2>Community account</h2>
      {pb && <Button size="small" onClick={() => { clear(); disconnectCommunity(); }} disabled={busy}>Disconnect</Button>}
    </div>
    {!pb ? <>
      <p>Join your group to publish work, save posts and open private backups on other devices.</p>
      <details className="com-settings" open>
        <summary>Advanced · Connect a community</summary>
        <div className="stack">
          <Field label="Community address"><input className="input" type="url" placeholder="https://community.example.org" value={address}
            onChange={e => setAddress(e.target.value)} disabled={busy}/></Field>
          <p className="dim small">Use the address from your organizer. This host will receive your sign-in email and any files you share or back up.</p>
          <Button tone="lime" busy={busy} disabled={!address.trim()} onClick={() => void run(() => connectCommunity(address))}>Connect community</Button>
          <details><summary>Set up a host</summary>
            <p className="small">Use a dedicated PocketBase installation with email delivery and request limits. Copy <code>apps/runner/pb_migrations</code> and <code>apps/runner/pb_hooks</code> next to the server binary before startup. Add the <a className="com-credit" download href="./pb_migrations/1798531200_project_shares.js">private link migration</a> to the migrations folder. Add members to users and reviewers to studio_moderators. Set <code>STUDIO_COMMUNITY_ORIGIN</code> to the secure server origin when building this studio. A local server can use http://127.0.0.1:8090.</p>
          </details>
        </div>
      </details>
    </> : account ? <div className="row between wrap">
      <p>Signed in as {account.email}. Closing the page ends this session.</p>
      <p>Your account ID <strong>{account.id}</strong></p>
      <LinkButton href="#/community/projects?links=1" size="small">Private project links</LinkButton>
      <Button onClick={clear}>Sign out</Button>
    </div> : <>
      <p>Members can sign in with a code sent by email. Ask your organizer for an invitation if you need one.</p>
      {!otp ? <form className="row wrap" onSubmit={e => {
        e.preventDefault();
        void run(async () => {
          try { setOtp((await pb.collection('users').requestOTP(email.trim())).otpId); }
          catch { throw Error('Could not request a code. Check the email and ask the organizer to check email delivery.'); }
        });
      }}>
        <input aria-label="Member email" className="input grow" type="email" required placeholder="Your email" value={email} disabled={busy} onChange={e => setEmail(e.target.value)}/>
        <Button tone="lime" busy={busy} type="submit">Email a code</Button>
      </form> : <form className="stack" onSubmit={e => {
        e.preventDefault();
        void run(async () => {
          try {
            const result = await pb.collection('users').authWithOTP(otp, code.trim());
            if (!result.record.verified) { clear(); throw Error(); }
            setOtp(''); setCode('');
          } catch { throw Error('That code could not be verified. Check it or request a new code.'); }
        });
      }}>
        <p>Check {email} for a code. Only members will receive one.</p>
        <div className="row wrap">
          <input className="input grow" aria-label="Email code" autoComplete="one-time-code" inputMode="numeric" required disabled={busy} value={code} onChange={e => setCode(e.target.value)}/>
          <Button tone="lime" busy={busy} type="submit">Sign in</Button>
          <Button disabled={busy} onClick={() => { setOtp(''); setCode(''); }}>Request a new code</Button>
        </div>
      </form>}
    </>}
    {pb && <details><summary>Advanced · Connected host</summary><p>{pb.baseURL}</p></details>}
    {error}
  </section>;
}

function EditProfile({ pb, account, profile, refresh }: MemberProps & { profile?: Profile; refresh: () => void }) {
  const [name, setName] = useState(profile?.displayName ?? '');
  const [handle, setHandle] = useState(profile?.handle ?? '');
  const [bio, setBio] = useState(profile?.bio ?? '');
  const [headline, setHeadline] = useState(profile?.headline ?? '');
  const [country, setCountry] = useState(profile?.country ?? '');
  const [website, setWebsite] = useState(profile?.website ?? '');
  const [photo, setPhoto] = useState<File>();
  const [removePhoto, remove] = useState(false);
  const { run, busy, error } = useAction();
  return <form className="panel stack" onSubmit={e => {
    e.preventDefault();
    void run(async () => {
      if (website && !portfolio(website)) throw Error('Use a secure link, starting with https://.');
      if (photo && photo.size > 2097152) throw Error('Choose a photo smaller than 2 MB.');
      const fields = { displayName: name.trim(), bio: bio.trim(), website: website.trim(), headline: headline.trim(), country: country.trim(),
        ...(photo ? { photo: new File([photo], 'profile.' + photo.type.split('/')[1], { type: photo.type }) } : removePhoto ? { photo: '' } : {}) };
      if (handle === STUDIO_HANDLE) throw Error('That address belongs to the example library. Choose another.');
      if (profile) await pb.collection('studio_profiles').update(profile.id, fields);
      else await pb.collection('studio_profiles').create({ owner: account.id, handle, ...fields });
      refresh();
      toast('Profile saved.');
    });
  }}>
    <div className="row wrap between"><h2>Public profile</h2>
      {profile && <LinkButton href={creatorUrl(profile)}>View profile</LinkButton>}
    </div>
    <p className="small dim">Your profile, account ID, likes and comments are public. Your email, saved posts, follows and cloud files stay private.</p>
    <Field label="Display name"><input className="input" required maxLength={64} value={name} onChange={e => setName(e.target.value)}/></Field>
    <Field label="Permanent profile name"><input className="input" required minLength={3} maxLength={32} disabled={!!profile} value={handle}
      placeholder="e.g. river-light" pattern="[a-z0-9][a-z0-9_\-]{2,31}" onChange={e => setHandle(e.target.value.toLowerCase())}/></Field>
    {!profile && <p className="dim small">Use 3 to 32 lowercase letters, numbers, underscores or dashes. Begin with a letter or number.</p>}
    <Field label="Profile picture · up to 2 MB"><input className="input" type="file" accept="image/png,image/jpeg,image/webp" onChange={e => {
      setPhoto(e.target.files?.[0]); remove(false);
    }}/></Field>
    {profile?.photo && !photo && <label><input type="checkbox" checked={removePhoto} onChange={e => remove(e.target.checked)}/> Remove current picture</label>}
    <Field label="Specialty"><input className="input" placeholder="Documentary editor" maxLength={100} value={headline} onChange={e => setHeadline(e.target.value)}/></Field>
    <Field label="Country or region"><input className="input" maxLength={80} value={country} onChange={e => setCountry(e.target.value)}/></Field>
    <Field label="Portfolio or social link"><input className="input" type="url" placeholder="https://" maxLength={500} value={website} onChange={e => setWebsite(e.target.value)}/></Field>
    <Field label="About you"><textarea className="input" maxLength={500} value={bio} onChange={e => setBio(e.target.value)}/></Field>
    <Button tone="lime" type="submit" disabled={!name.trim()} busy={busy}>{profile ? 'Save profile' : 'Publish profile'}</Button>
    {profile && <Button tone="plain" disabled={busy} onClick={() => {
      if (!confirm('Permanently remove your profile, posts, likes, comments and discussions on your posts? Your private files and copies saved by others will remain.')) return;
      void run(async () => {
        await pb.collection('studio_profiles').delete(profile.id);
        refresh();
        toast('Public profile and posts removed.');
      });
    }}>Remove public profile</Button>}
    {error}
  </form>;
}

function Publish({ pb, profile }: MemberProps & { profile: Profile }) {
  const [title, setTitle] = useState('');
  const [caption, setCaption] = useState('');
  const [tags, setTags] = useState('');
  const [id, setId] = useState('');
  const [storyId, setStory] = useState('');
  const [permission, allow] = useState<Permission>('read');
  const [prompts, sharePrompt] = useState(false);
  const [file, setFile] = useState<File>();
  const [url, setURL] = useState('');
  const [review, setReview] = useState(false);
  const { run, busy, error } = useAction();
  const library = useLive(creations.items).filter(c => c.status === 'done' && c.kind !== 'audio' && c.assetId);
  const selected = library.find(c => c.id === id);
  const local = useAsset(selected?.assetId);
  const list = useLive(projects.items);
  const project = list.find(p => p.id === storyId);
  useEffect(() => {
    if (!file) { setURL(''); return; }
    const src = URL.createObjectURL(file);
    setURL(src);
    return () => URL.revokeObjectURL(src);
  }, [file]);
  const src = file ? url : local;
  const video = file ? file.type.startsWith('video/') : selected?.kind === 'video';
  return <section className="panel stack">
    <h2>Share a shot or project</h2>
    <p className="dim">Publish a picture or clip up to 64 MB, a Cinema storyboard, or both.</p>
    <Field label="From your library"><select className="input" value={id} onChange={e => { setFile(undefined); sharePrompt(false); setId(e.target.value); }}>
      <option value="">Choose a shot</option>
      {library.map(c => <option value={c.id} key={c.id}>{c.title || c.prompt.slice(0, 80) || c.modelName}</option>)}
    </select></Field>
    <Field label="Or choose a file"><input className="input" type="file" key={id + (file ? 'file' : '')} accept={acceptedMedia} onChange={e => {
      const selectedFile = e.target.files?.[0];
      if (selectedFile) { setFile(selectedFile); sharePrompt(false); setId(''); }
    }}/></Field>
    {file && <div className="row wrap"><small>{file.name}</small><Button size="small" onClick={() => setFile(undefined)}>Remove file</Button></div>}
    <Field label="Title"><input className="input" value={title} maxLength={120} onChange={e => setTitle(e.target.value)}/></Field>
    <Field label="Description"><textarea className="input" value={caption} maxLength={1500} onChange={e => setCaption(e.target.value)}/></Field>
    <Field label="Tags separated by commas"><input className="input" value={tags} maxLength={300} onChange={e => setTags(e.target.value)}/></Field>
    {selected?.model && selected.prompt && selected.from !== 'upload' &&
      <label><input type="checkbox" checked={prompts} onChange={e => sharePrompt(e.target.checked)}/> Include my prompt and generation settings</label>}
    <Field label="Cinema storyboard"><select className="input" value={storyId} onChange={e => { setStory(e.target.value); allow('read'); }}>
      <option value="">No storyboard</option>
      {list.filter(p => p.shots.length > 0).map(p => <option key={p.id} value={p.id}>Share storyboard · {p.title}</option>)}
    </select></Field>
    {project && <Field label="Public access"><select className="input" value={permission} onChange={e => allow(e.target.value as Permission)}>
      <option value="read">Read the shot list only</option>
      <option value="remix">Remix with cast and camera settings</option>
    </select></Field>}
    <Button tone="lime" disabled={!title.trim() || (file || id ? !src : !project) || busy} onClick={() => setReview(true)}>Review post</Button>
    <Dialog open={review} title="Review public post" onClose={() => { if (!busy) setReview(false); }}>
      <div className="stack com-cloud">
        {src && (video ? <video controls playsInline src={src}/> : <img src={src} alt={title}/>)}
        <h3>{title}</h3><p>{caption}</p>{tags && <p>Tags · {tags}</p>}
        {selected?.model && <p>Made with {selected.modelName}</p>}
        {prompts && selected && <>
          <p>Public prompt · {selected.prompt}</p>
          <p>{[selected.aspect, selected.resolution, selected.duration && selected.duration + ' s',
            selected.seed != null && 'Seed ' + selected.seed].filter(Boolean).join(' · ')}</p>
        </>}
        {project && <details open><summary>{permission === 'read' ? 'Read-only shot list' : 'Remixable storyboard'} · {project.aspect}</summary>
          {creditOf(project.extras.communityCredit) && <p>Source credit · {creditOf(project.extras.communityCredit)}</p>}
          {permission === 'remix' && <>
            <p>{[project.look, ...Object.values(project.setup)].filter(Boolean).join(' · ')}</p>
            {project.characters.map(c => <p key={c.id}>{c.name} · {c.description} · {c.wardrobe}</p>)}
          </>}
          {project.shots.map(s => <p key={s.id}>{s.title} · {s.durationSec}s · {permission === 'remix' &&
            <>{s.framing} · {moveName(s.move)} · {s.speed}× · {project.characters.filter(c => s.characterIds.includes(c.id)).map(c => c.name).join(', ')} · </>}{s.action}</p>)}
        </details>}
        <p>Anyone can copy this post{src && ' and the selected file, including embedded metadata'}. Project source files stay private. Publish only with permission. Removing a post cannot recall copies.</p>
        <Button tone="lime" busy={busy} onClick={() => void run(async () => {
          const media = file ?? await asset(selected?.assetId);
          if ((id && !media) || (media && media.size > maxPost)) throw Error('Choose a picture or clip up to 64 MB.');
          if (storyId && !project) throw Error('This storyboard was removed. Select another one.');
          const post = await publishPost(pb, profile, title, caption, media, project, selected, prompts, permission, tags);
          setReview(false);
          go('community/projects/' + post.id);
        })}>Publish to community</Button>
        {error}
      </div>
    </Dialog>
  </section>;
}

function Vault({ pb, account }: MemberProps) {
  const [id, select] = useState('');
  const [page, move] = useState(1);
  const files = useLive(creations.items).filter(c => c.status === 'done' && c.assetId);
  const films = useLive(projects.items);
  const timelines = useLive(edits.items).filter(edit => !edit.room);
  const { run, busy, error } = useAction();
  const list = useRemote('vault-' + account.id + '-' + page, () =>
    pb.collection<Copy>('studio_vault').getList(page, 12, { filter: memberFilter(pb, account.id), sort: '-created' }));
  return <section className="panel stack">
    <div className="row wrap between"><h2>One-off backups</h2><Button size="small" onClick={list.refresh}>Refresh</Button></div>
    <p>Store a copy on this server for your account. Projects include all their original media, including trimmed or muted clips. Files can be up to 100 MB and projects up to 128 MB.</p>
    <div className="row wrap">
      <select className="input grow" aria-label="Item to back up" value={id} disabled={busy} onChange={e => select(e.target.value)}>
        <option value="">Choose a file or project</option>
        {files.map(c => <option key={c.id} value={c.id}>{c.kind} · {c.title || c.prompt.slice(0, 60) || c.modelName}</option>)}
        {films.map(p => <option key={p.id} value={p.id}>Film · {p.title}</option>)}
        {timelines.map(t => <option key={t.id} value={t.id}>Timeline · {t.name}</option>)}
      </select>
      <Button disabled={!id} busy={busy} onClick={() => void run(async () => {
        const c = files.find(x => x.id === id);
        const project = films.find(x => x.id === id);
        const edit = timelines.find(x => x.id === id);
        const source = project ?? edit ?? await asset(c?.assetId);
        if (!source) throw Error('This item was removed. Choose another.');
        await backup(pb, account.id, project?.title || edit?.name || c?.title || c?.prompt || c?.modelName || 'Untitled', source);
        move(1); list.refresh(); toast('Backup stored.');
      })}>Back up a copy</Button>
    </div>
    {error}
    {!list.value ? <ReadNotice {...list}/> : <>
      {!list.value.items.length && <p className="dim">No backups here yet.</p>}
      {list.value.items.map(copy => <div className="com-copy row between wrap" key={copy.id}>
        <div><strong>{copy.title}</strong><p className="dim small">{copy.kind} · {new Date(copy.created).toLocaleString()}</p></div>
        <div className="row wrap"><Button size="small" disabled={busy} onClick={() => void run(async () => go(await restore(pb, copy)))}>Open as new copy</Button>
          <Button size="small" disabled={busy} onClick={() => {
            if (confirm('Permanently delete this backup from the server? Your local files stay intact.'))
              void run(async () => { await pb.collection('studio_vault').delete(copy.id); list.refresh(); });
          }}>Delete backup</Button></div>
      </div>)}
      <Pager page={page} pages={list.value.totalPages} move={move}/>
    </>}
  </section>;
}

function MyPosts({ pb, profile }: MemberProps & { profile: Profile }) {
  const [page, move] = useState(1);
  const { busy, run, error } = useAction();
  const list = useRemote('mine-' + page + profile.id, () => pb.collection<Post>('studio_posts').getList(page, 12, {
    filter: pb.filter('creator = {:creator}', { creator: profile.id }), sort: '-created', requestKey: null
  }));
  return <section className="panel stack">
    <h2>My posts</h2>
    {error}
    {!list.value ? <ReadNotice {...list}/> : <>
      {!list.value.items.length && <p className="dim">Your published posts will appear here.</p>}
      {list.value.items.map(post => <div key={post.id} className="com-copy row wrap between">
        {post.listed && !post.blocked ? <a className="com-credit" href={postUrl(post)}>{post.title}</a> : <strong>{post.title}</strong>}
        {post.blocked ? <span>Hidden by a reviewer</span> : <div className="row wrap">
          <Button size="small" disabled={busy} onClick={() => {
            if (!post.listed && !confirm('Make the post and any shared storyboard public again?')) return;
            void run(async () => {
              await pb.collection('studio_posts').update(post.id, { listed: !post.listed });
              list.refresh();
            });
          }}>{post.listed ? 'Unpublish' : 'Publish again'}</Button>
          <Button size="small" disabled={busy} onClick={() => {
            if (confirm('Permanently delete this post and its media from the community?'))
              void run(async () => { await pb.collection('studio_posts').delete(post.id); list.refresh(); });
          }}>Delete post</Button>
        </div>}
      </div>)}
      <Pager page={page} pages={list.value.totalPages} move={move}/>
    </>}
  </section>;
}

function Member(props: MemberProps) {
  const { pb, account } = props;
  const own = useRemote('account-' + account.id, () => pb.collection<Profile>('studio_profiles').getList(1, 1, {
    filter: memberFilter(pb, account.id), requestKey: null
  }));
  const profile = own.value?.items[0];
  return <>
    {!own.value ? <ReadNotice {...own}/> : profile?.blocked ? <p>Publishing is disabled. Contact the organizer for help.</p> : <>
      <EditProfile {...props} profile={profile} key={profile?.id} refresh={own.refresh}/>
      {profile && <><Publish {...props} profile={profile}/><MyPosts {...props} profile={profile}/></>}
    </>}
    <Following {...props}/>
    <CloudLibrary/>
    <Vault {...props}/>
    <ReviewReports {...props}/>
  </>;
}

export function Cloud() {
  const { pb, account } = useCommunityHost();
  return <div className="com-cloud stack">
    <Connection/>
    {pb && account && <Member key={pb.baseURL + account.id} pb={pb} account={account}/>}
  </div>;
}
