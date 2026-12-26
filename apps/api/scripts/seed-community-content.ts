import 'reflect-metadata';
import dotenv from 'dotenv';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client';
import type { Prisma } from '../src/generated/prisma/client';

const groups = [
  {
    slug: 'podcast-world',
    categorySlug: 'podcast-world',
    name: 'دنیای پادکست',
    description: 'جایی برای معرفی، نقد و گفت‌وگو درباره پادکست‌هایی که ارزش شنیدن و به‌اشتراک‌گذاشتن دارند.',
    rules: 'با احترام و از تجربهٔ واقعی خودتان بنویسید. نقد کنید، نه افراد را. برای پیشنهاد پادکست، نام برنامه و دلیل انتخابتان را بگویید.',
    coverImageUrl: '/community-groups/podcast-world.svg',
    categoryName: 'دنیای پادکست',
    categoryDescription: 'پادکست‌ها، شنیدن و روایت صوتی',
    discussions: [
      ['آخرین پادکستی که واقعاً تحت تأثیرت قرار داد چه بود؟', 'از آن لحظه یا ایده‌ای بگو که بعد از تمام شدن قسمت هم همراهت ماند. اگر دوست داشتی، نام قسمت را هم بنویس تا پیداکردنش آسان باشد.'],
      ['برای شروع، چه پادکستی را به دیگران پیشنهاد می‌کنی؟', 'فرض کن کسی تازه می‌خواهد پادکست گوش‌دادن را شروع کند؛ کدام برنامه را پیشنهاد می‌کنی و برای چه سلیقه‌ای مناسب است؟'],
      ['پادکست خوب را با چه معیاری انتخاب می‌کنی؟', 'موضوع، شیوهٔ روایت، صدای میزبان یا نظم انتشار؟ بگو کدام ویژگی باعث می‌شود برای قسمت بعدی برگردی.']
    ]
  },
  {
    slug: 'book-readers',
    categorySlug: 'book-readers',
    name: 'کتاب‌خوان‌ها',
    description: 'گفت‌وگو درباره کتاب، کتاب صوتی، نویسنده‌ها و تجربه‌هایی که از خواندن با خودمان می‌بریم.',
    rules: 'برای حفظ لذت خواندن، بخش‌های مهم داستان را بدون هشدار لو ندهید. اختلاف سلیقه طبیعی است؛ درباره اثر حرف بزنید و به خواننده احترام بگذارید.',
    coverImageUrl: '/community-groups/book-readers.svg',
    categoryName: 'کتاب‌خوان‌ها',
    categoryDescription: 'کتاب، کتاب صوتی و تجربهٔ خواندن',
    discussions: [
      ['کدام کتاب نگاهت را به زندگی تغییر داد؟', 'لازم نیست کتابی مشهور یا سنگین باشد. بگو چه چیزی در آن با تو ماند و چه زمانی سراغش رفتی.'],
      ['کتاب صوتی یا نسخهٔ چاپی؛ کدام را ترجیح می‌دهی؟', 'برای داستان، یادگیری یا رفت‌وآمد روزانه انتخابت فرق می‌کند؟ تجربه‌ات را از هر دو قالب بگو.'],
      ['چه کتابی ارزش چند بار خواندن دارد؟', 'کتابی را معرفی کن که در هر بار برگشتن، نکتهٔ تازه‌ای برایت داشته؛ بدون لو دادن پایان داستان.']
    ]
  },
  {
    slug: 'cinema-documentary',
    categorySlug: 'cinema-documentary',
    name: 'سینما و مستند',
    description: 'برای کشف فیلم‌ها و مستندها، حرف‌زدن درباره روایت تصویری و شنیدن نگاه‌های متفاوت.',
    rules: 'اگر دربارهٔ داستان یا پایان فیلم حرف می‌زنید، اول هشدار اسپویلر بدهید. نقد را با احترام و بدون حمله به مخاطبان یا سازندگان بنویسید.',
    coverImageUrl: '/community-groups/cinema-documentary.svg',
    categoryName: 'سینما و مستند',
    categoryDescription: 'فیلم، مستند و روایت تصویری',
    discussions: [
      ['کدام مستند تا مدت‌ها در ذهنت ماند؟', 'چه چیزی آن را برایت ماندگار کرد: سوژه، آدم‌ها یا شیوهٔ روایت؟ اگر لازم است، پیش از جزئیات داستان هشدار اسپویلر بده.'],
      ['اقتباس سینمایی بهتر است یا اثر اصلی؟', 'یک نمونه انتخاب کن و بگو فیلم چه چیزی را خوب منتقل کرد یا چه چیزی از دست رفت.'],
      ['یک فیلم کمترشناخته‌شده که ارزش دیدن دارد معرفی کن.', 'برای پیشنهادت کمی زمینه بده: حال‌وهوای فیلم چیست و به چه کسی پیشنهادش می‌کنی؟ پایانش را نگه دار.']
    ]
  },
  {
    slug: 'story-and-writing',
    categorySlug: 'story-and-writing',
    name: 'داستان و نویسندگی',
    description: 'جایی برای روایت، داستان کوتاه، نوشتن و گفت‌وگوی سازنده درباره ادبیات.',
    rules: 'متن دیگران را بدون اجازه به نام خود منتشر نکنید. بازخورد را مهربان، مشخص و کمک‌کننده بنویسید و برای داستان‌های دیگران حق نشر را رعایت کنید.',
    coverImageUrl: '/community-groups/story-and-writing.svg',
    categoryName: 'داستان و نویسندگی',
    categoryDescription: 'داستان، نوشتن و ادبیات',
    discussions: [
      ['اگر داستان زندگی‌ات را بنویسی، از کجا شروع می‌کنی؟', 'از یک تصویر، یک آدم یا یک روز معمولی؟ نقطهٔ شروعی را بگو که برای روایت خودت انتخاب می‌کنی.'],
      ['چه چیزی یک داستان را ماندگار می‌کند؟', 'شخصیت، زبان، پایان یا احساسی که بعد از خواندن می‌ماند؟ یک مثال کوتاه از تجربه‌ات بیاور.'],
      ['داستان کوتاه یا رمان؛ کدام تأثیر بیشتری دارد؟', 'کدام قالب بیشتر با سلیقه یا وقتت جور است؟ اگر انتخابت به حال‌وهوای داستان بستگی دارد، توضیح بده.']
    ]
  },
  {
    slug: 'technology-and-ai',
    categorySlug: 'technology-and-ai',
    name: 'تکنولوژی و هوش مصنوعی',
    description: 'گفت‌وگویی کنجکاوانه و واقع‌بینانه درباره فناوری، ابزارهای هوشمند و اثرشان بر زندگی.',
    rules: 'ادعاهای فنی را تا حد امکان با منبع همراه کنید. دربارهٔ کاربرد و پیامدها حرف بزنید، نه تبلیغ ابزارها؛ اطلاعات خصوصی را منتشر نکنید.',
    coverImageUrl: '/community-groups/technology-and-ai.svg',
    categoryName: 'تکنولوژی و هوش مصنوعی',
    categoryDescription: 'فناوری، ابزارهای دیجیتال و هوش مصنوعی',
    discussions: [
      ['هوش مصنوعی چطور شیوهٔ یادگیری ما را تغییر داده است؟', 'از تجربهٔ خودت بگو: کجا کمک‌کننده بوده و کجا لازم است پاسخ را دوباره بررسی کنیم؟'],
      ['کدام ابزار دیجیتال واقعاً در زندگی روزمره مفید بوده؟', 'ابزاری را معرفی کن که هنوز از آن استفاده می‌کنی و بگو دقیقاً چه کاری را برایت ساده‌تر کرده است.'],
      ['آیندهٔ تولید محتوا با هوش مصنوعی چگونه خواهد بود؟', 'به نظرت کدام بخش بهتر می‌شود و کجا حضور و سلیقهٔ انسان مهم می‌ماند؟ با تجربه یا نمونهٔ مشخص بحث را شروع کن.']
    ]
  },
  {
    slug: 'open-circle',
    categorySlug: 'open-circle',
    name: 'دورهمی',
    description: 'گفت‌وگویی دوستانه برای موضوعات روزمره، تجربه‌ها و چیزهایی که دوست داریم با هم قسمت کنیم.',
    rules: 'با احترام و ملاحظه بنویسید. اطلاعات شخصی خودتان یا دیگران را منتشر نکنید و بحث را از آزار، تبلیغ ناخواسته و محتوای آسیب‌زا دور نگه دارید.',
    coverImageUrl: '/community-groups/open-circle.svg',
    categoryName: 'دورهمی',
    categoryDescription: 'گفت‌وگوهای آزاد و تجربه‌های روزمره',
    discussions: [
      ['این روزها چه چیزی بیشتر از همه ذهنت را مشغول کرده؟', 'اگر راحتی، درباره‌اش بگو؛ شاید کسی تجربه‌ای داشته باشد یا فقط شنوندهٔ خوبی باشد.'],
      ['اگر یک مهارت تازه یاد بگیری، چه خواهد بود؟', 'چه چیزی انتخابت را جذاب کرده و دوست داری از کجا شروع کنی؟'],
      ['چه تجربه‌ای را دوست داری با دیگران به اشتراک بگذاری؟', 'از یک تجربهٔ کوچک یا بزرگ بگو که شاید برای کسی الهام‌بخش یا کاربردی باشد.']
    ]
  }
] as const;

export async function seedCommunityContent(tx: Prisma.TransactionClient, ownerId: string): Promise<void> {
  for (const [groupIndex, seed] of groups.entries()) {
    const category = await tx.category.upsert({
      where: { slug: seed.categorySlug },
      create: {
        name: seed.categoryName,
        slug: seed.categorySlug,
        description: seed.categoryDescription,
        sortOrder: groupIndex,
        isActive: true
      },
      update: {}
    });
    const group = await tx.communityGroup.upsert({
      where: { slug: seed.slug },
      create: {
        slug: seed.slug,
        name: seed.name,
        description: seed.description,
        rules: seed.rules,
        coverImageUrl: seed.coverImageUrl,
        visibility: 'PUBLIC',
        ownerId,
        categoryId: category.id
      },
      update: {}
    });
    if (!group.coverImageUrl) {
      await tx.communityGroup.update({ where: { id: group.id }, data: { coverImageUrl: seed.coverImageUrl } });
    }
    await tx.communityGroupMember.createMany({
      data: [{
        groupId: group.id,
        userId: ownerId,
        role: group.ownerId === ownerId ? 'OWNER' : 'MEMBER',
        status: 'ACTIVE'
      }],
      skipDuplicates: true
    });

    for (const [index, [title, opening]] of seed.discussions.entries()) {
      const id = `starter-${createHash('sha256').update(`${seed.slug}:${index + 1}`).digest('hex').slice(0, 40)}`;
      await tx.communityGroupPost.upsert({
        where: { id },
        create: { id, groupId: group.id, authorId: ownerId, body: `${title}\n\n${opening}` },
        update: {}
      });
    }
  }
}

async function main(): Promise<void> {
  dotenv.config({ path: resolve(process.cwd(), '../../.env') });
  if (process.env.NODE_ENV === 'production' && !process.argv.includes('--confirm-production')) {
    throw new Error('Production seeding requires the explicit --confirm-production flag');
  }
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error('DATABASE_URL is required');

  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
  try {
    const owner = await prisma.user.findFirst({
      where: {
        status: 'ACTIVE',
        deletedAt: null,
        globalRoles: { some: { role: { is: { key: 'SUPER_ADMIN', scope: 'GLOBAL' } } } }
      },
      orderBy: { createdAt: 'asc' },
      select: { id: true }
    });
    if (!owner) throw new Error('An active global SUPER_ADMIN is required to own the starter community content');

    await prisma.$transaction((tx) => seedCommunityContent(tx, owner.id));
    process.stdout.write(`Seeded ${groups.length} public groups and ${groups.length * 3} starter discussions.\n`);
  } finally {
    await prisma.$disconnect();
  }
}

if (require.main === module) {
  void main().catch((error: unknown) => {
    process.stderr.write(`${error instanceof Error ? error.message : 'Community content seed failed'}\n`);
    process.exitCode = 1;
  });
}
