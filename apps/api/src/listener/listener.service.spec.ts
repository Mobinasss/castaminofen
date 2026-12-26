import { describe, expect, it, vi } from 'vitest';
import { ListenerService } from './listener.service';

describe('ListenerService',()=>{

  it('aggregates recent playback checkpoints into one listening-history session and weights interests by listened seconds',async()=>{
    const tx={
      listeningProgress:{upsert:vi.fn().mockResolvedValue({positionSeconds:90})},
      listeningHistory:{findFirst:vi.fn().mockResolvedValue({id:'history-1'}),update:vi.fn().mockResolvedValue({}),create:vi.fn()},
      userCategoryInterest:{upsert:vi.fn().mockResolvedValue({})}
    };
    const prisma={
      episode:{findFirst:vi.fn().mockResolvedValue({id:'ep1',durationSeconds:600,podcast:{id:'pod1',categories:[{categoryId:'cat1'}]}})},
      $transaction:vi.fn(async (callback:(client:typeof tx)=>Promise<unknown>)=>callback(tx))
    };
    const service=new ListenerService(prisma as never);
    await service.saveProgress('user1',{episodeId:'ep1',positionSeconds:90,listenedSeconds:30});
    expect(tx.listeningHistory.update).toHaveBeenCalledWith({where:{id:'history-1'},data:expect.objectContaining({listenedSeconds:{increment:30}})});
    expect(tx.listeningHistory.create).not.toHaveBeenCalled();
    expect(tx.userCategoryInterest.upsert).toHaveBeenCalledWith(expect.objectContaining({create:expect.objectContaining({weight:30}),update:{weight:{increment:30}}}));
  });

  it('creates a new listening-history session when no recent checkpoint exists',async()=>{
    const tx={
      listeningProgress:{upsert:vi.fn().mockResolvedValue({positionSeconds:15})},
      listeningHistory:{findFirst:vi.fn().mockResolvedValue(null),update:vi.fn(),create:vi.fn().mockResolvedValue({})},
      userCategoryInterest:{upsert:vi.fn().mockResolvedValue({})}
    };
    const prisma={
      episode:{findFirst:vi.fn().mockResolvedValue({id:'ep1',durationSeconds:600,podcast:{id:'pod1',categories:[]}})},
      $transaction:vi.fn(async (callback:(client:typeof tx)=>Promise<unknown>)=>callback(tx))
    };
    const service=new ListenerService(prisma as never);
    await service.saveProgress('user1',{episodeId:'ep1',positionSeconds:15,listenedSeconds:15});
    expect(tx.listeningHistory.create).toHaveBeenCalledWith(expect.objectContaining({data:expect.objectContaining({userId:'user1',episodeId:'ep1',listenedSeconds:15})}));
  });

  it('does not create a subscription for a non-public podcast',async()=>{
    const prisma={podcast:{findFirst:vi.fn().mockResolvedValue(null)},podcastSubscription:{upsert:vi.fn()}};
    const service=new ListenerService(prisma as never);
    await expect(service.subscribe('user-a','podcast-private')).rejects.toThrow('Podcast not found');
    expect(prisma.podcastSubscription.upsert).not.toHaveBeenCalled();
  });
  it('scopes playlist deletion to its owner',async()=>{
    const prisma={playlist:{deleteMany:vi.fn().mockResolvedValue({count:0})}};
    const service=new ListenerService(prisma as never);
    await expect(service.deletePlaylist('user-a','playlist-b')).rejects.toThrow('Playlist not found');
    expect(prisma.playlist.deleteMany).toHaveBeenCalledWith({where:{id:'playlist-b',userId:'user-a'}});
  });
  it('rejects playlist reorder requests that omit or duplicate items',async()=>{
    const tx={playlist:{findFirst:vi.fn().mockResolvedValue({id:'p1',items:[{id:'i1'},{id:'i2'}]})},playlistItem:{update:vi.fn()}};
    const prisma={$transaction:vi.fn(async (callback: (value: typeof tx)=>Promise<unknown>)=>callback(tx))};
    const service=new ListenerService(prisma as never);
    await expect(service.reorderPlaylist('u1','p1',['i1','i1'])).rejects.toThrow('Order must contain every playlist item exactly once');
    expect(prisma.$transaction).toHaveBeenCalledOnce();
    expect(tx.playlistItem.update).not.toHaveBeenCalled();
  });
});
