import { describe, expect, it, vi, beforeEach } from 'vitest';
import { BadRequestException, ConflictException, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { AvatarStorageService } from './avatar-storage.service';

const baseInput = {
  userId:'user-1', organizationId:'org-1', podcastId:'pod-1', episodeId:'ep-1',
  objectKey:'podcasts/pod-1/episode-audio/ep-1/test.mp3', uploadId:'upload-1'
};

function setStorageEnv() {
  process.env.S3_ENDPOINT='http://localhost:9000';
  process.env.S3_PUBLIC_ENDPOINT='http://localhost:9000';
  process.env.S3_BUCKET='audio-local';
  process.env.S3_ACCESS_KEY='test';
  process.env.S3_SECRET_KEY='test-secret';
  process.env.S3_FORCE_PATH_STYLE='true';
}

describe('multipart upload recovery unit tests', () => {
  beforeEach(setStorageEnv);

  it('validates duplicate or invalid parts before acquiring a completion lease', async () => {
    const db = {
      podcastMediaUpload:{findFirst:vi.fn().mockResolvedValue({id:'media-1',contentType:'audio/mpeg',expectedSize:BigInt(10),completionStartedAt:null,storageCompletedAt:null,abortRequestedAt:null}),updateMany:vi.fn()}
    };
    const storage = new AvatarStorageService(db as never);
    await expect(storage.completePodcastMultipartUpload({...baseInput,parts:[{partNumber:1,etag:'etag'},{partNumber:1,etag:'etag'}]})).rejects.toBeInstanceOf(BadRequestException);
    expect(db.podcastMediaUpload.updateMany).not.toHaveBeenCalled();
  });

  it('does not acquire a lease when Storage ListParts mismatches submitted parts', async () => {
    const db = {
      podcastMediaUpload:{
        findFirst:vi.fn().mockResolvedValue({id:'media-1',contentType:'audio/mpeg',expectedSize:BigInt(10),completionStartedAt:null,storageCompletedAt:null,abortRequestedAt:null}),
        updateMany:vi.fn()
      }
    };
    vi.stubGlobal('fetch',vi.fn(async (_url,init) => init?.method === 'GET'
      ? new Response('<ListPartsResult><Part><PartNumber>1</PartNumber><ETag>&quot;server-etag&quot;</ETag><Size>10</Size></Part></ListPartsResult>',{status:200})
      : new Response(null,{status:500})
    ));
    const storage = new AvatarStorageService(db as never);
    await expect(storage.completePodcastMultipartUpload({...baseInput,parts:[{partNumber:1,etag:'submitted-etag'}]})).rejects.toBeInstanceOf(BadRequestException);
    expect(db.podcastMediaUpload.updateMany).not.toHaveBeenCalled();
  });

  it('does not acquire a lease when Storage ListParts fails', async () => {
    const db = {
      podcastMediaUpload:{
        findFirst:vi.fn().mockResolvedValue({id:'media-1',contentType:'audio/mpeg',expectedSize:BigInt(10),completionStartedAt:null,storageCompletedAt:null,abortRequestedAt:null}),
        updateMany:vi.fn()
      }
    };
    vi.stubGlobal('fetch',vi.fn(async () => new Response(null,{status:503})));
    const storage = new AvatarStorageService(db as never);
    await expect(storage.completePodcastMultipartUpload({...baseInput,parts:[{partNumber:1,etag:'etag'}]})).rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(db.podcastMediaUpload.updateMany).not.toHaveBeenCalled();
  });

  it('rejects an active completion lease and recovers a stale lease', async () => {
    const activeDb = {
      podcastMediaUpload:{findFirst:vi.fn().mockResolvedValue({id:'media-1',contentType:'audio/mpeg',expectedSize:BigInt(10),completionStartedAt:new Date(),storageCompletedAt:null,abortRequestedAt:null}),updateMany:vi.fn()}
    };
    await expect(new AvatarStorageService(activeDb as never).completePodcastMultipartUpload({...baseInput,parts:[{partNumber:1,etag:'etag'}]})).rejects.toBeInstanceOf(ConflictException);

    const staleDb = {
      podcastMediaUpload:{
        findFirst:vi.fn().mockResolvedValue({id:'media-1',contentType:'audio/mpeg',expectedSize:BigInt(10),completionStartedAt:new Date(Date.now()-10*60*1000),storageCompletedAt:null,abortRequestedAt:null}),
        updateMany:vi.fn().mockResolvedValue({count:1}),
        findMany:vi.fn().mockResolvedValue([]),count:vi.fn().mockResolvedValue(0)
      },
      $transaction:vi.fn(async (callback:(tx:unknown)=>Promise<unknown>) => callback(staleDb)),
      episode:{updateMany:vi.fn().mockResolvedValue({count:1})}
    };
    vi.stubGlobal('fetch',vi.fn(async (_url,init) => {
      if (init?.method === 'GET') {
        return new Response('<ListPartsResult><Part><PartNumber>1</PartNumber><ETag>&quot;etag&quot;</ETag><Size>10</Size></Part></ListPartsResult>',{status:200});
      }
      if (init?.method === 'POST') return new Response(null,{status:200});
      return new Response(null,{status:200,headers:{'content-type':'audio/mpeg','content-length':'10'}});
    }));
    const storage = new AvatarStorageService(staleDb as never);
    await expect(storage.completePodcastMultipartUpload({...baseInput,parts:[{partNumber:1,etag:'etag'}]})).resolves.toMatchObject({uploaded:true});
  });

  it('retries database registration without completing the Storage object twice', async () => {
    const state = {usedAt:null as Date|null,storageCompletedAt:null as Date|null,completionStartedAt:null as Date|null,abortRequestedAt:null as Date|null,lastError:null as string|null};
    let postCount = 0;
    let transactionAttempts = 0;
    const db = {
      podcastMediaUpload:{
        findFirst:vi.fn(async () => ({id:'media-1',contentType:'audio/mpeg',expectedSize:BigInt(10),episodeId:'ep-1',...state})),
        updateMany:vi.fn(async (args: { data: { completionStartedAt?: Date | null; storageCompletedAt?: Date | null; usedAt?: Date | null; lastError?: string | null } }) => {
          if (args.data.completionStartedAt !== undefined) state.completionStartedAt=args.data.completionStartedAt;
          if (args.data.storageCompletedAt) state.storageCompletedAt=args.data.storageCompletedAt;
          if (args.data.usedAt) state.usedAt=args.data.usedAt;
          if (args.data.lastError) state.lastError=args.data.lastError;
          return {count:1};
        }),
        findMany:vi.fn().mockResolvedValue([])
      },
      episode:{updateMany:vi.fn().mockResolvedValue({count:1})},
      $transaction:vi.fn(async (callback:(tx:unknown)=>Promise<unknown>) => {
        transactionAttempts++;
        if (transactionAttempts === 1) throw new Error('database registration failed');
        return callback(db);
      })
    };
    vi.stubGlobal('fetch',vi.fn(async (_url,init) => {
      if (init?.method === 'GET') {
        return state.storageCompletedAt
          ? new Response(null,{status:404})
          : new Response('<ListPartsResult><Part><PartNumber>1</PartNumber><ETag>&quot;etag&quot;</ETag><Size>10</Size></Part></ListPartsResult>',{status:200});
      }
      if (init?.method === 'POST') { postCount++; return new Response(null,{status:200}); }
      return new Response(null,{status:200,headers:{'content-type':'audio/mpeg','content-length':'10'}});
    }));
    const storage = new AvatarStorageService(db as never);
    await expect(storage.completePodcastMultipartUpload({...baseInput,parts:[{partNumber:1,etag:'etag'}]})).rejects.toThrow('database registration failed');
    expect(postCount).toBe(1);
    await expect(storage.completePodcastMultipartUpload({...baseInput,parts:[{partNumber:1,etag:'etag'}]})).resolves.toMatchObject({uploaded:true});
    expect(postCount).toBe(1);
  });

  it('persists abortRequestedAt and permits retry after storage abort fails', async () => {
    const updates: Array<{ data: { abortRequestedAt?: Date | null } }> = [];
    const db = {
      podcastMediaUpload:{
        findFirst:vi.fn().mockResolvedValue({id:'media-1',completionStartedAt:null,abortRequestedAt:null}),
        updateMany:vi.fn(async (args: { data: { abortRequestedAt?: Date | null } }) => {updates.push(args); return {count:1};})
      }
    };
    let deleteAttempts = 0;
    vi.stubGlobal('fetch',vi.fn(async () => {
      deleteAttempts++;
      return new Response(null,{status:deleteAttempts===1?503:204});
    }));
    const storage = new AvatarStorageService(db as never);
    await expect(storage.abortPodcastMultipartUpload(baseInput)).rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(updates.some((update)=>update.data.abortRequestedAt)).toBe(true);
    await expect(storage.abortPodcastMultipartUpload(baseInput)).resolves.toMatchObject({aborted:true});
  });

  it('retains expired multipart recovery state when storage cleanup abort fails', async () => {
    const db = {
      creatorMembership:{findUnique:vi.fn().mockResolvedValue({role:{permissions:{some:()=>true}}})},
      podcast:{findFirst:vi.fn().mockResolvedValue({id:'pod-1'})},
      episode:{findFirst:vi.fn().mockResolvedValue({id:'ep-1'})},
      podcastMediaUpload:{
        findMany:vi.fn()
          .mockResolvedValueOnce([{objectKey:'podcasts/pod-1/old.mp3',uploadId:'old-upload'}])
          .mockResolvedValue([]),
        deleteMany:vi.fn().mockResolvedValue({count:0}),
        update:vi.fn().mockResolvedValue({}),
        updateMany:vi.fn().mockResolvedValue({count:1}),
        create:vi.fn().mockResolvedValue({id:'media-new'})
      }
    };
    vi.stubGlobal('fetch',vi.fn(async (_url,init) => init?.method === 'DELETE'
      ? new Response(null,{status:503})
      : new Response('<InitiateMultipartUploadResult><UploadId>new-upload</UploadId></InitiateMultipartUploadResult>',{status:200})
    ));
    const storage = new AvatarStorageService(db as never);
    await expect(storage.initiatePodcastMultipartUpload({
      ...baseInput,contentType:'audio/mpeg',size:10
    })).resolves.toMatchObject({uploadId:'new-upload'});
    expect(db.podcastMediaUpload.update).toHaveBeenCalledWith(expect.objectContaining({
      data:expect.objectContaining({abortRequestedAt:expect.any(Date),lastError:'Expired multipart object-storage abort failed'})
    }));
  });

  it('makes completion and abort atomic: abort wins or completion wins', async () => {
    const activeLease = {id:'media-1',completionStartedAt:new Date(),abortRequestedAt:null};
    const abortDb = {
      podcastMediaUpload:{
        findFirst:vi.fn().mockResolvedValue(activeLease),
        updateMany:vi.fn().mockResolvedValue({count:0})
      }
    };
    vi.stubGlobal('fetch',vi.fn(async () => new Response(null,{status:204})));
    await expect(new AvatarStorageService(abortDb as never).abortPodcastMultipartUpload(baseInput)).rejects.toBeInstanceOf(ConflictException);

    const abortFirstDb = {
      podcastMediaUpload:{
        findFirst:vi.fn().mockResolvedValue({id:'media-1',contentType:'audio/mpeg',expectedSize:BigInt(10),completionStartedAt:null,storageCompletedAt:null,abortRequestedAt:new Date()}),
        updateMany:vi.fn()
      }
    };
    await expect(new AvatarStorageService(abortFirstDb as never).completePodcastMultipartUpload({...baseInput,parts:[{partNumber:1,etag:'etag'}]})).rejects.toBeInstanceOf(ConflictException);
  });

  it('returns an idempotent result for a duplicate completion request', async () => {
    const db = {
      podcastMediaUpload:{
        findFirst:vi.fn()
          .mockResolvedValueOnce(null)
          .mockResolvedValueOnce({id:'media-1',contentType:'audio/mpeg',expectedSize:BigInt(10),usedAt:new Date()})
      }
    };
    const storage = new AvatarStorageService(db as never);
    await expect(storage.completePodcastMultipartUpload({...baseInput,parts:[{partNumber:1,etag:'etag'}]})).resolves.toMatchObject({uploaded:true,objectKey:baseInput.objectKey});
  });

  it('scopes every multipart operation to the podcast organization', async () => {
    const db = {podcastMediaUpload:{findFirst:vi.fn().mockResolvedValue(null)}};
    const storage = new AvatarStorageService(db as never);

    await expect(storage.multipartPartUrl({...baseInput,partNumber:1})).rejects.toBeInstanceOf(NotFoundException);
    expect(db.podcastMediaUpload.findFirst).toHaveBeenLastCalledWith(expect.objectContaining({
      where:expect.objectContaining({podcast:{is:{organizationId:'org-1',deletedAt:null}}})
    }));

    await expect(storage.multipartListParts(baseInput)).rejects.toBeInstanceOf(NotFoundException);
    expect(db.podcastMediaUpload.findFirst).toHaveBeenLastCalledWith(expect.objectContaining({
      where:expect.objectContaining({podcast:{is:{organizationId:'org-1',deletedAt:null}}})
    }));

    await expect(storage.abortPodcastMultipartUpload(baseInput)).rejects.toBeInstanceOf(NotFoundException);
    expect(db.podcastMediaUpload.findFirst).toHaveBeenLastCalledWith(expect.objectContaining({
      where:expect.objectContaining({podcast:{is:{organizationId:'org-1',deletedAt:null}}})
    }));

    await expect(storage.completePodcastMultipartUpload({...baseInput,parts:[{partNumber:1,etag:'etag'}]})).rejects.toBeInstanceOf(NotFoundException);
    expect(db.podcastMediaUpload.findFirst).toHaveBeenLastCalledWith(expect.objectContaining({
      where:expect.objectContaining({podcast:{is:{organizationId:'org-1',deletedAt:null}}})
    }));
  });

  it('does not remove media when the supplied episode belongs to another podcast', async () => {
    const db = {
      creatorMembership:{findUnique:vi.fn().mockResolvedValue({role:{permissions:[{permission:{key:'podcast.update'}}]}})},
      podcast:{findFirst:vi.fn().mockResolvedValue({id:'pod-1',coverImageUrl:null})},
      episode:{findFirst:vi.fn().mockResolvedValue(null)},
      podcastMediaUpload:{findFirst:vi.fn()},
      $transaction:vi.fn()
    };
    const storage = new AvatarStorageService(db as never);
    await expect(storage.removePodcastMedia({
      userId:'user-1',organizationId:'org-1',podcastId:'pod-1',episodeId:'episode-from-podcast-2',kind:'episode-audio'
    })).rejects.toBeInstanceOf(NotFoundException);
    expect(db.podcastMediaUpload.findFirst).not.toHaveBeenCalled();
    expect(db.$transaction).not.toHaveBeenCalled();
  });

});
