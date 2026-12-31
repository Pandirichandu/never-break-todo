// Never Break — Multi-Language Engine (Single / Dual / Triple Simultaneous Display)
// Supports English (en), Telugu (te), and Hindi (hi)

import { escapeHtml } from './charts.js';

export const LANG_META = [
  { id: 'en', label: 'English', short: 'EN', native: 'English' },
  { id: 'te', label: 'Telugu', short: 'తె', native: 'తెలుగు' },
  { id: 'hi', label: 'Hindi', short: 'हि', native: 'हिन्दी' },
];

export const VALID_LANGS = ['en', 'te', 'hi'];

export function normalizeLangs(input) {
  if (!Array.isArray(input)) return ['en'];
  const clean = [...new Set(input.filter((l) => VALID_LANGS.includes(l)))];
  return clean.length ? clean : ['en'];
}

export const DICT = {
  // Brand & Hero
  appName: { en: 'Never Break', te: 'నెవర్ బ్రేక్', hi: 'नेवर ब्रेक' },
  appTag: { en: 'Daily Streak To-Do', te: 'రోజువారీ అలవాట్ల జాబితా', hi: 'दैनिक आदत सूची' },
  heroTitle1: { en: 'Build habits you', te: 'ఎప్పుడూ బ్రేక్ చేయని', hi: 'ऐसी आदतें बनाएं' },
  heroTitleAccent: { en: 'never break.', te: 'మంచి అలవాట్లు నిర్మించండి.', hi: 'जो कभी न टूटें।' },
  heroDesc: {
    en: 'Simple, joyful daily planning for students, parents, elders, and professionals. Every login gets its own private list, streaks, and 9 PM check-in.',
    te: 'విద్యార్థులు, తల్లిదండ్రులు, పెద్దలు, ఉద్యోగులు — ప్రతి ఒక్కరికీ సులభమైన రోజువారీ జాబితా. ఎవరి లాగిన్‌కు వాళ్ళ సపరేట్ డేటా & రాత్రి 9 గంటల రిమైండర్.',
    hi: 'छात्रों, माता-पिता, बुजुर्गों और पेशेवरों — सभी के लिए आसान दैनिक सूची। हर लॉगिन का अपना निजी डेटा, स्ट्रीक और रात 9 बजे का रिमाइंडर।',
  },

  // Hero Features
  featPrivate: { en: 'Private per User', te: 'ఎవరి డేటా వాళ్ళదే', hi: 'हर यूज़र का निजी डेटा' },
  featPrivateDesc: { en: 'Only you see your tasks & notes.', te: 'మీ టాస్క్‌లు మీకే కనిపిస్తాయి.', hi: 'आपके कार्य केवल आपको दिखेंगे।' },
  featBedtime: { en: '9 PM Check-in', te: 'రాత్రి 9 గంటల అలర్ట్', hi: 'रात 9 बजे चेक-इन' },
  featBedtimeDesc: { en: 'Gentle nightly reminder.', te: 'రోజు ముగిసేలోపు ప్రేమగా గుర్తు చేస్తుంది.', hi: 'सोने से पहले प्यार भरा रिमाइंडर।' },
  featGrowth: { en: 'Growth Heatmap', te: 'పురోగతి మ్యాప్', hi: 'प्रगति हीटमैप' },
  featGrowthDesc: { en: 'Track your daily progress.', te: 'మీ రోజువారీ పెరుగుదల చూడండి.', hi: 'अपनी रोज़ाना प्रगति देखें।' },
  featApp: { en: 'Browser + App/APK', te: 'బ్రౌజర్ + యాప్/APK', hi: 'ब्राउज़र + ऐप/APK' },
  featAppDesc: { en: 'Works on phone, tablet & PC.', te: 'ఫోన్, ట్యాబ్, కంప్యూటర్‌లో సులభంగా.', hi: 'फ़ोन, टैबलेट और पीसी पर।' },

  // Auth
  login: { en: 'Log In', te: 'లాగిన్', hi: 'लॉग इन' },
  signup: { en: 'Create Account', te: 'ఖాతా తెరవండి', hi: 'खाता बनाएं' },
  displayName: { en: 'Display Name', te: 'మీ పేరు', hi: 'आपका नाम' },
  username: { en: 'Username', te: 'యూజర్ నేమ్', hi: 'यूज़रनेम' },
  emailOpt: { en: 'Gmail / Email (optional)', te: 'జీమెయిల్ / ఈమెయిల్ (ఐచ్ఛికం)', hi: 'जीमेल / ईमेल (वैकल्पिक)' },
  userOrEmail: { en: 'Username or Email', te: 'యూజర్ నేమ్ లేదా ఈమెయిల్', hi: 'यूज़रनेम या ईमेल' },
  password: { en: 'Password', te: 'పాస్‌వర్డ్', hi: 'पासवर्ड' },
  starterToggle: {
    en: 'Add 4 easy starter daily habits',
    te: 'ప్రారంభించడానికి 4 సులభమైన అలవాట్లు యాడ్ చేయండి',
    hi: 'शुरू करने के लिए 4 आसान दैनिक आदतें जोड़ें',
  },
  loginBtn: { en: 'Log In to My List', te: 'నా లిస్ట్‌లోకి వెళ్ళండి', hi: 'मेरी सूची खोलें' },
  signupBtn: { en: 'Create My Account', te: 'నా ఖాతా ప్రారంభించండి', hi: 'मेरा खाता बनाएं' },
  or: { en: 'or', te: 'లేదా', hi: 'या' },
  continueGoogle: { en: 'Continue with Google', te: 'గూగుల్‌తో కొనసాగండి', hi: 'गूगल से जारी रखें' },
  pleaseWait: { en: 'Please wait...', te: 'దయచేసి ఆగండి...', hi: 'कृपया प्रतीक्षा करें...' },

  // Language Bar
  langLabel: { en: 'Display Language', te: 'భాష ఎంపిక', hi: 'भाषा चुनें' },
  langHintSingle: { en: 'Single', te: 'ఒక్కటి', hi: 'एक भाषा' },
  langHintDual: { en: 'Dual', te: 'రెండు', hi: 'दो भाषाएं' },
  langHintTriple: { en: 'All 3', te: 'మూడు', hi: 'तीनों भाषाएं' },
  langTip: {
    en: 'Tap 1, 2, or all 3 languages to read together!',
    te: '1, 2, లేదా 3 భాషలు ఎంచుకొని కలిపి చూడవచ్చు!',
    hi: '1, 2, या तीनों भाषाएं एक साथ देखने के लिए चुनें!',
  },

  // Navigation
  navToday: { en: 'Today', te: 'ఈరోజు', hi: 'आज' },
  navGrowth: { en: 'Growth', te: 'పురోగతి', hi: 'प्रगति' },
  navFriends: { en: 'Friends', te: 'స్నేహితులు', hi: 'दोस्त' },
  navSettings: { en: 'Settings', te: 'సెట్టింగ్స్', hi: 'सेटिंग्स' },
  navOut: { en: 'Out', te: 'బయటకు', hi: 'लॉग आउट' },

  // Greetings
  greetMorning: { en: 'Good morning', te: 'శుభోదయం', hi: 'सुप्रभात' },
  greetAfternoon: { en: 'Good afternoon', te: 'శుభ మధ్యాహ్నం', hi: 'शुभ दोपहर' },
  greetEvening: { en: 'Good evening', te: 'శుభ సాయంత్రం', hi: 'शुभ संध्या' },
  greetNight: { en: 'Bedtime check-in', te: 'రాత్రి సమీక్ష', hi: 'शुभ रात्रि समीक्षा' },

  // Buttons & Actions
  addTask: { en: 'Add Task', te: 'టాస్క్ జోడించు', hi: 'कार्य जोड़ें' },
  installApp: { en: 'Get App / APK', te: 'యాప్ / APK', hi: 'ऐप / APK' },
  installNow: { en: 'Install App Now', te: 'యాప్ ఇన్‌స్టాల్ చేయండి', hi: 'ऐप इंस्टॉल करें' },
  downloadApk: { en: 'Download APK', te: 'APK డౌన్‌లోడ్', hi: 'APK डाउनलोड' },
  appInstalled: { en: 'App Installed', te: 'యాప్ ఇన్‌స్టాల్ అయ్యింది', hi: 'ऐप इंस्टॉल हो गया' },
  todayBtn: { en: 'Today', te: 'ఈరోజు', hi: 'आज' },
  yesterday: { en: 'Yesterday', te: 'నిన్న', hi: 'कल' },
  tomorrow: { en: 'Tomorrow', te: 'రేపు', hi: 'आने वाला कल' },
  save: { en: 'Save', te: 'సేవ్ చేయి', hi: 'सेव करें' },
  saveNote: { en: 'Save Note', te: 'నోట్ సేవ్ చేయి', hi: 'नोट सेव करें' },
  cancel: { en: 'Cancel', te: 'రద్దు', hi: 'रद्द करें' },
  close: { en: 'Close', te: 'మూసివేయి', hi: 'बंद करें' },
  delete: { en: 'Delete', te: 'తొలగించు', hi: 'हटाएं' },
  edit: { en: 'Edit', te: 'మార్చు', hi: 'बदलें' },
  clearFilters: { en: 'Clear Filters', te: 'ఫిల్టర్లు క్లియర్', hi: 'फ़िल्टर हटाएं' },
  expand: { en: 'Expand', te: 'పూర్తిగా చూడు', hi: 'पूरा देखें' },
  copyInvite: { en: 'Copy Invite Link', te: 'ఇన్వైట్ లింక్ కాపీ', hi: 'आमंत्रण लिंक कॉपी' },

  // KPI & Dashboard
  currentStreak: { en: 'Current Streak', te: 'ప్రస్తుత స్ట్రీక్', hi: 'वर्तमान स्ट्रीक' },
  todayScore: { en: "Today's Score", te: 'నేటి స్కోర్', hi: 'आज का स्कोर' },
  thisWeek: { en: 'This Week', te: 'ఈ వారం', hi: 'इस सप्ताह' },
  freezeTokens: { en: 'Freeze Tokens', te: 'ఫ్రీజ్ టోకెన్లు', hi: 'फ़्रीज़ टोकन' },
  bestLabel: { en: 'Best', te: 'అత్యుత్తమం', hi: 'सर्वश्रेष्ठ' },
  daysShort: { en: 'days', te: 'రోజులు', hi: 'दिन' },
  dayStreak: { en: 'day streak', te: 'రోజుల స్ట్రీక్', hi: 'दिन की स्ट्रीक' },
  doneLabel: { en: 'done', te: 'పూర్తి', hi: 'पूर्ण' },
  allLabel: { en: 'All', te: 'అన్నీ', hi: 'सभी' },
  leftLabel: { en: 'Left', te: 'మిగిలినవి', hi: 'बाक़ी' },
  dailyMomentum: { en: 'Daily Momentum', te: 'రోజువారీ వేగం', hi: 'दैनिक गति' },
  chain12Week: { en: '12-Week Chain', te: '12 వారాల చైన్', hi: '12 सप्ताह की चेन' },
  dailyReflection: { en: 'Daily Reflection', te: 'రోజువారీ ఆలోచన', hi: 'दैनिक विचार' },
  reflectionPlaceholder: {
    en: 'One win today & one thing to improve tomorrow...',
    te: 'ఈరోజు సాధించిన విషయం & రేపటి కోసం ఒక చిన్న ఆలోచన...',
    hi: 'आज की एक जीत और कल के लिए एक छोटा लक्ष्य...',
  },
  goalHit: { en: 'Goal Hit!', te: 'లక్ష్యం పూర్తి!', hi: 'लक्ष्य पूरा!' },
  viewAnalytics: { en: 'View Full Analytics', te: 'పూర్తి విశ్లేషణ చూడండి', hi: 'पूरी रिपोर्ट देखें' },
  searchPlaceholder: { en: 'Search tasks...', te: 'టాస్క్ వెతకండి...', hi: 'कार्य खोजें...' },
  allCategories: { en: 'All Categories', te: 'అన్ని విభాగాలు', hi: 'सभी श्रेणियाँ' },
  habitTag: { en: 'Habit', te: 'అలవాటు', hi: 'आदत' },
  todoTag: { en: 'One-time', te: 'ఒకసారి', hi: 'एक बार' },
  priorityHigh: { en: 'High', te: 'ముఖ్యం', hi: 'ज़रूरी' },
  prio_high: { en: 'High', te: 'ముఖ్యం', hi: 'ज़रूरी' },
  prio_medium: { en: 'Medium', te: 'సాధారణం', hi: 'मध्यम' },
  prio_low: { en: 'Low', te: 'తక్కువ', hi: 'कम' },
  remainingBannerSub: { en: 'tasks left to keep your streak alive.', te: 'టాస్క్(లు) మిగిలాయి — పూర్తి చేసి స్ట్రీక్ కాపాడండి.', hi: 'कार्य बाक़ी — अपनी स्ट्रीक सुरक्षित रखें।' },
  allDoneBannerSub: { en: 'All tasks done today! Amazing consistency!', te: 'ఈరోజు అన్ని పనులు పూర్తయ్యాయి! అద్భుతమైన కన్సిస్టెన్సీ!', hi: 'आज के सभी कार्य पूरे! शानदार निरंतरता!' },
  noTasksTitle: { en: 'No tasks for this day yet', te: 'ఈ రోజుకు ఇంకా టాస్క్‌లు లేవు', hi: 'इस दिन के लिए अभी कोई कार्य नहीं' },
  noTasksSub: {
    en: 'Tap "Add Task" or pick a quick habit to start your streak!',
    te: '"టాస్క్ జోడించు" నొక్కి మీ మొదటి అలవాటును ప్రారంభించండి!',
    hi: '"कार्य जोड़ें" दबाएं और अपनी पहली आदत शुरू करें!',
  },
  noMatchTitle: { en: 'No matching tasks', te: 'సరిపోలే టాస్క్‌లు లేవు', hi: 'कोई मेल खाने वाला कार्य नहीं' },

  // Bedtime & Freeze Banners
  dayWonTitle: { en: 'Day Won! Streak Protected', te: 'ఈరోజు గెలిచారు! స్ట్రీక్ సేఫ్', hi: 'आज की जीत! स्ट्रीक सुरक्षित' },
  checkinTitlePrefix: { en: 'Daily Check-in at', te: 'రోజువారీ చెక్-ఇన్ సమయం', hi: 'दैनिक चेक-इन समय' },
  pastCheckinAlert: { en: 'Night check-in active — finish remaining tasks!', te: 'రాత్రి చెక్-ఇన్ మొదలైంది — మిగిలినవి పూర్తి చేయండి!', hi: 'रात का चेक-इन शुरू — बाक़ी कार्य पूरे करें!' },
  pastCheckinSub: {
    en: 'Complete before midnight to keep your Never Break streak alive.',
    te: 'అర్ధరాత్రి లోపు పూర్తి చేస్తే మీ స్ట్రీక్ బ్రేక్ అవ్వదు.',
    hi: 'मध्यरात्रि से पहले पूरा करें ताकि आपकी स्ट्रीक बनी रहे।',
  },
  freezeBannerTitle: { en: "Protect yesterday's streak!", te: 'నిన్నటి స్ట్రీక్‌ను కాపాడుకోండి!', hi: 'कल की स्ट्रीक सुरक्षित करें!' },
  freezeBtn: { en: 'Freeze Yesterday', te: 'నిన్న ఫ్రీజ్ చేయి', hi: 'कल को फ़्रीज़ करें' },

  // Categories
  cat_health: { en: 'Health', te: 'ఆరోగ్యం', hi: 'स्वास्थ्य' },
  cat_work: { en: 'Work', te: 'పని', hi: 'काम' },
  cat_learning: { en: 'Learning', te: 'చదువు', hi: 'सीखना' },
  cat_mind: { en: 'Mind', te: 'మనస్సు', hi: 'मन और शांति' },
  cat_finance: { en: 'Finance', te: 'డబ్బు', hi: 'धन बचत' },
  cat_personal: { en: 'Personal', te: 'వ్యక్తిగతం', hi: 'व्यक्तिगत' },

  // Moods
  mood_great: { en: 'Great', te: 'అద్భుతం', hi: 'शानदार' },
  mood_good: { en: 'Good', te: 'బాగుంది', hi: 'अच्छा' },
  mood_okay: { en: 'Okay', te: 'సాధారణం', hi: 'ठीक' },
  mood_tough: { en: 'Tough', te: 'కష్టం', hi: 'कठिन' },

  // Growth view
  growthTitle: { en: 'Growth & Analytics', te: 'పురోగతి & విశ్లేషణ', hi: 'प्रगति और विश्लेषण' },
  growthSub: {
    en: 'Tap any square to view that day. Every small step counts!',
    te: 'ఏ రోజు గడి నొక్కినా ఆ రోజు వివరాలు కనిపిస్తాయి. ప్రతి చిన్న అడుగు ముఖ్యం!',
    hi: 'किसी भी दिन का ब्योरा देखने के लिए उस खाने पर टैप करें। हर छोटा कदम मायने रखता है!',
  },
  longestStreak: { en: 'Longest Streak', te: 'అత్యధిక స్ట్రీక్', hi: 'सबसे लंबी स्ट्रीक' },
  totalWonDays: { en: 'Total Won Days', te: 'గెలిచిన రోజులు', hi: 'कुल जीते दिन' },
  avg30: { en: '30-Day Average', te: '30 రోజుల సగటు', hi: '30 दिन का औसत' },
  heatmap26: { en: '26-Week Contribution Heatmap', te: '26 వారాల పురోగతి మ్యాప్', hi: '26 सप्ताह का हीटमैप' },
  last7Title: { en: 'Last 7 Days', te: 'గత 7 రోజులు', hi: 'पिछले 7 दिन' },
  trend30Title: { en: '30-Day Trend', te: '30 రోజుల గ్రాఫ్', hi: '30 दिन का ग्राफ़' },
  catBreakdown: { en: 'Category Breakdown (30d)', te: 'విభాగాల వారీగా (30 రోజులు)', hi: 'श्रेणी के अनुसार (30 दिन)' },
  badgesTitle: { en: 'Milestone Badges', te: 'విజయ బ్యాడ్జీలు', hi: 'उपलब्धि बैज' },

  // Friends view
  friendsTitle: { en: 'Friends Inspiration Wall', te: 'స్నేహితుల ప్రేరణ గోడ', hi: 'दोस्तों की प्रेरणा दीवार' },
  friendsSub: {
    en: 'Only streak counts & % are shared — private tasks stay private forever.',
    te: 'కేవలం స్ట్రీక్ & % మాత్రమే కనిపిస్తాయి — ప్రైవేట్ టాస్క్‌లు ఎవరికీ కనిపించవు.',
    hi: 'केवल स्ट्रीक और % दिखते हैं — आपके निजी कार्य हमेशा सुरक्षित रहते हैं।',
  },
  leaderboardTitle: { en: 'Active Streak Leaderboard', te: 'స్ట్రీక్ లీడర్‌బోర్డ్', hi: 'स्ट्रीक लीडरबोर्ड' },

  // Settings view
  settingsTitle: { en: 'Settings & Comfort', te: 'సెట్టింగ్స్ & సౌకర్యం', hi: 'सेटिंग्स और सुविधा' },
  settingsSub: {
    en: 'Choose languages, themes, text size, bedtime check-in & privacy.',
    te: 'భాషలు, థీమ్స్, అక్షరాల పరిమాణం, 9 PM టైమ్ & ప్రైవసీ మార్చుకోండి.',
    hi: 'भाषाएं, थीम, अक्षर आकार, रात 9 बजे का समय और गोपनीयता चुनें।',
  },
  themeTitle: { en: 'Appearance & Reading Comfort', te: 'లుక్ & చదివే సౌకర్యం', hi: 'थीम और पढ़ने की सुविधा' },
  themeDark: { en: 'Midnight Aurora', te: 'మిడ్‌నైట్', hi: 'मिडनाइट' },
  themeLight: { en: 'Sunrise Warm', te: 'సన్‌రైజ్ (వెలుగు)', hi: 'सनराइज़ (उजला)' },
  themeOcean: { en: 'Ocean Breeze', te: 'ఓషన్', hi: 'ओशन' },
  textSizeLabel: { en: 'Text Size', te: 'అక్షరాల పరిమాణం', hi: 'अक्षर का आकार' },
  textNormal: { en: 'Standard', te: 'సాధారణం', hi: 'सामान्य' },
  textLarge: { en: 'Large (Easy Read)', te: 'పెద్దవి (సులభం)', hi: 'बड़ा (आसान पढ़ें)' },
  profileTitle: { en: 'Profile & Avatar', te: 'ప్రొఫైల్ & అవతార్', hi: 'प्रोफ़ाइल और अवतार' },
  checkinRulesTitle: { en: 'Daily Check-in & Streak Rules', te: 'రోజువారీ చెక్-ఇన్ & నియమాలు', hi: 'दैनिक चेक-इन और नियम' },
  securityTitle: { en: 'Security & Backup', te: 'భద్రత & బ్యాకప్', hi: 'सुरक्षा और बैकअप' },
  saveProfile: { en: 'Save Profile', te: 'ప్రొఫైల్ సేవ్ చేయి', hi: 'प्रोफ़ाइल सेव करें' },
  saveRules: { en: 'Save Check-in Rules', te: 'నియమాలు సేవ్ చేయి', hi: 'नियम सेव करें' },
  exportBackup: { en: 'Export Backup (JSON)', te: 'బ్యాకప్ డౌన్‌లోడ్ (JSON)', hi: 'बैकअप डाउनलोड (JSON)' },
  logoutBtn: { en: 'Log Out', te: 'లాగ్ అవుట్', hi: 'लॉग आउट' },
  deleteAccountBtn: { en: 'Delete Account', te: 'ఖాతా తొలగించు', hi: 'खाता हटाएं' },

  // Footer
  promoTitle: { en: 'Take Never Break everywhere', te: 'ఎక్కడి నుండైనా వాడుకోండి', hi: 'कहीं भी उपयोग करें' },
  promoSub: {
    en: 'Use in browser or install on Android, iPhone, Tablet & Desktop.',
    te: 'బ్రౌజర్‌లో లేదా మొబైల్/ట్యాబ్/కంప్యూటర్‌లో యాప్ లాగా ఇన్‌స్టాల్ చేసుకోండి.',
    hi: 'ब्राउज़र में या मोबाइल/टैबलेट/कंप्यूटर में ऐप की तरह इंस्टॉल करें।',
  },

  // Modal Add/Edit Task
  newTaskTitle: { en: 'Add Daily Task or Habit', te: 'కొత్త టాస్క్ లేదా అలవాటు', hi: 'नया कार्य या आदत जोड़ें' },
  editTaskTitle: { en: 'Edit Task', te: 'టాస్క్ మార్చండి', hi: 'कार्य बदलें' },
  quickPickLabel: { en: 'Quick-Pick Ideas (All Ages)', te: 'సులభమైన అలవాట్ల ఐడియాలు', hi: 'आसान आदतों के आइडिया' },
  fieldTitle: { en: 'Title', te: 'పేరు', hi: 'शीर्षक' },
  fieldNotes: { en: 'Notes (optional)', te: 'వివరాలు (ఐచ్ఛికం)', hi: 'विवरण (वैकल्पिक)' },
  fieldType: { en: 'Type', te: 'రకం', hi: 'प्रकार' },
  fieldCategory: { en: 'Category', te: 'విభాగం', hi: 'श्रेणी' },
  fieldPriority: { en: 'Priority', te: 'ప్రాధాన్యత', hi: 'प्राथमिकता' },
  fieldReminder: { en: 'Reminder Time', te: 'సమయం', hi: 'समय' },
  fieldRepeat: { en: 'Repeat Days', te: 'ఏ రోజులు?', hi: 'किन दिनों में?' },
  fieldDueDate: { en: 'Due Date', te: 'తేదీ', hi: 'तारीख' },
  addToChain: { en: 'Add to My Chain', te: 'నా జాబితాలో చేర్చు', hi: 'मेरी सूची में जोड़ें' },
  saveChanges: { en: 'Save Changes', te: 'మార్పులు సేవ్ చేయి', hi: 'बदलाव सेव करें' },

  // Badges
  badge_first_win: { en: 'First Step', te: 'మొదటి అడుగు', hi: 'पहला कदम' },
  badge_spark_3: { en: '3-Day Spark', te: '3 రోజుల వెలుగు', hi: '3 दिन की चिंगारी' },
  badge_week_7: { en: 'Week Warrior', te: 'వారపు విజేత', hi: 'सप्ताह विजेता' },
  badge_fortnight_14: { en: 'Momentum', te: 'అద్భుత వేగం', hi: 'तेज़ गति' },
  badge_month_30: { en: 'Unbreakable', te: 'తిరుగులేని పట్టుదల', hi: 'अटूट संकल्प' },
  badge_century_100: { en: 'Century Legend', te: 'శతక లెజెండ్', hi: 'शतक विजेता' },
  badge_perfect_week: { en: 'Perfect Week', te: 'పరిపూర్ణ వారం', hi: 'उत्कृष्ट सप्ताह' },
  badge_consistent_25: { en: 'Habit Builder', te: 'అలవాట్ల నిర్మాత', hi: 'आदत निर्माता' },
};

// Built-in starter task titles (auto-translated when user switches languages!)
export const STARTER_TRANSLATIONS = {
  'Drink 500ml water & 10m stretch': {
    en: 'Drink 500ml water & 10m stretch',
    te: '500ml నీరు తాగండి & 10 నిమిషాల స్ట్రెచింగ్',
    hi: '500ml पानी पिएं और 10 मिनट स्ट्रेचिंग करें',
  },
  'Deep focus session (45 mins)': {
    en: 'Deep focus session (45 mins)',
    te: 'పూర్తి ఏకాగ్రతతో పని / చదువు (45 నిమి.)',
    hi: 'पूर्ण एकाग्रता सत्र (45 मिनट)',
  },
  'Learn something new (20 mins)': {
    en: 'Learn something new (20 mins)',
    te: 'కొత్త విషయం నేర్చుకోండి (20 నిమి.)',
    hi: 'कुछ नया सीखें (20 मिनट)',
  },
  'Night check-in & plan tomorrow': {
    en: 'Night check-in & plan tomorrow',
    te: 'రాత్రి సమీక్ష & రేపటి ప్రణాళిక',
    hi: 'रात की समीक्षा और कल की योजना',
  },
};

// Age-friendly Quick-Add Habit Templates
export const HABIT_TEMPLATES = [
  {
    emoji: '🚶',
    category: 'health',
    priority: 'high',
    reminderTime: '06:30',
    title: { en: 'Morning walk (20 mins)', te: 'ఉదయం నడక (20 నిమి.)', hi: 'सुबह की सैर (20 मिनट)' },
  },
  {
    emoji: '💧',
    category: 'health',
    priority: 'medium',
    reminderTime: '08:00',
    title: { en: 'Drink 8 glasses of water', te: '8 గ్లాసుల నీరు తాగండి', hi: '8 गिलास पानी पिएं' },
  },
  {
    emoji: '📖',
    category: 'learning',
    priority: 'medium',
    reminderTime: '19:00',
    title: { en: 'Read / Study 30 mins', te: '30 నిమి. పుస్తకం / చదువు', hi: '30 मिनट पढ़ाई करें' },
  },
  {
    emoji: '🧘',
    category: 'mind',
    priority: 'medium',
    reminderTime: '07:00',
    title: { en: 'Prayer / Meditation (10m)', te: 'ప్రార్థన / ధ్యానం (10 నిమి.)', hi: 'प्रार्थना / ध्यान (10 मि.)' },
  },
  {
    emoji: '💊',
    category: 'health',
    priority: 'high',
    reminderTime: '09:00',
    title: { en: 'Take daily vitamins / medicine', te: 'విటమిన్లు / మందులు వేసుకోండి', hi: 'विटामिन / दवाई लें' },
  },
  {
    emoji: '📞',
    category: 'personal',
    priority: 'medium',
    reminderTime: '18:30',
    title: { en: 'Call family or a loved one', te: 'కుటుంబ సభ్యులతో మాట్లాడండి', hi: 'परिवार से बात करें' },
  },
  {
    emoji: '💰',
    category: 'finance',
    priority: 'low',
    reminderTime: '20:00',
    title: { en: 'Track today expenses', te: 'నేటి ఖర్చులు రాసుకోండి', hi: 'आज का खर्च लिखें' },
  },
  {
    emoji: '😴',
    category: 'mind',
    priority: 'high',
    reminderTime: '21:30',
    title: { en: 'Screen-free & sleep on time', te: 'ఫోన్ పక్కన పెట్టి సమయానికి నిద్ర', hi: 'फ़ोन रखकर समय पर सोएं' },
  },
];

// Inspiring daily quotes in all 3 languages (all ages!)
export const DAILY_QUOTES = [
  {
    en: 'Small steps every day build extraordinary results.',
    te: 'ప్రతిరోజూ వేసే చిన్న అడుగులే గొప్ప విజయాలను నిర్మిస్తాయి.',
    hi: 'रोज़ाना के छोटे कदम ही अद्भुत सफलता बनाते हैं।',
  },
  {
    en: 'Progress, not perfection. Just keep the chain alive!',
    te: 'పరిపూర్ణత కంటే పురోగతి ముఖ్యం. మీ చైన్‌ను ఆపకండి!',
    hi: 'पूर्णता नहीं, निरंतरता ज़रूरी है। बस क्रम न टूटने दें!',
  },
  {
    en: 'It is never too early or too late to start a good habit.',
    te: 'మంచి అలవాటు మొదలుపెట్టడానికి వయసు ఎప్పుడూ అడ్డం కాదు.',
    hi: 'अच्छी आदत शुरू करने के लिए कोई उम्र ज़्यादा या कम नहीं होती।',
  },
  {
    en: 'Discipline today brings peace of mind tomorrow.',
    te: 'ఈరోజు క్రమశిక్షణ, రేపటి మనశ్శాంతికి పునాది.',
    hi: 'आज का अनुशासन कल के मन की शांति लाता है।',
  },
  {
    en: 'Win the morning, review at 9 PM, sleep proud.',
    te: 'ఉదయాన్ని గెలవండి, రాత్రి 9 గంటలకు సమీక్షించండి, ఆనందంగా నిద్రపోండి.',
    hi: 'सुबह जीतें, रात 9 बजे समीक्षा करें, गर्व से सोएं।',
  },
];

export function getDailyQuote(dateStr = '') {
  const dayNum = dateStr
    ? dateStr.split('-').reduce((acc, n) => acc + Number(n), 0)
    : new Date().getDate();
  return DAILY_QUOTES[Math.abs(dayNum) % DAILY_QUOTES.length];
}

// Render translation entry in 1, 2, or 3 languages!
export function renderEntry(entry, langs, mode = 'inline') {
  if (!entry) return '';
  const active = normalizeLangs(langs);
  const values = active.map((l) => entry[l] || entry.en || '').filter(Boolean);
  const unique = [...new Set(values)];

  if (mode === 'plain') {
    return unique.join(' / ');
  }
  if (unique.length <= 1) {
    return escapeHtml(unique[0] || '');
  }
  if (mode === 'stack') {
    const [first, ...rest] = unique;
    return `<span class="ml-stack"><span class="ml-primary">${escapeHtml(first)}</span>${rest.map((r) => `<span class="ml-sub">${escapeHtml(r)}</span>`).join('')}</span>`;
  }
  if (mode === 'compact') {
    const [first, ...rest] = unique;
    return `<span class="ml-compact"><span class="ml-c-main">${escapeHtml(first)}</span><span class="ml-c-subs">${rest.map((r) => `<span class="ml-c-sub">${escapeHtml(r)}</span>`).join('')}</span></span>`;
  }
  // inline mode (clean dot separator)
  return `<span class="ml-inline">${unique.map((v, i) => `<span class="${i === 0 ? 'ml-i-main' : 'ml-i-sub'}">${escapeHtml(v)}</span>`).join('<span class="ml-dot" aria-hidden="true">·</span>')}</span>`;
}

export function t(key, langs, mode = 'inline') {
  const entry = DICT[key];
  if (!entry) return escapeHtml(key);
  return renderEntry(entry, langs, mode);
}

export function tPlain(key, langs) {
  return renderEntry(DICT[key], langs, 'plain');
}

export function getTaskTitleHtml(rawTitle, langs) {
  const tr = STARTER_TRANSLATIONS[rawTitle];
  if (tr) return renderEntry(tr, langs, 'stack');
  // Also match any template title stored in any single language
  for (const tpl of HABIT_TEMPLATES) {
    if (tpl.title.en === rawTitle || tpl.title.te === rawTitle || tpl.title.hi === rawTitle) {
      return renderEntry(tpl.title, langs, 'stack');
    }
  }
  return escapeHtml(rawTitle);
}

export function getLangModeBadge(langs) {
  const n = normalizeLangs(langs).length;
  if (n === 1) return tPlain('langHintSingle', langs);
  if (n === 2) return tPlain('langHintDual', langs);
  return tPlain('langHintTriple', langs);
}

export function getBadgeTitle(badgeId, fallback, langs) {
  const map = {
    'first-win': 'badge_first_win',
    'spark-3': 'badge_spark_3',
    'week-7': 'badge_week_7',
    'fortnight-14': 'badge_fortnight_14',
    'month-30': 'badge_month_30',
    'century-100': 'badge_century_100',
    'perfect-week': 'badge_perfect_week',
    'consistent-25': 'badge_consistent_25',
  };
  return map[badgeId] ? t(map[badgeId], langs, 'stack') : escapeHtml(fallback);
}
