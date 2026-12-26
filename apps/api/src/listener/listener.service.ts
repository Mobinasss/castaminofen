import { randomBytes } from 'node:crypto';
import { Inject, Injectable, NotFoundException, ConflictException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import type { ProgressDto, CreatePlaylistDto, UpdatePlaylistDto } from './listener.dto';

const publicEpisode = { status: 'PUBLISHED' as const, podcast: { is: { status: 'PUBLISHED' as const, visibility: 'PUBLIC' as const, deletedAt: null } } };
const publicPodcast = { status: 'PUBLISHED' as const, visibility: 'PUBLIC' as const, deletedAt: null };
const slugify = (value: string) => value.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9\u0600-\u06ff]+/g,'-').replace(/^-|-$/g,'').slice(0,120) || 'playlist';

@Injectable()
export class ListenerService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async dashboard(userId: string) {
    const [progress, history, favorites, subscriptions, playlists, listened] = await Promise.all([
      this.prisma.listeningProgress.findMany({ where:{userId,completedAt:null,positionSeconds:{gt:0},episode:{is:publicEpisode}}, orderBy:{lastPlayedAt:'desc'}, take:8,
        include:{episode:{select:{id:true,title:true,slug:true,durationSeconds:true,imageUrl:true,podcast:{select:{id:true,title:true,slug:true,coverImageUrl:true}}}}} }),
      this.prisma.listeningHistory.findMany({ where:{userId,episode:{is:publicEpisode}}, orderBy:{startedAt:'desc'}, take:8,
        include:{episode:{select:{id:true,title:true,slug:true,imageUrl:true,podcast:{select:{title:true,slug:true,coverImageUrl:true}}}}} }),
      this.prisma.episodeFavorite.findMany({where:{userId,episode:{is:publicEpisode}},orderBy:{createdAt:'desc'},take:8,include:{episode:{select:{id:true,title:true,slug:true,imageUrl:true,podcast:{select:{title:true,slug:true,coverImageUrl:true}}}}}}),
      this.prisma.podcastSubscription.findMany({where:{userId,podcast:{is:publicPodcast}},orderBy:{createdAt:'desc'},take:8,include:{podcast:{select:{id:true,title:true,slug:true,coverImageUrl:true,author:true}}}}),
      this.prisma.playlist.findMany({where:{userId},orderBy:{updatedAt:'desc'},take:8,include:{_count:{select:{items:true}}}}),
      this.prisma.listeningHistory.aggregate({where:{userId},_sum:{listenedSeconds:true},_count:{_all:true}})
    ]);
    return { continueListening:progress, recentlyPlayed:history, favorites, subscriptions, playlists, statistics:{listeningSeconds:listened._sum.listenedSeconds ?? 0, listeningEvents:listened._count._all} };
  }

  async library(userId: string) {
    const [subscriptions,favorites,history,playlists] = await Promise.all([
      this.prisma.podcastSubscription.findMany({where:{userId,podcast:{is:publicPodcast}},orderBy:{createdAt:'desc'},include:{podcast:{select:{id:true,title:true,slug:true,description:true,coverImageUrl:true,author:true,totalEpisodes:true}}}}),
      this.prisma.episodeFavorite.findMany({where:{userId,episode:{is:publicEpisode}},orderBy:{createdAt:'desc'},include:{episode:{select:{id:true,title:true,slug:true,durationSeconds:true,imageUrl:true,podcast:{select:{title:true,slug:true,coverImageUrl:true}}}}}}),
      this.prisma.listeningHistory.findMany({where:{userId,episode:{is:publicEpisode}},orderBy:[{startedAt:'desc'},{id:'desc'}],take:20,include:{episode:{select:{id:true,title:true,slug:true,durationSeconds:true,imageUrl:true,podcast:{select:{title:true,slug:true,coverImageUrl:true}}}}}}),
      this.prisma.playlist.findMany({where:{userId},orderBy:{updatedAt:'desc'},include:{_count:{select:{items:true}}}})
    ]);
    return {subscriptions,favorites,history,playlists};
  }

  async subscribe(userId:string,podcastId:string) {
    const podcast=await this.prisma.podcast.findFirst({where:{id:podcastId,...publicPodcast},select:{id:true}});
    if(!podcast) throw new NotFoundException('Podcast not found');
    await this.prisma.podcastSubscription.upsert({where:{userId_podcastId:{userId,podcastId}},create:{userId,podcastId},update:{}});
    return {subscribed:true,podcastId};
  }
  async unsubscribe(userId:string,podcastId:string) { await this.prisma.podcastSubscription.deleteMany({where:{userId,podcastId}}); return {subscribed:false,podcastId}; }

  async favorite(userId:string,episodeId:string) {
    const episode=await this.prisma.episode.findFirst({where:{id:episodeId,...publicEpisode},select:{id:true}});
    if(!episode) throw new NotFoundException('Episode not found');
    await this.prisma.episodeFavorite.upsert({where:{userId_episodeId:{userId,episodeId}},create:{userId,episodeId},update:{}});
    return {favorited:true,episodeId};
  }
  async unfavorite(userId:string,episodeId:string) { await this.prisma.episodeFavorite.deleteMany({where:{userId,episodeId}}); return {favorited:false,episodeId}; }

  async getProgress(userId:string,episodeId:string) {
    return this.prisma.listeningProgress.findUnique({where:{userId_episodeId:{userId,episodeId}},select:{positionSeconds:true,durationSeconds:true,completedAt:true,lastPlayedAt:true}});
  }
  async saveProgress(userId:string,input:ProgressDto) {
    const episode=await this.prisma.episode.findFirst({where:{id:input.episodeId,...publicEpisode},select:{id:true,durationSeconds:true,podcast:{select:{id:true,categories:{select:{categoryId:true}}}}}});
    if(!episode) throw new NotFoundException('Episode not found');
    const duration=episode.durationSeconds ?? input.durationSeconds ?? null;
    if(duration && input.positionSeconds > duration) throw new BadRequestException('Position exceeds episode duration');
    const completed=!!duration && input.positionSeconds >= Math.max(0,duration-15);
    const now=new Date();
    // هر checkpoint وضعیت جاری را به‌روزرسانی می‌کند؛ رویدادهای نزدیک برای یک
    // قسمت در یک بازه ۳۰ دقیقه‌ای تجمیع می‌شوند تا هر ۱۵ ثانیه یک History row نسازیم.
    const listened=Math.max(0,Math.min(input.listenedSeconds ?? 0, 60, duration ?? 86400));
    return this.prisma.$transaction(async tx=>{
      const progress=await tx.listeningProgress.upsert({where:{userId_episodeId:{userId,episodeId:input.episodeId}},create:{userId,episodeId:input.episodeId,positionSeconds:input.positionSeconds,durationSeconds:duration,lastPlayedAt:now,completedAt:completed?now:null},update:{positionSeconds:input.positionSeconds,durationSeconds:duration,lastPlayedAt:now,completedAt:completed?now:null}});
      if(listened>0){
        const sessionStart=new Date(now.getTime()-30*60*1000);
        const recent=await tx.listeningHistory.findFirst({where:{userId,episodeId:input.episodeId,endedAt:{gte:sessionStart}},orderBy:{endedAt:'desc'},select:{id:true}});
        if(recent){
          await tx.listeningHistory.update({where:{id:recent.id},data:{endedAt:now,listenedSeconds:{increment:listened}}});
        }else{
          await tx.listeningHistory.create({data:{userId,episodeId:input.episodeId,startedAt:now,endedAt:now,listenedSeconds:listened}});
        }
        // علاقه‌مندی موضوعی بر اساس ثانیه‌های واقعاً شنیده‌شده وزن می‌گیرد، نه تعداد checkpointها.
        for (const item of episode.podcast.categories) await tx.userCategoryInterest.upsert({where:{userId_categoryId:{userId,categoryId:item.categoryId}},create:{userId,categoryId:item.categoryId,weight:listened},update:{weight:{increment:listened}}});
      }
      return progress;
    });
  }

  async history(userId:string,pageInput=1,limitInput=20){
    const page=Math.max(1,Math.min(100000,Number.isFinite(pageInput)?pageInput:1));
    const limit=Math.max(1,Math.min(50,Number.isFinite(limitInput)?limitInput:20));
    const where={userId,episode:{is:publicEpisode}};
    const [items,total]=await this.prisma.$transaction([
      this.prisma.listeningHistory.findMany({where,skip:(page-1)*limit,take:limit,orderBy:[{startedAt:'desc'},{id:'desc'}],include:{episode:{select:{id:true,title:true,slug:true,durationSeconds:true,imageUrl:true,podcast:{select:{title:true,slug:true,coverImageUrl:true}}}}}}),
      this.prisma.listeningHistory.count({where})
    ]);
    return {items,pagination:{page,limit,total,pages:Math.ceil(total/limit)}};
  }

  async subscriptionStatus(userId:string,podcastId:string){
    return {subscribed:!!(await this.prisma.podcastSubscription.findUnique({where:{userId_podcastId:{userId,podcastId}},select:{podcastId:true}}))};
  }
  async favoriteStatus(userId:string,episodeId:string){
    return {favorited:!!(await this.prisma.episodeFavorite.findUnique({where:{userId_episodeId:{userId,episodeId}},select:{episodeId:true}}))};
  }

  async createPlaylist(userId:string,input:CreatePlaylistDto) {
    const slug = `${slugify(input.title)}-${randomBytes(4).toString('hex')}`;
    return this.prisma.playlist.create({data:{userId,title:input.title.trim(),slug,...(input.description!==undefined?{description:input.description}:{}),visibility:input.visibility??'PRIVATE'},include:{_count:{select:{items:true}}}});
  }
  async updatePlaylist(userId:string,id:string,input:UpdatePlaylistDto) {
    const owned=await this.prisma.playlist.findFirst({where:{id,userId},select:{id:true}}); if(!owned) throw new NotFoundException('Playlist not found');
    return this.prisma.playlist.update({where:{id},data:{...(input.title!==undefined?{title:input.title.trim()}:{}),...(input.description!==undefined?{description:input.description}:{}),...(input.visibility!==undefined?{visibility:input.visibility}:{})}});
  }
  async deletePlaylist(userId:string,id:string) { const result=await this.prisma.playlist.deleteMany({where:{id,userId}}); if(!result.count) throw new NotFoundException('Playlist not found'); return {deleted:true}; }
  async addPlaylistItem(userId:string,playlistId:string,episodeId:string) {
    return this.prisma.$transaction(async tx=>{
      const playlist=await tx.playlist.findFirst({where:{id:playlistId,userId},select:{id:true}}); if(!playlist) throw new NotFoundException('Playlist not found');
      const episode=await tx.episode.findFirst({where:{id:episodeId,...publicEpisode},select:{id:true}}); if(!episode) throw new NotFoundException('Episode not found');
      const existing=await tx.playlistItem.findUnique({where:{playlistId_episodeId:{playlistId,episodeId}},select:{id:true}}); if(existing) throw new ConflictException('Episode already exists in playlist');
      const aggregate=await tx.playlistItem.aggregate({where:{playlistId},_max:{position:true}});
      return tx.playlistItem.create({data:{playlistId,episodeId,position:(aggregate._max.position??-1)+1},include:{episode:{select:{id:true,title:true,slug:true}}}});
    },{isolationLevel:'Serializable'});
  }
  async removePlaylistItem(userId:string,playlistId:string,itemId:string) {
    await this.prisma.$transaction(async tx=>{
      const owned=await tx.playlist.findFirst({where:{id:playlistId,userId},select:{id:true}}); if(!owned) throw new NotFoundException('Playlist not found');
      const item=await tx.playlistItem.findFirst({where:{id:itemId,playlistId},select:{id:true}}); if(!item) throw new NotFoundException('Playlist item not found');
      await tx.playlistItem.delete({where:{id:itemId}});
      const remaining=await tx.playlistItem.findMany({where:{playlistId},orderBy:{position:'asc'},select:{id:true}});
      for (const [i, item] of remaining.entries()) await tx.playlistItem.update({ where: { id: item.id }, data: { position: -(i + 1) } });
      for (const [i, item] of remaining.entries()) await tx.playlistItem.update({ where: { id: item.id }, data: { position: i } });
    },{isolationLevel:'Serializable'});
    return {removed:true};
  }
  async reorderPlaylist(userId:string,playlistId:string,itemIds:string[]) {
    await this.prisma.$transaction(async tx=>{
      const playlist=await tx.playlist.findFirst({where:{id:playlistId,userId},include:{items:{select:{id:true}}}}); if(!playlist) throw new NotFoundException('Playlist not found');
      const actual=new Set(playlist.items.map(x=>x.id)); if(itemIds.length!==actual.size || new Set(itemIds).size!==itemIds.length || itemIds.some(x=>!actual.has(x))) throw new BadRequestException('Order must contain every playlist item exactly once');
      for (const [i, itemId] of itemIds.entries()) await tx.playlistItem.update({ where: { id: itemId }, data: { position: -(i + 1) } });
      for (const [i, itemId] of itemIds.entries()) await tx.playlistItem.update({ where: { id: itemId }, data: { position: i } });
    },{isolationLevel:'Serializable'});
    return {reordered:true};
  }
  async ownedPlaylist(userId:string,id:string) {
    const playlist=await this.prisma.playlist.findFirst({where:{id,userId},include:{items:{orderBy:{position:'asc'},include:{episode:{select:{id:true,title:true,slug:true,durationSeconds:true,imageUrl:true,podcast:{select:{title:true,slug:true,coverImageUrl:true}}}}}}}});
    if(!playlist) throw new NotFoundException('Playlist not found');
    return playlist;
  }
  async listPublicPlaylists() {
    return this.prisma.playlist.findMany({where:{visibility:'PUBLIC'},orderBy:{updatedAt:'desc'},take:24,select:{id:true,title:true,slug:true,description:true,updatedAt:true,user:{select:{profile:{select:{displayName:true}}}},_count:{select:{items:true}}}});
  }
  async publicPlaylist(slug:string) {
    const playlist=await this.prisma.playlist.findFirst({where:{slug,visibility:{in:['PUBLIC','UNLISTED']}},include:{user:{select:{profile:{select:{displayName:true,handle:true}}}},items:{where:{episode:{is:publicEpisode}},orderBy:{position:'asc'},include:{episode:{select:{id:true,title:true,slug:true,durationSeconds:true,imageUrl:true,publishedAt:true,podcast:{select:{title:true,slug:true,coverImageUrl:true}}}}}}}});
    if(!playlist) throw new NotFoundException('Playlist not found'); return playlist;
  }
  async recommendations(userId:string) {
    const interests=await this.prisma.userCategoryInterest.findMany({where:{userId},orderBy:{weight:'desc'},take:5,select:{categoryId:true}});
    const subscribed=await this.prisma.podcastSubscription.findMany({where:{userId},select:{podcastId:true}});
    const exclude=subscribed.map(x=>x.podcastId);
    const where={...publicPodcast, id:{notIn:exclude}, ...(interests.length?{categories:{some:{categoryId:{in:interests.map(x=>x.categoryId)}}}}:{})};
    const items=await this.prisma.podcast.findMany({where,orderBy:[{isFeatured:'desc'},{publishedAt:'desc'}],take:12,select:{id:true,title:true,slug:true,description:true,language:true,author:true,coverImageUrl:true,totalEpisodes:true,categories:{select:{category:{select:{name:true,slug:true}}}}}});
    return {items, basis:interests.length?'preferred_categories':'featured_and_recent'};
  }
}
