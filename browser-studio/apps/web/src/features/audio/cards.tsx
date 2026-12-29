import {browserSpeech} from '@openhiggsfield/providers';
import {addCreation,asset,sourceIds,sources} from '@openhiggsfield/studio-core';
import {Button,Field} from '@openhiggsfield/ui';
import {useEffect,useRef,useState} from 'react';
import {useLive} from '../../kit/live.ts';
import {type Media,ending,picture,toMedia} from '../../kit/media.ts';
import {MediaSlot} from '../../kit/media-pick.tsx';
import {useSoundSession} from '../../kit/sound-session.tsx';
import {decodeSpeech} from '../../kit/speech-cut.ts';
import {askForSource,modelLists,run} from '../../kit/studio.ts';
import {paintCard,papers,readGreeting,type Greeting} from './card-art.ts';
import {Recorder,useAudioJob} from './take-controls.tsx';
import './voice-studio.css';

interface Card extends Greeting {
  sound:'speech'|'recording'|'song'; voice:string; music:string; recording?:Media;
  image?:Media; track?:Media; trackKey?:string; result?:Media;
}
const example:Card={occasion:'You did it',recipient:'Sam',message:'From our first wobbly mile to your first marathon. I saved you the biggest slice of cake!',sender:'Maya',
  theme:'apricot',sound:'speech',voice:'af_heart',music:'Bouncy acoustic pop with handclaps and a warm lead vocal.'};
const media=['image','recording','track','result'] as const;
export function cardTrackKey(card:Card) {
  return JSON.stringify([card.sound,readGreeting(card),card.sound==='song'?card.music:card.voice]);
}

function CardPreview({card}:{card:Card}) {
  const ref=useRef<HTMLCanvasElement>(null);
  const [error,fail]=useState('');
  useEffect(()=>{
    let here=true,frame=0;
    let art:ImageBitmap|undefined;
    fail('');
    const draw=(ms:number)=>{
      if(!ref.current||!here)return;
      paintCard(ref.current,card,ms/1000,art);
      if(!window.matchMedia('(prefers-reduced-motion: reduce)').matches)frame=requestAnimationFrame(draw);
    };
    if(card.image)void picture(card.image.blob).then(image=>{
      if(!here){image.close();return;}
      art=image;draw(0);
    }).catch(e=>{if(here)fail((e as Error).message);});
    else draw(0);
    return ()=>{here=false;cancelAnimationFrame(frame);art?.close();};
  },[card]);
  return <>{error&&<p role="alert">{error}</p>}<canvas aria-label="Card artwork" ref={ref} width={960} height={1200}/></>;
}

export function Cards(){
  const {now:card,update,controls}=useSoundSession('greeting-card',example,media);
  const job=useAudioJob();
  const [recording,busy]=useState(false);
  const [allowed,allow]=useState(false);
  const songs=useLive(modelLists).elevenlabs?.models.find(m=>m.id==='music');
  const connected=useLive(sources).elevenlabs?.on;
  const own=card.sound==='recording';
  const song=card.sound==='song';
  const trackKey=cardTrackKey(card);
  const reuse=own?card.recording:card.trackKey===trackKey?card.track:undefined;
  const needsKey=song&&!reuse&&(!connected||!songs);
  const permission=!!(card.image||(own&&card.recording));
  useEffect(()=>{allow(false);},[card.image?.url,card.recording?.url,card.sound]);
  function change(patch:Partial<Card>){job.report('');update({result:undefined,...patch});}
  const invalid=!card.occasion.trim()||!card.recipient.trim()||!card.message.trim()||(own&&!reuse)||
    (permission&&!allowed)||needsKey||(song&&!card.music.trim());
  const make=()=>job.run(async(signal,onStatus)=>{
    if(invalid)throw Error('Check the message, media and permissions.');
    const text=readGreeting(card);
    const image=card.image?await picture(card.image.blob):undefined;
    try {
      let track=reuse;
      if(!track){
        const request=song?{model:songs!,duration:'15',prompt:'Write and perform a completely original short greeting song. '+card.music+' Sing these words: '+text}:
          {model:browserSpeech,prompt:text,voice:card.voice};
        const take=await run(request,'audio/cards',{signal,onStatus});
        signal.throwIfAborted();
        if(!take)return 'No sound requested. Review the sound settings and try again.';
        const file=await asset(take.assetId);
        if(!file||take.status!=='done')throw Error(take.error||'The soundtrack was not saved. Check Library before trying again.');
        track=toMedia(file,'Greeting.'+ending(file.type),take.assetId);
        // Keep paid takes even if the video encoder fails or the user stops the export.
        update({track,trackKey,result:undefined});
      }
      onStatus('Opening the sound');
      const sound=await decodeSpeech(track.blob);
      signal.throwIfAborted();
      if(sound.duration<.3||sound.duration>60||sound.numberOfChannels>2)
        throw Error('Use a mono or stereo recording between 0.3 and 60 seconds. Trim it in the voice workshop first.');
      if(!Array.from({length:sound.numberOfChannels},(_,i)=>sound.getChannelData(i)).some(ch=>ch.some(v=>Math.abs(v)>.0001)))
        throw Error('The soundtrack is silent. Try another recording.');
      const canvas=document.createElement('canvas');
      canvas.width=960;canvas.height=1200;
      const {writeMovie}=await import('@openhiggsfield/on-device');
      const movie=await writeMovie({canvas,sound,seconds:sound.duration,signal,fps:24,bitrate:4_000_000,
        draw:(_,seconds)=>paintCard(canvas,card,seconds,image),
        onProgress:f=>onStatus('Making your card · '+Math.round(f*100)+'%')});
      signal.throwIfAborted();
      if(!movie.size)throw Error('The video was empty. Try a recent browser.');
      onStatus('Saving your card');
      const saved=await addCreation(movie,{kind:'video',from:'audio/cards',modelName:'Greeting card',prompt:text,
        sourceIds:sourceIds(track.assetId,card.image?.assetId)});
      const result=toMedia(movie,'Greeting card.'+ending(movie.type),saved.assetId);
      update({result,...(!own?{track,trackKey}:{})});
      return 'Saved to Library. Play the card to hear the sound.';
    } finally {image?.close();}
  });
  const words=(label:string,key:'occasion'|'recipient'|'sender')=><Field label={label}><input maxLength={45} value={card[key]} onChange={e=>change({[key]:e.target.value})}/></Field>;
  return <div className="talk-page voice-desk">
    <header><a className="btn btn-soft" href="#/audio">Audio</a><h1 className="display">Greeting cards</h1><a className="btn btn-soft" href="#/studios/musical/cards">Edit as a movie</a><a className="btn btn-soft" href="#/library">Library</a></header>
    <div className="talk-grid">
      <section>
        <p>Make a personal video card with a spoken greeting, a song or your own recording.</p>
        <fieldset disabled={job.busy||recording}>
          {words('Occasion','occasion')}
          <div className="voice-time">{words('For','recipient')}{words('From','sender')}</div>
          <Field label="Personal message"><textarea rows={4} maxLength={190} value={card.message} onChange={e=>change({message:e.target.value})}/></Field>
          <Field label="Colours"><select value={card.theme} onChange={e=>change({theme:e.target.value as Card['theme']})}>
            {Object.keys(papers).map(key=><option key={key} value={key}>{key[0]!.toUpperCase()+key.slice(1)}</option>)}
          </select></Field>
          <MediaSlot label="Add a picture (optional)" hint="Replaces the smiling flower" accept="image" value={card.image} onChange={image=>change({image})}/>
          <Field label="Sound"><select value={card.sound} onChange={e=>change({sound:e.target.value as Card['sound']})}>
            <option value="speech">Spoken greeting · free</option>
            <option value="recording">My recording or song</option>
            <option value="song">New song · own key, paid</option>
          </select></Field>
          {own?<MediaSlot label="Choose a recording" accept="audio" hint="Up to one minute" value={card.recording} onChange={recording=>change({recording})}/>:
            song?<><Field label="How should it sound?"><textarea rows={2} maxLength={190} value={card.music} onChange={e=>change({music:e.target.value})}/></Field>
              <small>ElevenLabs receives your words and musical direction to create a 15-second song. Use original words. You approve the request before it runs.</small>
              {needsKey&&<Button onClick={()=>askForSource('Connect your ElevenLabs key to make a new song.','elevenlabs')}>Connect ElevenLabs</Button>}</>:
              <><Field label="Voice"><select value={card.voice} onChange={e=>change({voice:e.target.value})}>
                {browserSpeech.voice!.values.map(id=><option key={id} value={id}>{browserSpeech.voice!.labels?.[id]}</option>)}
              </select></Field><small>{browserSpeech.about}</small></>}
        </fieldset>
        {own&&<fieldset disabled={job.busy}><Recorder onPick={recording=>change({recording})} onBusy={busy} limit={59}/></fieldset>}
        <fieldset disabled={recording||job.busy}>
          {permission&&<label className="voice-permission"><input type="checkbox" checked={allowed} onChange={e=>allow(e.target.checked)}/> I have permission to use the media in this card.</label>}
          {controls}
          {!job.busy&&<Button tone="lime" disabled={!!invalid} onClick={()=>void make()}>{song&&!reuse?'Make song and card':'Make video card'}</Button>}
        </fieldset>
        {job.status}
      </section>
      <section>
        <h2>{card.result?'Your video card':'Artwork preview'}</h2>
        {card.result?<><video src={card.result.url} controls playsInline aria-label="Video greeting"/>
          <a className="btn btn-white" download={card.result.name} href={card.result.url}>Download video card</a></>:<CardPreview card={card}/>}
        {reuse&&<><small>{own?'Your recording':'Saved soundtrack · reused when you change only the artwork'}</small>
          <audio controls src={reuse.url} aria-label="Greeting sound"/></>}
        <a className="btn btn-soft" href="#/audio/voice">Trim or edit a recording</a>
      </section>
    </div>
  </div>;
}
