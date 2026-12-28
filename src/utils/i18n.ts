export type Language = 'en' | 'ar';

export interface Translations {
  brand: string;
  title: string;
  subtitle: string;
  offlineReady: string;
  offlineMode: string;
  autoSave: string;
  allGames: string;
  cardGames: string;
  strategyGames: string;
  puzzleGames: string;
  arcadeAction: string;
  resetSaves: string;
  playNow: string;
  resumeGame: string;
  highScore: string;
  playedCount: string;
  backToLobby: string;
  menu: string;
  howToPlay: string;
  controlsTitle: string;
  close: string;
  installApp: string;
  installed: string;
  installIOS: string;
  totalScore: string;
  clearDataConfirm: string;
  saved: string;
  p2pLink: string;
  themeLabel: string;
  touchControls: string;
  newBadge: string;
  p2pBadge: string;
}

export const translations: Record<Language, Translations> = {
  en: {
    brand: 'PocketPlay',
    title: 'Precision Offline Games',
    subtitle: '23 ultra-lightweight games sculpted with pure procedural code, light, and shadow. Opens in a blink and runs 100% offline on flights and trains.',
    offlineReady: 'Flight-Ready 100%',
    offlineMode: 'Airplane Mode',
    autoSave: 'Auto-saved',
    allGames: 'All (23)',
    cardGames: 'Cards',
    strategyGames: 'Strategy',
    puzzleGames: 'Puzzles',
    arcadeAction: 'Arcade',
    resetSaves: 'Reset Saves',
    playNow: 'Play',
    resumeGame: 'Resume',
    highScore: 'Best',
    playedCount: 'Played',
    backToLobby: 'Games',
    menu: 'Games',
    howToPlay: 'Demo & Help',
    controlsTitle: 'Controls & Rules',
    close: 'Close',
    installApp: 'Install',
    installed: 'Installed',
    installIOS: 'iOS Install',
    totalScore: 'Combined Score',
    clearDataConfirm: 'Clear all saved games and high scores?',
    saved: 'Saved',
    p2pLink: 'Offline Link',
    themeLabel: 'Material',
    touchControls: 'Touch Pad',
    newBadge: 'NEW',
    p2pBadge: '2P',
  },
  ar: {
    brand: 'بوكيت بلاي',
    title: 'ألعاب دقيقة بدون إنترنت',
    subtitle: '23 لعبة خفيفة جداً مصممة بالكود الخالص والمعادلات بإضاءة وظلال ثلاثية الأبعاد. تُفتح خلال ثوانٍ وتعمل 100% أوفلاين في الطائرة أو القطار.',
    offlineReady: 'جاهز للطيران 100%',
    offlineMode: 'وضع الطيران',
    autoSave: 'محفوظ تلقائياً',
    allGames: 'الكل (23)',
    cardGames: 'ورق',
    strategyGames: 'استراتيجية',
    puzzleGames: 'ألغاز',
    arcadeAction: 'مهارة',
    resetSaves: 'مسح المحفوظات',
    playNow: 'العب الآن',
    resumeGame: 'متابعة',
    highScore: 'الأعلى',
    playedCount: 'لُعبت',
    backToLobby: 'الألعاب',
    menu: 'الألعاب',
    howToPlay: 'ديمو ومساعدة',
    controlsTitle: 'طريقة اللعب والتحكم',
    close: 'إغلاق',
    installApp: 'تثبيت',
    installed: 'مُثبّت',
    installIOS: 'تثبيت آيفون',
    totalScore: 'مجموع النقاط',
    clearDataConfirm: 'هل تريد مسح جميع الألعاب المحفوظة والأرقام القياسية؟',
    saved: 'محفوظة',
    p2pLink: 'ربط أوفلاين',
    themeLabel: 'الخامة',
    touchControls: 'أزرار اللمس',
    newBadge: 'جديد',
    p2pBadge: 'لاعبان',
  },
};
