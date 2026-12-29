import { useEffect, useState } from 'react';
import { projects } from '@openhiggsfield/studio-core';
import { Button, Dialog, Empty, LinkButton, toast } from '@openhiggsfield/ui';
import type PocketBase from 'pocketbase';
import type { RecordModel } from 'pocketbase';
import { useCommunityHost } from '../../kit/community-host.ts';
import { go } from '../../kit/router.ts';
import { Pager, ReadNotice, useAction } from './actions.tsx';
import { creatorUrl, memberFilter, postByCreator, postFilter, postRemix, postUrl, useRemote,
  type Bookmark, type CloudProps, type MemberProps, type Post, type Profile } from './hosted.ts';
import { portfolio, sharedSettings } from './shot.ts';
import { Player } from './player.tsx';
import { CreatorRow, PostGallery } from './explore.tsx';
import { ActivityReports, Discussion, ProfileActivity } from './participation.tsx';

const cloud = '#/community/cloud';
const status = 'listed = true && blocked = false && creator.blocked = false';

function usePublicMedia(url: string, fetchLocal = true) {
  // Local servers aren't in the production image or video source list. Read as a blob on demand.
  const local = url.startsWith('http://');
  const [blob, setBlob] = useState('');
  const [error, setError] = useState(false);
  useEffect(() => {
    if (!local || !fetchLocal) return;
    const control = new AbortController();
    let link = '';
    void fetch(url, { signal: control.signal, credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer' })
      .then(r => { if (!r.ok) throw Error(); return r.blob(); })
      .then(file => { if (!control.signal.aborted) setBlob(link = URL.createObjectURL(file)); })
      .catch(() => { if (!control.signal.aborted) setError(true); });
    return () => { control.abort(); if (link) URL.revokeObjectURL(link); };
  }, [local, url, fetchLocal]);
  return { src: local ? blob : url, error, setError };
}

function Portrait({ pb, creator }: { pb: PocketBase; creator: Profile }) {
  const url = creator.photo ? pb.files.getURL(creator, creator.photo) : '';
  const { src, error, setError } = usePublicMedia(url);
  return !src || error ? <span className="com-avatar com-initial">{Array.from(creator.displayName)[0]}</span> :
    <img className="com-avatar" loading="lazy" src={src} referrerPolicy="no-referrer" alt="" onError={() => setError(true)}/>;
}

function PublicMedia({ pb, post, detail = false }: { pb: PocketBase; post: Post; detail?: boolean }) {
  const [preview, allowPreview] = useState(true);
  const url = pb.files.getURL(post, post.media);
  const { src, error, setError } = usePublicMedia(url, detail || post.kind !== 'video');
  if (!detail && post.kind === 'video' && (!preview || url.startsWith('http://'))) return <span>Open video</span>;
  if (error) return <span>Media unavailable</span>;
  if (!src) return <span>Loading…</span>;
  if (post.kind === 'image') return <img src={src} loading="lazy" alt={post.title} referrerPolicy="no-referrer" onError={() => setError(true)}/>;
  return detail ? <Player id={pb.baseURL + '/' + post.id} src={src} title={post.title}/> :
    <video src={src} muted playsInline preload="metadata" onError={() => setError(true)}
      onPointerEnter={e => {
        if (e.pointerType === 'mouse' && !matchMedia('(prefers-reduced-motion: reduce)').matches)
          void e.currentTarget.play().catch(error => { if (error.name !== 'AbortError') allowPreview(false); });
      }}
      onPointerLeave={e => e.currentTarget.pause()}/>;
}

function Card({ pb, post, creator }: { pb: PocketBase; post: Post; creator?: Profile }) {
  const profile = creator || post.expand?.creator;
  return <article className="com-post">
    <a className="card" href={creator ? postByCreator({ ...post, expand: { creator } }) : postUrl(post)}>
      <span className="card-art"><PublicMedia key={post.media} pb={pb} post={post}/></span>
      <strong>{post.title}</strong>
    </a>
    {profile && <a className="small dim" href={creatorUrl(profile)}>@{profile.handle}</a>}
  </article>;
}

function Follow({ pb, account, creator }: MemberProps & { creator: Profile }) {
  const { run, busy, error } = useAction();
  const relation = useRemote('follow-' + creator.id + account.id, () => pb.collection('studio_follows').getList(1, 1, {
    filter: pb.filter('owner = {:owner} && creator = {:creator}', { owner: account.id, creator: creator.id }), requestKey: null
  }));
  if (!relation.value) return <ReadNotice {...relation}/>;
  const existing = relation.value.items[0];
  return <div>{error}<Button size="small" busy={busy} aria-pressed={!!existing} onClick={() => void run(async () => {
    if (existing) await pb.collection('studio_follows').delete(existing.id);
    else await pb.collection('studio_follows').create({ owner: account.id, creator: creator.id });
    relation.refresh();
  })}>{existing ? 'Unfollow' : 'Follow'}</Button></div>;
}

export function Following({ pb, account }: MemberProps) {
  const [page, move] = useState(1);
  const list = useRemote('following-' + account.id + page, () => pb.collection('studio_follows').getList(page, 12, {
    filter: memberFilter(pb, account.id) + ' && creator.blocked = false', expand: 'creator', sort: '-created', requestKey: null
  }));
  return <section className="panel stack">
    <h2>Following</h2>
    {!list.value ? <ReadNotice {...list}/> : <>
      {!list.value.items.length && <p>Follow an artist from their <a className="com-credit" href="#/community/creators">creator profile</a>.</p>}
      {list.value.items.map(row => {
        const creator: Profile | undefined = row.expand?.creator;
        return creator && <a className="com-credit" key={row.id} href={creatorUrl(creator)}>{creator.displayName} · @{creator.handle}</a>;
      })}
      <Pager page={page} pages={list.value.totalPages} move={move}/>
    </>}
  </section>;
}

function Directory({ pb, find, handle, account }: CloudProps & { find: string; handle?: string }) {
  const [page, move] = useState(1);
  const list = useRemote('directory-' + page + find + handle, async () => {
    const filter = handle ? pb.filter('handle = {:handle}', { handle }) :
      find ? pb.filter('(handle ~ {:q} || displayName ~ {:q} || bio ~ {:q} || headline ~ {:q})', { q: find }) : '';
    const people = await pb.collection<Profile>('studio_profiles').getList(page, 8, {
      filter: ['blocked = false', filter].filter(Boolean).join(' && '), sort: '-updated', requestKey: null
    });
    const rows = await Promise.all(people.items.map(async creator => {
      const posts = await pb.collection<Post>('studio_posts').getList(1, 6, {
        filter: postFilter(pb, '', creator.id), sort: '-created', requestKey: null
      });
      return { creator, posts: posts.items, count: posts.totalItems };
    }));
    return { rows, pages: people.totalPages };
  });
  if (!list.value) return <ReadNotice {...list}/>;
  const { rows, pages } = list.value;
  if (!rows.length && handle) return <Empty title="This creator is unavailable" action={<LinkButton href="#/community/creators">Browse creators</LinkButton>}/>;
  return <>
    {rows.map(({ creator, posts, count }) => <section key={creator.id} className="section com-creator">
      <div className="com-person">
        <Portrait pb={pb} creator={creator} key={creator.photo}/>
        <div><h2><a href={creatorUrl(creator)}>{creator.displayName}</a></h2>
          <small className="dim">@{creator.handle} · {count} public {count === 1 ? 'post' : 'posts'}</small>
          {creator.headline && <p>{creator.headline}</p>}
          <p>{creator.bio}</p>
          {handle && portfolio(creator.website) && <a className="com-credit" href={portfolio(creator.website)?.href} target="_blank" rel="noopener noreferrer">Portfolio ↗</a>}
          {handle && account && account.id !== creator.owner && <Follow pb={pb} creator={creator} account={account}/>}
        </div>
      </div>
      {posts.length > 0 ? <CreatorRow name={creator.displayName}>{posts.map(post => <Card pb={pb} key={post.id} post={post} creator={creator}/>)}</CreatorRow> :
        <p className="dim">No public projects yet.</p>}
    </section>)}
    <Pager page={page} pages={pages} move={move}/>
    {handle && rows[0] && <>
      <ProfileActivity pb={pb} account={account} creator={rows[0].creator}/>
      <PostGrid pb={pb} creator={rows[0].creator} find="" tab="profile" account={account}/>
    </>}
  </>;
}

function PostGrid({ pb, account, find, tab, creator }: CloudProps & { find: string; tab: string; creator?: Profile }) {
  const [page, move] = useState(1);
  const [liked, likes] = useState(false);
  const saved = tab === 'saved' && !liked;
  const [sort, order] = useState('-created');
  const [kind, filterKind] = useState('');
  const [model, filterModel] = useState('');
  const label = liked ? 'Posts I liked' : saved ? 'Saved community posts' : tab === 'projects' ? 'Shared storyboards' :
    tab === 'generations' ? 'Community shots' : creator ? 'All posts by ' + creator.displayName : 'Recent posts';
  const list = useRemote([tab, page, find, creator?.id, account?.id, sort, kind, model, liked].join('|'), async () => {
    if (saved && account) {
      const filter = [memberFilter(pb, account.id), 'post.listed = true && post.blocked = false && post.creator.blocked = false',
        find && pb.filter('(post.title ~ {:q} || post.caption ~ {:q} || post.creator.handle ~ {:q})', { q: find })].filter(Boolean).join(' && ');
      const result = await pb.collection<Bookmark>('studio_saves').getList(page, 12, {
        filter, expand: 'post.creator', sort, requestKey: null
      });
      return { posts: result.items.flatMap(item => item.expand?.post ?? []), pages: result.totalPages };
    }
    const filter = [postFilter(pb, find, creator?.id), tab === 'projects' && 'story != ""', tab === 'generations' && 'story = ""',
      kind && pb.filter('kind = {:kind}', { kind }), model && pb.filter('modelName ~ {:model}', { model }),
      liked && account && pb.filter('studio_likes_via_post.creator.owner ?= {:owner}', { owner: account.id })
    ].filter(Boolean).join(' && ');
    const result = await pb.collection<Post>('studio_posts').getList(page, 12, {
      filter, sort, expand: 'creator', requestKey: null
    });
    return { posts: result.items, pages: result.totalPages };
  });
  return <section className="section">
    <div className="section-head"><h2>{label}</h2>
      <div className="row wrap com-filters">
        {account && <Button size="small" aria-pressed={liked} tone={liked ? 'white' : 'soft'}
          onClick={() => { likes(!liked); move(1); }}>My likes</Button>}
        {!saved && <select className="input" aria-label="Media type" value={kind} onChange={e => { filterKind(e.target.value); move(1); }}>
          <option value="">All media</option><option value="image">Images</option><option value="video">Videos</option>
        </select>}
        {tab === 'generations' && <input className="input" aria-label="Filter by model" placeholder="Model name" value={model} onChange={e => { filterModel(e.target.value); move(1); }}/>}
        <select className="input" aria-label="Order posts" value={sort} onChange={e => { order(e.target.value); move(1); }}>
          <option value="-created">Newest first</option><option value="created">Oldest first</option>
        </select>
        <Button size="small" onClick={list.refresh}>Refresh</Button>
        {!saved && <LinkButton size="small" href={cloud}>{account ? 'Share a post' : 'Sign in to share'}</LinkButton>}
      </div>
    </div>
    {!list.value ? <ReadNotice {...list}/> : <>
      {!!list.value.posts.length && <PostGallery label={label}>{list.value.posts.map(post => <Card key={post.id} pb={pb} post={post} creator={creator}/>)}</PostGallery>}
      {!list.value.posts.length && <p className="dim">{find ? 'No matching posts.' : saved ? 'Open a public post and save it to see it here.' : 'No public posts here yet.'}</p>}
      <Pager page={page} pages={list.value.pages} move={move}/>
    </>}
  </section>;
}

function PostActions({ pb, account, post }: MemberProps & { post: Post }) {
  const [report, open] = useState(false);
  const [reason, explain] = useState('');
  const { run, error, busy } = useAction();
  const saved = useRemote('save-' + account.id + post.id, () => pb.collection<Bookmark>('studio_saves').getList(1, 1, {
    filter: pb.filter('owner = {:owner} && post = {:post}', { owner: account.id, post: post.id }), requestKey: null
  }));
  const mark = saved.value?.items[0];
  return <>
    {!saved.value ? <ReadNotice {...saved}/> :
      <Button aria-pressed={!!mark} disabled={busy} onClick={() => void run(async () => {
        if (mark) await pb.collection('studio_saves').delete(mark.id);
        else await pb.collection('studio_saves').create({ owner: account.id, post: post.id });
        saved.refresh();
      })}>{mark ? 'Remove saved post' : 'Save post'}</Button>}
    {post.expand?.creator?.owner !== account.id && <Button onClick={() => open(true)}>Report</Button>}
    {!report && error}
    <Dialog title="Report post" open={report} onClose={() => { if (!busy) open(false); }}>
      <div className="stack">
        <p>Explain what the community reviewers should check. Only reviewers see your report.</p>
        <textarea className="input" aria-label="Reason for report" value={reason} onChange={e => explain(e.target.value)} maxLength={1000}/>
        <Button tone="lime" disabled={!reason.trim()} busy={busy} onClick={() => void run(async () => {
          await pb.collection('studio_reports').create({ owner: account.id, post: post.id, reason: reason.trim() });
          open(false); explain(''); toast('Report sent for review.');
        })}>Send report</Button>
        {error}
      </div>
    </Dialog>
  </>;
}

function Detail({ pb, account, id, handle }: CloudProps & { id: string; handle?: string }) {
  const { busy, run, error } = useAction();
  const item = useRemote('detail-' + id + handle, () => pb.collection<Post>('studio_posts').getList(1, 1, {
    filter: [status, pb.filter('id = {:id}', { id }), handle && pb.filter('creator.handle = {:handle}', { handle })].filter(Boolean).join(' && '),
    expand: 'creator', requestKey: null
  }));
  if (!item.value) return <ReadNotice {...item}/>;
  const post = item.value.items[0];
  const creator = post?.expand?.creator;
  if (!post || !creator) return <Empty title="This project is unavailable" action={<LinkButton href="#/community/projects">Browse projects</LinkButton>}>
    Check the link or ask the creator whether it is still public.
  </Empty>;
  const recipe = sharedSettings(post);
  let storyboard;
  try { if (post.story) storyboard = postRemix(post); } catch { /* Never import an invalid snapshot. */ }
  return <article className="com-detail stack">
    <div className="row between wrap">
      <div><h2>{post.title}</h2><a href={creatorUrl(creator)}>{creator.displayName} · @{creator.handle}</a></div>
      <div className="row wrap">
        {account ? <PostActions pb={pb} account={account} post={post}/> : <LinkButton href={cloud}>Sign in to save or report</LinkButton>}
        {storyboard && <Button tone="lime" busy={busy} onClick={() => void run(async () => {
          // Recheck the author's permission against the server before copying.
          const latest = await pb.collection<Post>('studio_posts').getOne(post.id, { expand: 'creator' });
          const project = postRemix(latest);
          await projects.save(project);
          go('cinema/' + project.id);
        })}>Remix storyboard</Button>}
      </div>
    </div>
    {error}
    <PublicMedia key={post.media} pb={pb} post={post} detail/>
    <p>{post.caption}</p>
    <p className="dim">{new Date(post.created).toLocaleDateString()}{post.modelName && ' · ' + post.modelName}</p>
    {recipe && <div className="panel stack">
      <h3>Shot settings</h3><p>{recipe.prompt}</p>
      <p>{[recipe.aspect, recipe.resolution, recipe.duration && recipe.duration + ' s', recipe.seed && 'Seed ' + recipe.seed].filter(Boolean).join(' · ')}</p>
      <div><LinkButton href={recipe.href}>Use these settings</LinkButton></div>
    </div>}
    {storyboard && <details className="panel">
      <summary>Read storyboard · {storyboard.shots.length} shots</summary>
      <div className="stack"><p>{storyboard.look}</p>
        {storyboard.shots.map((shot, index) => <p key={index}>{index + 1}. {shot.title} · {shot.durationSec}s · {shot.action}</p>)}
      </div>
    </details>}
    <div><Button size="small" onClick={() => {
      const link = new URL(location.href);
      link.search = ''; link.hash = postByCreator(post);
      void navigator.clipboard?.writeText(link.href).then(() => toast('Project link copied.'), () => prompt('Copy the project link', link.href));
      if (!navigator.clipboard) prompt('Copy the project link', link.href);
    }}>Copy project link</Button></div>
    {post.credit && <p className="dim">Source credit · {post.credit}</p>}
    <Discussion pb={pb} account={account} post={post}/>
    <div><LinkButton href="#/community">Back to Community</LinkButton></div>
  </article>;
}

export function Hosted({ path, find }: { path: string[]; find: string }) {
  const { pb, account } = useCommunityHost();
  const [tab = '', name, segment, slug] = path;
  const detail = (tab === 'projects' || tab === 'creators') && !!name;
  if (!pb) return detail ? <Empty title="Connect to the creator’s community" action={<LinkButton href={cloud}>Set up community</LinkButton>}>
    Ask the creator for the community address, connect and reopen this link.
  </Empty> : null;
  const handle = tab === 'creators' ? name?.replace(/^@/, '') : undefined;
  const key = [pb.baseURL, account?.id, path.join('/'), find].join('|');
  if (detail && (tab === 'projects' || (segment === 'projects' && slug))) {
    return <Detail key={key} pb={pb} account={account} id={tab === 'projects' ? name! : slug!} handle={handle}/>;
  }
  if (tab === 'creators') return <Directory key={key} pb={pb} account={account} find={find} handle={handle}/>;
  if (tab === 'saved' && !account) return <LinkButton href={cloud}>Sign in for saved community posts</LinkButton>;
  return <PostGrid key={key} pb={pb} account={account} find={find} tab={tab}/>;
}

interface Report extends RecordModel { post: string; reason: string; expand?: { post?: Post } }
export function ReviewReports({ pb, account }: MemberProps) {
  const own = useRemote('reviewer-' + account.id, () => pb.collection('studio_moderators').getList(1, 1, { filter: memberFilter(pb, account.id) }));
  if (!own.value?.items.length) return null;
  return <>
    <Reports pb={pb}/>
    <ActivityReports pb={pb} subject="profile"/>
    <ActivityReports pb={pb} subject="comment"/>
  </>;
}
function Reports({ pb }: { pb: PocketBase }) {
  const { busy, error, run } = useAction();
  const list = useRemote('review', () => pb.collection<Report>('studio_reports').getList(1, 10, { filter: 'resolved = false', expand: 'post.creator', sort: 'created' }));
  function decide(report: string, hide: boolean) {
    void run(async () => {
      await pb.send('/api/studio/community/review', { method: 'POST', body: { report, hide } });
      list.refresh();
    });
  }
  return <section className="panel stack">
    <div className="row between wrap"><h2>Reports to review</h2><Button size="small" onClick={list.refresh}>Refresh</Button></div>
    {error}
    {!list.value ? <ReadNotice {...list}/> : !list.value.items.length ? <p>No reports waiting.</p> : list.value.items.map(report => {
      const post = report.expand?.post;
      return <div className="stack com-copy" key={report.id}>
        <p>{report.reason}</p>
        {post && <a className="com-credit" href={postUrl(post)}>{post.title} · @{post.expand?.creator?.handle}</a>}
        <div className="row wrap">
          {post && !post.blocked && <Button size="small" disabled={busy} onClick={() => decide(report.id, true)}>Hide post and resolve</Button>}
          <Button size="small" disabled={busy} onClick={() => decide(report.id, false)}>{post ? 'Dismiss report' : 'Mark resolved'}</Button>
        </div>
      </div>;
    })}
  </section>;
}
