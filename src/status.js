/**
 * Daily WhatsApp status writer.
 *
 * Three streams, each with a different status for every day:
 *   personal  posted from your own WhatsApp: faith, encouragement and special days
 *   techbase  posted from WhatsApp Business: Techbase (techbasengr.com.ng)
 *   kbi       posted from WhatsApp Business: KBI Schools (kbischools.com.ng)
 *
 * Every status is under STATUS_LIMIT characters (WhatsApp's text limit is 700).
 *
 * Picks are deterministic per day, so reloading shows the same status. Each list
 * is walked in a shuffled order and not repeated until every line has been used,
 * so the same wording does not come back day after day. "Another version" gives a
 * different shuffle for the same day.
 *
 * To add your own wording, copy a line inside any list, change the words between
 * the quote marks and keep the comma at the end. Keep lines short.
 */
import { dayTheme, easterSunday } from './messages.js';

export const STATUS_LIMIT = 700;
const REPEAT_WINDOW = 400;
export const PERSONAL_END = new Date(2027, 11, 31);

export const STREAMS = {
  personal: { label: 'Personal', app: 'regular', appName: 'WhatsApp' },
  techbase: { label: 'Techbase', app: 'business', appName: 'WhatsApp Business' },
  kbi: { label: 'KBI', app: 'business', appName: 'WhatsApp Business' },
};

const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

// ------------------------------------------------------------ Picking
function seedFrom(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

function rng(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffledOrder(n, key) {
  const next = rng(seedFrom(key));
  const order = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i -= 1) {
    const j = Math.floor(next() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}

/** Walks a list in shuffled order: nothing repeats until the whole list is used. */
function pick(list, step, key) {
  const n = list.length;
  return list[shuffledOrder(n, `${key}|${Math.floor(step / n)}`)[step % n]];
}

const chance = (percent, key) => seedFrom(key) % 100 < percent;

function dayNumber(date) {
  return Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000);
}

// ------------------------------------------------------- Special days
// Days the greetings do not cover. Each has a wish, short reflections and prayers.
const EXTRA_SPECIALS = {
  palm: {
    name: 'Palm Sunday', wish: 'Blessed Palm Sunday',
    reflections: [
      'Today we remember Jesus entering Jerusalem as King, humble and on a donkey, and welcomed with praise.',
      'Palm Sunday begins Holy Week. Let us walk it with thankful, reverent hearts.',
      'The crowd shouted Hosanna. May our hearts today be just as ready to praise.',
    ],
    prayers: [
      'Lord, as we enter Holy Week, draw us closer to You and teach us humility.',
      'King Jesus, be welcome in our hearts, our homes and our work this week.',
      'Father, let this Holy Week renew our faith and fill our homes with peace.',
    ],
  },
  mothering: {
    name: 'Mothering Sunday', wish: 'Happy Mothering Sunday',
    reflections: [
      'Behind every one of us is a mother or mother figure whose sacrifices we may never fully repay.',
      'Mothers pray, plan, carry and give without applause. Today we say thank you.',
      "Whether she is near or far, with us or in glory, a mother's love shapes us for life.",
    ],
    prayers: [
      'Lord, bless every mother and mother figure with good health, joy and honour.',
      'Father, reward every mother for the tears she hid and the prayers she prayed for us.',
      'May the mothers among us be loved, rested and celebrated today.',
    ],
  },
  fathers: {
    name: "Father's Day", wish: "Happy Father's Day",
    reflections: [
      'Fathers and father figures carry heavy loads, often silently. Today we say thank you.',
      'A good father leaves more than money. He leaves values, wisdom and a name to be proud of.',
      "Whether he is near or far, with us or at rest, a father's guidance stays with us.",
    ],
    prayers: [
      'Lord, bless every father and father figure with strength, wisdom and good health.',
      'Father, reward every dad for the sacrifices no one saw.',
      'May every father be honoured, rested and filled with joy today.',
    ],
  },
  children: {
    name: "Children's Day", wish: "Happy Children's Day",
    reflections: [
      'Children are a gift from God, and they learn from how we live.',
      'Every child is a future teacher, doctor, builder or leader. Let us nurture them well.',
      'Let us protect childhood: play, learning, safety and love.',
    ],
    prayers: [
      'Lord, keep every child safe, healthy and loved.',
      'Father, give our children wisdom, good character and bright futures.',
      'May every child find kind teachers, good friends and open doors.',
    ],
  },
  pentecost: {
    name: 'Pentecost', wish: 'Blessed Pentecost Sunday',
    reflections: [
      'Today we remember the Holy Spirit poured out on the early church, giving power, courage and unity.',
      'The same Spirit who came at Pentecost still empowers, guides and comforts us today.',
      'Pentecost reminds us that we are never alone: the Spirit of God is with us.',
    ],
    prayers: [
      'Holy Spirit, fill us afresh with power, peace and boldness.',
      'Lord, let Your Spirit guide our words, our work and our walk this week.',
      'Father, renew us by Your Spirit and make us a blessing to others.',
    ],
  },
};

function addDays(date, days) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

const sameDay = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

function extraSpecial(date) {
  const easter = easterSunday(date.getFullYear());
  if (sameDay(date, addDays(easter, -7))) return EXTRA_SPECIALS.palm;
  if (sameDay(date, addDays(easter, -21))) return EXTRA_SPECIALS.mothering;
  if (sameDay(date, addDays(easter, 49))) return EXTRA_SPECIALS.pentecost;
  if (date.getMonth() === 4 && date.getDate() === 27) return EXTRA_SPECIALS.children;
  if (date.getMonth() === 5 && date.getDay() === 0 && date.getDate() >= 15 && date.getDate() <= 21) return EXTRA_SPECIALS.fathers;
  return null;
}

/** The special day for a date (from the greetings or the extras above), or null. */
function specialFor(date) {
  const theme = dayTheme(date);
  if (!theme.general) return theme;
  return extraSpecial(date);
}

const SPECIAL_EMOJI = {
  'Good Friday': ['🕊️', '🙏'], Easter: ['🌅', '✨', '🕊️'], 'New Year': ['🎊', '✨', '🙏'],
  'Christmas Eve': ['🎄', '⭐', '🌙'], Christmas: ['🎄', '⭐', '🎁'], 'Boxing Day': ['🎁', '😊'],
  'Year end': ['🙏', '✨', '🕯️'], 'Independence Day': ['🇳🇬', '💚', '🤍'], "Workers' Day": ['🛠️', '💪', '🙌'],
  'Democracy Day': ['🇳🇬', '🗳️', '🤝'], 'New month': ['🎉', '🗓️', '✨'], 'Palm Sunday': ['🌴', '🙏', '🕊️'],
  'Mothering Sunday': ['💐', '❤️', '🌸'], "Father's Day": ['👔', '❤️', '🙌'], "Children's Day": ['🧒', '🎈', '🌈'],
  Pentecost: ['🕊️', '🔥', '🙏'],
};

// -------------------------------------------------------------- Personal
const WEEKDAY_EMOJI = [
  ['🙏', '🌅', '🕊️', '✨'], ['💪', '🚀', '🌞', '🔥'], ['🌱', '🎯', '💫', '⚡'], ['🌤️', '🧭', '🛠️', '⛰️'],
  ['🙌', '🌻', '💛', '📖'], ['🌟', '🎉', '🕊️', '🌇'], ['😊', '🌿', '🎶', '☕'],
];

const PERSONAL_HEADERS = [
  '{e} {wish}!',
  '{e} {wish}, everyone!',
  '{e} {wish}, and God bless you.',
  '{e} {wish} to you and yours!',
  "{e} {wish}! Let's make it count.",
  '{e} Wishing you a {wish}.',
  '{e} {wish}, friends and family!',
  '{e} {wish}! Grateful for today.',
  '{e} {wish} from me to you!',
  '{e} {wish}, dear ones.',
  '{e} {wish}! God is faithful.',
  '{e} Greetings, and {wish}!',
];

const SPECIAL_HEADERS = [
  '{e} {wish}!',
  '{e} {wish} to you and yours!',
  '{e} Wishing you a {wish}.',
  '{e} {wish}, everyone!',
  '{e} {wish}, and God bless you.',
  '{e} {wish}, dear ones.',
];

const PERSONAL_CLOSERS = [
  'Have a blessed day. 🙏', 'Stay blessed. 💛', 'God bless you and yours. 🙌', 'Have a lovely day ahead. 🌻',
  'Stay safe out there. 🕊️', 'Go well. ✨', 'Be blessed. 🌿', 'Enjoy your day. 😊', 'Walk in favour today. 🌟',
  'Stay encouraged. 🤝', 'Keep shining. ☀️', 'Sending love your way. ❤️', 'Have a great day. 🙂', 'All will be well. 🌈',
];

const SPECIAL_CLOSERS = [
  'God bless you and yours. 🙏', 'Stay blessed. 💛', 'Sending love your way. ❤️', 'Be blessed. 🌿', 'Enjoy the day. 😊',
];

const AMENS = ['Amen.', "In Jesus' name, amen.", "In Jesus' name. Amen.", 'Amen and amen.', "We receive it in Jesus' name. Amen."];

const FAITH = [
  // Sunday
  [
    'Thank You, Lord, for another Sunday and a fresh week ahead. Order our steps.',
    'Not everyone who started last week is here today. We are alive by grace, so let us give thanks.',
    'Sunday reminds us that our strength is not our own. May the Lord renew it for the week ahead.',
    'May this Sunday fill your heart with peace and send you into the week with joy.',
    "Whatever last week took from us, may the new week return in double honour.",
    'Today we rest, we worship and we say thank You. God has been faithful.',
    'May the Word we hear today take root and bear fruit all through the week.',
    "Put down last week's burdens at the feet of Jesus. A new week deserves a light heart.",
  ],
  // Monday
  [
    'Lord, as the week begins, go before us and make our crooked paths straight.',
    'May Your favour speak for us in every office, shop, school and market this week.',
    'Father, give us strength for the tasks, wisdom for the decisions and patience for the people.',
    'May every door we knock on this Monday open, and every effort be met with increase.',
    "Let this week be the beginning of testimonies. In Jesus' name.",
    'We step out today covered by grace. May no harm come near us on the roads.',
    'May the Lord who began a good work in us carry it on to completion this week.',
    'Thank You, Lord, for the strength to begin again. Be our guide all week.',
  ],
  // Tuesday
  [
    'Lord, bless the work of our hands today, and let nothing we do be wasted.',
    'May grace carry us through the middle of the grind, with joy and strength.',
    'Father, give us a steady heart and willing hands today.',
    'May the seeds we are sowing in quiet turn into harvests in due season.',
    'Let Your peace guard our minds, whatever today brings.',
    'Thank You, Lord, for being faithful even on the ordinary days.',
    'May helpers, ideas and open doors cross our path today.',
    'Lord, keep us patient and let our diligence be rewarded.',
  ],
  // Wednesday
  [
    'Halfway through the week, and still standing by grace. Thank You, Lord.',
    'Lord, grant us wisdom for every decision today, big or small.',
    'May the Spirit of God guide our words, choices and dealings.',
    'Father, renew our strength in the middle of this week.',
    'May confusion clear and peace settle on every anxious heart today.',
    'Show us the next step, Lord, and give us the courage to take it.',
    'May we not walk through any wrong door. Direct our paths.',
    'Let the second half of this week be even better than the first.',
  ],
  // Thursday
  [
    'Thank You, Lord, for life, health, family and mercies we cannot count.',
    'A grateful heart is a peaceful heart. We give thanks today.',
    'For every door You opened and every danger You turned away, we say thank You.',
    'May the joy of the Lord be our strength today.',
    'Thank You, God, for the people who love us and pray for us. Bless them.',
    'Let thanksgiving come before the breakthrough, for You are faithful.',
    'We have come this far by grace. Carry us to the end of the week.',
    'Lord, make us generous, as You have been generous to us.',
  ],
  // Friday
  [
    'We made it to Friday by grace. Thank You, Lord, for carrying us through the week.',
    'Lord, cover every shortfall of this week and complete every unfinished task.',
    'May all who travel this weekend reach their destinations safely.',
    'Father, give us rest that truly refreshes and joy that does not depend on circumstances.',
    'May the good things we prayed for this week be waiting for us when we open our eyes.',
    'Let peace rule in our homes this weekend.',
    "Lord, wrap up every loose end of this week with Your favour.",
    'Thank You for a week survived and a week won, by Your mercy.',
  ],
  // Saturday
  [
    'Lord, bless our homes today with peace, laughter and unity.',
    'May every celebration this Saturday be joyful and safe, and every traveller arrive well.',
    'Thank You, God, for rest, family and the simple joys of today.',
    'May the Lord comfort every family grieving this weekend and be near to the lonely.',
    'Father, restore our bodies, renew our minds and refill our hearts today.',
    'May we be kind and gracious to everyone we meet today.',
    'Lord, guard our homes tonight and let peace be in every room.',
    'Bless the children and young people in our lives, and keep them safe.',
  ],
];

const FAITH_ANY = [
  'God has not forgotten you. What He started in your life, He will finish.',
  'Whatever you are carrying today, cast it on Him. He cares for you.',
  'The Lord is our shepherd. We shall not want, and we shall not walk alone.',
  'May the peace of God, which passes understanding, keep your heart and mind today.',
  'Lord, thank You for mercies new every day.',
  'Even when we cannot see the way, God is already there.',
  'May every battle you face today end in victory.',
  'Father, let Your goodness and mercy follow us all the days of our lives.',
  'Grace found us yesterday. Grace will carry us today.',
  'Lord, make us a blessing to someone today.',
  'Be still, and know that He is God. Rest in that today.',
  'May the God of hope fill us with joy and peace as we trust in Him.',
];

const MOTIVATION = [
  // Sunday
  [
    'A new week is a blank page. Write it with purpose, kindness and courage.',
    'Rest well today, then step into the week ready to give your best.',
    'Plan lightly, pray deeply and begin the week with a clear mind.',
    'This week, do one thing every day that your future self will thank you for.',
    "You don't need a perfect plan to start a good week, just a willing heart.",
    "Let last week's lessons guide you, not weigh you down.",
    'Small, steady steps carry us further than occasional leaps. Start the week steadily.',
    'Choose one goal for this week and give it your full attention.',
  ],
  // Monday
  [
    'Monday is not a punishment. It is a fresh chance to move closer to what matters.',
    "Start before you feel ready. Momentum comes after the first step.",
    'Whatever you do this week, do it with excellence and honesty.',
    'The hustle is real, but so is your capacity. You can do more than you think.',
    'Win the morning, and the day will follow.',
    "Don't wait for motivation. Show up, and let discipline do the rest.",
    'One focused hour beats a distracted day. Pick your most important task first.',
    'Every great story you admire began with someone getting up on an ordinary Monday.',
  ],
  // Tuesday
  [
    'Consistency rarely gets applause, but it quietly builds the lives we are proud of.',
    'Ordinary days done well are the foundation of extraordinary years.',
    'Keep going. Progress that looks small today adds up faster than you think.',
    'Do the next right thing well. That is enough for today.',
    'Discipline is love for your future self. Show up for them today.',
    'Nobody notices the early work, but it is where success is made.',
    'Tired is not finished. Take a breath and keep moving.',
    'Finish what you started yesterday, then start something new.',
  ],
  // Wednesday
  [
    "Midweek check-in: are your efforts still pointing where you want to go? Adjust, don't quit.",
    'You are closer to the weekend than to Monday. Finish strong.',
    'Pause, breathe, then pick the one thing that moves your week forward.',
    'Rest is part of the work. Take a short break, then go again.',
    "Look back at what you've already achieved this week. Let it fuel the rest.",
    'Ask for advice, stay humble and keep learning. Wisdom grows in the pauses.',
    'The middle of the week is the best place to reset your focus.',
    "Don't let a slow day convince you that you aren't moving. You are.",
  ],
  // Thursday
  [
    'Count what you have, not only what you lack. Gratitude changes how a day feels.',
    'Thank someone today. A kind word can carry a person through a hard week.',
    'Small wins deserve celebration too. Name three of yours today.',
    'The week is nearly done. Finish the important things, not just the urgent ones.',
    'Be the reason someone smiles today.',
    'Enough is a powerful word. Be thankful, and keep growing.',
    "Look back at how far you've come this year. Be proud, and keep going.",
    'Gratitude turns what we have into enough.',
  ],
  // Friday
  [
    'Friday is permission to exhale. Review the week, celebrate the wins and let go of the rest.',
    'You worked, you waited, you pressed on. That deserves a smile.',
    'Finish today strong, then rest without guilt.',
    "Whatever didn't work this week was still a lesson. Carry the lesson, drop the weight.",
    'Spend time this weekend with the people who matter most.',
    'Tidy your plans for the coming week tonight and enjoy a lighter weekend.',
    "A good week isn't a perfect one. It is one where you kept going.",
    'Rest is not laziness. It is how we stay able to keep going.',
  ],
  // Saturday
  [
    'Rest is part of the work. Slow down today and enjoy the people you love.',
    "Call someone you haven't spoken with in a while. A simple greeting can lift a heavy heart.",
    'Do something you enjoy today, without apology.',
    'Use a little time today to learn or read something new.',
    'Visit someone who may be lonely. Your presence is a gift.',
    'A free Saturday is a treasure. Spend it well.',
    'Let the cares of the week fall away and enjoy the day.',
    "Rest, laugh, recharge. Monday will still be there, and you'll be ready.",
  ],
];

const MOTIVATION_ANY = [
  'Be kind to yourself. You are doing better than you think.',
  'Progress, not perfection, is the goal.',
  'Your pace is fine. Just keep moving.',
  'Hard seasons end. Keep your head up and your heart open.',
  'What you do today can change how you feel tomorrow.',
  'Courage is taking the next step while still afraid.',
  'Stay humble, stay hungry and keep learning.',
  'Good people, good habits and good faith build a good life.',
  'Do not compare your chapter one to anyone else’s chapter twenty.',
  'A small act of kindness can change someone’s whole day.',
  'Protect your peace, and choose your battles wisely.',
  'Dream big, start small and keep going.',
];

const PRAYER_START = /^(Lord|Father|May|Thank You|Let|Show|Holy|King|Bless)/;

function personal(date, v) {
  // `v` is the version label: a number, or number-salt when a repeat had to be avoided.
  const d = dayNumber(date);
  const weekday = date.getDay();
  const week = Math.floor(d / 7);
  const key = (slot) => `personal|${slot}|v${v}`;
  const special = specialFor(date);
  const month = MONTH_NAMES[date.getMonth()];

  if (special) {
    const emoji = pick(SPECIAL_EMOJI[special.name] || ['🎉', '✨'], d, key('emoji'));
    const header = pick(SPECIAL_HEADERS, d, key('header')).replace('{e}', emoji).replace('{wish}', special.wish);
    const body = `${pick(special.reflections, d, key(`reflect|${special.name}`))} ${pick(special.prayers, d, key(`pray|${special.name}`))}`;
    return `${header}\n\n${body}\n\n${pick(SPECIAL_CLOSERS, d, key('closer'))}`.replace(/{month}/g, month);
  }

  const wish = dayTheme(date).wish;
  const emoji = pick(WEEKDAY_EMOJI[weekday], d, key('emoji'));
  const faith = seedFrom(`tone|${d}|v${v}`) % 100 < 55;
  const pool = faith ? FAITH[weekday].concat(FAITH_ANY) : MOTIVATION[weekday].concat(MOTIVATION_ANY);
  let line = pick(pool, week, key(`line|${faith ? 'faith' : 'motivation'}|${weekday}`));
  if (faith && PRAYER_START.test(line) && !/Jesus|Amen/.test(line) && chance(60, `${key('amen')}|${d}`)) {
    line = `${line} ${pick(AMENS, d, key('amens'))}`;
  }
  const header = pick(PERSONAL_HEADERS, d, key('header')).replace('{e}', emoji).replace('{wish}', wish);
  return `${header}\n\n${line}\n\n${pick(PERSONAL_CLOSERS, d, key('closer'))}`;
}

// -------------------------------------------------------------- Business
const BUSINESS_HEADERS = [
  '{e} {wish} from {brand}!',
  '{e} {brand} | {wish}',
  '{e} {wish}, from all of us at {brand}.',
  '{e} {wish}! {brand} greets you.',
  '{e} {brand} wishes you a {wish}.',
  '{e} {wish}, from the {brand} family!',
];

// Messages for special days. Brand lines come first, shared lines are the fallback.
const SPECIAL_HOOKS = {
  'Good Friday': ['Today we remember the cross and the love that held Jesus there for our sake.', 'On this solemn day, we reflect with gratitude on the sacrifice of Christ.'],
  Easter: ['He is risen! Wishing you and your family joy, hope and new life this Easter.', 'May the joy of Easter fill your home today.'],
  'Christmas Eve': ['As we prepare to celebrate, we wish you and your family safe travels, joy and peace.', 'May your home be full of love tonight and tomorrow.'],
  Christmas: ['Wishing you and your family a joyful Christmas filled with love, peace and laughter.', 'May the joy of Christmas fill your home today and all through the new year.'],
  'Boxing Day': ['We hope your celebrations continue with rest, family and joy.', 'Enjoy a restful Boxing Day with the people you love.'],
  'Democracy Day': ['May our nation grow in peace, fairness and opportunity for all.', 'Wishing every Nigerian a peaceful and hopeful Democracy Day.'],
  'Palm Sunday': ['Wishing you a blessed Palm Sunday and a peaceful Holy Week ahead.', 'May this Holy Week bring you peace and renewed hope.'],
  Pentecost: ['Wishing you a blessed Pentecost Sunday.', 'May the day bring you peace, joy and fresh strength.'],
  'Mothering Sunday': ['To every mother and mother figure: thank you for all you give.', 'To every mother and mother figure, thank you for your love and sacrifice.'],
  "Father's Day": ['To every father and father figure: thank you for all you give.', 'To every father and father figure, thank you for your strength and guidance.'],
};

const BRANDS = {
  techbase: {
    name: 'Techbase',
    emoji: ['💻', '🚀', '🤖', '🧠', '⚙️', '🌟', '💡', '🎯'],
    specials: {
      'New Year': ['Wishing you a year of growth, new skills and great achievements.', 'A new year, a fresh page. Make this the year you learn to build something.'],
      'Year end': ['Thank you to every learner, school and partner who walked with us this year.', 'As the year closes, we are grateful for every learner, school and partner.'],
      'Independence Day': ['The future of Nigeria will be built by young minds who learn, create and solve problems.', 'Our country grows when its young people learn.'],
      "Workers' Day": ['To everyone building, teaching and creating: your work matters.', 'Thank you to every worker and builder. Your work shapes our future.'],
      "Children's Day": ['Every child is a future builder, creator and inventor.', 'Let us give every child the tools to dream and build.'],
      'New month': ['May this month bring you progress, good health and open doors. Make it the month you learn something new.', 'A new month is a new chance. Pick a skill and start.'],
    },
    hooks: [
      [
        'Tomorrow a new week begins. Make this the week your child starts coding.',
        'Rest today, then plan one new thing to learn this week. We have 472 free lessons waiting.',
        'A great week starts with a small plan. Pick one skill and begin tomorrow.',
        'Sunday is a good day to start a free lesson with your child before the school week begins.',
        'Prepare for the week ahead, and add a little tech learning to it.',
        'New week, new skill. Where will you begin?',
      ],
      [
        'Start the week by learning something new. Even 20 minutes of coding a day adds up.',
        'New week, new project. Build something with HTML, CSS or Scratch today.',
        'Every expert coder started with their first line of code.',
        'Begin the week with a small win. Finish one free lesson today.',
        'Your future in tech is built one Monday at a time.',
        'Set a learning goal for this week and invite a friend to join you.',
      ],
      [
        'Keep going. Consistent practice beats occasional bursts, in coding as in life.',
        'Tuesday task: finish a lesson, then build a tiny project with what you learned.',
        'Stuck on a bug? That is how every developer learns. Keep trying.',
        'A little practice every day turns beginners into builders.',
        'Make time today for one hands-on coding exercise.',
        'Learning to code is a marathon. Keep your pace steady.',
      ],
      [
        'Midweek check: have you written any code this week? There is still time.',
        'Halfway through the week. A perfect time to try a new project.',
        'Midweek challenge: build something small and show it to someone.',
        'Curious about AI? Start by learning how digital tools actually work.',
        'Pause, breathe and learn something new. Your future self will thank you.',
        'The best time to start learning tech was yesterday. The next best time is now.',
      ],
      [
        'Almost the weekend. Finish a lesson now and enjoy the weekend with a win.',
        'We are grateful for every learner who chose to grow this week. Keep it up.',
        "Parents and teachers: bring STEM into this week's lessons at home or in class.",
        'Thursday thought: curiosity is the best tool a young coder owns.',
        'Share a free lesson with someone who would love tech.',
        'Reflect on what you learned this week, then learn one more thing.',
      ],
      [
        'Friday project time. Build something fun before the weekend.',
        'End the week with a win: finish a lesson or a project.',
        'Weekend plan: let your child explore Scratch or micro:bit for an hour.',
        'Celebrate what you built this week, however small.',
        'Wrap up the week with a little robotics practice.',
        'Before the weekend, share a lesson with a friend.',
      ],
      [
        'Weekend learning: Scratch, Python or robotics, at your own pace.',
        'A Saturday well spent: one free lesson and one small project.',
        'Free time is the best time to explore a new skill.',
        'Make the weekend a coding adventure for the whole family.',
        'Weekend challenge: build a small webpage and share it.',
        'No school today, but curiosity never takes a day off.',
      ],
    ],
    spotlights: [
      'Techbase Academy offers 472 free lessons and projects across eight courses, self-paced for ages 8 to adult.',
      'Learn HTML free: 34 lessons to build your first webpage.',
      'Learn CSS free: 73 lessons to make websites look great.',
      'Learn JavaScript free: 46 lessons to make pages interactive.',
      'Learn Python free: 45 lessons to start your programming journey.',
      'Build Android apps with Kotlin and Jetpack Compose: 72 free lessons.',
      'Scratch: 35 fun projects to introduce kids to coding.',
      'micro:bit: 123 hands-on projects for young inventors.',
      'Practical Robotics: 44 projects to build and program real robots.',
      'STEM Coding & Robotics Training for ages 5 to adult, in schools or virtually.',
      'Web & App Development: we build websites and mobile apps, and train people to build their own.',
      'Curriculum & Teaching Aids: we help schools teach STEM with ready materials.',
      'AI & Tech Solutions: we help organisations adopt AI tools and improve digital workflows.',
      'Empowering youth for the digital future through STEM excellence.',
      "We don't just provide solutions. We build futures.",
      'Schools, organisations and individuals: talk to us about training and tech solutions.',
    ],
    ctas: [
      'Start free: techbasengr.com.ng',
      'Learn more: techbasengr.com.ng',
      'Visit techbasengr.com.ng to get started.',
      'See courses and services at techbasengr.com.ng',
      'Enquire today at techbasengr.com.ng',
      'Explore: techbasengr.com.ng',
    ],
  },
  kbi: {
    name: 'KBI Schools',
    emoji: ['🎓', '📚', '🌟', '🏫', '✏️', '🌈', '🧒', '💡'],
    specials: {
      'New Year': ['Wishing every KBI family a year of growth, good health and great achievements.', 'A new year, a fresh page. May it be bright for every learner.'],
      'Year end': ['Thank you to every parent, teacher and learner who made this year special.', 'As the year closes, we are grateful for every parent, teacher and learner.'],
      'Independence Day': ['Today we celebrate Nigeria, and the children who will build her tomorrow.', 'We are proud to help raise her future leaders.'],
      "Workers' Day": ['To our dedicated teachers and staff: thank you for shaping young lives.', 'To every teacher and worker, thank you for your service.'],
      "Children's Day": ['To every KBI learner: you are loved, valued and capable of great things.', 'Every child deserves to learn, play and be safe.'],
      'New month': ['May this month bring our learners growth and our families joy.', 'A new month is a fresh chance for every child to shine.'],
    },
    hooks: [
      [
        'Tomorrow a new school week begins. Prepare your child with a good rest and a prayer.',
        'Sunday evening is a good time to check bags, books and uniforms for the week ahead.',
        'Spend a little time today reading with your child. Learning begins at home.',
        'A new week, a fresh start for every learner. May it be a bright one.',
        'Wishing our KBI families a restful Sunday and a peaceful week ahead.',
        'Great students are built by great habits. Start the week with an early night.',
      ],
      [
        'Good morning, KBI family. A new week of learning begins.',
        'A good start to the week sets the tone for learning.',
        'Every child can shine. Let us help them start the week with confidence.',
        'New week, new goals. Encourage your child to aim high today.',
        'Punctuality, politeness and preparation: great habits to begin the week.',
        'We are glad to welcome our learners again. Let us make this week count.',
      ],
      [
        'Consistency builds achievers. Encourage your child to give their best again today.',
        'A little revision each day goes a long way.',
        'Character is formed in small, daily choices, such as honesty, respect and responsibility.',
        'Ask your child one good question about their school day today.',
        'Every learner grows at their own pace. Celebrate the effort, not only the result.',
        'Partnership between home and school helps every child do better.',
      ],
      [
        'Midweek check-in: is your child keeping up with homework and revision?',
        'Halfway through the week. Keep encouraging your child to finish strong.',
        'Curiosity is the beginning of learning. Let your child ask why.',
        'Great teachers and supportive parents make great learners.',
        "A kind word at midweek can lift a child's confidence.",
        "Learning happens everywhere. Turn today's errands into small lessons.",
      ],
      [
        'Almost the weekend. Encourage your child to complete the week\'s work.',
        'We are grateful for our parents, teachers and learners who make KBI what it is.',
        'Knowledge in Humility: success grows best with a humble heart.',
        'Praise your child for something they did well this week.',
        'Good manners are part of a good education.',
        'Let us finish the week with effort and with joy.',
      ],
      [
        'Well done to all our learners and teachers for another week of effort.',
        'Effort, honesty and kindness are the marks of a great student.',
        'As the school week ends, take time to talk with your child about what they learned.',
        "Celebrate your child's progress this week, however small.",
        'Wishing all KBI families a safe and happy weekend.',
        'Encourage a little reading over the weekend.',
      ],
      [
        'Weekend reading time: a short book together builds a lifelong habit.',
        'Rest, play and family time are part of healthy learning.',
        'Let your child explore, create and ask questions this weekend.',
        'Enjoy the weekend with your family. Learning can be fun too.',
        'A little coding, a little drawing, a little reading: a balanced weekend.',
        'Wishing our KBI family a safe and restful Saturday.',
      ],
    ],
    spotlights: [
      'KBI Schools offers premium education from Crèche to Senior Secondary, in Moniya, Ibadan.',
      'Knowledge in Humility. This is the motto that guides every learner at KBI.',
      'Crèche & Playgroup (6 months to 3 years): a safe, caring start to learning.',
      'Nursery 1 and 2 (ages 4 to 5): where curiosity grows into confidence.',
      'Primary 1 to 5 (ages 6 to 10): a strong foundation in learning and character.',
      'Junior Secondary (JSS 1 to 3, ages 11 to 13): preparing students for the BECE.',
      'KBI College, SSS 1 to 3 (ages 14 to 16): preparing students for WAEC, NECO and JAMB.',
      'At KBI we form character: honesty, respect and personal responsibility.',
      'STEM, coding and robotics are part of learning at KBI.',
      'A safe, supportive and stimulating environment for every child.',
      'Serving families in Moniya, Ibadan since 2012.',
      'Admission enquiries are welcome. Applicants go through an entrance assessment and placement.',
      'Apply online or collect a form at our Administrative Block.',
      'NAPPS-affiliated, and committed to quality education since 2012.',
    ],
    ctas: [
      'Learn more: kbischools.com.ng',
      'Apply or enquire: kbischools.com.ng',
      'Visit kbischools.com.ng',
      'Call +234 812 690 9498 or visit kbischools.com.ng',
      'Enquiries: +234 812 690 9498 | kbischools.com.ng',
      'Visit us: 15 Okikiolu Haven, Apapa Area, Moniya, Ibadan. kbischools.com.ng',
    ],
  },
};

function business(stream, date, v) {
  const brand = BRANDS[stream];
  const d = dayNumber(date);
  const week = Math.floor(d / 7);
  const key = (slot) => `${stream}|${slot}|v${v}`;
  const special = specialFor(date);
  const month = MONTH_NAMES[date.getMonth()];

  const wish = special ? special.wish : dayTheme(date).wish;
  const header = pick(BUSINESS_HEADERS, d, key('header'))
    .replace('{e}', pick(brand.emoji, d, key('emoji')))
    .replace('{brand}', brand.name)
    .replace('{wish}', wish);

  let hook;
  let quiet = false;
  if (special) {
    const lines = brand.specials[special.name] || SPECIAL_HOOKS[special.name] || SPECIAL_HOOKS.Easter;
    hook = pick(lines, d, key(`special|${special.name}`));
    quiet = special.name === 'Good Friday';
  } else {
    hook = pick(brand.hooks[date.getDay()], week, key(`hook|${date.getDay()}`));
  }

  const spotlight = quiet || (special && chance(40, `${key('spot')}|${d}`)) ? '' : pick(brand.spotlights, d, key('spotlight'));
  const cta = pick(brand.ctas, d, key('cta'));

  const build = (withSpotlight) => [header, hook, withSpotlight ? spotlight : '', cta]
    .filter(Boolean).join('\n\n').replace(/{month}/g, month);
  const full = build(true);
  return full.length <= STATUS_LIMIT ? full : build(false);
}

/**
 * The status text for one stream on one day.
 * `variant` 0 is the day's default; higher numbers give another version.
 */
export function statusFor(stream, date, variant = 0) {
  const make = (day, label) => {
    const text = stream === 'personal' ? personal(day, label) : business(stream, day, label);
    return text.length <= STATUS_LIMIT ? text : text.slice(0, STATUS_LIMIT - 1).trimEnd();
  };
  const bodyOf = (text) => text.split('\n\n')[1];

  // Earlier days that this day must not copy: the same status
  // within a year and a half, or the same main line within the last week.
  const earlier = [];
  for (let back = 1; back <= REPEAT_WINDOW; back += 1) {
    // Each earlier day may have been written one of two ways, so avoid both.
    for (const label of [`${variant}`, `${variant}-1`]) {
      const text = make(addDays(date, -back), label);
      earlier.push({ text, body: bodyOf(text), recent: back <= 7 });
    }
  }
  for (let salt = 0; salt < 20; salt += 1) {
    const text = make(date, salt === 0 ? `${variant}` : `${variant}-${salt}`);
    const clash = earlier.some((e) => e.text === text || (e.recent && e.body === bodyOf(text)));
    if (!clash) return text;
  }
  return make(date, `${variant}`);
}
