'use client';
import { useEffect, useState } from 'react';
import { authenticatedRequest } from '@/lib/auth-api';
import { useTranslations } from 'next-intl';
type Blocked = { id: string; profile: { displayName: string; handle: string | null } | null; blockedAt: string };
export function BlockedUsersManager({}: { locale: 'fa' | 'en' }) {
  const t = useTranslations('blockedUsersManager');
 const [items,setItems] = useState<Blocked[]>([]); const [ready,setReady] = useState(false); const [busy,setBusy] = useState<string|null>(null); const [error,setError] = useState('');
 async function load(){ try { const data=await authenticatedRequest<{items:Blocked[]}>('/social/me/blocked'); setItems(data.items); } catch(e){setError(e instanceof Error?e.message:'Unable to load blocked users');} finally{setReady(true);} }
 useEffect(()=>{void load();},[]);
 async function unblock(id:string){setBusy(id);setError('');try{await authenticatedRequest(`/social/users/${id}/block`,{method:'DELETE'});setItems(old=>old.filter(x=>x.id!==id));}catch(e){setError(e instanceof Error?e.message:'Unable to unblock user');}finally{setBusy(null);}}
 return <section className="blocked-users-manager"><h3>{t('blockedUsers')}</h3>{!ready?<p>{t('loading')}</p>:items.length?items.map(item=><div className="blocked-user-row" key={item.id}><span><strong>{item.profile?.displayName??(t('unavailableUser'))}</strong>{item.profile?.handle?<small>@{item.profile.handle}</small>:null}</span><button type="button" disabled={busy===item.id} onClick={()=>void unblock(item.id)}>{busy===item.id?'…':t('unblock')}</button></div>):<p className="listener-muted">{t('youHaveNotBlocked')}</p>}{error?<small className="listener-error">{error}</small>:null}</section>;
}
