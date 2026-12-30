/**
 * Greeting engine.
 *
 * Every message is a short, respectful note in four small paragraphs:
 *
 *   1. a warm greeting, in bold, with no "sir" or "ma" so it suits anyone
 *   2. the day and the time of day, with thanks to God
 *   3. a short prayer, in italics, that suits Christians and Muslims alike
 *   4. a reminder of God's love, hope that all will be well, and a goodbye
 *
 * The owner's name (SIGNATURE) is signed in bold underneath.
 *
 * Formatting follows WhatsApp: *bold*, _italic_. Never put a space just inside
 * the marks, and never use these characters inside your own wording.
 *
 * Each paragraph is chosen from its own list, so the number of possible
 * messages for one day and time runs into the billions. Two contacts getting
 * the same message is therefore extremely unlikely.
 *
 * Picks are deterministic per contact, date and time of day, so reloading the
 * page shows the same message, while different people, days and times vary.
 *
 * Special days and seasons (elections, Ramadan and Eid, Easter, exam season,
 * Christmas and more) change the wording on the right dates. Islamic dates
 * depend on the moon being sighted, so they are approximate: check the
 * ISLAMIC_2027 list below and adjust a date if needed.
 *
 * To add your own wording, copy any line inside a list, change the words
 * between the quote marks and keep the comma at the end. Special words:
 *   {Gm}   Good morning / Good afternoon / Good evening
 *   {gm}   the same in lower case
 *   {tod}  morning, afternoon or evening
 *   {day}  the weekday, such as Monday
 *   {month} the month name
 */

const SIGNATURE = 'Babatunde AWOYEMI';

// ---------------------------------------------------- 1. Greeting
const OPENERS = [
  '{Gm}, and warm greetings to you.',
  '{Gm}. Compliments of the day to you.',
  'Warm greetings to you this {tod}.',
  '{Gm}, and a very warm greeting to you.',
  'Respectful greetings, and {gm} to you.',
  '{Gm}. I greet you warmly this {day}.',
  'Greetings, and {gm} to you and your household.',
  '{Gm}. It is a joy to greet you today.',
  '{Gm}, and warm regards to you and yours.',
  'A warm {gm} to you.',
  '{Gm}. I greet you with joy and respect.',
  'Warm greetings, and {gm} to you.',
  '{Gm}. Greetings to you and all who are dear to you.',
  'Compliments of the day. {Gm} to you.',
  '{Gm}, and warm greetings this {day}.',
  'Respectfully greeting you this {tod}.',
  '{Gm}. Sending you my warm and respectful greetings.',
  '{Gm} to you, and warm greetings from me.',
  '{Gm}. I trust you and your household are doing well.',
  'A very good {tod} to you. Warm greetings.',
  '{Gm}, and respectful greetings to you.',
];

const OPENER_ICONS = {
  morning: ['🌅', '☀️', '🌤️', '🌄'],
  afternoon: ['☀️', '🌞', '🌤️'],
  evening: ['🌇', '🌙', '🌆'],
};

// What the day is called in a short wish, used on some ordinary days.
const DAY_WISHES = {
  0: ['Happy Sunday', 'Happy new week'],
  1: ['Happy new week', 'Happy Monday'],
  2: ['Happy Tuesday'],
  3: ['Happy Wednesday', 'Happy midweek'],
  4: ['Happy Thursday'],
  5: ['Happy Friday', 'Happy Friday to you'],
  6: ['Happy Saturday', 'Happy weekend'],
};

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

// ---------------------------------------------------- 2. The day
const DAY_LEADS = {
  0: [
    'A new week begins today, and we step into it with hope.',
    'Sunday has come again, a day set apart for rest and worship.',
    'It is a restful Sunday, and a fresh week is on its way.',
    'On this Sunday we pause, give thanks and prepare our hearts for the week ahead.',
    'Another Sunday is here, calm and full of promise.',
    'The week closes gently today, and a new one is about to open.',
    'May this Sunday bring rest to the body and peace to the mind.',
  ],
  1: [
    'A new week has opened before us, with fresh opportunities.',
    'Monday is here, and we begin the week with grateful hearts.',
    'We start the week today, and every beginning is a gift.',
    'The week is young, and so are the possibilities it carries.',
    'It is Monday again, a good day to begin well.',
    'A fresh week, a clean page, and strength for the work ahead.',
    'We step into this new week with courage and faith.',
  ],
  2: [
    'Tuesday has arrived, and the week is now steadily in motion.',
    'We are into the second day of the week, and the good work continues.',
    'It is Tuesday, a day for steady effort and a calm spirit.',
    'The week is finding its pace, and so are we.',
    'Another Tuesday, and another chance to do our duties well.',
    'Tuesday finds us moving forward, one faithful step at a time.',
    'Diligence today will make the rest of the week lighter.',
  ],
  3: [
    'We have reached the middle of the week, and we have not travelled alone.',
    'It is Wednesday, and half of the week is already behind us.',
    'Midweek is here, a good time to pause and take a breath.',
    'Wednesday has come, with a chance to gather fresh strength.',
    'We are halfway through the week, and still standing by grace.',
    'It is Wednesday, and there is much to be thankful for already.',
    'Midweek reminds us how far we have come.',
  ],
  4: [
    'Thursday has come, and the end of the week is within sight.',
    'It is Thursday, and we have much to be grateful for this week.',
    'The week is nearly done, and God has been faithful through it.',
    'Thursday is here, a good day to count our blessings.',
    'We are close to the weekend, and thankful for each day so far.',
    'Another Thursday, and another reason to say thank you.',
    'The week has been kind in many ways, and today we give thanks.',
  ],
  5: [
    'It is Friday, and the week is drawing to a close.',
    'Friday has come, a blessed day for gratitude and rest.',
    'We have made it to Friday, and for that we are thankful.',
    'Another week is closing, and we look back with thanks.',
    'Friday is here, and the weekend is almost with us.',
    'It is a blessed Friday, a day of prayer and thanksgiving for many.',
    'As the week winds down, we pause to give thanks.',
  ],
  6: [
    'It is Saturday, a good day to rest and spend time with loved ones.',
    'Saturday has come, and with it a little room to breathe.',
    'The weekend is here, and we receive it with gratitude.',
    'A gentle Saturday, with time for family, friends and rest.',
    'Saturday has arrived, and the work of the week can pause.',
    'We are into the weekend, and thankful for the rest it brings.',
    'Another Saturday, calm and full of small mercies.',
  ],
};

const THANKS = {
  morning: [
    'We thank God for the gift of this morning.',
    'We are grateful to God for a new morning and a fresh start.',
    'We give thanks to God that we have seen this new morning.',
    'We thank the Almighty for the breath of a new day.',
    'We are thankful to God for the gift of life this morning.',
    'God has granted us another morning, and we are grateful.',
    'We thank God for waking us up in peace.',
    'Thanks be to God for the gift of this new morning.',
  ],
  afternoon: [
    'We thank God for carrying us through the first half of the day.',
    'We are grateful to God for His mercy so far today.',
    'Thanks be to God for sustaining us this afternoon.',
    'We thank the Almighty for the strength to be here this afternoon.',
    'We are thankful to God for the gift of this afternoon.',
    'God has been good to us today, and we are grateful.',
    'We give thanks to God for His kindness through the day so far.',
    'We thank God for every little mercy that has met us today.',
  ],
  evening: [
    'We thank God for bringing us safely to this evening.',
    'We are grateful to God for His care through the whole day.',
    'Thanks be to God for the day that is closing and the rest ahead.',
    'We thank the Almighty for His mercy from morning till now.',
    'We are thankful to God for protecting us all through the day.',
    'God has kept us through the day, and we are grateful.',
    'We give thanks to God for another day safely completed.',
    'We thank God for the gift of this evening.',
  ],
};

// Beginning of a month, used on the 1st.
const NEW_MONTH = {
  name: 'New month',
  wish: 'Happy new month',
  leads: [
    'A new month begins today, and every fresh start is a gift.',
    'We welcome {month} with thankful hearts.',
    '{month} is here, and we are grateful to see it.',
    'It is the first day of {month}, a good day to begin again.',
    'We step into {month} with hope and thanksgiving.',
  ],
  prayers: [
    'Let this month open doors of peace, progress and joy for us.',
    'Let {month} be gentle with us and kind to those we love.',
    'Make this month a season of good news and answered prayers.',
  ],
};

// ---------------------------------------------------- 3. The prayer
const PRAYER_OPENINGS = [
  'Let us pray.',
  'A short prayer for you:',
  'Please permit me to say a short prayer for you.',
  'I pray for you today.',
  'Let us ask God for His blessing.',
  "Let us commit this day into God's hands.",
  'Let us pray together.',
  'A short prayer for us all:',
  'I lift you up in prayer today.',
];

const WEEKDAY_PRAYERS = {
  0: [
    'Almighty God, bless the week ahead and go before us in everything we do.',
    'Father, grant us rest today and strength for the days to come.',
    'Lord, let this week open doors of peace, progress and joy for us.',
    'God of mercy, let this new week be kinder to us than the last.',
    'Almighty God, order our steps this week and keep us from every harm.',
    'Father, set our hearts at peace today, and prepare us well for the week.',
  ],
  1: [
    'Almighty God, make this week a fruitful one for us.',
    'Father, let Your favour go before us as we begin the week.',
    'Lord, give us strength for the work of this week and joy in doing it.',
    'Gracious God, bless the beginning of this week and all that follows.',
    'Almighty God, cause every effort we make this week to bear good fruit.',
    'Merciful God, lead us into this week and keep us safe through it.',
  ],
  2: [
    'Almighty God, bless the work of our hands today.',
    'Father, give us patience for the day and wisdom for every task.',
    'Lord, let our diligence be rewarded and our labour never be in vain.',
    'Gracious God, keep us steady and bless every step we take today.',
    'Almighty God, grant us favour in all that we do this day.',
    'Merciful God, carry us through this day with ease and peace.',
  ],
  3: [
    'Almighty God, give us fresh strength for the rest of the week.',
    'Father, renew our energy and lift whatever is heavy on our hearts.',
    'Lord, let the second half of this week bring us good news.',
    'Gracious God, keep us steady through the middle of the week.',
    'Almighty God, finish well the good work You have begun in us.',
    'Merciful God, let Your mercy meet us at every turn today.',
  ],
  4: [
    'Almighty God, thank You for the week so far, and complete it in peace.',
    'Father, let the rest of this week end in good news and calm.',
    'Lord, bless us as we finish the week and keep us from harm.',
    'Gracious God, let our gratitude rise higher than our worries today.',
    'Almighty God, crown the end of this week with Your mercy.',
    'Merciful God, answer the prayers we have carried through this week.',
  ],
  5: [
    'Almighty God, thank You for carrying us through this week.',
    'Father, accept our thanks, and forgive us where we have fallen short.',
    'Lord, let this blessed day bring us peace and answered prayers.',
    'Gracious God, bless our homes and our gatherings this day.',
    'Almighty God, let Your mercy rest upon us as the week closes.',
    'Merciful God, receive our prayers today and grant what is good for us.',
  ],
  6: [
    'Almighty God, grant us rest of body and calm of mind this weekend.',
    'Father, bless our families and every moment we share together.',
    'Lord, keep us safe wherever we travel or gather this weekend.',
    'Gracious God, let this weekend refresh us in every way.',
    'Almighty God, fill our homes with peace and laughter today.',
    'Merciful God, let our rest be sweet and our hearts at ease.',
  ],
};

const REQUESTS = [
  'Grant us good health and a peaceful mind.',
  'Guide us in every decision we make today.',
  'Keep our families safe and united.',
  'Bless the work of our hands and prosper our efforts.',
  'Give us wisdom, patience and understanding.',
  'Open the doors we need and close those that would harm us.',
  'Protect us on the road, at home and wherever we go.',
  'Heal those who are unwell and comfort those who mourn.',
  'Fill our homes with peace and our hearts with joy.',
  'Strengthen us where we are weak and lift us where we have fallen.',
  'Let Your mercy follow us all the days of our lives.',
  'Grant us favour with those we meet and joy in all we do.',
  'Remove every worry that weighs on our hearts.',
  'Make our paths straight and our burdens light.',
  'Give us rest where we are weary and hope where we are discouraged.',
  'Bless our loved ones, near and far.',
  'Supply every need we carry before You.',
  'Keep us from harm, and keep us in Your peace.',
  'Let goodness and mercy be our companions.',
  'Give us the grace to be kind and the courage to do right.',
  'Bring us good news that will gladden our hearts.',
  'Turn our worries into testimonies.',
  'Grant us fruitful days and restful nights.',
  'Lead us gently and keep us steady.',
];

const AMENS = [
  'Amen.',
  'We ask this in faith. Amen.',
  'This is our humble prayer. Amen.',
  'So be it. Amen.',
  'Amen, and Amen.',
  'Hear us, we pray. Amen.',
];

// ---------------------------------------------------- 4. Love, hope, goodbye
const LOVE_LINES = [
  'God loves you dearly, and He has not forgotten you.',
  'Remember that you are deeply loved by God.',
  'You are loved more than you know, and you are never alone.',
  "God's love for you is steady, even on difficult days.",
  "Whatever today brings, God's love will hold you.",
  "You are in God's care today and always.",
  "God's love surrounds you, and His mercy is new every morning.",
  'God sees you, knows you and loves you without condition.',
  'Take heart, for you are held by a love that does not fail.',
  "God's love is with you in every season.",
  'You are precious, and you are carried by grace.',
  'God holds you in the palm of His hand.',
  'Never doubt that you are cherished by the One who made you.',
  'His love for you remains, whatever the day may bring.',
];

const HOPE_LINES = [
  'Please be hopeful, for all will be well.',
  'Do not lose heart; everything will work out for good.',
  'Be of good cheer; brighter days are on the way.',
  'All will be well, and what we are waiting for will come in due time.',
  'Keep hope alive, for God is working things out.',
  'Hold on to hope, because all will be well in the end.',
  'Whatever you are facing, it will pass, and all will be well.',
  'Be encouraged, for good things are coming.',
  'Take courage; you will see the goodness of God in this season.',
  'Do not be afraid. Things will turn out well.',
  'Trust that what is hard today will be a testimony tomorrow.',
  'Stay hopeful, for the best is still ahead.',
  'Rest in the assurance that all is well and will be well.',
  'Be strong and hopeful, for God is not done yet.',
];

const CLOSERS = {
  morning: [
    'Have a blessed and fruitful {day}.',
    'Wishing you a bright and peaceful morning.',
    'Have a wonderful morning and a productive day.',
    'May your morning be gentle and your day be good.',
    'Enjoy a lovely morning, and stay blessed.',
    'Have a good day ahead, and stay safe.',
    'Wishing you a calm start and a joyful day.',
  ],
  afternoon: [
    'Have a pleasant afternoon, and stay blessed.',
    'Wishing you a restful afternoon and a peaceful rest of the day.',
    'May the rest of your day be smooth and joyful.',
    'Have a good afternoon, and stay safe.',
    'Wishing you an easy afternoon and a good {day}.',
    'Enjoy the rest of your day, and stay blessed.',
    'Have a lovely afternoon.',
  ],
  evening: [
    'Have a restful evening, and a peaceful night.',
    'Wishing you a calm evening with those you love.',
    'May your evening be gentle and your night be restful.',
    'Have a lovely evening, and stay blessed.',
    'Enjoy a quiet evening, and sleep well tonight.',
    'Wishing you a peaceful night ahead.',
    'Good night in advance, and stay safe.',
  ],
};

// ---------------------------------------------------- Special days
// Each has: name (shown in the app), wish (bold in the greeting), leads (they
// replace the weekday line) and prayers (added to the prayer choices).
const SPECIALS = {
  newYear: {
    name: 'New Year',
    wish: 'Happy New Year',
    leads: [
      'A new year begins today, and we are grateful to see it.',
      'We step into a brand new year with thankful hearts.',
      'The old year is behind us, and a fresh year lies ahead.',
      'It is the first day of the year, and every good thing is still possible.',
    ],
    prayers: [
      'Almighty God, let this year be a year of peace, progress and answered prayers.',
      'Father, go before us into this new year and keep us in all our ways.',
      'Gracious God, make this year kinder to us than all the years before it.',
    ],
  },
  newYearWeek: {
    name: 'First week of the year',
    leads: [
      'We are still in the first days of a new year, and full of hope.',
      'The year is young, and so are the blessings ahead.',
    ],
    prayers: [
      'Almighty God, order our steps through the whole of this year.',
      'Father, let every good plan we made this year come to pass.',
    ],
  },
  electionLead: {
    name: 'Elections',
    leads: [
      'Our nation is preparing for elections, and we pray for peace and calm.',
      'As the elections draw near, we ask God for peace across our land.',
      'The elections are close, and we are praying for a calm and orderly process.',
    ],
    prayers: [
      'Almighty God, keep Nigeria in peace and guide our leaders and voters in wisdom.',
      'Father, let the coming elections be peaceful, fair and safe for everyone.',
      'Gracious God, give our nation unity, patience and good sense in these days.',
    ],
  },
  electionDay: {
    name: 'Election day',
    leads: [
      'Many of our people go to the polls today, and we pray for peace and safety.',
      'Today is election day, and we ask God to keep every voter and official safe.',
      'As our nation votes today, we pray for calm, fairness and patience.',
    ],
    prayers: [
      'Almighty God, keep every voter safe and let this day pass in peace.',
      'Father, let wisdom guide the choices made today and let order prevail.',
      'Gracious God, protect our people, our roads and our polling places today.',
    ],
  },
  electionAfter: {
    name: 'After the elections',
    leads: [
      'The elections are behind us, and we pray for calm and understanding.',
      'We are in the days after the vote, and we ask God for peace and unity.',
      'As results are awaited, we pray for patience and peace across our land.',
    ],
    prayers: [
      'Almighty God, keep our nation peaceful and our people united.',
      'Father, let patience and goodwill rule our hearts in these days.',
      'Gracious God, heal every division and keep our streets safe.',
    ],
  },
  ramadan: {
    name: 'Ramadan',
    leads: [
      'As many of our friends observe Ramadan, we wish them peace and strength.',
      'We keep in prayer all who are fasting this Ramadan.',
      'It is the season of Ramadan, a time of patience, prayer and giving.',
    ],
    prayers: [
      'Almighty God, accept the fasting and prayers of all who seek You this season.',
      'Merciful God, grant strength to all who are fasting and reward their devotion.',
      'Father of mercy, let this season bring peace to every home.',
    ],
  },
  eidFitr: {
    name: 'Eid al-Fitr',
    wish: 'Eid Mubarak',
    leads: [
      'Eid has come, a day of joy after a month of fasting and prayer.',
      'We celebrate Eid with all who have kept the fast, and rejoice with them.',
      'It is Eid, a day for thanks, family and kindness.',
    ],
    prayers: [
      'Almighty God, accept the fasting and prayers of this season and grant us peace.',
      'Merciful God, let this Eid bring joy to every home and comfort to every heart.',
      'Gracious God, reward all who fasted and bless our families abundantly.',
    ],
  },
  eidKabir: {
    name: 'Eid-el-Kabir',
    wish: 'Eid Mubarak',
    leads: [
      'Eid-el-Kabir is here, a day of sacrifice, sharing and gratitude.',
      'We celebrate Eid-el-Kabir with all who observe it, and share in their joy.',
      'It is the day of Eid, a time for family, giving and thanks.',
    ],
    prayers: [
      'Almighty God, accept the sacrifices and prayers of this season.',
      'Merciful God, bless our homes and teach us to share with the needy.',
      'Gracious God, let this Eid bring peace, joy and kindness to every home.',
    ],
  },
  maulud: {
    name: 'Eid-el-Maulud',
    leads: [
      'Many of our friends mark Eid-el-Maulud today, and we send them our warm regards.',
      'It is a day of remembrance and peace for many, and we join them in gratitude.',
    ],
    prayers: [
      'Almighty God, let kindness, peace and good character fill our homes.',
      'Merciful God, teach us to love and respect one another.',
    ],
  },
  womensDay: {
    name: "Women's Day",
    wish: "Happy International Women's Day",
    leads: [
      'Today we honour the women who work, nurture and lead with such strength.',
      'We celebrate the women in our lives and thank God for them.',
    ],
    prayers: [
      'Almighty God, bless every woman with strength, joy and good health.',
      'Father, keep and prosper the women who hold our families and communities together.',
    ],
  },
  mothering: {
    name: 'Mothering Sunday',
    wish: "Happy Mother's Day",
    leads: [
      'Today we honour mothers and all who love us like one.',
      'It is Mothering Sunday, a day to thank those who raised and cared for us.',
    ],
    prayers: [
      'Almighty God, bless every mother and keep her in good health and peace.',
      'Father, repay every mother for her love and sacrifice, and comfort those who miss theirs.',
    ],
  },
  exam: {
    name: 'Exam season',
    leads: [
      'Many students are sitting examinations at this time, and we keep them in our prayers.',
      'It is exam season, and we wish all students calm minds and clear thinking.',
      'We remember every student and parent in this exam season.',
    ],
    prayers: [
      'Almighty God, grant every student a calm mind, a clear memory and good success.',
      'Father, bless our children as they write, and let their efforts be rewarded.',
      'Gracious God, give our students wisdom and give their parents peace.',
    ],
  },
  utme: {
    name: 'UTME season',
    leads: [
      'Many young people are writing their university entrance examination at this time, and we wish them well.',
      'We remember every candidate sitting the UTME, and their families.',
    ],
    prayers: [
      'Almighty God, grant every candidate calm nerves, a clear mind and good success.',
      'Father, open the doors of admission to every young person who has worked hard.',
    ],
  },
  palmSunday: {
    name: 'Palm Sunday',
    wish: 'Happy Palm Sunday',
    leads: [
      'It is Palm Sunday, the beginning of Holy Week, and a time to reflect with humble hearts.',
      'Holy Week begins today, a solemn season of reflection and gratitude.',
    ],
    prayers: [
      'Almighty God, prepare our hearts for the days ahead and draw us close to You.',
      'Father, bless this Holy Week and bring us to Easter in peace.',
    ],
  },
  goodFriday: {
    name: 'Good Friday',
    wish: 'Blessed Good Friday',
    leads: [
      'It is Good Friday, a day of quiet reflection on love and sacrifice.',
      "On this Good Friday we pause to remember the depth of God's love for us.",
    ],
    prayers: [
      'Almighty God, thank You for Your love and mercy that never fail.',
      'Father, give us humble hearts and grant peace to every home today.',
    ],
  },
  holySaturday: {
    name: 'Holy Saturday',
    leads: [
      'It is a quiet Saturday of waiting, and Easter is almost here.',
      'We wait in hope today, for Easter is at the door.',
    ],
    prayers: [
      'Almighty God, keep us in hope as we wait for Easter morning.',
      'Father, still our hearts today and fill us with expectation.',
    ],
  },
  easter: {
    name: 'Easter',
    wish: 'Happy Easter',
    leads: [
      'It is Easter morning, a day of joy and new life.',
      'We celebrate Easter today with grateful hearts and renewed hope.',
      'He is risen, and we rejoice. A joyful Easter to all who celebrate.',
    ],
    prayers: [
      'Almighty God, let the joy of Easter fill our homes and renew our hope.',
      'Father, let new life rise in every place that has felt tired or lost.',
      'Gracious God, let the hope of this day carry us through the year.',
    ],
  },
  easterMonday: {
    name: 'Easter Monday',
    wish: 'Happy Easter Monday',
    leads: [
      'The joy of Easter lingers, and we are glad for a day of rest.',
      'It is Easter Monday, a gentle day to rest and enjoy those we love.',
    ],
    prayers: [
      'Almighty God, keep the joy of Easter alive in our hearts.',
      'Father, bless our homes and travels this Easter holiday.',
    ],
  },
  workersDay: {
    name: "Workers' Day",
    wish: "Happy Workers' Day",
    leads: [
      'Today we honour everyone who works, and give thanks for the labour of our hands.',
      "It is Workers' Day, a day to appreciate honest work and rest well.",
    ],
    prayers: [
      'Almighty God, bless every worker and reward honest labour.',
      'Father, give every worker strength, fair reward and good rest.',
    ],
  },
  pentecost: {
    name: 'Pentecost',
    wish: 'Happy Pentecost Sunday',
    leads: [
      'It is Pentecost Sunday, a day many keep with joy and thanksgiving.',
      'On this Pentecost Sunday we ask for fresh strength and peace.',
    ],
    prayers: [
      'Almighty God, fill us with fresh strength, wisdom and peace.',
      'Father, renew our spirits and make us a blessing to others.',
    ],
  },
  childrensDay: {
    name: "Children's Day",
    wish: "Happy Children's Day",
    leads: [
      "It is Children's Day, and we thank God for the gift of every child.",
      'Today we celebrate the children in our lives and pray for their future.',
    ],
    prayers: [
      'Almighty God, keep our children safe, healthy and bright in all they do.',
      'Father, guide every child, and give parents wisdom and strength.',
    ],
  },
  democracy: {
    name: 'Democracy Day',
    wish: 'Happy Democracy Day',
    leads: [
      'It is Democracy Day, a day to reflect on our country and our hopes for it.',
      'On this Democracy Day we pray for the peace and progress of Nigeria.',
    ],
    prayers: [
      'Almighty God, bless Nigeria with peace, justice and good leaders.',
      'Father, heal our land and let unity and progress rise among us.',
    ],
  },
  fathersDay: {
    name: "Father's Day",
    wish: "Happy Father's Day",
    leads: [
      "It is Father's Day, and we honour fathers and all who guide us like one.",
      'Today we thank God for the fathers who work and care for us.',
    ],
    prayers: [
      'Almighty God, bless every father with strength, wisdom and joy.',
      'Father, reward every father for his labour of love and keep his family safe.',
    ],
  },
  halfYear: {
    name: 'Half year',
    leads: [
      'We have reached the half-way point of the year, and God has been faithful.',
      'The year is half gone, and we have much to be thankful for.',
    ],
    prayers: [
      'Almighty God, carry us through the second half of the year with grace.',
      'Father, let the rest of this year bring us the good things we are praying for.',
    ],
  },
  school: {
    name: 'New school term',
    leads: [
      'Many children are heading back to school at this time, and we wish them well.',
      'As schools resume, we pray for every pupil, teacher and parent.',
    ],
    prayers: [
      'Almighty God, bless our children as they return to school and keep them safe.',
      'Father, give our pupils eager minds, our teachers patience, and our parents peace.',
    ],
  },
  independence: {
    name: 'Independence Day',
    wish: 'Happy Independence Day',
    leads: [
      'It is Independence Day, and we thank God for our nation.',
      'Today we celebrate Nigeria and pray for her peace and progress.',
    ],
    prayers: [
      'Almighty God, bless Nigeria with peace, unity and prosperity.',
      'Father, keep our nation safe and make her a place where every home can thrive.',
    ],
  },
  teachers: {
    name: "Teachers' Day",
    wish: "Happy Teachers' Day",
    leads: [
      'Today we honour teachers, who give so much and ask for so little.',
      "It is Teachers' Day, and we thank God for everyone who taught us.",
    ],
    prayers: [
      'Almighty God, bless every teacher and reward their patient labour.',
      'Father, give our teachers strength and joy in their work.',
    ],
  },
  christmasSeason: {
    name: 'Christmas season',
    leads: [
      'Christmas is near, and the season of joy, giving and family is upon us.',
      'We are in the Christmas season, a time for kindness and thanks.',
    ],
    prayers: [
      'Almighty God, bring every traveller home safely this season.',
      'Father, let this season be full of joy, peace and generosity.',
    ],
  },
  christmasEve: {
    name: 'Christmas Eve',
    wish: 'Happy Christmas Eve',
    leads: [
      'It is Christmas Eve, and the joy of the season is all around us.',
      'Christmas is almost here, and we wait with grateful hearts.',
    ],
    prayers: [
      'Almighty God, bring every traveller safely home and fill our homes with peace.',
      'Father, bless our families as we prepare to celebrate.',
    ],
  },
  christmas: {
    name: 'Christmas',
    wish: 'Merry Christmas',
    leads: [
      'It is Christmas Day, a day of joy, love and thanksgiving.',
      'We celebrate Christmas today with grateful hearts and loved ones.',
      'Christmas has come, bringing joy, love and peace to many homes.',
    ],
    prayers: [
      'Almighty God, fill our homes with joy, peace and good company this Christmas.',
      'Father, let the love of this season stay with us all through the year.',
      'Gracious God, bless every family today and comfort those who are alone.',
    ],
  },
  boxingDay: {
    name: 'Boxing Day',
    wish: 'Happy Boxing Day',
    leads: [
      'It is Boxing Day, a gentle day to rest and share with those around us.',
      'The joy of Christmas continues, and we are grateful.',
    ],
    prayers: [
      'Almighty God, keep us safe as we travel and visit loved ones today.',
      'Father, let the kindness of this season reach everyone in need.',
    ],
  },
  yearEnd: {
    name: 'Year end',
    wish: 'Happy new year in advance',
    leads: [
      'We have come to the last day of the year, and God has been faithful all through it.',
      'This year is ending, and we are grateful for every mercy it carried.',
      'On this last day of the year, we look back with thanks and forward with hope.',
    ],
    prayers: [
      'Almighty God, thank You for this year, and take us safely into the next.',
      'Father, forgive what we got wrong, bless what we got right, and lead us into a new year.',
      'Gracious God, let the year to come be better than the one now closing.',
    ],
  },
  yearClosing: {
    name: 'End of year',
    leads: [
      'The year is closing, and we thank God for carrying us this far.',
      'We are in the last days of the year, and truly grateful.',
    ],
    prayers: [
      'Almighty God, finish this year well with us and carry us into the next.',
      'Father, let our hearts end the year in thanksgiving and peace.',
    ],
  },
};

// Days that fall on the same date every year: [month (1-12), day] → key
const FIXED_DAYS = {
  '1-1': 'newYear',
  '3-8': 'womensDay',
  '5-1': 'workersDay',
  '5-27': 'childrensDay',
  '6-12': 'democracy',
  '6-30': 'halfYear',
  '10-1': 'independence',
  '10-5': 'teachers',
  '12-24': 'christmasEve',
  '12-25': 'christmas',
  '12-26': 'boxingDay',
  '12-31': 'yearEnd',
};

// Seasons that come back each year: [from month, from day, to month, to day] → key
const FIXED_SEASONS = [
  [1, 2, 1, 7, 'newYearWeek'],
  [4, 1, 6, 18, 'exam'],
  [9, 6, 9, 25, 'school'],
  [12, 10, 12, 23, 'christmasSeason'],
  [12, 27, 12, 30, 'yearClosing'],
];

// Islamic dates for 2027 are approximate and follow the sighting of the moon.
// Edit these if Nigeria's announcement differs: [year, month (1-12), day] →
// key. Ranges are [from, to, key].
const ISLAMIC_2027 = {
  days: [
    [2027, 3, 10, 'eidFitr'],
    [2027, 3, 11, 'eidFitr'],
    [2027, 5, 17, 'eidKabir'],
    [2027, 5, 18, 'eidKabir'],
    [2027, 8, 15, 'maulud'],
  ],
  seasons: [[[2027, 2, 8], [2027, 3, 9], 'ramadan']],
};

// Nigeria's 2027 general elections, per INEC's revised timetable:
// presidential and National Assembly on 16 January, governorship and state
// assemblies on 6 February. Check INEC if the dates change.
const ELECTIONS_2027 = {
  days: [
    [2027, 1, 16, 'electionDay'],
    [2027, 2, 6, 'electionDay'],
  ],
  seasons: [
    [[2027, 1, 9], [2027, 1, 15], 'electionLead'],
    [[2027, 1, 30], [2027, 2, 5], 'electionLead'],
    [[2027, 1, 17], [2027, 1, 22], 'electionAfter'],
    [[2027, 2, 7], [2027, 2, 12], 'electionAfter'],
  ],
};

// The UTME in 2027 is proposed for 15 to 25 March.
const OTHER_2027 = {
  days: [],
  seasons: [[[2027, 3, 15], [2027, 3, 25], 'utme']],
};

/** Easter Sunday for a year (Anonymous Gregorian algorithm). */
export function easterSunday(year) {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(year, month - 1, day);
}

function dateOnly(d) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

function offset(date, days) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

function same(a, b) {
  return a.getTime() === b.getTime();
}

function ymd(d) {
  return [d[0], d[1] - 1, d[2]];
}

function atDate(d) {
  return new Date(...ymd(d));
}

/** Third Sunday of June. */
function fathersDay(year) {
  const first = new Date(year, 5, 1);
  return new Date(year, 5, 1 + ((7 - first.getDay()) % 7) + 14);
}

/** The special day that falls exactly on this date, or null. */
function dayKey(date) {
  const d = dateOnly(date);
  const fixed = FIXED_DAYS[`${d.getMonth() + 1}-${d.getDate()}`];
  if (fixed) return fixed;

  const easter = easterSunday(d.getFullYear());
  if (same(d, offset(easter, -21))) return 'mothering';
  if (same(d, offset(easter, -7))) return 'palmSunday';
  if (same(d, offset(easter, -2))) return 'goodFriday';
  if (same(d, offset(easter, -1))) return 'holySaturday';
  if (same(d, easter)) return 'easter';
  if (same(d, offset(easter, 1))) return 'easterMonday';
  if (same(d, offset(easter, 49))) return 'pentecost';
  if (same(d, fathersDay(d.getFullYear()))) return 'fathersDay';

  for (const group of [ISLAMIC_2027, ELECTIONS_2027, OTHER_2027]) {
    for (const entry of group.days) if (same(d, atDate(entry))) return entry[3];
  }
  return null;
}

/** The seasons that cover this date. */
function seasonKeys(date) {
  const d = dateOnly(date);
  const keys = [];
  const md = (d.getMonth() + 1) * 100 + d.getDate();
  for (const [fm, fd, tm, td, key] of FIXED_SEASONS) {
    if (md >= fm * 100 + fd && md <= tm * 100 + td) keys.push(key);
  }
  for (const group of [ISLAMIC_2027, ELECTIONS_2027, OTHER_2027]) {
    for (const [from, to, key] of group.seasons) {
      if (d >= atDate(from) && d <= atDate(to)) keys.push(key);
    }
  }
  return keys;
}

// ---------------------------------------------------------------- Helpers
// A small, dependency-free string hash (cyrb53) so each pick is
// deterministic per contact+day+slot (stable if you reload the page) but
// varies across contacts, across days and across the message slots.
function hashString(str) {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return 4294967296 * (2097151 & h2) + (h1 >>> 0);
}

function pick(list, seed) {
  return list[hashString(seed) % list.length];
}

/** True about `percent` times in 100, steadily for the same seed. */
function chance(percent, seed) {
  return hashString(seed) % 100 < percent;
}

export function timeOfDay(now = new Date()) {
  const h = now.getHours();
  if (h < 12) return 'morning';
  if (h < 17) return 'afternoon';
  return 'evening';
}

function fmtDateKey(d) {
  const dd = dateOnly(d);
  return `${dd.getFullYear()}-${String(dd.getMonth() + 1).padStart(2, '0')}-${String(dd.getDate()).padStart(2, '0')}`;
}

/** Short names for each weekday's theme, shown in the day banner. */
export const THEME_NAMES = {
  0: 'A new week',
  1: 'Strength',
  2: 'Diligence',
  3: 'Wisdom',
  4: 'Gratitude',
  5: 'Grace',
  6: 'Rest',
};

/** What applies on a date: an exact special day, or the 1st, or nothing. */
function exactTheme(date) {
  const key = dayKey(date);
  if (key) return { key, ...SPECIALS[key] };
  if (date.getDate() === 1) return { key: 'newMonth', ...NEW_MONTH };
  return null;
}

/** Name of the theme that applies on the given date. */
export function themeNameFor(date) {
  const exact = exactTheme(date);
  if (exact) return exact.name;
  const seasons = seasonKeys(date);
  if (seasons.length) return SPECIALS[seasons[0]].name;
  return THEME_NAMES[date.getDay()];
}

// ---------------------------------------------------------------- Builder
export function greetingFor(contact, viewDate, now = new Date()) {
  const tod = timeOfDay(now);
  const seed = `${contact.phone}|${fmtDateKey(viewDate)}|${tod}`;
  const from = (list, slot) => pick(list, `${seed}|${slot}`);
  const join = (parts) => parts.filter(Boolean).join(' ');
  const weekday = viewDate.getDay();

  const exact = exactTheme(viewDate);
  const seasons = seasonKeys(viewDate);
  // On a season day, about half of the messages mention the season.
  const seasonKey = !exact && seasons.length && chance(55, `${seed}|useseason`) ? from(seasons, 'season') : null;
  const season = seasonKey ? SPECIALS[seasonKey] : null;
  const theme = exact || season;

  // 1. Greeting, in bold
  let wish = '';
  if (exact && exact.wish) wish = exact.wish;
  else if (!theme && chance(40, `${seed}|usewish`)) wish = from(DAY_WISHES[weekday], 'wish');
  const greeting = join([from(OPENERS, 'opener'), wish ? `${wish}!` : '']);
  const icon = chance(70, `${seed}|useicon`) ? ` ${from(OPENER_ICONS[tod], 'icon')}` : '';
  const salutation = `*${greeting}*${icon}`;

  // 2. The day, and thanks to God for it
  const lead = from(theme ? theme.leads : DAY_LEADS[weekday], 'lead');
  const commentary = join([lead, from(THANKS[tod], 'thanks')]);

  // 3. A short prayer, in italics
  const prayerSet = exact ? exact.prayers : season ? season.prayers.concat(WEEKDAY_PRAYERS[weekday]) : WEEKDAY_PRAYERS[weekday];
  const prayerBody = join([
    from(PRAYER_OPENINGS, 'opening'),
    from(prayerSet, 'prayer'),
    from(REQUESTS, 'request'),
    from(AMENS, 'amen'),
  ]);
  const prayer = `_${prayerBody}_`;

  // 4. God's love, hope and goodbye
  const reminder = join([from(LOVE_LINES, 'love'), from(HOPE_LINES, 'hope'), from(CLOSERS[tod], 'closer')]);

  const month = MONTH_NAMES[viewDate.getMonth()];
  const dayName = WEEKDAYS[weekday];
  return [salutation, commentary, prayer, reminder, `*${SIGNATURE}*`]
    .join('\n\n')
    .replace(/{Gm}/g, `Good ${tod}`)
    .replace(/{gm}/g, `good ${tod}`)
    .replace(/{tod}/g, tod)
    .replace(/{day}/g, dayName)
    .replace(/{month}/g, month);
}
