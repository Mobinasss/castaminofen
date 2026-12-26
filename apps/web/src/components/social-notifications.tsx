'use client';
import Link from 'next/link';

import { useEffect,useState } from 'react';
import { authenticatedRequest } from '@/lib/auth-api';
import { useAuthStore } from '@/lib/auth-store';
import { useTranslations } from 'next-intl';
type Notice={id:string;type:string;entityType:string;entityId:string;readAt:string|null;createdAt:string;actor?:{profile?:{displayName:string;handle?:string|null}|null}|null};
export function SocialNotifications({locale,onReadOne,onReadAll}:{locale:'fa'|'en';onReadOne?:()=>void;onReadAll?:()=>void}){
  const t = useTranslations('socialNotifications');const user=useAuthStore(s=>s.user);const [items,setItems]=useState<Notice[]>([]);useEffect(()=>{if(user)authenticatedRequest<Notice[]>('/social/notifications?unread=true').then(setItems).catch(()=>setItems([]));},[user?.id]);async function mark(id:string){await authenticatedRequest(`/social/notifications/${id}/read`,{method:'PATCH'});setItems(rows=>rows.filter(x=>x.id!==id));onReadOne?.();}if(!user)return null;async function markAll(){await authenticatedRequest('/notifications/read-all',{method:'PATCH'});setItems([]);onReadAll?.();}return <div className="simple-list">{items.length>0&&<button onClick={()=>void markAll()}>{t('markAllAsRead')}</button>}{items.map(n=><div key={n.id}><span><strong>{n.actor?.profile?.displayName??(t('aListener'))}</strong><span>{label(n.type,t)}</span></span>{(n.type==='GROUP_POST'||n.type==='GROUP_ACTIVITY')?<Link href={`/${locale}/groups/${n.entityId}`} onClick={()=>void mark(n.id)}>{t('openGroup')}</Link>:n.type==='DIRECT_MESSAGE'?<Link href={`/${locale}/messages/${n.entityId}`} onClick={()=>void mark(n.id)}>{t('openMessage')}</Link>:null}<button onClick={()=>void mark(n.id)}>{t('markRead')}</button></div>)}{!items.length&&<p className="listener-muted">{t('youAreAllCaught')}</p>}</div>;}
function label(type:string,t:(key:string)=>string){return NOTICE_TYPES.includes(type)?t(`type_${type}`):type;}
const NOTICE_TYPES=['POST_LIKE','POST_COMMENT','POST_REPOST','POST_MENTION','COMMENT_MENTION','NEW_FOLLOWER','COMMENT_REPLY','COMMENT_LIKE','DISCUSSION_REPLY','FOLLOWED_CREATOR_NEW_EPISODE','DIRECT_MESSAGE','GROUP_POST','GROUP_ACTIVITY','GROUP_INVITE'];
