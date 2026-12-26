export type PersianClassification = 'DEFINITE_PERSIAN' | 'LIKELY_PERSIAN' | 'UNCERTAIN' | 'LIKELY_NON_PERSIAN' | 'NON_PERSIAN';

export interface PersianClassificationEvidence {
  score: number;
  classification: PersianClassification;
  signals: {
    rssLanguage: number;
    podcastTitle: number;
    podcastDescription: number;
    episodeContent: number;
    additionalEvidence: number;
  };
  evidence: {
    normalizedLanguage?: string | undefined;
    persianTitleTokens: number;
    persianDescriptionTokens: number;
    persianEpisodeTokens: number;
    persianSpecificCharacters: number;
  };
}

export interface ClassificationConfig {
  weights?: Partial<{ rssLanguage: number; podcastTitle: number; podcastDescription: number; episodeContent: number; additionalEvidence: number }>;
  definiteThreshold?: number;
  likelyThreshold?: number;
  uncertainThreshold?: number;
}

const defaultWeights = {
  rssLanguage: 40,
  podcastTitle: 25,
  podcastDescription: 25,
  episodeContent: 20,
  additionalEvidence: 10
};

export function normalizePersianText(value: string): string {
  return value.normalize('NFKC')
    .replace(/[\u200C\u200D]/g, '')
    .replace(/[\u064B-\u0652\u0670]/g, '')
    .replace(/ي/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/ۀ/g, 'ه')
    .replace(/ى/g, 'ی')
    .replace(/إ|أ|آ/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const persianSpecific = /[پچژگک]/;
const arabicOnly = /[\u0600-\u06FF]/;
const persianTokens = (value: string): number => {
  const normalized = normalizePersianText(value);
  return normalized.split(/\s+/).filter((word) => {
    const letters = word.replace(/[^\u0600-\u06FF]/g, '');
    return letters.length >= 2 && (persianSpecific.test(letters) || /[\u0600-\u06FF]/.test(letters));
  }).length;
};

export function classifyPersian(input: {
  language?: string | undefined;
  title: string;
  description?: string | undefined;
  episodeSamples?: Array<{ title: string; description?: string | undefined }> | undefined;
  categories?: string[] | undefined;
}, config: ClassificationConfig = {}): PersianClassificationEvidence {
  const weights = { ...defaultWeights, ...config.weights };
  const language = input.language?.trim().toLowerCase();
  const normalizedTitle = normalizePersianText(input.title);
  const normalizedDescription = normalizePersianText(input.description ?? '');
  const episodeText = (input.episodeSamples ?? []).map((item) => `${item.title} ${item.description ?? ''}`).join(' ');
  const normalizedEpisodes = normalizePersianText(episodeText);
  const titleTokens = persianTokens(normalizedTitle);
  const descriptionTokens = persianTokens(normalizedDescription);
  const episodeTokens = persianTokens(normalizedEpisodes);
  const titleSpecificCharacters = input.title.match(/[پچژگک]/g)?.length ?? 0;
  const descriptionSpecificCharacters = (input.description ?? '').match(/[پچژگک]/g)?.length ?? 0;
  const episodeSpecificCharacters = (input.episodeSamples ?? [])
    .map((item) => `${item.title} ${item.description ?? ''}`).join(' ').match(/[پچژگک]/g)?.length ?? 0;
  const specificCharacters = titleSpecificCharacters + descriptionSpecificCharacters + episodeSpecificCharacters;
  const hasPersianScript = arabicOnly.test(normalizedTitle + normalizedDescription + normalizedEpisodes);
  const titleEvidence = titleTokens >= 1 && titleSpecificCharacters > 0;
  const descriptionEvidence = descriptionTokens >= 1 && descriptionSpecificCharacters > 0;
  const episodeEvidence = episodeTokens >= 1 && episodeSpecificCharacters > 0;
  const explicitPersian = language === 'fa' || language?.startsWith('fa-');
  const explicitNonPersian = Boolean(language && language !== 'und' && !explicitPersian && language !== 'mul');
  const signals = {
    rssLanguage: explicitPersian ? weights.rssLanguage : 0,
    podcastTitle: titleEvidence ? weights.podcastTitle : 0,
    podcastDescription: descriptionEvidence ? weights.podcastDescription : 0,
    episodeContent: episodeEvidence ? weights.episodeContent : 0,
    additionalEvidence: hasPersianScript && specificCharacters > 0 ? weights.additionalEvidence : 0
  };
  const score = Math.max(0, Math.min(100, Object.values(signals).reduce((sum, value) => sum + value, 0)));
  const definite = config.definiteThreshold ?? 85;
  const likely = config.likelyThreshold ?? 60;
  const uncertain = config.uncertainThreshold ?? 30;
  let classification: PersianClassification;
  if (score >= definite) classification = 'DEFINITE_PERSIAN';
  else if (score >= likely) classification = 'LIKELY_PERSIAN';
  else if (score >= uncertain) classification = 'UNCERTAIN';
  else if (explicitNonPersian && score === 0) classification = 'NON_PERSIAN';
  else classification = 'LIKELY_NON_PERSIAN';
  return {
    score,
    classification,
    signals,
    evidence: {
      normalizedLanguage: language,
      persianTitleTokens: titleTokens,
      persianDescriptionTokens: descriptionTokens,
      persianEpisodeTokens: episodeTokens,
      persianSpecificCharacters: specificCharacters
    }
  };
}
