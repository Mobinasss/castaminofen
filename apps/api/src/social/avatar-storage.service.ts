import { Inject, BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { createHash, createHmac, randomUUID } from 'node:crypto';
import { Readable } from 'node:stream';
import sharp from 'sharp';
import { PrismaService } from '../database/prisma.service';

const ALLOWED = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_BYTES = 5 * 1024 * 1024;

@Injectable()
export class AvatarStorageService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}
  private get db(): PrismaService { return this.prisma; }
  private config() {
    const endpoint = process.env.S3_ENDPOINT;
    const region = process.env.S3_REGION || 'us-east-1';
    const bucket = process.env.S3_BUCKET;
    const accessKey = process.env.S3_ACCESS_KEY;
    const secretKey = process.env.S3_SECRET_KEY;
    if (!endpoint || !bucket || !accessKey || !secretKey) throw new ServiceUnavailableException('Avatar storage is not configured');
    const publicEndpoint = process.env.S3_PUBLIC_ENDPOINT ? new URL(process.env.S3_PUBLIC_ENDPOINT) : new URL(endpoint);
    if (!['http:', 'https:'].includes(publicEndpoint.protocol) || publicEndpoint.username || publicEndpoint.password) throw new ServiceUnavailableException('S3_PUBLIC_ENDPOINT must be a valid HTTP(S) URL without credentials');
    return { endpoint: new URL(endpoint), publicEndpoint, region, bucket, accessKey, secretKey, pathStyle: process.env.S3_FORCE_PATH_STYLE !== 'false' };
  }
  private hmac(key: Buffer | string, value: string): Buffer { return createHmac('sha256', key).update(value).digest(); }
  private sha(value: string): string { return createHash('sha256').update(value).digest('hex'); }
  private encode(value: string): string { return encodeURIComponent(value).replace(/[!'()*]/g, c => `%${c.charCodeAt(0).toString(16).toUpperCase()}`); }
  private sign(method: string, key: string, expires: number, contentType?: string, contentLength?: number, usePublicEndpoint = false, extraQuery: Record<string,string> = {}): string {
    const c = this.config();
    const url = new URL((usePublicEndpoint ? c.publicEndpoint : c.endpoint).toString());
    if (c.pathStyle) url.pathname = `${url.pathname.replace(/\/$/, '')}/${c.bucket}${key ? `/${key.split('/').map(x => this.encode(x)).join('/')}` : ''}`;
    else { url.hostname = `${c.bucket}.${url.hostname}`; url.pathname = `${url.pathname.replace(/\/$/, '')}${key ? `/${key.split('/').map(x => this.encode(x)).join('/')}` : ''}`; }
    const now = new Date();
    const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
    const date = amzDate.slice(0, 8);
    const scope = `${date}/${c.region}/s3/aws4_request`;
    const signedHeaders = contentLength !== undefined ? 'content-length;content-type;host' : contentType ? 'content-type;host' : 'host';
    const params: Record<string, string> = {
      'X-Amz-Algorithm': 'AWS4-HMAC-SHA256',
      'X-Amz-Credential': `${c.accessKey}/${scope}`,
      'X-Amz-Date': amzDate,
      'X-Amz-Expires': String(expires),
      'X-Amz-SignedHeaders': signedHeaders
    };
    const canonicalQuery = Object.keys({...params,...extraQuery}).sort().map(k => `${this.encode(k)}=${this.encode({...params,...extraQuery}[k]!)}`).join('&');
    const canonicalHeaders = `${contentLength !== undefined ? `content-length:${contentLength}\n` : ''}${contentType ? `content-type:${contentType.trim()}\n` : ''}host:${url.host}\n`;
    const canonicalRequest = `${method}\n${url.pathname}\n${canonicalQuery}\n${canonicalHeaders}\n${signedHeaders}\nUNSIGNED-PAYLOAD`;
    const stringToSign = `AWS4-HMAC-SHA256\n${amzDate}\n${scope}\n${this.sha(canonicalRequest)}`;
    const kDate = this.hmac(`AWS4${c.secretKey}`, date);
    const kRegion = this.hmac(kDate, c.region);
    const kService = this.hmac(kRegion, 's3');
    const kSigning = this.hmac(kService, 'aws4_request');
    const signature = createHmac('sha256', kSigning).update(stringToSign).digest('hex');
    url.search = `${canonicalQuery}&X-Amz-Signature=${signature}`;
    return url.toString();
  }
  /** Verify that the configured bucket is reachable with the deployed credentials. */
  async checkConnectivity(): Promise<boolean> {
    const response = await fetch(this.sign('HEAD', '', 15), {
      method: 'HEAD',
      signal: AbortSignal.timeout(3000)
    });
    if (!response.ok) throw new Error(`Object storage health check failed with HTTP ${response.status}`);
    return true;
  }

  private signPostPolicy(key: string, contentType: string, expires: number) {
    const c = this.config();
    // The browser must reach this URL directly. The POST policy itself is host-independent,
    // while server-side HEAD/DELETE operations continue to use the private S3 endpoint.
    const url = new URL(c.publicEndpoint.toString());
    if (c.pathStyle) url.pathname = `${url.pathname.replace(/\/$/, '')}/${c.bucket}`;
    else url.hostname = `${c.bucket}.${url.hostname}`;
    const now = new Date();
    const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
    const date = amzDate.slice(0, 8);
    const scope = `${date}/${c.region}/s3/aws4_request`;
    const credential = `${c.accessKey}/${scope}`;
    const expiration = new Date(now.getTime() + expires * 1000).toISOString();
    const policy = {
      expiration,
      conditions: [
        { bucket: c.bucket }, { key }, { 'Content-Type': contentType },
        ['content-length-range', 1, MAX_BYTES + 64 * 1024],
        { 'x-amz-algorithm': 'AWS4-HMAC-SHA256' },
        { 'x-amz-credential': credential }, { 'x-amz-date': amzDate }
      ]
    };
    const encodedPolicy = Buffer.from(JSON.stringify(policy)).toString('base64');
    const kDate = this.hmac(`AWS4${c.secretKey}`, date);
    const kRegion = this.hmac(kDate, c.region);
    const kService = this.hmac(kRegion, 's3');
    const kSigning = this.hmac(kService, 'aws4_request');
    const signature = createHmac('sha256', kSigning).update(encodedPolicy).digest('hex');
    return { uploadUrl: url.toString(), fields: { key, 'Content-Type': contentType, 'x-amz-algorithm': 'AWS4-HMAC-SHA256', 'x-amz-credential': credential, 'x-amz-date': amzDate, policy: encodedPolicy, 'x-amz-signature': signature } };
  }
  // kind مشخص می‌کند فایل متعلق به آواتار است یا کاور؛ هر دو از اعتبارسنجی و امضای امن یکسان استفاده می‌کنند.
  async createUpload(userId: string, contentType: string, size: number, kind: 'avatar' | 'cover' = 'avatar') {
    this.config();
    if (!ALLOWED.has(contentType)) throw new BadRequestException('Avatar must be JPEG, PNG or WebP');
    if (!Number.isInteger(size) || size < 1 || size > MAX_BYTES) throw new BadRequestException('Avatar must be between 1 byte and 5 MB');
    const ext = contentType === 'image/jpeg' ? 'jpg' : contentType === 'image/png' ? 'png' : 'webp';
    await this.db.avatarUpload.deleteMany({ where: { userId, expiresAt: { lt: new Date() }, usedAt: null } });
    const activeGrants = await this.db.avatarUpload.count({ where: { userId, expiresAt: { gt: new Date() }, usedAt: null } });
    if (activeGrants >= 5) throw new BadRequestException('Too many active avatar upload attempts');
    const objectKey = `${kind === 'cover' ? 'profile-covers' : 'avatars'}/${userId}/${randomUUID()}.${ext}`;
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000);
    await this.db.avatarUpload.create({ data: { userId, objectKey, contentType, expectedSize: size, expiresAt } });
    return { ...this.signPostPolicy(objectKey, contentType, 300), objectKey, method: 'POST', expiresAt, maxBytes: MAX_BYTES };
  }
  async confirmUpload(userId: string, objectKey: string, kind: 'avatar' | 'cover' = 'avatar') {
    const expectedPrefix = `${kind === 'cover' ? 'profile-covers' : 'avatars'}/${userId}/`;
    if (!objectKey.startsWith(expectedPrefix)) throw new BadRequestException('Invalid upload key');
    const upload = await this.db.avatarUpload.findFirst({ where: { userId, objectKey, usedAt: null, expiresAt: { gt: new Date() } } });
    if (!upload) throw new NotFoundException('Upload session not found or expired');
    // Some S3-compatible providers expose a short visibility delay after a successful
    // browser POST. Retry HEAD briefly before treating the object as missing.
    let response: Response | null = null;
    try {
      for (let attempt = 0; attempt < 5; attempt += 1) {
        response = await fetch(this.sign('HEAD', objectKey, 60), { method: 'HEAD', signal: AbortSignal.timeout(5000), cache: 'no-store' });
        if (response.ok) break;
        if (![404, 409, 425].includes(response.status) || attempt === 4) break;
        await new Promise((resolve) => setTimeout(resolve, 350 * (attempt + 1)));
      }
    } catch (error) {
      throw new ServiceUnavailableException(`Could not verify uploaded image in object storage: ${error instanceof Error ? error.message : 'network error'}`);
    }
    if (!response?.ok) {
      const status = response?.status ?? 'no response';
      throw new BadRequestException(`Uploaded image is not visible in object storage (HTTP ${status}). Check S3 endpoint, bucket, POST policy and object key.`);
    }
    const actualType = response.headers.get('content-type')?.split(';')[0]?.trim();
    const actualSize = Number(response.headers.get('content-length'));
    if (actualType !== upload.contentType || actualSize !== upload.expectedSize || actualSize > MAX_BYTES) {
      await fetch(this.sign('DELETE', objectKey, 60)).catch(() => undefined);
      throw new BadRequestException('Uploaded avatar metadata does not match the approved upload');
    }
    const field = kind === 'cover' ? 'coverKey' : 'avatarKey';
    const previous = await this.db.userProfile.findUnique({ where: { userId }, select: { avatarKey: true, coverKey: true } });
    await this.db.$transaction(async (tx) => {
      await tx.userProfile.update({ where: { userId }, data: { [field]: objectKey } });
      await tx.avatarUpload.update({ where: { id: upload.id }, data: { usedAt: new Date() } });
      await tx.auditLog.create({ data: { actorUserId: userId, action: kind === 'cover' ? 'user.profile_cover_updated' : 'user.avatar_updated', targetType: 'user', targetId: userId } });
    });
    const previousKey = previous?.[field];
    if (previousKey?.startsWith(expectedPrefix) && previousKey !== objectKey) await fetch(this.sign('DELETE', previousKey, 60)).catch(() => undefined);
    return { avatarUrl: this.sign('GET', objectKey, 900, undefined, undefined, true), avatarKey: objectKey };
  }
  async readPublicImage(key: string | null | undefined, kind: 'avatar' | 'cover' = 'avatar') {
    const prefix = kind === 'cover' ? 'profile-covers/' : 'avatars/';
    if (!key || !key.startsWith(prefix)) return null;
    const response = await fetch(this.sign('GET', key, 60), { cache: 'no-store', signal: AbortSignal.timeout(8000) });
    if (!response.ok) return null;
    const contentType = response.headers.get('content-type')?.split(';')[0]?.trim() ?? 'application/octet-stream';
    if (!ALLOWED.has(contentType)) return null;
    const body = Buffer.from(await response.arrayBuffer());
    if (!body.length || body.length > MAX_BYTES) return null;
    return { body, contentType };
  }

  async avatarUrlForKey(key: string | null | undefined, kind: 'avatar' | 'cover' = 'avatar') {
    const prefix = kind === 'cover' ? 'profile-covers/' : 'avatars/';
    if (!key || !key.startsWith(prefix)) return null;
    return this.sign('GET', key, 900, undefined, undefined, true);
  }
  async remove(userId: string, kind: 'avatar' | 'cover' = 'avatar') {
    const field = kind === 'cover' ? 'coverKey' : 'avatarKey';
    const prefix = `${kind === 'cover' ? 'profile-covers' : 'avatars'}/${userId}/`;
    const profile = await this.db.userProfile.findUnique({ where: { userId }, select: { avatarKey: true, coverKey: true } });
    if (!profile) throw new NotFoundException('Profile not found');
    const key = profile[field];
    await this.db.userProfile.update({ where: { userId }, data: { [field]: null } });
    if (key?.startsWith(prefix)) await fetch(this.sign('DELETE', key, 60)).catch(() => undefined);
    await this.db.auditLog.create({ data: { actorUserId: userId, action: kind === 'cover' ? 'user.profile_cover_removed' : 'user.avatar_removed', targetType: 'user', targetId: userId } });
    return { removed: true };
  }

  async createPodcastMediaUpload(input: {
    userId: string; organizationId: string; podcastId: string; episodeId?: string;
    kind: 'podcast-cover' | 'episode-cover' | 'episode-audio'; contentType: string; size: number;
  }) {
    this.config();
    const imageTypes = new Set(['image/jpeg', 'image/png', 'image/webp']);
    const audioTypes = new Set(['audio/mpeg', 'audio/mp4', 'audio/aac', 'audio/x-m4a', 'audio/wav', 'audio/x-wav', 'audio/ogg', 'audio/flac', 'audio/x-flac']);
    const isImage = input.kind.endsWith('-cover');
    if (isImage && !imageTypes.has(input.contentType)) throw new BadRequestException('Cover art must be JPEG, PNG or WebP');
    if (!isImage && (!audioTypes.has(input.contentType))) throw new BadRequestException('Audio must be MP3, M4A, AAC, WAV, OGG or FLAC');
    const maxBytes = isImage
      ? (Number(process.env.PODCAST_COVER_MAX_BYTES) || 10 * 1024 * 1024)
      : (Number(process.env.PODCAST_AUDIO_MAX_BYTES) || 500 * 1024 * 1024);
    if (!Number.isSafeInteger(input.size) || input.size < 1 || input.size > maxBytes) {
      throw new BadRequestException(isImage ? 'Cover art is outside the allowed size limit' : 'Audio is outside the allowed size limit');
    }
    const membership = await this.db.creatorMembership.findUnique({
      where: { organizationId_userId: { organizationId: input.organizationId, userId: input.userId } },
      include: { role: { include: { permissions: { include: { permission: true } } } } }
    });
    if (!membership) throw new ForbiddenException('Organization access denied');
    const permitted = membership.role.permissions.some((item) => item.permission.key === 'podcast.update');
    if (!permitted) throw new ForbiddenException('Podcast update permission is required');
    const podcast = await this.db.podcast.findFirst({
      where: { id: input.podcastId, organizationId: input.organizationId, deletedAt: null },
      select: { id: true, slug: true }
    });
    if (!podcast) throw new NotFoundException('Podcast not found');
    if (input.kind === 'episode-audio' || input.kind === 'episode-cover') {
      if (!input.episodeId) throw new BadRequestException('Episode media requires an episode ID');
      const episode = await this.db.episode.findFirst({ where: { id: input.episodeId, podcastId: podcast.id }, select: { id: true } });
      if (!episode) throw new NotFoundException('Episode not found');
    }
    const expired = await this.db.podcastMediaUpload.findMany({
      where:{userId:input.userId,expiresAt:{lt:new Date()},usedAt:null,abortedAt:null},
      select:{objectKey:true,uploadId:true,uploadMode:true}
    });
    for (const grant of expired) {
      if (grant.uploadMode === 'MULTIPART' && grant.uploadId) {
        const response = await fetch(this.sign('DELETE',grant.objectKey,300,undefined,undefined,false,{uploadId:grant.uploadId}),{method:'DELETE',signal:AbortSignal.timeout(8000)}).catch(()=>null);
        if (response?.ok) await this.db.podcastMediaUpload.update({where:{objectKey:grant.objectKey},data:{abortedAt:new Date(),abortRequestedAt:null,lastError:null}}).catch(()=>undefined);
        else await this.db.podcastMediaUpload.update({where:{objectKey:grant.objectKey},data:{abortRequestedAt:new Date(),lastError:'Expired multipart object-storage abort failed'}}).catch(()=>undefined);
      } else {
        const response = await fetch(this.sign('DELETE',grant.objectKey,60)).catch(()=>null);
        if (response?.ok) await this.db.podcastMediaUpload.update({where:{objectKey:grant.objectKey},data:{abortedAt:new Date(),lastError:null}}).catch(()=>undefined);
        else await this.db.podcastMediaUpload.update({where:{objectKey:grant.objectKey},data:{lastError:'Expired upload object-storage cleanup failed'}}).catch(()=>undefined);
      }
    }
    await this.db.podcastMediaUpload.deleteMany({ where: { userId: input.userId, expiresAt: { lt: new Date() }, usedAt: null, abortedAt:{not:null} } });
    const active = await this.db.podcastMediaUpload.count({ where: { userId: input.userId, expiresAt: { gt: new Date() }, usedAt: null } });
    if (active >= 10) throw new BadRequestException('Too many active podcast media upload attempts');
    const ext = input.contentType === 'image/jpeg' ? 'jpg'
      : input.contentType === 'image/png' ? 'png'
      : input.contentType === 'image/webp' ? 'webp'
      : input.contentType === 'audio/mpeg' ? 'mp3'
      : input.contentType === 'audio/mp4' || input.contentType === 'audio/x-m4a' ? 'm4a'
      : input.contentType === 'audio/aac' ? 'aac'
      : input.contentType === 'audio/ogg' ? 'ogg'
      : input.contentType === 'audio/flac' || input.contentType === 'audio/x-flac' ? 'flac'
      : 'wav';
    const objectKey = `podcasts/${podcast.id}/${input.kind}${input.episodeId ? `/${input.episodeId}` : ''}/${randomUUID()}.${ext}`;
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000);
    await this.db.podcastMediaUpload.create({ data: {
      podcastId: podcast.id, episodeId: input.episodeId ?? null, userId: input.userId, kind: input.kind,
      objectKey, contentType: input.contentType, expectedSize: BigInt(input.size), expiresAt
    } });
    const c = this.config();
    const url = new URL(c.publicEndpoint.toString());
    if (c.pathStyle) url.pathname = `${url.pathname.replace(/\/$/, '')}/${c.bucket}`;
    else url.hostname = `${c.bucket}.${url.hostname}`;
    const now = new Date();
    const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
    const date = amzDate.slice(0, 8);
    const scope = `${date}/${c.region}/s3/aws4_request`;
    const credential = `${c.accessKey}/${scope}`;
    const expiration = new Date(now.getTime() + 15 * 60 * 1000).toISOString();
    const policy = {
      expiration,
      conditions: [
        { bucket: c.bucket }, { key: objectKey }, { 'Content-Type': input.contentType },
        ['content-length-range', 1, maxBytes],
        { 'x-amz-algorithm': 'AWS4-HMAC-SHA256' }, { 'x-amz-credential': credential }, { 'x-amz-date': amzDate }
      ]
    };
    const encodedPolicy = Buffer.from(JSON.stringify(policy)).toString('base64');
    const kDate = this.hmac(`AWS4${c.secretKey}`, date);
    const kRegion = this.hmac(kDate, c.region);
    const kService = this.hmac(kRegion, 's3');
    const kSigning = this.hmac(kService, 'aws4_request');
    const signature = createHmac('sha256', kSigning).update(encodedPolicy).digest('hex');
    return {
      uploadUrl: url.toString(),
      fields: { key: objectKey, 'Content-Type': input.contentType, 'x-amz-algorithm': 'AWS4-HMAC-SHA256', 'x-amz-credential': credential, 'x-amz-date': amzDate, policy: encodedPolicy, 'x-amz-signature': signature },
      objectKey, expiresAt, maxBytes
    };
  }

  async initiatePodcastMultipartUpload(input: {
    userId:string; organizationId:string; podcastId:string; episodeId:string; contentType:string; size:number;
  }) {
    const allowed = new Set(['audio/mpeg','audio/mp4','audio/aac','audio/x-m4a','audio/wav','audio/x-wav','audio/ogg','audio/flac','audio/x-flac']);
    const maxBytes = Number(process.env.PODCAST_AUDIO_MAX_BYTES) || 500*1024*1024;
    if (!allowed.has(input.contentType)) throw new BadRequestException('Audio must be MP3, M4A, AAC, WAV, OGG or FLAC');
    if (!Number.isSafeInteger(input.size) || input.size < 1 || input.size > maxBytes) throw new BadRequestException('Audio is outside the allowed size limit');
    const membership = await this.db.creatorMembership.findUnique({
      where:{organizationId_userId:{organizationId:input.organizationId,userId:input.userId}},
      include:{role:{include:{permissions:{include:{permission:true}}}}}
    });
    if (!membership?.role.permissions.some((item) => item.permission.key === 'podcast.update')) throw new ForbiddenException('Podcast update permission is required');
    const podcast = await this.db.podcast.findFirst({where:{id:input.podcastId,organizationId:input.organizationId,deletedAt:null},select:{id:true}});
    if (!podcast) throw new NotFoundException('Podcast not found');
    const episode = await this.db.episode.findFirst({where:{id:input.episodeId,podcastId:podcast.id},select:{id:true}});
    if (!episode) throw new NotFoundException('Episode not found');
    const expired = await this.db.podcastMediaUpload.findMany({
      where:{podcastId:podcast.id,episodeId:episode.id,userId:input.userId,uploadMode:'MULTIPART',usedAt:null,abortedAt:null,expiresAt:{lt:new Date()}},
      select:{objectKey:true,uploadId:true}
    });
    for (const grant of expired) {
      if (grant.uploadId) {
        const response = await fetch(this.sign('DELETE',grant.objectKey,300,undefined,undefined,false,{uploadId:grant.uploadId}),{method:'DELETE',signal:AbortSignal.timeout(8000)}).catch(()=>null);
        if (response?.ok) await this.db.podcastMediaUpload.update({where:{objectKey:grant.objectKey},data:{abortedAt:new Date(),abortRequestedAt:null,lastError:null}}).catch(()=>undefined);
        else await this.db.podcastMediaUpload.update({where:{objectKey:grant.objectKey},data:{abortRequestedAt:new Date(),lastError:'Expired multipart object-storage abort failed'}}).catch(()=>undefined);
      }
    }
    await this.db.podcastMediaUpload.deleteMany({
      where:{podcastId:podcast.id,episodeId:episode.id,userId:input.userId,uploadMode:'MULTIPART',usedAt:null,abortedAt:{not:null},expiresAt:{lt:new Date()}}
    });
    const ext = input.contentType === 'audio/mpeg' ? 'mp3'
      : input.contentType === 'audio/mp4' || input.contentType === 'audio/x-m4a' ? 'm4a'
      : input.contentType === 'audio/aac' ? 'aac'
      : input.contentType === 'audio/ogg' ? 'ogg'
      : input.contentType === 'audio/flac' || input.contentType === 'audio/x-flac' ? 'flac'
      : 'wav';
    const objectKey = `podcasts/${podcast.id}/episode-audio/${episode.id}/${randomUUID()}.${ext}`;
    const expiresAt = new Date(Date.now()+60*60*1000);
    const createUrl = this.sign('POST',objectKey,3600,input.contentType,undefined,false,{uploads:''});
    let createResponse: Response;
    try {
      createResponse = await fetch(createUrl,{method:'POST',headers:{'Content-Type':input.contentType},signal:AbortSignal.timeout(15000)});
    } catch {
      throw new ServiceUnavailableException('Could not initiate multipart upload');
    }
    const xml = await createResponse.text();
    if (!createResponse.ok) throw new ServiceUnavailableException(`Could not initiate multipart upload (HTTP ${createResponse.status})`);
    const uploadId = xml.match(/<UploadId>([^<]+)<\/UploadId>/)?.[1];
    if (!uploadId) throw new ServiceUnavailableException('Multipart upload did not return an upload ID');
    try {
      await this.db.podcastMediaUpload.create({data:{
        podcastId:podcast.id,episodeId:episode.id,userId:input.userId,kind:'episode-audio',
        objectKey,contentType:input.contentType,expectedSize:BigInt(input.size),expiresAt,
        uploadId,uploadMode:'MULTIPART',partSize:5*1024*1024
      }});
    } catch (error) {
      const abortResponse = await fetch(this.sign('DELETE',objectKey,300,undefined,undefined,false,{uploadId}),{method:'DELETE',signal:AbortSignal.timeout(8000)}).catch(()=>null);
      if (!abortResponse?.ok) {
        await this.db.podcastMediaUpload.create({data:{
          podcastId:podcast.id,episodeId:episode.id,userId:input.userId,kind:'episode-audio',
          objectKey,contentType:input.contentType,expectedSize:BigInt(input.size),expiresAt,
          uploadId,uploadMode:'MULTIPART',partSize:5*1024*1024,
          abortRequestedAt:new Date(),lastError:'Multipart initiation database registration failed; storage abort also failed'
        }}).catch(()=>undefined);
      }
      throw error;
    }
    return {objectKey,uploadId,partSize:5*1024*1024,expiresAt,maxBytes:maxBytes};
  }

  async multipartPartUrl(input:{userId:string;organizationId:string;podcastId:string;objectKey:string;uploadId:string;partNumber:number}) {
    const upload = await this.db.podcastMediaUpload.findFirst({
      where:{userId:input.userId,podcastId:input.podcastId,objectKey:input.objectKey,uploadId:input.uploadId,uploadMode:'MULTIPART',usedAt:null,abortedAt:null,abortRequestedAt:null,expiresAt:{gt:new Date()},podcast:{is:{organizationId:input.organizationId,deletedAt:null}}},
      select:{contentType:true}
    });
    if (!upload) throw new NotFoundException('Multipart upload session not found or expired');
    if (!Number.isInteger(input.partNumber) || input.partNumber < 1 || input.partNumber > 10000) throw new BadRequestException('Invalid multipart part number');
    const url = this.sign('PUT',input.objectKey,3600,upload.contentType,undefined,true,{partNumber:String(input.partNumber),uploadId:input.uploadId});
    return {partUrl:url,expiresAt:new Date(Date.now()+3600*1000)};
  }

  async multipartListParts(input:{userId:string;organizationId:string;podcastId:string;objectKey:string;uploadId:string}) {
    const upload = await this.db.podcastMediaUpload.findFirst({
      where:{userId:input.userId,podcastId:input.podcastId,objectKey:input.objectKey,uploadId:input.uploadId,uploadMode:'MULTIPART',usedAt:null,abortedAt:null,abortRequestedAt:null,expiresAt:{gt:new Date()},podcast:{is:{organizationId:input.organizationId,deletedAt:null}}},
      select:{id:true}
    });
    if (!upload) throw new NotFoundException('Multipart upload session not found or expired');
    const listUrl = this.sign('GET',input.objectKey,300,undefined,undefined,false,{uploadId:input.uploadId});
    let response: Response;
    try {
      response = await fetch(listUrl,{method:'GET',signal:AbortSignal.timeout(8000),cache:'no-store'});
    } catch {
      throw new ServiceUnavailableException('Could not read multipart upload parts');
    }
    if (!response.ok) throw new ServiceUnavailableException(`Could not read multipart upload parts (HTTP ${response.status})`);
    const xml = await response.text();
    const parts = [...xml.matchAll(/<Part>([\s\S]*?)<\/Part>/g)].map((match) => {
      const body = match[1] ?? '';
      const partNumber = Number(body.match(/<PartNumber>([^<]+)<\/PartNumber>/)?.[1]);
      const rawEtag = body.match(/<ETag>([^<]+)<\/ETag>/)?.[1] ?? '';
      const size = Number(body.match(/<Size>([^<]+)<\/Size>/)?.[1]);
      const etag = rawEtag.replace(/&quot;/g,'"').replace(/&#34;/g,'"').replace(/^"|"$/g,'');
      return {partNumber,etag,size};
    }).filter((part) => Number.isSafeInteger(part.partNumber) && part.partNumber >= 1 && part.etag.length > 0 && Number.isSafeInteger(part.size) && part.size >= 0)
      .sort((a,b) => a.partNumber-b.partNumber);
    return {parts};
  }

  async completePodcastMultipartUpload(input:{
    userId:string; organizationId:string; podcastId:string; episodeId:string; objectKey:string; uploadId:string;
    durationSeconds?:number; parts:Array<{partNumber:number;etag:string}>;
  }) {
    const upload = await this.db.podcastMediaUpload.findFirst({
      where:{userId:input.userId,podcastId:input.podcastId,episodeId:input.episodeId,objectKey:input.objectKey,uploadId:input.uploadId,uploadMode:'MULTIPART',usedAt:null,abortedAt:null,expiresAt:{gt:new Date()},podcast:{is:{organizationId:input.organizationId,deletedAt:null}}},
      select:{id:true,contentType:true,expectedSize:true,episodeId:true,completionStartedAt:true,storageCompletedAt:true,abortRequestedAt:true}
    });
    if (!upload) {
      const completed = await this.db.podcastMediaUpload.findFirst({
        where:{userId:input.userId,podcastId:input.podcastId,episodeId:input.episodeId,objectKey:input.objectKey,uploadId:input.uploadId,uploadMode:'MULTIPART',usedAt:{not:null},podcast:{is:{organizationId:input.organizationId,deletedAt:null}}},
        select:{id:true,contentType:true,expectedSize:true}
      });
      if (!completed) throw new NotFoundException('Multipart upload session not found or expired');
      return {uploaded:true,objectKey:input.objectKey,publicUrl:`/api/v1/catalog/episodes/${input.episodeId}/audio`,size:Number(completed.expectedSize),contentType:completed.contentType};
    }
    if (upload.abortRequestedAt) throw new ConflictException('Multipart upload is being cancelled');
    const leaseThreshold = new Date(Date.now()-5*60*1000);
    if (upload.completionStartedAt && upload.completionStartedAt >= leaseThreshold) {
      throw new ConflictException('Multipart completion is already in progress');
    }
    if (!Array.isArray(input.parts) || input.parts.length < 1 || input.parts.length > 10000) throw new BadRequestException('Multipart part list is invalid');
    const sorted = [...input.parts].sort((a,b)=>a.partNumber-b.partNumber);
    if (sorted.some((part,index)=>!Number.isInteger(part.partNumber) || part.partNumber<1 || part.partNumber>10000 || !/^"?[A-Za-z0-9-]+"?$/.test(part.etag) || (index>0 && sorted[index-1]!.partNumber >= part.partNumber))) {
      throw new BadRequestException('Multipart parts are invalid or duplicated');
    }
    if (!upload.storageCompletedAt) {
      const listed = await this.multipartListParts({
        userId:input.userId,organizationId:input.organizationId,podcastId:input.podcastId,objectKey:input.objectKey,uploadId:input.uploadId
      }).catch((error) => {
        if (error instanceof NotFoundException) throw error;
        throw error;
      });
      const listedSorted = listed.parts;
      if (listedSorted.length !== sorted.length ||
          listedSorted.some((part,index) => part.partNumber !== sorted[index]?.partNumber ||
            part.etag !== sorted[index]?.etag.replace(/"/g,''))) {
        throw new BadRequestException('Multipart parts do not match the uploaded object');
      }
      if (listedSorted.some((part,index) => index === 0 ? part.partNumber !== 1 : part.partNumber !== listedSorted[index-1]!.partNumber + 1)) {
        throw new BadRequestException('Multipart part sequence is invalid');
      }
      const uploadedSize = listedSorted.reduce((total,part) => total+part.size,0);
      if (!Number.isSafeInteger(uploadedSize) || BigInt(uploadedSize) !== upload.expectedSize) {
        await this.db.podcastMediaUpload.updateMany({
          where:{id:upload.id,usedAt:null,abortedAt:null,completionStartedAt:null},
          data:{abortedAt:new Date(),lastError:'Completed multipart upload size did not match the approved upload'}
        }).catch(()=>undefined);
        throw new BadRequestException('Completed multipart upload size does not match the approved upload');
      }
    }
    const leaseStartedAt = new Date();
    const lease = await this.db.podcastMediaUpload.updateMany({
      where:{
        id:upload.id,
        usedAt:null,
        abortedAt:null,
        abortRequestedAt:null,
        podcast:{is:{organizationId:input.organizationId,deletedAt:null}},
        OR:[{completionStartedAt:null},{completionStartedAt:{lt:leaseThreshold}}]
      },
      data:{completionStartedAt:leaseStartedAt,lastError:null}
    });
    if (lease.count !== 1) throw new ConflictException('Multipart completion is already in progress');
    if (!upload.storageCompletedAt) {
      const xml = `<CompleteMultipartUpload>${sorted.map(part=>`<Part><PartNumber>${part.partNumber}</PartNumber><ETag>${this.xmlEscape(part.etag.replace(/"/g,''))}</ETag></Part>`).join('')}</CompleteMultipartUpload>`;
      const completeUrl = this.sign('POST',input.objectKey,300,undefined,undefined,false,{uploadId:input.uploadId});
      let response: Response;
      try {
        response = await fetch(completeUrl,{method:'POST',headers:{'Content-Type':'application/xml'},body:xml,signal:AbortSignal.timeout(30000)});
      } catch (error) {
        await this.db.podcastMediaUpload.updateMany({where:{id:upload.id,completionStartedAt:leaseStartedAt},data:{lastError:error instanceof Error?error.message:'Storage completion failed',completionStartedAt:null}}).catch(()=>undefined);
        throw new ServiceUnavailableException('Could not complete multipart upload');
      }
      if (!response.ok) {
        // A 409/no-upload response can follow a lost response after storage completed.
        // HEAD is authoritative; proceed only if the object is actually visible.
        if (response.status !== 409) {
          await this.db.podcastMediaUpload.updateMany({where:{id:upload.id,completionStartedAt:leaseStartedAt},data:{lastError:`Storage completion failed with HTTP ${response.status}`,completionStartedAt:null}}).catch(()=>undefined);
          throw new BadRequestException(`Could not complete multipart upload (HTTP ${response.status})`);
        }
      } else {
        await this.db.podcastMediaUpload.updateMany({where:{id:upload.id,completionStartedAt:leaseStartedAt},data:{storageCompletedAt:new Date()}}).catch(()=>undefined);
      }
    }
    let head: Response;
    try {
      head = await fetch(this.sign('HEAD',input.objectKey,60),{method:'HEAD',signal:AbortSignal.timeout(8000),cache:'no-store'});
    } catch (error) {
      await this.db.podcastMediaUpload.updateMany({where:{id:upload.id,completionStartedAt:leaseStartedAt},data:{lastError:error instanceof Error?error.message:'Could not verify completed object',completionStartedAt:null}}).catch(()=>undefined);
      throw new ServiceUnavailableException('Could not verify completed multipart upload');
    }
    if (!head.ok) {
      await this.db.podcastMediaUpload.updateMany({where:{id:upload.id,completionStartedAt:leaseStartedAt},data:{lastError:`Completed object is not visible (HTTP ${head.status})`,completionStartedAt:null}}).catch(()=>undefined);
      throw new BadRequestException('Completed multipart object is not visible');
    }
    const actualType = head.headers.get('content-type')?.split(';')[0]?.trim();
    const actualSize = Number(head.headers.get('content-length'));
    if (actualType !== upload.contentType || !Number.isSafeInteger(actualSize) || BigInt(actualSize) !== upload.expectedSize) {
      await this.db.podcastMediaUpload.updateMany({
        where:{id:upload.id,completionStartedAt:leaseStartedAt},
        data:{completionStartedAt:null,lastError:'Completed multipart metadata did not match the approved upload'}
      }).catch(()=>undefined);
      throw new BadRequestException('Completed multipart upload metadata does not match the approved upload');
    }
    try {
      await this.db.$transaction(async (tx) => {
        const claimed = await tx.podcastMediaUpload.updateMany({
          where:{id:upload.id,usedAt:null,abortedAt:null,abortRequestedAt:null,completionStartedAt:leaseStartedAt,podcast:{is:{organizationId:input.organizationId,deletedAt:null}}},
          data:{usedAt:new Date(),completedAt:new Date(),storageCompletedAt:new Date(),completionStartedAt:null,lastError:null}
        });
        if (claimed.count !== 1) throw new ConflictException('Multipart completion is already in progress');
        const episodeUpdated = await tx.episode.updateMany({where:{id:input.episodeId,podcastId:input.podcastId},data:{
          audioUrl:`/api/v1/catalog/episodes/${input.episodeId}/audio`,
          audioMimeType:upload.contentType,audioFileSize:upload.expectedSize,
          sourceUpdatedAt:new Date(),
          ...(input.durationSeconds !== undefined ? {durationSeconds:Math.max(0,Math.floor(input.durationSeconds))}:{})
        }});
        if (episodeUpdated.count !== 1) throw new NotFoundException('Episode not found in this podcast');
      });
    } catch (error) {
      // Storage completed successfully. Keep the object and recovery record for a retry
      // instead of deleting the only durable copy or permanently cancelling the session.
      await this.db.podcastMediaUpload.updateMany({
        where:{id:upload.id,completionStartedAt:leaseStartedAt},
        data:{storageCompletedAt:new Date(),completionStartedAt:null,lastError:error instanceof Error?error.message:'Database registration failed'}
      }).catch(()=>undefined);
      throw error;
    }
    const previous = await this.db.podcastMediaUpload.findMany({
      where:{podcastId:input.podcastId,episodeId:input.episodeId,kind:'episode-audio',usedAt:{not:null},objectKey:{not:input.objectKey}},
      orderBy:{usedAt:'desc'},take:20,select:{id:true,objectKey:true}
    });
    for (const oldUpload of previous) {
      const stillReferenced = await this.db.podcastMediaUpload.count({
        where:{objectKey:oldUpload.objectKey,usedAt:{not:null},NOT:{id:oldUpload.id}}
      });
      if (stillReferenced === 0) await fetch(this.sign('DELETE',oldUpload.objectKey,60)).catch(()=>undefined);
      await this.db.podcastMediaUpload.delete({where:{id:oldUpload.id}}).catch(()=>undefined);
    }
    return {uploaded:true,objectKey:input.objectKey,publicUrl:`/api/v1/catalog/episodes/${input.episodeId}/audio`,size:actualSize,contentType:upload.contentType};
  }

  async abortPodcastMultipartUpload(input:{userId:string;organizationId:string;podcastId:string;objectKey:string;uploadId:string}) {
    const upload = await this.db.podcastMediaUpload.findFirst({
      where:{userId:input.userId,podcastId:input.podcastId,objectKey:input.objectKey,uploadId:input.uploadId,usedAt:null,abortedAt:null,podcast:{is:{organizationId:input.organizationId,deletedAt:null}}},
      select:{id:true,completionStartedAt:true,abortRequestedAt:true}
    });
    if (!upload) throw new NotFoundException('Multipart upload session not found');
    const abortRequestedAt = new Date();
    const leaseThreshold = new Date(Date.now()-5*60*1000);
    const requested = await this.db.podcastMediaUpload.updateMany({
      where:{
        id:upload.id,
        usedAt:null,
        abortedAt:null,
        podcast:{is:{organizationId:input.organizationId,deletedAt:null}},
        OR:[
          {completionStartedAt:null},
          {completionStartedAt:{lt:leaseThreshold}}
        ]
      },
      data:{abortRequestedAt,completionStartedAt:null,lastError:null}
    });
    if (requested.count !== 1) throw new ConflictException('Multipart upload is already being cancelled');
    const abortResponse = await fetch(this.sign('DELETE',input.objectKey,300,undefined,undefined,false,{uploadId:input.uploadId}),{
      method:'DELETE',signal:AbortSignal.timeout(15000)
    }).catch(()=>null);
    if (!abortResponse?.ok) {
      await this.db.podcastMediaUpload.updateMany({
        where:{id:upload.id,abortRequestedAt},
        data:{lastError:'Object storage abort failed'}
      }).catch(()=>undefined);
      throw new ServiceUnavailableException('Could not abort multipart upload in object storage');
    }
    await this.db.podcastMediaUpload.updateMany({
      where:{id:upload.id,abortRequestedAt},
      data:{abortedAt:new Date(),abortRequestedAt:null,completionStartedAt:null,lastError:null}
    });
    return {aborted:true};
  }

  private xmlEscape(value:string) {
    return value.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;');
  }

  async confirmPodcastMediaUpload(input: {
    userId: string; organizationId: string; podcastId: string; objectKey: string;
    durationSeconds?: number; width?: number; height?: number;
  }) {
    const upload = await this.db.podcastMediaUpload.findFirst({
      where: { userId: input.userId, podcastId: input.podcastId, objectKey: input.objectKey, usedAt: null, expiresAt: { gt: new Date() }, podcast:{is:{organizationId:input.organizationId,deletedAt:null}} }
    });
    if (!upload) throw new NotFoundException('Upload session not found or expired');
    const membership = await this.db.creatorMembership.findUnique({
      where: { organizationId_userId: { organizationId: input.organizationId, userId: input.userId } },
      include: { role: { include: { permissions: { include: { permission: true } } } } }
    });
    if (!membership?.role.permissions.some((item) => item.permission.key === 'podcast.update')) throw new ForbiddenException('Podcast update permission is required');
    const podcast = await this.db.podcast.findFirst({ where: { id: input.podcastId, organizationId: input.organizationId, deletedAt: null }, select: { id: true, slug: true } });
    if (!podcast) throw new NotFoundException('Podcast not found');
    let response: Response | null = null;
    for (let attempt = 0; attempt < 5; attempt += 1) {
      response = await fetch(this.sign('HEAD', upload.objectKey, 60), { method: 'HEAD', signal: AbortSignal.timeout(5000), cache: 'no-store' });
      if (response.ok) break;
      if (![404, 409, 425].includes(response.status) || attempt === 4) break;
      await new Promise((resolve) => setTimeout(resolve, 350 * (attempt + 1)));
    }
    if (!response?.ok) throw new BadRequestException(`Uploaded media is not visible in object storage (HTTP ${response?.status ?? 'no response'})`);
    const actualType = response.headers.get('content-type')?.split(';')[0]?.trim();
    const actualSize = Number(response.headers.get('content-length'));
    if (actualType !== upload.contentType || !Number.isSafeInteger(actualSize) || BigInt(actualSize) !== upload.expectedSize) {
      await fetch(this.sign('DELETE', upload.objectKey, 60)).catch(() => undefined);
      await this.db.podcastMediaUpload.delete({where:{id:upload.id}}).catch(()=>undefined);
      throw new BadRequestException('Uploaded media metadata does not match the approved upload');
    }
    if (upload.kind === 'podcast-cover' || upload.kind === 'episode-cover') {
      let imageResponse: Response;
      try {
        imageResponse = await fetch(this.sign('GET', upload.objectKey, 60), {
          signal: AbortSignal.timeout(10000),
          cache:'no-store'
        });
      } catch {
        throw new ServiceUnavailableException('Could not download uploaded artwork for validation');
      }
      if (!imageResponse.ok) throw new BadRequestException('Uploaded artwork is not accessible');
      let metadata: {width?:number;height?:number;format?:string};
      try {
        const bytes = Buffer.from(await imageResponse.arrayBuffer());
        metadata = await sharp(bytes, { limitInputPixels: 40_000_000 }).metadata();
      } catch {
        throw new BadRequestException('Uploaded file is corrupted or is not a supported image');
      }
      const detectedType = metadata.format === 'jpeg' ? 'image/jpeg'
        : metadata.format === 'png' ? 'image/png'
        : metadata.format === 'webp' ? 'image/webp'
        : null;
      if (!detectedType || detectedType !== upload.contentType) {
        throw new BadRequestException('Uploaded artwork format or MIME type does not match');
      }
      if (!metadata.width || !metadata.height || metadata.width < 300 || metadata.height < 300) {
        throw new BadRequestException('Cover artwork must be at least 300 x 300 pixels');
      }
      if (metadata.width !== metadata.height) {
        throw new BadRequestException('Cover artwork must be square');
      }
      if (input.width !== undefined && input.height !== undefined &&
          (input.width !== metadata.width || input.height !== metadata.height)) {
        throw new BadRequestException('Submitted artwork dimensions do not match the uploaded image');
      }
    }
    const previous = await this.db.podcastMediaUpload.findMany({
      where:{
        podcastId:upload.podcastId,
        kind:upload.kind,
        usedAt:{not:null},
        objectKey:{not:upload.objectKey},
        ...(upload.episodeId ? {episodeId:upload.episodeId} : {})
      },
      orderBy:{usedAt:'desc'},
      take:20,
      select:{id:true,objectKey:true}
    });
    try {
      await this.db.$transaction(async (tx) => {
        if (upload.kind === 'podcast-cover') {
          await tx.podcast.update({ where: { id: podcast.id }, data: { coverImageUrl: `/api/v1/catalog/podcasts/${podcast.slug}/cover` } });
        } else if (upload.kind === 'episode-cover') {
          if (!upload.episodeId) throw new BadRequestException('Episode media is missing its episode ID');
          const result = await tx.episode.updateMany({ where: { id: upload.episodeId, podcastId: podcast.id }, data: { imageUrl: `/api/v1/catalog/episodes/${upload.episodeId}/cover` } });
          if (result.count !== 1) throw new NotFoundException('Episode not found in this podcast');
        } else {
          if (!upload.episodeId) throw new BadRequestException('Episode media is missing its episode ID');
          const result = await tx.episode.updateMany({ where: { id: upload.episodeId, podcastId: podcast.id }, data: {
            audioUrl: `/api/v1/catalog/episodes/${upload.episodeId}/audio`,
            audioMimeType: upload.contentType,
            audioFileSize: upload.expectedSize,
            sourceUpdatedAt: new Date(),
            ...(input.durationSeconds !== undefined ? { durationSeconds: Math.max(0, Math.floor(input.durationSeconds)) } : {})
          } });
          if (result.count !== 1) throw new NotFoundException('Episode not found in this podcast');
        }
        await tx.podcastMediaUpload.update({ where: { id: upload.id }, data: { usedAt: new Date() } });
        await tx.auditLog.create({ data: { actorUserId: input.userId, organizationId: input.organizationId, action: `podcast_media.${upload.kind}_uploaded`, targetType: upload.kind.startsWith('episode') ? 'episode' : 'podcast', targetId: upload.episodeId ?? podcast.id } });
      });
    } catch (error) {
      await fetch(this.sign('DELETE',upload.objectKey,60)).catch(()=>undefined);
      await this.db.podcastMediaUpload.update({where:{id:upload.id},data:{abortedAt:new Date()}}).catch(()=>undefined);
      throw error;
    }
    for (const oldUpload of previous) {
      const stillReferenced = await this.db.podcastMediaUpload.count({
        where:{objectKey:oldUpload.objectKey,usedAt:{not:null},NOT:{id:oldUpload.id}}
      });
      if (stillReferenced === 0) {
        await fetch(this.sign('DELETE',oldUpload.objectKey,60)).catch(()=>undefined);
        await this.db.podcastMediaUpload.delete({where:{id:oldUpload.id}}).catch(()=>undefined);
      }
    }
    return {
      uploaded: true,
      kind: upload.kind,
      objectKey: upload.objectKey,
      contentType: upload.contentType,
      size: actualSize,
      publicUrl: upload.kind === 'podcast-cover'
        ? `/api/v1/catalog/podcasts/${podcast.slug}/cover`
        : upload.kind === 'episode-cover'
          ? `/api/v1/catalog/episodes/${upload.episodeId}/cover`
          : `/api/v1/catalog/episodes/${upload.episodeId}/audio`
    };
  }

  async readObject(objectKey: string, range?: string) {
    let head: Response;
    try {
      head = await fetch(this.sign('HEAD', objectKey, 60), {
        method: 'HEAD',
        signal: AbortSignal.timeout(8000),
        cache: 'no-store'
      });
    } catch {
      return null;
    }
    if (!head.ok) return null;
    const contentType = head.headers.get('content-type')?.split(';')[0]?.trim() ?? 'application/octet-stream';
    const total = Number(head.headers.get('content-length'));
    if (!Number.isSafeInteger(total) || total < 0) return null;

    let status = 200;
    let start = 0;
    let end = total > 0 ? total - 1 : 0;
    let contentRange: string | null = null;
    let contentLength: string | null = String(total);
    const requestHeaders: Record<string,string> = {};

    if (range !== undefined) {
      const trimmed = range.trim();
      if (!trimmed.startsWith('bytes=')) {
        return { status:416, body:null, contentType, contentLength:'0', acceptRanges:'bytes', contentRange:`bytes */${total}` };
      }
      const match = trimmed.match(/^bytes=(\d*)-(\d*)$/);
      if (!match) {
        return { status:416, body:null, contentType, contentLength:'0', acceptRanges:'bytes', contentRange:`bytes */${total}` };
      }
      const first = match[1];
      const last = match[2];
      if (first === '' && last !== '') {
        const suffix = Number(last);
        if (!Number.isSafeInteger(suffix) || suffix <= 0) {
          return { status:416, body:null, contentType, contentLength:'0', acceptRanges:'bytes', contentRange:`bytes */${total}` };
        }
        start = Math.max(0, total - suffix);
        end = total - 1;
      } else {
        start = Number(first);
        end = last === '' ? total - 1 : Number(last);
      }
      if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || end < start || start >= total) {
        return { status:416, body:null, contentType, contentLength:'0', acceptRanges:'bytes', contentRange:`bytes */${total}` };
      }
      end = Math.min(end, total - 1);
      status = 206;
      contentRange = `bytes ${start}-${end}/${total}`;
      contentLength = String(end - start + 1);
      requestHeaders.Range = `bytes=${start}-${end}`;
    }

    const upstreamController = new AbortController();
    const upstreamHeaderTimeout = setTimeout(() => upstreamController.abort(new Error('Upstream object-storage headers timed out')), 8000);
    let response: Response;
    try {
      response = await fetch(this.sign('GET', objectKey, 300), {
        method: 'GET',
        ...(range ? { headers: requestHeaders } : {}),
        signal: upstreamController.signal,
        cache: 'no-store'
      });
      clearTimeout(upstreamHeaderTimeout);
    } catch {
      clearTimeout(upstreamHeaderTimeout);
      return null;
    }
    if (status === 206) {
      if (response.status !== 206) {
        if (response.status === 416) {
          await response.body?.cancel().catch(() => undefined);
          return { status:416, body:null, contentType, contentLength:'0', acceptRanges:'bytes', contentRange:`bytes */${total}` };
        }
        await response.body?.cancel().catch(() => undefined);
        return null;
      }
      const upstreamRange = response.headers.get('content-range');
      if (upstreamRange !== contentRange) {
        await response.body?.cancel().catch(() => undefined);
        return null;
      }
      const upstreamLength = Number(response.headers.get('content-length'));
      if (!Number.isSafeInteger(upstreamLength) || upstreamLength !== Number(contentLength)) {
        await response.body?.cancel().catch(() => undefined);
        return null;
      }
    } else if (response.status !== 200) {
      if (response.status === 416) {
        await response.body?.cancel().catch(() => undefined);
        return { status:416, body:null, contentType, contentLength:'0', acceptRanges:'bytes', contentRange:`bytes */${total}` };
      }
      await response.body?.cancel().catch(() => undefined);
      return null;
    }
    if (status === 200) {
      const upstreamLength = Number(response.headers.get('content-length'));
      if (!Number.isSafeInteger(upstreamLength) || upstreamLength !== total) {
        await response.body?.cancel().catch(() => undefined);
        return null;
      }
    }
    if (!response.body) return null;
    const body = Readable.fromWeb(response.body as never);
    body.on('error', () => {
      response.body?.cancel().catch(() => undefined);
    });
    body.on('close', () => {
      if (!body.readableEnded) response.body?.cancel().catch(() => undefined);
    });
    return {
      status,
      body,
      contentType,
      contentLength: contentLength ?? response.headers.get('content-length'),
      acceptRanges:'bytes',
      contentRange
    };
  }

  async cleanupEpisodeMedia(podcastId:string,episodeId:string) {
    const uploads = await this.db.podcastMediaUpload.findMany({
      where:{podcastId,episodeId,usedAt:{not:null}},
      select:{id:true,objectKey:true}
    });
    for (const upload of uploads) {
      const otherReferences = await this.db.podcastMediaUpload.count({
        where:{objectKey:upload.objectKey,episodeId:{not:episodeId},usedAt:{not:null}}
      });
      if (otherReferences === 0) {
        await fetch(this.sign('DELETE',upload.objectKey,60)).catch(()=>undefined);
      }
      await this.db.podcastMediaUpload.delete({where:{id:upload.id}}).catch(()=>undefined);
    }
    return {removed:uploads.length};
  }

  async removePodcastMedia(input: {
    userId:string; organizationId:string; podcastId:string; episodeId?:string;
    kind:'podcast-cover'|'episode-cover'|'episode-audio';
  }) {
    const membership = await this.db.creatorMembership.findUnique({
      where:{organizationId_userId:{organizationId:input.organizationId,userId:input.userId}},
      include:{role:{include:{permissions:{include:{permission:true}}}}}
    });
    if (!membership?.role.permissions.some((item) => item.permission.key === 'podcast.update')) {
      throw new ForbiddenException('Podcast update permission is required');
    }
    const podcast = await this.db.podcast.findFirst({
      where:{id:input.podcastId,organizationId:input.organizationId,deletedAt:null},
      select:{id:true,coverImageUrl:true}
    });
    if (!podcast) throw new NotFoundException('Podcast not found');
    if (input.kind === 'podcast-cover' && input.episodeId) {
      throw new BadRequestException('Podcast cover removal cannot target an episode');
    }
    if (input.kind !== 'podcast-cover' && !input.episodeId) {
      throw new BadRequestException('Episode ID is required for episode media removal');
    }
    if (input.episodeId) {
      const episode = await this.db.episode.findFirst({
        where:{id:input.episodeId,podcastId:podcast.id},select:{id:true}
      });
      if (!episode) throw new NotFoundException('Episode not found in this podcast');
    }
    const episodeFilter = input.kind === 'podcast-cover'
      ? {episodeId:null}
      : input.episodeId
        ? {episodeId:input.episodeId}
        : null;
    if (!episodeFilter) {
      throw new BadRequestException('Episode ID is required for episode media removal');
    }
    const upload = await this.db.podcastMediaUpload.findFirst({
      where:{
        podcastId:podcast.id,kind:input.kind,usedAt:{not:null},
        ...episodeFilter
      },
      orderBy:{usedAt:'desc'},select:{objectKey:true,episodeId:true}
    });
    await this.db.$transaction(async (tx) => {
      if (input.kind === 'podcast-cover') {
        await tx.podcast.update({where:{id:podcast.id},data:{coverImageUrl:null}});
      } else if (input.kind === 'episode-cover' && input.episodeId) {
        const result = await tx.episode.updateMany({where:{id:input.episodeId,podcastId:podcast.id},data:{imageUrl:null}});
        if (result.count !== 1) throw new NotFoundException('Episode not found in this podcast');
      } else if (input.kind === 'episode-audio' && input.episodeId) {
        const result = await tx.episode.updateMany({where:{id:input.episodeId,podcastId:podcast.id},data:{audioUrl:null,audioMimeType:null,audioFileSize:null,durationSeconds:null}});
        if (result.count !== 1) throw new NotFoundException('Episode not found in this podcast');
      }
      if (upload) await tx.podcastMediaUpload.deleteMany({where:{objectKey:upload.objectKey,podcastId:podcast.id,...(input.episodeId ? {episodeId:input.episodeId} : {episodeId:null})}});
    });
    if (upload) await fetch(this.sign('DELETE',upload.objectKey,60)).catch(() => undefined);
    return {removed:true};
  }
}
