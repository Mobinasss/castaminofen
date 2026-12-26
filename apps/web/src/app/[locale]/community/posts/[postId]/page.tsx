import type { Metadata } from 'next';
import { SocialPostDetail } from '@/components/social-post-detail';
export const metadata: Metadata = { title: 'Post | Castaminofen', description: 'Community post and discussion on Castaminofen.' };
export default async function SocialPostPage({params}:{params:Promise<{locale:string;postId:string}>}) { const {locale,postId}=await params; return <SocialPostDetail locale={locale==='fa'?'fa':'en'} postId={postId}/>; }
