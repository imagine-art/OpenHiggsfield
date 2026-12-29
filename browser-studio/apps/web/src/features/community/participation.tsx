import { Button, Dialog, Field, LinkButton, toast } from '@openhiggsfield/ui';
import { Flag, Heart } from 'lucide-react';
import type PocketBase from 'pocketbase';
import { useState } from 'react';
import { myCreatorProfile } from '../../kit/community-publish.ts';
import { Pager, ReadNotice, useAction } from './actions.tsx';
import { activity, type Subject } from './activity.ts';
import { creatorUrl, useRemote, type CloudProps, type Post, type Profile } from './hosted.ts';

function Report({ pb, subject, id }: { pb: PocketBase; subject: Subject; id: string }) {
  const [open, show] = useState(false);
  const [reason, edit] = useState('');
  const { busy, run, error } = useAction();
  return <>
    <Button tone="plain" size="small" onClick={() => show(true)}><Flag size={14}/>Report {subject}</Button>
    <Dialog title={'Report ' + subject} open={open} onClose={() => { if (!busy) show(false); }}>
      <form className="stack" onSubmit={e => {
        e.preventDefault();
        void run(async () => {
          await activity(pb).report(subject, id, reason);
          toast('Report sent for review.');
          edit(''); show(false);
        });
      }}>
        <Field label="What should the team review?">
          <textarea data-focus className="input" required maxLength={2000} value={reason} onChange={e => edit(e.target.value)}/>
        </Field>
        <p className="small dim">Community reviewers can see your account and message. Your report stays private.</p>
        <Button type="submit" tone="lime" busy={busy} disabled={!reason.trim()}>Send report</Button>
        {error}
      </form>
    </Dialog>
  </>;
}

export function ProfileActivity({ pb, account, creator }: CloudProps & { creator: Profile }) {
  const stats = useRemote('achievements-' + creator.id, () => activity(pb).profile(creator.id));
  return <section className="stack com-participation">
    <div className="row wrap">
      {account?.id === creator.owner ? <LinkButton href="#/community/cloud">Edit profile</LinkButton> :
        account ? <Report pb={pb} subject="profile" id={creator.id}/> :
          <LinkButton href="#/community/cloud" size="small">Sign in to follow or report</LinkButton>}
    </div>
    {!stats.value ? <ReadNotice {...stats}/> : <details>
      <summary>Achievements · {stats.value.projects} projects · {stats.value.shots} shots · {stats.value.liked} likes</summary>
      <div className="com-awards">
        {([
          ['Portfolio', 'Add a portrait, a specialty and a bio.', !!(creator.photo && creator.bio && creator.headline)],
          ['Director', 'Publish a project.', stats.value.projects > 0],
          ['Behind the lens', 'Publish a shot.', stats.value.shots > 0],
          ['First audience', 'Receive a like.', stats.value.liked > 0]
        ] as const).map(([name, about, earned]) => <article key={name} data-earned={earned}>
          <strong>{name}</strong><span>{earned ? 'Earned' : 'Locked'}</span><small>{about}</small>
        </article>)}
      </div>
    </details>}
  </section>;
}

export function Discussion({ pb, post, account }: CloudProps & { post: Post }) {
  const social = activity(pb);
  const [page, turn] = useState(1);
  const [draft, type] = useState('');
  const [deleting, choose] = useState('');
  const { busy, run, error } = useAction();
  const profile = useRemote('author-' + account?.id, async () => account ? await myCreatorProfile(pb) ?? null : null);
  const mine = profile.value;
  const reaction = useRemote('like-' + post.id + mine?.id, () => social.reaction(post.id, mine?.id));
  const comments = useRemote('comments-' + post.id + page, () => social.comments(post.id, page));
  function submit(id?: string) {
    void run(async () => {
      if (id) {
        await social.remove(id);
        choose('');
      } else if (mine) {
        await social.post(post.id, mine.id, draft);
        type('');
      }
      turn(1); comments.refresh();
    });
  }
  return <section className="com-participation stack">
    <div className="row between wrap">
      <h2>Comments</h2>
      {!reaction.value ? <ReadNotice {...reaction}/> : mine ?
        <Button size="small" busy={busy} aria-pressed={!!reaction.value.id} onClick={() => void run(async () => {
          await social.react(post.id, mine.id, reaction.value?.id);
          reaction.refresh();
        })}>
          <Heart size={14} fill={reaction.value.id ? 'currentColor' : 'none'}/>
          {reaction.value.id ? 'Unlike' : 'Like'} · {reaction.value.total}
        </Button> : <span className="dim">{reaction.value.total} {reaction.value.total === 1 ? 'like' : 'likes'}</span>}
      <Button size="small" onClick={() => { comments.refresh(); reaction.refresh(); }}>Refresh comments</Button>
    </div>
    {mine ? <form className="stack" onSubmit={e => { e.preventDefault(); submit(); }}>
      <Field label={'Comment publicly as @' + mine.handle}>
        <textarea className="input" required maxLength={2000} value={draft} disabled={busy} onChange={e => type(e.target.value)}/>
      </Field>
      <div className="row wrap">
        <Button size="small" type="submit" tone="white" busy={busy} disabled={!draft.trim()}>Post comment</Button>
        <small className="dim">Likes and comments show your public profile.</small>
      </div>
    </form> : profile.value === undefined ? <ReadNotice {...profile}/> :
      <div><LinkButton href="#/community/cloud" size="small">{account ? 'Set up your public profile' : 'Sign in to like or comment'}</LinkButton></div>}
    {error}
    {!comments.value ? <ReadNotice {...comments}/> : <>
      {!comments.value.items.length && <p className="dim">No comments here yet.</p>}
      {comments.value.items.map(item => {
        const creator = item.expand?.creator;
        return <article key={item.id} className="com-copy">
          <div className="row wrap between">
            <div className="row wrap">
              {creator && <a href={creatorUrl(creator)}><strong>@{creator.handle}</strong></a>}
              <time dateTime={item.created} className="small dim">{new Date(item.created).toLocaleDateString()}</time>
            </div>
            <div className="row wrap">
              {account && account.id !== creator?.owner && <Report pb={pb} subject="comment" id={item.id}/>}
              {account && (account.id === post.expand?.creator?.owner || account.id === creator?.owner) && (deleting === item.id ? <>
                <Button size="small" busy={busy} onClick={() => submit(item.id)}>Delete comment</Button>
                <Button size="small" disabled={busy} onClick={() => choose('')}>Cancel</Button>
              </> : <Button tone="plain" size="small" onClick={() => choose(item.id)}>Remove</Button>)}
            </div>
          </div>
          <p dir="auto">{item.message}</p>
        </article>;
      })}
      <Pager page={page} pages={comments.value.totalPages} move={turn}/>
    </>}
  </section>;
}

export function ActivityReports({ pb, subject }: { pb: PocketBase; subject: Subject }) {
  const social = activity(pb);
  const { busy, error, run } = useAction();
  const list = useRemote('review-' + subject, () => social.review(subject));
  function decide(report: string, hide: boolean) {
    if (hide && subject === 'profile' && !confirm('Hide this creator and all their posts, comments and likes?')) return;
    void run(async () => {
      await social.decide(subject, report, hide);
      list.refresh();
    });
  }
  return <section className="panel stack">
    <div className="row between wrap"><h2>{subject === 'profile' ? 'Profile' : 'Comment'} reports</h2>
      <Button size="small" onClick={list.refresh}>Refresh</Button></div>
    {error}
    {!list.value ? <ReadNotice {...list}/> : !list.value.items.length ? <p>No reports waiting.</p> : list.value.items.map(report => {
      const creator = report.expand?.profile;
      const comment = report.expand?.comment;
      return <div className="stack com-copy" key={report.id}>
        <p>{report.reason}</p>
        {creator && <a className="com-credit" href={creatorUrl(creator)}>Review @{creator.handle}</a>}
        {comment && <><blockquote>{comment.message}</blockquote>
          <a className="com-credit" href={'#/community/projects/' + encodeURIComponent(comment.post)}>View discussion</a></>}
        <div className="row wrap">
          {(creator || comment) && <Button size="small" disabled={busy} onClick={() => decide(report.id, true)}>Hide {subject} and resolve</Button>}
          <Button size="small" disabled={busy} onClick={() => decide(report.id, false)}>{creator || comment ? 'Dismiss report' : 'Mark resolved'}</Button>
        </div>
      </div>;
    })}
  </section>;
}
