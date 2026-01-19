export const profanityWords = {
  english: [
    'fuck',
    'shit',
    'bitch',
    'asshole',
    'damn',
    'cunt',
    'dick',
    'piss',
    'cock',
    'bastard',
    'faggot',
    'nigger',
    'whore',
    'slut',
    'prick',
    'twat',
    'wanker',
    'arse',
    'bollocks',
    'bugger',
    // Add more as needed
  ],
  arabic: [
    'كس',
    'زب',
    'شرموطة',
    'عاهرة',
    'قحبة',
    'لعنة',
    'ابن الكلب',
    'خرا',
    'طيز',
    // Add more Standard Arabic profanities
  ],
  egyptianArabic: [
    'كسمك',
    'زبر',
    'شرميط',
    'نيك',
    'خول',
    'بتاع',
    'يا ابن المره',
    // Add more Egyptian Arabic profanities
  ],
  francoArabic: [
    'kosomak',
    'zeb',
    'sharmouta',
    'nik',
    'khawal',
    'ta3ban',
    // Add more Franco-Arabic profanities
  ],
  spanish: [
    'joder',
    'mierda',
    'puta',
    'cabrón',
    'coño',
    'gilipollas',
    'maricón',
    'hijoputa',
    // Add more Spanish profanities
  ],
  french: [
    'merde',
    'putain',
    'connard',
    'salope',
    'enculé',
    'bâtard',
    'couille',
    // Add more French profanities
  ],
};

export const getAllProfanityWords = (): string[] => {
  return [
    ...profanityWords.english,
    ...profanityWords.arabic,
    ...profanityWords.egyptianArabic,
    ...profanityWords.francoArabic,
    ...profanityWords.spanish,
    ...profanityWords.french,
  ];
};