import { HabitConfig } from './types';

/**
 * Porn. Shown as "Adult content": clear to the person, discreet when someone else glances at the
 * screen (phones are often shared). Gentle copy, no medical or "dopamine" claims. Optional extras on
 * Android: blocking adult sites in browsers (reel service, address bar only) and a family-filter
 * Private DNS for the whole phone (see src/lib/adult.ts).
 */
export const porn: HabitConfig = {
  id: 'porn',
  name: { en: 'Adult content', hi: 'एडल्ट कंटेंट' },
  tagline: { en: 'Your mind and your time, back in your hands.', hi: 'आपका मन और आपका समय, फिर से आपके हाथ में।' },
  icon: 'eye-off-outline',
  accent: '#43A047',
  quiz: [
    {
      id: 'often',
      q: { en: 'How often does it happen now?', hi: 'अभी यह कितनी बार होता है?' },
      options: [
        { en: 'Every day', hi: 'हर दिन' },
        { en: 'A few times a week', hi: 'हफ़्ते में कुछ बार' },
        { en: 'Once a week or less', hi: 'हफ़्ते में एक बार या कम' },
      ],
    },
    {
      id: 'when',
      q: { en: 'When does it happen most?', hi: 'सबसे ज़्यादा कब होता है?' },
      options: [
        { en: 'Late at night', hi: 'देर रात' },
        { en: 'When bored or alone', hi: 'बोर होने या अकेले होने पर' },
        { en: 'After scrolling social media', hi: 'सोशल मीडिया स्क्रॉल करने के बाद' },
        { en: 'When stressed', hi: 'तनाव में' },
      ],
    },
  ],
  urgeExercises: ['breathing', 'timer'],
  milestones: [1, 3, 7, 14, 30, 60, 90, 180, 365],
  pledge: { en: "Today I'll stay away from adult content.", hi: 'आज का वादा: एडल्ट कंटेंट से दूरी।' },
  triggers: [
    { id: 'night', label: { en: 'Late at night in bed', hi: 'रात को बिस्तर पर' } },
    { id: 'alone', label: { en: 'Alone at home', hi: 'घर पर अकेले' } },
    { id: 'feed', label: { en: 'Scrolling social media', hi: 'सोशल मीडिया स्क्रॉल करते हुए' } },
    { id: 'hardDay', label: { en: 'After a hard day', hi: 'मुश्किल दिन के बाद' } },
  ],
};
