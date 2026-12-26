import type { Metadata } from 'next';
import { SavedSocialPosts } from '@/components/saved-social-posts';
export const metadata:Metadata={title:'Saved posts | Castaminofen'};
export default async function SavedPostsPage({params}:{params:Promise<{locale:string}>}){const {locale}=await params;return <SavedSocialPosts locale={locale==='fa'?'fa':'en'}/>;}
