// Science-backed Morning Mission & Night 9 PM Streak Shield Alerts
// Rotating messages in English (en), Telugu (te), and Hindi (hi) + Web Audio Chimes

export const MORNING_MESSAGES = [
  {
    title: {
      en: 'Good Morning! Your Must-Do Mission',
      te: 'శుభోదయం! ఈరోజు మీరు చేయాల్సిన లక్ష్యాలు',
      hi: 'सुप्रभात! आज का ज़रूरी मिशन',
    },
    body: {
      en: 'If you want true consistency, complete these habits today — one box at a time. Your 2027 & lifetime chain starts right now!',
      te: 'మీరు నిజమైన కన్సిస్టెన్సీ సాధించాలంటే, ఈరోజు ఈ పనులు చేసి తీరాల్సిందే! ఒక్కొక్క చెక్‌బాక్స్‌తో మీ జీవితకాల విజయాన్ని నిర్మించుకోండి.',
      hi: 'अगर आप सच्ची निरंतरता चाहते हैं, तो आज ये आदतें ज़रूर पूरी करें। एक-एक कदम से आपका 2027 और जीवनभर का क्रम मज़बूत होगा!',
    },
  },
  {
    title: {
      en: 'Rise & Protect Your Chain!',
      te: 'లేవండి! మీ అలవాట్ల చైన్‌ను గెలిపించండి',
      hi: 'उठिए और अपनी चेन मज़बूत करें!',
    },
    body: {
      en: 'Champions don’t wait for mood — they follow their daily list. Knock out your first task early and build unstoppable momentum!',
      te: 'మూడ్ కోసం ఎదురుచూడకండి — మీ రోజువారీ జాబితాను అనుసరించండి. మొదటి టాస్క్‌ను ఇప్పుడే పూర్తి చేసి అద్భుతమైన వేగాన్ని పొందండి!',
      hi: 'विजेता मूड का इंतज़ार नहीं करते — वे अपनी दैनिक सूची निभाते हैं। पहला कार्य अभी पूरा करें और गति बनाएं!',
    },
  },
  {
    title: {
      en: 'Today Counts Toward Your Lifetime!',
      te: 'ఈరోజు మీ భవిష్యత్తుకు పునాది!',
      hi: 'आज का दिन आपके जीवन की नींव है!',
    },
    body: {
      en: 'Small disciplined actions every single day create extraordinary results. Stay focused on today’s checklist!',
      te: 'ప్రతిరోజూ క్రమశిక్షణతో చేసే చిన్న పనులే పెద్ద విజయాలను తెస్తాయి. ఈరోజు మీ ఫోకస్‌ను వదలకుండా పూర్తి చేయండి!',
      hi: 'हर दिन के छोटे अनुशासित कदम ही बड़े परिणाम देते हैं। आज की सूची पर पूरा ध्यान दें!',
    },
  },
  {
    title: {
      en: 'One Small Win Starts Everything!',
      te: 'ఒక్క చిన్న విజయంతో రోజును మొదలుపెట్టండి!',
      hi: 'एक छोटी जीत से पूरा दिन बदलता है!',
    },
    body: {
      en: 'Consistency is built in the morning. Review your tasks below and commit to winning today before bedtime!',
      te: 'కన్సిస్టెన్సీ ఉదయం నుండే మొదలవుతుంది. ఈరోజు టాస్క్‌లను చూసి, రాత్రి పడుకునేలోపు పూర్తి చేస్తానని నిర్ణయించుకోండి!',
      hi: 'निरंतरता सुबह से शुरू होती है। नीचे अपने कार्य देखें और सोने से पहले आज का दिन जीतने का संकल्प लें!',
    },
  },
];

// Self-compassionate recovery message (Never Miss Twice rule!)
export const MORNING_RECOVERY_MESSAGE = {
  title: {
    en: 'Never Miss Twice — Fresh Start Today!',
    te: 'రెండు రోజులు వరుసగా మిస్ కావద్దు — నేడే కొత్త ఆరంభం!',
    hi: 'लगातार दो दिन न चूकें — आज नई शुरुआत!',
  },
  body: {
    en: 'Yesterday slipped by, and that’s okay. Don’t quit! Complete even 1–2 small tasks today to bring your consistency right back.',
    te: 'నిన్న మిస్ అయినా పర్వాలేదు — వదలకండి! ఈరోజు కనీసం 1 లేదా 2 చిన్న పనులు పూర్తి చేసి మీ కన్సిస్టెన్సీని మళ్ళీ మొదలుపెట్టండి.',
    hi: 'कल छूट गया, कोई बात नहीं — हार न मानें! आज कम से कम 1–2 छोटे कार्य पूरे करके फिर से लय में लौट आएं।',
  },
};

// Night 9:00 PM check-in warnings (Loss Aversion + Low-Friction Micro-Action!)
export const NIGHT_WARNING_MESSAGES = [
  {
    title: {
      en: '9 PM Check-in: Your Streak Needs You!',
      te: 'రాత్రి 9 గంటల అలర్ట్: మీ స్ట్రీక్ బ్రేక్ కాకుండా కాపాడుకోండి!',
      hi: 'रात 9 बजे का अलर्ट: आपकी स्ट्रीक को आपकी ज़रूरत है!',
    },
    body: {
      en: 'Please tick your completed checkboxes and update today’s progress! Finish the remaining {remaining} task(s) before midnight so your {streak}-day streak never breaks.',
      te: 'ఈరోజు మీరు పూర్తి చేసిన టాస్క్‌లకు టిక్ పెట్టండి! మీ {streak} రోజుల స్ట్రీక్ బ్రేక్ కాకుండా ఉండాలంటే మిగిలిన {remaining} పని/పనులను అర్ధరాత్రి లోపు అప్‌డేట్ చేయండి.',
      hi: 'आज पूरे किए गए कार्यों पर टिक लगाएं! अपनी {streak} दिन की स्ट्रीक बचाने के लिए बाक़ी {remaining} कार्य मध्यरात्रि से पहले पूरे करें।',
    },
  },
  {
    title: {
      en: 'Don’t Let Today’s Chain Break Tonight!',
      te: 'ఈరోజు చైన్‌ను బ్రేక్ కానివ్వకండి!',
      hi: 'आज अपनी आदत की चेन टूटने न दें!',
    },
    body: {
      en: 'You still have {remaining} unchecked item(s). Even a quick 5-minute step counts! Check off what you finished and sleep proud.',
      te: 'ఇంకా {remaining} టాస్క్(లు) టిక్ చేయలేదు. కనీసం 5 నిమిషాల చిన్న అడుగు వేసినా చాలు! పూర్తయినవి అప్‌డేట్ చేసి ప్రశాంతంగా నిద్రపోండి.',
      hi: 'अभी {remaining} कार्य बाक़ी हैं। सिर्फ़ 5 मिनट का छोटा कदम भी मायने रखता है! जो पूरा किया उसे अपडेट करें और गर्व से सोएं।',
    },
  },
  {
    title: {
      en: 'Bedtime Update Reminder!',
      te: 'పడుకునే ముందు అప్‌డేట్ రిమైండర్!',
      hi: 'सोने से पहले अपडेट रिमाइंडर!',
    },
    body: {
      en: 'Did you complete your daily goals? Please give your quick update by ticking the boxes below before the day closes!',
      te: 'ఈరోజు మీరు ఏమేమి పూర్తి చేశారో కింద ఉన్న చెక్‌బాక్స్‌లలో టిక్ చేసి అప్‌డేట్ చేయండి. మీ కన్సిస్టెన్సీనే మీ బలం!',
      hi: 'आज आपने क्या-क्या पूरा किया? दिन ख़त्म होने से पहले नीचे चेकबॉक्स में टिक करके अपना अपडेट ज़रूर दें!',
    },
  },
];

// Night 100% Complete Celebration
export const NIGHT_COMPLETE_MESSAGE = {
  title: {
    en: 'Sleep Proud — You Won Today! 🏆',
    te: 'అద్భుతం! ఈరోజు మీరు 100% గెలిచారు 🏆',
    hi: 'गर्व से सोएं — आज आप 100% जीते! 🏆',
  },
  body: {
    en: 'Every single task is checked off! Your {streak}-day streak is stronger than ever. Rest well and keep dominating 2027 & beyond!',
    te: 'ఈరోజు అన్ని పనులు పూర్తి చేశారు! మీ {streak} రోజుల స్ట్రీక్ మరింత బలపడింది. ప్రశాంతంగా నిద్రపోండి — రేపు మళ్ళీ గెలుద్దాం!',
    hi: 'आज के सभी कार्य पूरे हो गए! आपकी {streak} दिन की स्ट्रीक और मज़बूत हुई। अच्छे से सोएं और कल फिर जीतें!',
  },
};

function interpolate(str, vars = {}) {
  return String(str)
    .replace(/\{remaining\}/g, String(vars.remaining ?? 0))
    .replace(/\{streak\}/g, String(vars.streak ?? 0));
}

function localizeEntry(entry, vars = {}) {
  return {
    en: interpolate(entry.en, vars),
    te: interpolate(entry.te, vars),
    hi: interpolate(entry.hi, vars),
  };
}

export function getMorningAlertContent(dateStr, missedYesterday = false, vars = {}) {
  if (missedYesterday) {
    return {
      title: localizeEntry(MORNING_RECOVERY_MESSAGE.title, vars),
      body: localizeEntry(MORNING_RECOVERY_MESSAGE.body, vars),
      isRecovery: true,
    };
  }
  const seed = dateStr ? dateStr.split('-').reduce((a, n) => a + Number(n), 0) : new Date().getDate();
  const msg = MORNING_MESSAGES[Math.abs(seed) % MORNING_MESSAGES.length];
  return {
    title: localizeEntry(msg.title, vars),
    body: localizeEntry(msg.body, vars),
    isRecovery: false,
  };
}

export function getNightAlertContent(dateStr, remaining = 0, streak = 0) {
  const vars = { remaining, streak };
  if (remaining === 0) {
    return {
      title: localizeEntry(NIGHT_COMPLETE_MESSAGE.title, vars),
      body: localizeEntry(NIGHT_COMPLETE_MESSAGE.body, vars),
      allDone: true,
    };
  }
  const seed = dateStr ? dateStr.split('-').reduce((a, n) => a + Number(n), 0) : new Date().getDate();
  const msg = NIGHT_WARNING_MESSAGES[Math.abs(seed) % NIGHT_WARNING_MESSAGES.length];
  return {
    title: localizeEntry(msg.title, vars),
    body: localizeEntry(msg.body, vars),
    allDone: false,
  };
}

// 2027 & Lifetime Day Tracker
export function getLifetimeJourney(dateStr) {
  const dt = dateStr ? new Date(`${dateStr}T00:00:00Z`) : new Date();
  const year = dt.getUTCFullYear();
  const startOfYear = new Date(Date.UTC(year, 0, 1));
  const endOfYear = new Date(Date.UTC(year, 11, 31));
  const dayOfYear = Math.floor((dt - startOfYear) / 86400_000) + 1;
  const totalDays = Math.floor((endOfYear - startOfYear) / 86400_000) + 1;

  if (year < 2027) {
    const start2027 = new Date(Date.UTC(2027, 0, 1));
    const daysTo2027 = Math.max(0, Math.ceil((start2027 - dt) / 86400_000));
    return {
      badge: `2027 • T-${daysTo2027}d`,
      en: daysTo2027 === 1
        ? 'Tomorrow is Day 1 of 2027 — start your lifetime Never Break chain tonight!'
        : `${daysTo2027} day(s) until 2027 — build your lifetime consistency now!`,
      te: daysTo2027 === 1
        ? 'రేపే 2027 మొదటి రోజు — ఈరోజు నుండే మీ జీవితకాల అలవాట్ల ప్రయాణాన్ని మొదలుపెట్టండి!'
        : `2027 కి ఇంకా ${daysTo2027} రోజు(లు) — ఇప్పుడే మీ జీవితకాల కన్సిస్టెన్సీని నిర్మించండి!`,
      hi: daysTo2027 === 1
        ? 'कल 2027 का पहला दिन है — आज से ही अपना जीवनभर का क्रम शुरू करें!'
        : `2027 में ${daysTo2027} दिन बाक़ी — अभी से जीवनभर की निरंतरता बनाएं!`,
    };
  }
  const pctYear = Math.round((dayOfYear / totalDays) * 100);
  return {
    badge: `${year} • Day ${dayOfYear}/${totalDays}`,
    en: `${year} Lifetime Journey — Day ${dayOfYear} of ${totalDays} (${pctYear}% of the year). Make today count!`,
    te: `${year} జీవితకాల ప్రయాణం — ${totalDays} రోజులలో ${dayOfYear}వ రోజు (${pctYear}%). ఈరోజును గెలవండి!`,
    hi: `${year} जीवनयात्रा — ${totalDays} दिनों में दिन ${dayOfYear} (${pctYear}%)। आज का दिन खास बनाएं!`,
  };
}

// Gentle Web Audio chime (zero audio files needed!)
export function playAlertChime(type = 'morning') {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    // Morning = bright ascending major triad (C5-E5-G5); Night = warm attentive two-tone (A4-F4)
    const notes = type === 'morning'
      ? [
          { freq: 523.25, t: 0, dur: 0.22 },
          { freq: 659.25, t: 0.14, dur: 0.24 },
          { freq: 783.99, t: 0.28, dur: 0.42 },
        ]
      : type === 'celebrate'
      ? [
          { freq: 523.25, t: 0, dur: 0.16 },
          { freq: 659.25, t: 0.12, dur: 0.16 },
          { freq: 783.99, t: 0.24, dur: 0.18 },
          { freq: 1046.5, t: 0.36, dur: 0.5 },
        ]
      : [
          { freq: 587.33, t: 0, dur: 0.26 },
          { freq: 440.0, t: 0.22, dur: 0.38 },
        ];

    for (const n of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(n.freq, now + n.t);
      gain.gain.setValueAtTime(0.001, now + n.t);
      gain.gain.exponentialRampToValueAtTime(0.14, now + n.t + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + n.t + n.dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + n.t);
      osc.stop(now + n.t + n.dur + 0.05);
    }
    setTimeout(() => { try { ctx.close(); } catch { /* ignore */ } }, 1400);
  } catch { /* ignore browser autoplay blocks */ }
}

// Send native Browser / Service Worker notification when permitted
export async function sendBrowserNotification(title, body, tag = 'never-break-alert') {
  if (!('Notification' in window) || Notification.permission !== 'granted') return false;
  try {
    const reg = await navigator.serviceWorker?.getRegistration?.();
    if (reg && reg.showNotification) {
      await reg.showNotification(title, {
        body,
        icon: '/icons/icon-192.png',
        badge: '/icons/icon-192.png',
        tag,
        renotify: true,
        vibrate: [180, 90, 180],
      });
      return true;
    }
  } catch { /* fallback below */ }
  try {
    new Notification(title, { body, icon: '/icons/icon-192.png', tag });
    return true;
  } catch {
    return false;
  }
}
