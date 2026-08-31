import { CategoryId, CategoryInfo } from '../types';

export const CATEGORIES: Record<CategoryId, CategoryInfo> = {
  'unsolved-mysteries': {
    id: 'unsolved-mysteries',
    name: 'தீர்க்கப்படாத மர்மங்கள்',
    englishName: 'Unsolved Mysteries',
    description: 'விடை கிடைக்காத மர்மங்கள், வரலாற்று புதிர்கள் மற்றும் விவரிக்க முடியாத உலக நிகழ்வுகள்.',
    badgeClass: 'bg-purple-100 text-purple-900 border-purple-200 dark:bg-purple-950/60 dark:text-purple-300 dark:border-purple-800',
    themeColor: '#7E22CE',
    accentColor: 'purple',
    iconName: 'HelpCircle'
  },
  'hidden-history': {
    id: 'hidden-history',
    name: 'மறைக்கப்பட்ட வரலாறு',
    englishName: 'Hidden History',
    description: 'மறைக்கப்பட்ட தமிழர் வரலாறு, பண்டைய நாகரிகங்கள், போர்கள் மற்றும் தொல்பொருள் சான்றுகள்.',
    badgeClass: 'bg-amber-100 text-amber-900 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800',
    themeColor: '#B45309',
    accentColor: 'amber',
    iconName: 'Landmark'
  },
  'space-science': {
    id: 'space-science',
    name: 'விண்வெளி & அறிவியல்',
    englishName: 'Space & Science Facts',
    description: 'பேரண்டத்தின் ஆச்சரியங்கள், நட்சத்திர மண்டலங்கள், இயற்பியல் விநோதங்கள் மற்றும் அறிவியல் கண்டுபிடிப்புகள்.',
    badgeClass: 'bg-sky-100 text-sky-900 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800',
    themeColor: '#0369A1',
    accentColor: 'sky',
    iconName: 'Compass'
  },
  'amazing-facts': {
    id: 'amazing-facts',
    name: 'ஆச்சரியமூட்டும் உண்மைகள்',
    englishName: 'Amazing Facts / Top 10',
    description: 'இயற்கை, விலங்குகள், மனித உடல் மற்றும் உலகம் பற்றிய வியப்பூட்டும் 10 உண்மைகள்.',
    badgeClass: 'bg-emerald-100 text-emerald-900 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800',
    themeColor: '#047857',
    accentColor: 'emerald',
    iconName: 'Sparkles'
  }
};

export const CATEGORY_LIST = Object.values(CATEGORIES);
