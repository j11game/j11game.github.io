export type ArcadeGameId =
  | 'stack'
  | 'game2048'
  | 'connect4'
  | 'checkers'
  | 'air_hockey'
  | 'breakout'
  | 'sudoku'
  | 'flow'
  | 'chess'
  | 'solitaire'
  | 'hearts'
  | 'tetris'
  | 'plane_shooter'
  | 'memory'
  | 'snake'
  | 'minesweeper'
  | 'xo'
  | 'uno'
  | 'crowd_rush'
  | 'oracle_runes';

export type RetroTheme = 'botanical' | 'alabaster' | 'obsidian' | 'terracotta';
export type Language = 'en' | 'ar';
export type GameCategory = 'all' | 'cards' | 'strategy' | 'puzzle' | 'arcade';

export interface GameMetadata {
  id: ArcadeGameId;
  titleAr: string;
  titleEn: string;
  category: Exclude<GameCategory, 'all'>;
  categoryAr: string;
  categoryEn: string;
  iconGlyph: string;
  isNew?: boolean;
  supportsP2P?: boolean;
  descriptionAr: string;
  descriptionEn: string;
  controlsInfoAr: string;
  controlsInfoEn: string;
}

export const ARCADE_GAMES: GameMetadata[] = [
  {
    id: 'stack',
    titleAr: 'برج التوازن 3D',
    titleEn: 'Stack 3D',
    category: 'arcade',
    categoryAr: 'أكشن ومهارة',
    categoryEn: 'Arcade',
    iconGlyph: '◇',
    isNew: true,
    descriptionAr: 'مكعبات ثلاثية الأبعاد بإضاءة وظلال حقيقية. أوقف كل طبقة في اللحظة المثالية لبناء أعلى برج.',
    descriptionEn: 'Isometric 3D block stacker with live directional lighting, slicing physics, and perfect combo glow.',
    controlsInfoAr: 'المس الشاشة أو اضغط المسافة لإسقاط الطبقة في مكانها.',
    controlsInfoEn: 'Tap anywhere or press Space to drop each sliding slab.',
  },
  {
    id: 'crowd_rush',
    titleAr: 'هجوم الجيش ×2',
    titleEn: 'Squad Rush ×2',
    category: 'arcade',
    categoryAr: 'أكشن ومهارة',
    categoryEn: 'Arcade',
    iconGlyph: '×2',
    isNew: true,
    descriptionAr: 'اركض واضرب جيشك عبر بوابات ×2 و+10، أطلق النار على بوابات السالب، طوّر الرشاش واهزم الوحش العملاق!',
    descriptionEn: 'Run through ×2 and +10 math gates, shoot negative gates green, upgrade your blaster, and crush the giant boss!',
    controlsInfoAr: 'اسحب يميناً ويساراً بالإصبع أو الماوس أو بالأسهم ◄ ►.',
    controlsInfoEn: 'Drag left/right with touch or mouse, or use arrow keys.',
  },
  {
    id: 'oracle_runes',
    titleAr: 'معبد الرموز الغامضة',
    titleEn: 'Oracle of Runes',
    category: 'puzzle',
    categoryAr: 'ألغاز وذكاء',
    categoryEn: 'Puzzles',
    iconGlyph: '⛨',
    isNew: true,
    descriptionAr: 'اللعبة الكلاسيكية النادرة! احمل كتل الرخام البنفسجي لبناء السلالم، اضغط المفتاح لفتح البوابات الزرقاء والوصول للباب عبر 8 مراحل. الحل يُفتح بعد 10 محاولات.',
    descriptionEn: 'Classic 1996 Soleau chamber puzzle! Lift and stack violet marble blocks, flip rune switches to toggle blue gates, and reach the golden doorway across 8 chambers.',
    controlsInfoAr: 'الأسهم ◄ ► للمشي والتسلّق، والمسافة / ↑ لرفع أو وضع الرخامة.',
    controlsInfoEn: 'Arrows ◄ ► to walk & climb, Space / ↑ to lift or drop marble blocks.',
  },
  {
    id: 'game2048',
    titleAr: '2048 نحت ثلاثي',
    titleEn: '2048',
    category: 'puzzle',
    categoryAr: 'ألغاز وذكاء',
    categoryEn: 'Puzzles',
    iconGlyph: '2K',
    isNew: true,
    descriptionAr: 'اسحب الأرقام المجسمة لدمجها والوصول إلى 2048 مع إمكانية التراجع وحفظ فوري.',
    descriptionEn: 'Tactile beveled sliding number puzzle with undo, smooth swipe control, and auto-save.',
    controlsInfoAr: 'اسحب بإصبعك على اللوحة أو استخدم أسهم لوحة المفاتيح.',
    controlsInfoEn: 'Swipe anywhere on the board or use arrow / WASD keys.',
  },
  {
    id: 'air_hockey',
    titleAr: 'هوكي الهواء',
    titleEn: 'Air Hockey',
    category: 'arcade',
    categoryAr: 'أكشن ومهارة',
    categoryEn: 'Arcade',
    iconGlyph: '◎',
    isNew: true,
    descriptionAr: 'حلبة لامعة بفيزياء ارتداد سريعة وشرارات تصادم. ضد الكمبيوتر بـ 3 مستويات أو لاعبين على نفس الهاتف.',
    descriptionEn: 'Crisp lit rink with physics collisions, sparks, 3 computer levels, and split-screen 2-player touch.',
    controlsInfoAr: 'اسحب مضربك بالإصبع مباشرة للدفاع والتسديد.',
    controlsInfoEn: 'Drag your striker directly to block and smash the puck.',
  },
  {
    id: 'breakout',
    titleAr: 'محطم الطوب',
    titleEn: 'Breakout',
    category: 'arcade',
    categoryAr: 'أكشن ومهارة',
    categoryEn: 'Arcade',
    iconGlyph: '▬',
    isNew: true,
    descriptionAr: 'طوب مجسم بألوان متدرجة وارتداد فيزيائي دقيق وترقيات للكرة والمضرب.',
    descriptionEn: 'Beveled brick breaker with specular shading, angled paddle bounce, spark bursts, and power-ups.',
    controlsInfoAr: 'اسحب بالإصبع لتحريك المضرب، أو استخدم الأسهم ◄ ►.',
    controlsInfoEn: 'Drag directly to steer the paddle, or use Left/Right arrows.',
  },
  {
    id: 'sudoku',
    titleAr: 'سودوكو',
    titleEn: 'Sudoku',
    category: 'puzzle',
    categoryAr: 'ألغاز وذكاء',
    categoryEn: 'Puzzles',
    iconGlyph: '⊞',
    isNew: true,
    descriptionAr: 'مولّد ألغاز غير محدود بدون إنترنت بـ 3 مستويات صعوبة، وضع الملاحظات، وتلميح ذكي.',
    descriptionEn: 'Unlimited offline puzzle generator with 3 difficulties, pencil notes, conflict glow, and hints.',
    controlsInfoAr: 'اختر مربعاً ثم اضغط الرقم. فعّل زر القلم لكتابة احتمالات صغيرة.',
    controlsInfoEn: 'Tap a cell, then tap a digit. Toggle Notes to jot small candidates.',
  },
  {
    id: 'flow',
    titleAr: 'توصيل الألوان',
    titleEn: 'Flow Connect',
    category: 'puzzle',
    categoryAr: 'ألغاز وذكاء',
    categoryEn: 'Puzzles',
    iconGlyph: '∿',
    isNew: true,
    descriptionAr: 'اربط النقاط المتشابهة بمسارات مجوفة مضيئة دون أن تتقاطع واملأ كامل اللوحة.',
    descriptionEn: 'Connect matching glowing glass nodes with non-crossing paths across 5×5 to 7×7 boards.',
    controlsInfoAr: 'اسحب بإصبعك من نقطة ملونة إلى مثيلتها لمدّ المسار.',
    controlsInfoEn: 'Drag from one colored node to its matching pair to route a pipe.',
  },
  {
    id: 'checkers',
    titleAr: 'الداما',
    titleEn: 'Checkers',
    category: 'strategy',
    categoryAr: 'طاولة واستراتيجية',
    categoryEn: 'Strategy',
    iconGlyph: '◉',
    isNew: true,
    supportsP2P: true,
    descriptionAr: 'رقعة مجسمة مع تخصيص الألوان، أكل إجباري وقفز متسلسل، 3 مستويات كمبيوتر، وربط أوفلاين.',
    descriptionEn: 'Tactile draughts with forced multi-jumps, 3 computer levels, local 2-player, and offline P2P.',
    controlsInfoAr: 'اضغط على حجرك لإظهار المربعات المتاحة ثم انقر الوجهة.',
    controlsInfoEn: 'Tap a piece to highlight legal jumps, then tap the target square.',
  },
  {
    id: 'connect4',
    titleAr: 'وصل أربع',
    titleEn: 'Connect 4',
    category: 'strategy',
    categoryAr: 'طاولة واستراتيجية',
    categoryEn: 'Strategy',
    iconGlyph: '⠿',
    isNew: true,
    supportsP2P: true,
    descriptionAr: 'لوح مثقب ثلاثي الأبعاد مع سقوط أقراص لامعة، 3 مستويات كمبيوتر، ولاعبَين أو ربط أوفلاين.',
    descriptionEn: 'Sculpted slotted board with animated glossy discs, 3 computer levels, pass-and-play, and P2P.',
    controlsInfoAr: 'انقر فوق أي عمود لإسقاط قرصك وتكوين 4 متتالية.',
    controlsInfoEn: 'Tap any column to drop a disc and connect four in a row.',
  },
  {
    id: 'xo',
    titleAr: 'إكس أو (XO)',
    titleEn: 'Tic-Tac-Toe',
    category: 'strategy',
    categoryAr: 'طاولة واستراتيجية',
    categoryEn: 'Strategy',
    iconGlyph: '✕',
    isNew: true,
    supportsP2P: true,
    descriptionAr: 'إكس أو مطوّرة بأحجام 3×3 حتى 6×6، و3 مستويات صعوبة ضد الكمبيوتر أو لاعبين.',
    descriptionEn: 'Upgraded XO from classic 3×3 up to 6×6 grids with Easy, Medium, Hard AI and 2P.',
    controlsInfoAr: 'اختر حجم اللوحة والمستوى ثم انقر مربعك لتكوين الصف المطلوب.',
    controlsInfoEn: 'Pick board size and difficulty, then tap squares to align your line.',
  },
  {
    id: 'chess',
    titleAr: 'الشطرنج',
    titleEn: 'Chess',
    category: 'strategy',
    categoryAr: 'طاولة واستراتيجية',
    categoryEn: 'Strategy',
    iconGlyph: '♞',
    supportsP2P: true,
    descriptionAr: 'شطرنج كامل بتخصيص ألوان الرقعة والحجار، 3 مستويات ضد الكمبيوتر، ولاعبَين أوفلاين.',
    descriptionEn: 'Complete chess with customizable board & piece colors, 3 computer levels, and offline P2P.',
    controlsInfoAr: 'انقر على القطعة لعرض الحركات المسموحة ثم انقر المربع الهدف.',
    controlsInfoEn: 'Tap a piece to reveal valid moves, then tap destination square.',
  },
  {
    id: 'solitaire',
    titleAr: 'سوليتير',
    titleEn: 'Solitaire',
    category: 'cards',
    categoryAr: 'ألعاب الورق',
    categoryEn: 'Cards',
    iconGlyph: '♠',
    descriptionAr: 'أوراق لعب واضحة بأرقام كبيرة معتدلة بدون انعكاس، مع تراجع وحفظ تلقائي كامل.',
    descriptionEn: 'Klondike solitaire with oversized upright playing cards, undo history, and auto-save.',
    controlsInfoAr: 'انقر الورقة للنقل التلقائي إلى خانات الأساس أو رتبها تنازلياً.',
    controlsInfoEn: 'Tap a card to auto-move to Foundations or stack alternating columns.',
  },
  {
    id: 'hearts',
    titleAr: 'الكوبة',
    titleEn: 'Hearts',
    category: 'cards',
    categoryAr: 'ألعاب الورق',
    categoryEn: 'Cards',
    iconGlyph: '♥',
    descriptionAr: 'لعبة الكوبة الشهيرة لأربعة لاعبين ضد الكمبيوتر بأوراق واضحة وأرقام كبيرة.',
    descriptionEn: 'Classic 4-player trick-taking Hearts against 3 computer opponents with upright crisp cards.',
    controlsInfoAr: 'انقر على ورقة متاحة من يدك للعب خلال دورك.',
    controlsInfoEn: 'Tap a highlighted card in your hand during your turn.',
  },
  {
    id: 'uno',
    titleAr: 'أونو (UNO)',
    titleEn: 'UNO',
    category: 'cards',
    categoryAr: 'ألعاب الورق',
    categoryEn: 'Cards',
    iconGlyph: 'U',
    isNew: true,
    supportsP2P: true,
    descriptionAr: 'أونو لـ 2 أو 3 أو 4 لاعبين مع إعدادات الشروط المختلف عليها وربط بلوتوث أوفلاين.',
    descriptionEn: 'UNO for 2, 3, or 4 players with customizable house rules and offline Bluetooth/P2P sync.',
    controlsInfoAr: 'العب ورقة بنفس اللون أو الرقم، واضغط UNO عند بقاء ورقة واحدة.',
    controlsInfoEn: 'Play matching color or number, and tap UNO with one card left.',
  },
  {
    id: 'tetris',
    titleAr: 'تتريس',
    titleEn: 'Tetris',
    category: 'arcade',
    categoryAr: 'أكشن ومهارة',
    categoryEn: 'Arcade',
    iconGlyph: '▙',
    descriptionAr: 'كتل مجسمة مع ظل الإسقاط، الاحتفاظ بالقطعة، تسريع تلقائي وحفظ اللوحة.',
    descriptionEn: 'Falling blocks with ghost guide, hold slot, progressive levels, and full auto-save.',
    controlsInfoAr: 'الأسهم للتحريك والتدوير، مسافة للإسقاط الفوري، أو أزرار اللمس.',
    controlsInfoEn: 'Use arrows or touch pad to move/rotate, Space/Drop to slam down.',
  },
  {
    id: 'plane_shooter',
    titleAr: 'صقر السماء',
    titleEn: 'Sky Fighter',
    category: 'arcade',
    categoryAr: 'أكشن ومهارة',
    categoryEn: 'Arcade',
    iconGlyph: '▲',
    descriptionAr: 'مقاتلة متجهة ناعمة مع سحب مباشر باللمس، إطلاق تلقائي، قنابل وترقيات أسلحة.',
    descriptionEn: 'Smooth vector combat shooter with direct touch drag, auto-fire toggle, bombs, and upgrades.',
    controlsInfoAr: 'اسحب الطائرة بالإصبع مباشرة، واضغط B أو الزر لإطلاق القنبلة.',
    controlsInfoEn: 'Drag your jet directly, press Space to fire, B for screen bomb.',
  },
  {
    id: 'snake',
    titleAr: 'الأفعى',
    titleEn: 'Snake',
    category: 'arcade',
    categoryAr: 'أكشن ومهارة',
    categoryEn: 'Arcade',
    iconGlyph: '●',
    descriptionAr: 'تحكم بالسرعة ووضع عبور الجدران مع حفظ تلقائي وأعلى نتيجة.',
    descriptionEn: 'Adjustable speed snake with optional wall wrapping, bonus stars, and auto-save.',
    controlsInfoAr: 'اضغط ابدأ اللعب ثم وجّه الأفعى بالأسهم أو أزرار اللمس.',
    controlsInfoEn: 'Press Start Play, then steer with arrows or touch D-pad.',
  },
  {
    id: 'minesweeper',
    titleAr: 'كاسحة الألغام',
    titleEn: 'Minesweeper',
    category: 'puzzle',
    categoryAr: 'ألغاز وذكاء',
    categoryEn: 'Puzzles',
    iconGlyph: '⚑',
    descriptionAr: 'مربعات 9×9 و12×12 مع أول نقرة آمنة ووضع علم مخصص للموبايل.',
    descriptionEn: '9×9 and 12×12 grids with safe first click, mobile flag mode, and best times.',
    controlsInfoAr: 'انقر للكشف، أو فعّل وضع العلم لتحديد الألغام.',
    controlsInfoEn: 'Tap to reveal or toggle Flag Mode to mark mines.',
  },
  {
    id: 'memory',
    titleAr: 'الذاكرة',
    titleEn: 'Memory',
    category: 'puzzle',
    categoryAr: 'ألغاز وذكاء',
    categoryEn: 'Puzzles',
    iconGlyph: '✦',
    descriptionAr: 'بطاقات 4×4 و4×6 بتصميم ملموس، عداد حركات، ومؤقت محفوظ.',
    descriptionEn: '4×4 and 4×6 tactile card-matching puzzle with move counter and timer.',
    controlsInfoAr: 'انقر على بطاقتين متتاليتين لكشف الرموز ومطابقتها.',
    controlsInfoEn: 'Tap two cards to reveal and match identical pairs.',
  },
];
