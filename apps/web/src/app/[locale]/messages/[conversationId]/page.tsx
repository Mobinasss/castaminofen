import type { Metadata } from 'next';
import { DirectConversation } from '@/components/direct-conversation';
export const metadata: Metadata = { title: 'Conversation | Castaminofen' };
export default async function ConversationPage({params}:{params:Promise<{locale:string;conversationId:string}>}) { const {locale,conversationId}=await params; return <DirectConversation locale={locale==='fa'?'fa':'en'} conversationId={conversationId} />; }
