'use client';
import {useEffect,useRef,useState} from 'react';
import {Bookmark, LoaderCircle, Pause, Play, UserPlus, UserMinus} from 'lucide-react';
import {authenticatedRequest} from '@/lib/auth-api';
import {useAuthStore} from '@/lib/auth-store';
import {usePlayerStore, type PlayerTrack} from '@/lib/player-store';
import { useTranslations } from 'next-intl';

export function PodcastSubscriptionButton({podcastId,compact=false}:{podcastId:string;locale:'en'|'fa';compact?:boolean}){
  const t = useTranslations('listenerActions');
 const [active,setActive]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');const user=useAuthStore(s=>s.user);
 useEffect(()=>{if(!user){setActive(false);return;}let live=true;authenticatedRequest<{subscribed:boolean}>(`/listener/podcasts/${podcastId}/subscription`).then(x=>{if(live)setActive(x.subscribed);}).catch(()=>{});return()=>{live=false;};},[user?.id,podcastId]);
 async function toggle(){if(!user)return;setBusy(true);setError('');try{await authenticatedRequest(`/listener/podcasts/${podcastId}/subscribe`,{method:active?'DELETE':'POST'});setActive(!active);}catch(e){setError(e instanceof Error?e.message:'Request failed');}finally{setBusy(false);}}
 const label=!user?(t('signInToFollow')):busy?'…':active?(t('unfollow')):(t('followPodcast'));
 return <><button type="button" className={compact?'card-action':'listener-action'} disabled={!user||busy} aria-pressed={active} aria-label={label} title={label} onClick={(event)=>{event.preventDefault();event.stopPropagation();void toggle();}}>{compact?(active?<UserMinus size={16}/>:<UserPlus size={16}/>):label}</button>{error?<span className="listener-error" role="status">{error}</span>:null}</>;
}
export function EpisodeFavoriteButton({episodeId,compact=false}:{episodeId:string;locale:'en'|'fa';compact?:boolean}){
  const t = useTranslations('listenerActions');
 const [active,setActive]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');const user=useAuthStore(s=>s.user);
 useEffect(()=>{if(!user){setActive(false);return;}let live=true;authenticatedRequest<{favorited:boolean}>(`/listener/episodes/${episodeId}/favorite`).then(x=>{if(live)setActive(x.favorited);}).catch(()=>{});return()=>{live=false;};},[user?.id,episodeId]);
 async function toggle(){if(!user)return;setBusy(true);setError('');try{await authenticatedRequest(`/listener/episodes/${episodeId}/favorite`,{method:active?'DELETE':'POST'});setActive(!active);}catch(e){setError(e instanceof Error?e.message:'Request failed');}finally{setBusy(false);}}
 const label=!user?(t('signInToSave')):busy?'…':active?(t('removeFavorite')):(t('addToFavorites'));
 return <><button type="button" className={compact?'episode-header-icon-action':'listener-secondary-action'} disabled={!user||busy} aria-pressed={active} aria-label={label} title={label} onClick={(event)=>{event.preventDefault();event.stopPropagation();void toggle();}}>{compact?<Bookmark size={16} fill={active?'currentColor':'none'}/>:label}</button>{error?<span className="listener-error" role="status">{error}</span>:null}</>;
}
export function EpisodePlayButton({
 episodeId, audioUrl, durationSeconds, title, podcastTitle, podcastSlug, artworkUrl, author, creatorName, startAtSeconds, locale
}:{
 episodeId:string; audioUrl:string; durationSeconds:number|null|undefined; locale:'en'|'fa'; startAtSeconds?:number | undefined;
 title:string; podcastTitle:string; podcastSlug:string; artworkUrl?:string|null|undefined; author?:string|null|undefined; creatorName?:string|null|undefined;
}){
 const t = useTranslations('listenerActions');
 const track=usePlayerStore(s=>s.track);
 const status=usePlayerStore(s=>s.status);
 const active=track?.id===episodeId;
 const playing=active&&(status==='playing'||status==='buffering');
 const busy=active&&(status==='loading'||status==='buffering');
 const disabled=active&&status==='loading';
 const payload:PlayerTrack={id:episodeId,title,podcastTitle,podcastSlug,author,creatorName,artworkUrl,audioUrl,durationSeconds};
 const deepLinkKey=useRef<string|null>(null);
 useEffect(()=>{
  const key=`${episodeId}:${startAtSeconds??''}`;
  if(deepLinkKey.current===key)return;
  deepLinkKey.current=key;
  if(startAtSeconds===undefined||!Number.isFinite(startAtSeconds)||startAtSeconds<0)return;
  if(active){usePlayerStore.getState().seek(startAtSeconds);return;}
  void usePlayerStore.getState().loadTrack(payload,{autoplay:false,startAtSeconds});
 },[episodeId,startAtSeconds,active,title,podcastTitle,podcastSlug,author,creatorName,artworkUrl,audioUrl,durationSeconds]);
 function toggle(){
  if(!active){void usePlayerStore.getState().loadTrack(payload,{autoplay:true});return;}
  void usePlayerStore.getState().toggle();
 }
 const label=busy?(locale==='fa'?'در حال آماده‌سازی…':'Loading…'):playing?(t('pause')):(t('play'));
 return <button type="button" className="episode-header-icon-action episode-header-play" aria-label={label} title={label} onClick={toggle} disabled={!audioUrl||disabled}>
  {busy?<LoaderCircle size={19} className="player-spin"/>:playing?<Pause size={19} fill="currentColor"/>:<Play size={19} fill="currentColor"/>}
 </button>;
}
