'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Headphones } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { PodcastArtwork } from '@/components/podcast-artwork';

type Podcast = { id:string; title:string; slug:string; description?:string|null|undefined; author?:string|null|undefined; coverImageUrl?:string|null|undefined; totalEpisodes:number };
type Settings = { enabled:boolean; slideCount:number; intervalMs:number; selectedPodcastSlug:string };
const API=(process.env.NEXT_PUBLIC_API_BASE_URL??'http://localhost:4000/api/v1').replace(/\/$/,'');
export function DiscoveryHero({ podcasts, locale }: { podcasts:Podcast[]; locale:'fa'|'en' }) {
  const t = useTranslations('discoveryHero');
 const [settings,setSettings]=useState<Settings>({enabled:true,slideCount:5,intervalMs:6000,selectedPodcastSlug:''}); const [customPodcast,setCustomPodcast]=useState<Podcast|null>(null); const [index,setIndex]=useState(0); const [paused,setPaused]=useState(false); const [descriptionExpanded,setDescriptionExpanded]=useState(false);
 useEffect(()=>{let active=true;fetch(`${API}/catalog/ui/navigation`,{cache:'no-store'}).then(r=>r.ok?r.json():null).then(x=>{if(active&&x?.data?.discoveryHero)setSettings(s=>({...s,...x.data.discoveryHero}));}).catch(()=>{});return()=>{active=false};},[]);
 useEffect(()=>{if(!settings.selectedPodcastSlug){setCustomPodcast(null);return;}let active=true;fetch(`${API}/catalog/podcasts/${encodeURIComponent(settings.selectedPodcastSlug)}`,{cache:'no-store'}).then(r=>r.ok?r.json():null).then(x=>{if(active){const exact=x?.data??x;setCustomPodcast(exact?.slug===settings.selectedPodcastSlug?exact as Podcast:null);}}).catch(()=>{if(active)setCustomPodcast(null)});return()=>{active=false}},[settings.selectedPodcastSlug]);
 const slides=useMemo(()=>{const list=podcasts.filter(p=>p.totalEpisodes>0);const chosen=(customPodcast?.slug===settings.selectedPodcastSlug?customPodcast:undefined)??(settings.selectedPodcastSlug?list.find(p=>p.slug===settings.selectedPodcastSlug):undefined);const ordered=chosen?[chosen,...list.filter(p=>p.id!==chosen.id)]:list;return ordered.slice(0,Math.max(1,settings.slideCount));},[podcasts,settings,customPodcast]);
 const item=slides.length?slides[index%slides.length]:undefined;
 useEffect(()=>{if(paused||slides.length<2||!settings.enabled||window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;const timer=window.setInterval(()=>setIndex(i=>(i+1)%slides.length),settings.intervalMs);return()=>window.clearInterval(timer);},[paused,slides.length,settings.enabled,settings.intervalMs]);
 useEffect(()=>{setIndex(0);setDescriptionExpanded(false)},[slides.length]);
 useEffect(()=>{setDescriptionExpanded(false)},[item?.id]);
 if(!settings.enabled||!item)return null;
 return <section className="discovery-hero" aria-label={t('popularPodcasts')} onMouseEnter={()=>setPaused(true)} onMouseLeave={()=>setPaused(false)} onFocus={()=>setPaused(true)} onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget as Node|null))setPaused(false)}}>
  <div className="discovery-hero__slide" key={item.id}>
   <Link className="discovery-hero__art" href={`/${locale}/podcasts/${item.slug}`} aria-label={item.title}>
    <PodcastArtwork src={item.coverImageUrl} alt={item.title} source="podcast" fallback={<span>C.</span>} />
   </Link>
   <div className="discovery-hero__copy">
    <span className="listener-eyebrow"><Headphones size={14}/> {t('popularWithListeners')}</span>
    <h2><Link href={`/${locale}/podcasts/${item.slug}`}>{item.title}</Link></h2>
    <div className={`discovery-hero__description${descriptionExpanded?' is-expanded':''}`}>
     <p>{item.description?.trim() || t('aListenerFavouriteOn')}</p>
    </div>
    {item.description?.trim() ? <button type="button" className="discovery-hero__more" aria-expanded={descriptionExpanded} onClick={()=>setDescriptionExpanded(value=>!value)}>{descriptionExpanded?t('showLess'):t('showMore')}</button> : null}
   </div>
  </div>
  {slides.length>1?<div className="discovery-hero__controls"><button type="button" aria-label={t('previousSlide')} onClick={()=>setIndex(i=>(i-1+slides.length)%slides.length)}><ChevronLeft size={17}/></button><div className="discovery-hero__dots">{slides.map((p,i)=><button key={p.id} type="button" aria-label={`${t('slide')} ${i+1}`} aria-current={i===index} onClick={()=>setIndex(i)}/>)}</div><button type="button" aria-label={t('nextSlide')} onClick={()=>setIndex(i=>(i+1)%slides.length)}><ChevronRight size={17}/></button></div>:null}
 </section>;
}
