'use strict';

/* =====================================================================
   SPEAK EASY — Spoken English trainer
   ---------------------------------------------------------------------
   1. Progressive 5-step scaffolding  (Learn → Hints → Light → Heavy → Recall)
   2. Silent mode: keyboard typing + Duolingo-style word tiles
   3. Google Sheets vocabulary sync (Apps Script Web App)
   4. "Create questions" from saved vocabulary
   ===================================================================== */

/* ===== Helpers ===== */
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const L = localStorage;
const cfg = k => L.getItem(k) || '';
const day = d => new Date(d).toLocaleDateString('sv-SE');
const today = () => day(Date.now());
const yest = () => day(Date.now() - 864e5);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const shuf = a => a.map(x => [Math.random(), x]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
const norm = t => String(t || '').toLowerCase().replace(/[^a-z0-9' ]/g, ' ').split(/\s+/).filter(Boolean);
const clean = w => norm(w)[0] || '';

const LV = ['Beginner', 'Elementary', 'Intermediate'];
const UNIQUE_PER_LEVEL = 5;              // 5 sentences per session
const LEVEL_SIZE = UNIQUE_PER_LEVEL * 5; // 5 sentences × 5 micro-steps = 25 turns
const BN_SPEED = 1;                      // Bengali voice speed

const LEVELS = [
  { num: 1, title: 'Everyday basics', topic: 'Self-Introduction', level: 'Beginner' },
  { num: 2, title: 'Talking with friends', topic: 'Talking to Friends', level: 'Beginner' },
  { num: 3, title: 'Asking questions', topic: 'Asking Questions', level: 'Beginner' },
  { num: 4, title: 'Shopping and prices', topic: 'Shopping', level: 'Beginner' },
  { num: 5, title: 'Daily conversations', topic: null, level: 'Elementary' },
  { num: 6, title: 'Confident speaking', topic: null, level: 'Intermediate' }
];

const TEST = [
  { en: 'My name is Rahim.', bn: 'আমার নাম রহিম।' },
  { en: 'I like to drink tea every morning.', bn: 'আমি প্রতিদিন সকালে চা খেতে পছন্দ করি।' },
  { en: 'Could you tell me where the market is?', bn: 'আপনি কি আমাকে বলতে পারেন বাজারটা কোথায়?' },
  { en: 'I have been learning English for six months.', bn: 'আমি ছয় মাস ধরে ইংরেজি শিখছি।' },
  { en: 'Although it was raining, we decided to go outside.', bn: 'বৃষ্টি হচ্ছিল, তবুও আমরা বাইরে যাওয়ার সিদ্ধান্ত নিলাম।' }
];

/* Stage definitions ---------------------------------------------------- */
const STAGES_NORMAL = [
  { key: 'learn',  label: 'Learn',  short: 'Learn'  },
  { key: 'hint',   label: 'Hints',  short: 'Hints'  },
  { key: 'light',  label: 'Light',  short: 'Light'  },
  { key: 'heavy',  label: 'Heavy',  short: 'Heavy'  },
  { key: 'recall', label: 'Recall', short: 'Recall' }
];
const STAGES_OPEN = [
  { key: 'learn',  label: 'Learn',    short: 'Learn'    },
  { key: 'hint',   label: 'Example',  short: 'Example'  },
  { key: 'recall', label: 'Produce',  short: 'Produce'  }
];

const STOP = new Set(('the a an is am are was were be been being to of in on at for with and or but i you he she it we they ' +
  'my your his her their our this that these those do does did have has had will would can could should shall may might must ' +
  'not no so if when from by as me him them us there here very just also about into up out than then too only own same ' +
  'what which who whom whose how why where all any both each few more most other some such').split(' '));

const SVG = {
  lock: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>',
  check: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>',
  play: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>',
  speak: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/></svg>',
  trash: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/></svg>',
  topic: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>',
  mic: '<path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="22"/>',
  retry: '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>',
  eye: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>',
  eyeOff: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M9.88 9.88a3 3 0 1 0 4.24 4.24"/><path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68"/><path d="M6.61 6.61A13.53 13.53 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61"/><line x1="2" x2="22" y1="2" y2="22"/></svg>'
};

/* ===== Built-in library (offline fallback) =====================================
   v2: harder, mixed tenses, real-life communication vocabulary.
   Each item: S(english, bengali, [hidden words], topic, level, [[word, bengali, pronunciation], ...])
   - hidden words must appear exactly in the sentence (lowercase)
   - every hidden word has a matching entry in the words list
   ================================================================================ */
const SEED_VERSION = 2;
const T = {
  si: 'Self-Introduction', tf: 'Talking to Friends', aq: 'Asking Questions', sh: 'Shopping',
  dc: 'Daily Conversations', ws: 'Work & Study', tr: 'Travel & Directions',
  he: 'Health & Emergency', of: 'Opinions & Feelings'
};
const S = (en, bn, hidden, topic, level, words) =>
  ({ en, bn, hidden, topic, level, words: words.map(([w, b, pr]) => ({ w, bn: b, pr })) });

const SEED = [
  /* ---- Self-Introduction · Beginner ---- */
  S('I have been working as a tutor for almost five years.', 'আমি প্রায় পাঁচ বছর ধরে গৃহশিক্ষক হিসেবে কাজ করছি।', ['tutor', 'almost'], T.si, 'Beginner', [['tutor', 'গৃহশিক্ষক', 'টিউটর'], ['almost', 'প্রায়', 'অলমোস্ট']]),
  S('I grew up in a village, but I moved to the city for my studies.', 'আমি একটা গ্রামে বড় হয়েছি, কিন্তু পড়াশোনার জন্য শহরে চলে এসেছি।', ['grew', 'moved'], T.si, 'Beginner', [['grew', 'বড় হয়েছি (grow up)', 'গ্রু'], ['moved', 'চলে এসেছি (move)', 'মুভড']]),
  S('I am interested in technology, so I spend most of my free time online.', 'আমি প্রযুক্তিতে আগ্রহী, তাই আমার অবসর সময়ের বেশিরভাগই অনলাইনে কাটাই।', ['interested', 'spend'], T.si, 'Beginner', [['interested', 'আগ্রহী', 'ইন্টারেস্টেড'], ['spend', 'কাটানো / খরচ করা', 'স্পেন্ড']]),
  S('If you do not mind, I would like to introduce myself first.', 'আপনার আপত্তি না থাকলে আমি প্রথমে নিজের পরিচয় দিতে চাই।', ['mind', 'introduce'], T.si, 'Beginner', [['mind', 'আপত্তি করা / কিছু মনে করা', 'মাইন্ড'], ['introduce', 'পরিচয় করানো', 'ইন্ট্রোডিউস']]),
  S('I used to be shy, but now I feel much more confident.', 'আমি আগে লাজুক ছিলাম, কিন্তু এখন অনেক বেশি আত্মবিশ্বাসী বোধ করি।', ['shy', 'confident'], T.si, 'Beginner', [['shy', 'লাজুক', 'শাই'], ['confident', 'আত্মবিশ্বাসী', 'কনফিডেন্ট']]),
  S('My goal is to become fluent in English within the next year.', 'আমার লক্ষ্য আগামী এক বছরের মধ্যে ইংরেজিতে সাবলীল হওয়া।', ['goal', 'fluent'], T.si, 'Beginner', [['goal', 'লক্ষ্য', 'গোল'], ['fluent', 'সাবলীল', 'ফ্লুয়েন্ট']]),
  S('I am originally from a small town, but I currently live in a big city.', 'আমি মূলত একটা ছোট শহরের, কিন্তু বর্তমানে একটা বড় শহরে থাকি।', ['originally', 'currently'], T.si, 'Beginner', [['originally', 'মূলত', 'অরিজিনালি'], ['currently', 'বর্তমানে', 'কারেন্টলি']]),

  /* ---- Talking to Friends · Beginner ---- */
  S('I have not seen you for ages! What have you been up to?', 'অনেক দিন তোমাকে দেখিনি! এতদিন কী করছিলে?', ['ages', 'been'], T.tf, 'Beginner', [['ages', 'অনেক দিন', 'এইজেস'], ['been', 'ছিলে (be-এর রূপ)', 'বিন']]),
  S('Let us catch up this weekend if you are free.', 'তুমি ফ্রি থাকলে চলো এই সপ্তাহান্তে দেখা করে গল্প করি।', ['catch', 'weekend'], T.tf, 'Beginner', [['catch', 'ধরা (catch up = দেখা করে খবরাখবর নেওয়া)', 'ক্যাচ'], ['weekend', 'সপ্তাহান্ত', 'উইকএন্ড']]),
  S('I was about to call you when you texted me.', 'তুমি যখন আমাকে মেসেজ করলে, আমি ঠিক তখনই তোমাকে ফোন করতে যাচ্ছিলাম।', ['about', 'texted'], T.tf, 'Beginner', [['about', 'about to = ঠিক করতে যাচ্ছিলাম', 'অ্যাবাউট'], ['texted', 'মেসেজ পাঠালে', 'টেক্সটেড']]),
  S('He promised to help me, but he never showed up.', 'সে আমাকে সাহায্য করার প্রতিশ্রুতি দিয়েছিল, কিন্তু কখনও আসেনি।', ['promised', 'showed'], T.tf, 'Beginner', [['promised', 'প্রতিশ্রুতি দিয়েছিল', 'প্রমিসড'], ['showed', 'show up = হাজির হওয়া', 'শোড']]),
  S('I am sorry I am late; I got stuck in traffic.', 'দেরির জন্য দুঃখিত; আমি যানজটে আটকে গিয়েছিলাম।', ['stuck', 'traffic'], T.tf, 'Beginner', [['stuck', 'আটকে গেছি', 'স্টাক'], ['traffic', 'যানজট', 'ট্রাফিক']]),
  S('Why do we not watch a movie instead of staying at home?', 'বাড়িতে বসে না থেকে আমরা একটা সিনেমা দেখি না কেন?', ['instead', 'staying'], T.tf, 'Beginner', [['instead', 'পরিবর্তে', 'ইনস্টেড'], ['staying', 'থাকা', 'স্টেইয়িং']]),
  S('I really appreciate your help; you made things much easier for me.', 'আমি সত্যিই তোমার সাহায্যের কদর করি; তুমি আমার জন্য সবকিছু অনেক সহজ করে দিয়েছ।', ['appreciate', 'easier'], T.tf, 'Beginner', [['appreciate', 'কদর করা / কৃতজ্ঞ থাকা', 'অ্যাপ্রিশিয়েট'], ['easier', 'আরও সহজ', 'ইজিয়ার']]),
  S('She felt upset because she had lost her phone on the way.', 'সে মন খারাপ করেছিল কারণ পথে তার ফোনটা হারিয়ে গিয়েছিল।', ['upset', 'lost'], T.tf, 'Beginner', [['upset', 'মন খারাপ', 'আপসেট'], ['lost', 'হারিয়েছিল', 'লস্ট']]),

  /* ---- Asking Questions · Beginner ---- */
  S('Do you know what time the bank closes on Saturdays?', 'আপনি কি জানেন শনিবারে ব্যাংক কখন বন্ধ হয়?', ['closes'], T.aq, 'Beginner', [['closes', 'বন্ধ হয়', 'ক্লোজেস']]),
  S('Would you mind repeating that? I did not catch what you said.', 'আপনি কি কথাটা আবার বলবেন? আপনি কী বললেন আমি ঠিক ধরতে পারিনি।', ['repeating', 'catch'], T.aq, 'Beginner', [['repeating', 'আবার বলা', 'রিপিটিং'], ['catch', 'ধরতে পারা / শুনে বুঝতে পারা', 'ক্যাচ']]),
  S('How long does it take to reach your office from here?', 'এখান থেকে আপনার অফিসে পৌঁছাতে কতক্ষণ লাগে?', ['reach'], T.aq, 'Beginner', [['reach', 'পৌঁছানো', 'রিচ']]),
  S('Have you ever tried to learn a new language online?', 'তুমি কি কখনও অনলাইনে নতুন ভাষা শেখার চেষ্টা করেছ?', ['ever', 'tried'], T.aq, 'Beginner', [['ever', 'কখনও', 'এভার'], ['tried', 'চেষ্টা করেছ', 'ট্রাইড']]),
  S('What do you think is the best way to improve vocabulary?', 'শব্দভান্ডার উন্নত করার সবচেয়ে ভালো উপায় কী বলে তুমি মনে করো?', ['improve', 'vocabulary'], T.aq, 'Beginner', [['improve', 'উন্নত করা', 'ইমপ্রুভ'], ['vocabulary', 'শব্দভান্ডার', 'ভোক্যাবুলারি']]),
  S('Is it okay if I borrow your pen for a moment?', 'আমি যদি এক মুহূর্তের জন্য তোমার কলমটা ধার নিই, ঠিক আছে?', ['borrow', 'moment'], T.aq, 'Beginner', [['borrow', 'ধার নেওয়া', 'বরো'], ['moment', 'মুহূর্ত', 'মোমেন্ট']]),
  S('You have already finished the work, have you not?', 'তুমি তো কাজটা ইতিমধ্যে শেষ করে ফেলেছ, তাই না?', ['already', 'finished'], T.aq, 'Beginner', [['already', 'ইতিমধ্যে', 'অলরেডি'], ['finished', 'শেষ করেছ', 'ফিনিশড']]),
  S('Could you explain how this machine works, please?', 'আপনি কি দয়া করে বুঝিয়ে বলবেন এই মেশিনটা কীভাবে কাজ করে?', ['explain', 'machine'], T.aq, 'Beginner', [['explain', 'ব্যাখ্যা করা / বুঝিয়ে বলা', 'এক্সপ্লেইন'], ['machine', 'যন্ত্র / মেশিন', 'মেশিন']]),

  /* ---- Shopping · Beginner ---- */
  S('I am looking for something cheaper; this one is out of my budget.', 'আমি আরও সস্তা কিছু খুঁজছি; এটা আমার বাজেটের বাইরে।', ['cheaper', 'budget'], T.sh, 'Beginner', [['cheaper', 'আরও সস্তা', 'চিপার'], ['budget', 'বাজেট', 'বাজেট']]),
  S('Do you have this shirt in a larger size?', 'আপনার কাছে কি এই শার্টটা আরও বড় মাপে আছে?', ['larger', 'size'], T.sh, 'Beginner', [['larger', 'আরও বড়', 'লার্জার'], ['size', 'মাপ', 'সাইজ']]),
  S('I would like to return this because it does not fit me.', 'আমি এটা ফেরত দিতে চাই কারণ এটা আমার গায়ে ঠিকমতো হচ্ছে না।', ['return', 'fit'], T.sh, 'Beginner', [['return', 'ফেরত দেওয়া', 'রিটার্ন'], ['fit', 'মাপমতো হওয়া', 'ফিট']]),
  S('Can I pay by card, or do you only accept cash?', 'আমি কি কার্ডে দিতে পারি, নাকি আপনারা শুধু নগদ নেন?', ['accept', 'cash'], T.sh, 'Beginner', [['accept', 'গ্রহণ করা', 'অ্যাকসেপ্ট'], ['cash', 'নগদ টাকা', 'ক্যাশ']]),
  S('The price is reasonable, but I need some time to decide.', 'দামটা যুক্তিসংগত, কিন্তু সিদ্ধান্ত নিতে আমার একটু সময় দরকার।', ['reasonable', 'decide'], T.sh, 'Beginner', [['reasonable', 'যুক্তিসংগত / ন্যায্য', 'রিজনেবল'], ['decide', 'সিদ্ধান্ত নেওয়া', 'ডিসাইড']]),
  S('This bill seems wrong; I was charged twice for the same item.', 'এই বিলটা ভুল মনে হচ্ছে; একই জিনিসের জন্য আমার কাছ থেকে দুইবার টাকা নেওয়া হয়েছে।', ['charged', 'twice'], T.sh, 'Beginner', [['charged', 'টাকা নেওয়া হয়েছে', 'চার্জড'], ['twice', 'দুইবার', 'টোয়াইস']]),
  S('If the shop offers a discount, I will buy two of them.', 'দোকান যদি ছাড় দেয়, আমি দুটো কিনব।', ['offers', 'discount'], T.sh, 'Beginner', [['offers', 'প্রস্তাব দেয়', 'অফার্স'], ['discount', 'ছাড়', 'ডিসকাউন্ট']]),
  S('Could you deliver it to my home, or should I pick it up?', 'আপনি কি এটা আমার বাড়িতে পৌঁছে দিতে পারবেন, নাকি আমি নিয়ে যাব?', ['deliver', 'pick'], T.sh, 'Beginner', [['deliver', 'পৌঁছে দেওয়া', 'ডেলিভার'], ['pick', 'pick up = তুলে নেওয়া', 'পিক']]),

  /* ---- Daily Conversations · Elementary ---- */
  S('I was having lunch when my cousin called me.', 'আমার খুড়তুতো ভাই যখন ফোন করল তখন আমি দুপুরের খাবার খাচ্ছিলাম।', ['cousin'], T.dc, 'Elementary', [['cousin', 'খুড়তুতো / মামাতো / পিসতুতো ভাইবোন', 'কাজিন']]),
  S('By the time we reached the station, the train had already left.', 'আমরা স্টেশনে পৌঁছানোর আগেই ট্রেনটা ছেড়ে গিয়েছিল।', ['reached', 'left'], T.dc, 'Elementary', [['reached', 'পৌঁছালাম', 'রিচড'], ['left', 'ছেড়ে গিয়েছিল', 'লেফট']]),
  S('I will call you as soon as I finish my work.', 'কাজ শেষ করেই আমি তোমাকে ফোন করব।', ['soon', 'finish'], T.dc, 'Elementary', [['soon', 'as soon as = যেইমাত্র', 'সুন'], ['finish', 'শেষ করা', 'ফিনিশ']]),
  S('It has been raining since morning, so we cancelled the picnic.', 'সকাল থেকে বৃষ্টি হচ্ছে, তাই আমরা পিকনিক বাতিল করেছি।', ['since', 'cancelled'], T.dc, 'Elementary', [['since', 'সেই থেকে', 'সিন্স'], ['cancelled', 'বাতিল করেছি', 'ক্যান্সেলড']]),
  S('I am going to wake up early tomorrow to finish my assignment.', 'আমার অ্যাসাইনমেন্ট শেষ করতে কাল খুব ভোরে ঘুম থেকে উঠব ঠিক করেছি।', ['wake', 'assignment'], T.dc, 'Elementary', [['wake', 'wake up = ঘুম থেকে ওঠা', 'ওয়েক'], ['assignment', 'অ্যাসাইনমেন্ট / নির্ধারিত কাজ', 'অ্যাসাইনমেন্ট']]),
  S('You should drink more water; otherwise you will feel tired.', 'তোমার আরও পানি পান করা উচিত; নইলে ক্লান্ত লাগবে।', ['otherwise'], T.dc, 'Elementary', [['otherwise', 'নইলে / তা না হলে', 'আদারওয়াইজ']]),
  S('My phone battery is dying, so I need to charge it.', 'আমার ফোনের ব্যাটারি ফুরিয়ে আসছে, তাই চার্জ দিতে হবে।', ['dying', 'charge'], T.dc, 'Elementary', [['dying', 'ফুরিয়ে আসা', 'ডাইয়িং'], ['charge', 'চার্জ দেওয়া', 'চার্জ']]),
  S('We ran out of rice, so I have to go to the market.', 'আমাদের চাল ফুরিয়ে গেছে, তাই আমাকে বাজারে যেতে হবে।', ['ran', 'market'], T.dc, 'Elementary', [['ran', 'ran out of = ফুরিয়ে যাওয়া', 'র‍্যান'], ['market', 'বাজার', 'মার্কেট']]),
  S('He is used to waking up early, but I am not.', 'সে ভোরে ওঠায় অভ্যস্ত, কিন্তু আমি নই।', ['used', 'waking'], T.dc, 'Elementary', [['used', 'used to = অভ্যস্ত', 'ইউজড'], ['waking', 'ঘুম থেকে ওঠা', 'ওয়েকিং']]),
  S('I keep forgetting new words, so I write them down every day.', 'আমি নতুন শব্দ বারবার ভুলে যাই, তাই প্রতিদিন লিখে রাখি।', ['keep', 'forgetting'], T.dc, 'Elementary', [['keep', 'keep + ing = বারবার করতে থাকা', 'কিপ'], ['forgetting', 'ভুলে যাওয়া', 'ফরগেটিং']]),
  S('Please make sure you lock the door before you leave.', 'বের হওয়ার আগে দরজায় তালা দিয়েছ কি না নিশ্চিত করো।', ['sure', 'lock'], T.dc, 'Elementary', [['sure', 'make sure = নিশ্চিত করা', 'শিওর'], ['lock', 'তালা দেওয়া', 'লক']]),
  S('We need to figure out a solution before things get worse.', 'পরিস্থিতি আরও খারাপ হওয়ার আগে আমাদের একটা সমাধান বের করতে হবে।', ['figure', 'solution'], T.dc, 'Elementary', [['figure', 'figure out = বের করা / বুঝে ফেলা', 'ফিগার'], ['solution', 'সমাধান', 'সলিউশন']]),

  /* ---- Work & Study · Elementary ---- */
  S('The meeting has been postponed until next Monday.', 'মিটিংটা আগামী সোমবার পর্যন্ত স্থগিত করা হয়েছে।', ['postponed', 'until'], T.ws, 'Elementary', [['postponed', 'স্থগিত করা হয়েছে', 'পোস্টপোনড'], ['until', 'পর্যন্ত', 'আনটিল']]),
  S('I am preparing for an exam, so I cannot go out tonight.', 'আমি পরীক্ষার প্রস্তুতি নিচ্ছি, তাই আজ রাতে বাইরে যেতে পারব না।', ['preparing', 'tonight'], T.ws, 'Elementary', [['preparing', 'প্রস্তুতি নেওয়া', 'প্রিপেয়ারিং'], ['tonight', 'আজ রাতে', 'টুনাইট']]),
  S('Please send me the details by email before the deadline.', 'অনুগ্রহ করে সময়সীমার আগে ইমেইলে বিস্তারিত পাঠিয়ে দিন।', ['details', 'deadline'], T.ws, 'Elementary', [['details', 'বিস্তারিত তথ্য', 'ডিটেইলস'], ['deadline', 'শেষ সময়সীমা', 'ডেডলাইন']]),
  S('I could not attend the class because I was not feeling well.', 'শরীর ভালো লাগছিল না বলে আমি ক্লাসে উপস্থিত হতে পারিনি।', ['attend', 'feeling'], T.ws, 'Elementary', [['attend', 'উপস্থিত থাকা', 'অ্যাটেন্ড'], ['feeling', 'অনুভব করা', 'ফিলিং']]),
  S('If I had more time, I would learn a new skill every month.', 'আমার হাতে আরও সময় থাকলে আমি প্রতি মাসে একটা নতুন দক্ষতা শিখতাম।', ['skill', 'month'], T.ws, 'Elementary', [['skill', 'দক্ষতা', 'স্কিল'], ['month', 'মাস', 'মান্থ']]),
  S('She was promoted last year because she works very hard.', 'সে খুব কঠোর পরিশ্রম করে বলে গত বছর তার পদোন্নতি হয়েছে।', ['promoted', 'hard'], T.ws, 'Elementary', [['promoted', 'পদোন্নতি পেয়েছে', 'প্রোমোটেড'], ['hard', 'কঠোরভাবে', 'হার্ড']]),
  S('Our teacher asked us to submit the homework by Friday.', 'আমাদের শিক্ষক আমাদের শুক্রবারের মধ্যে বাড়ির কাজ জমা দিতে বললেন।', ['submit', 'asked'], T.ws, 'Elementary', [['asked', 'বললেন / অনুরোধ করলেন', 'আস্কড'], ['submit', 'জমা দেওয়া', 'সাবমিট']]),
  S('I am trying to balance my studies and my work.', 'আমি আমার পড়াশোনা আর কাজের মধ্যে ভারসাম্য রাখার চেষ্টা করছি।', ['balance', 'studies'], T.ws, 'Elementary', [['balance', 'ভারসাম্য রাখা', 'ব্যালান্স'], ['studies', 'পড়াশোনা', 'স্টাডিজ']]),

  /* ---- Travel & Directions · Elementary ---- */
  S('Excuse me, could you give me directions to the post office?', 'মাফ করবেন, আপনি কি আমাকে ডাকঘরে যাওয়ার পথ বলে দিতে পারবেন?', ['excuse', 'directions'], T.tr, 'Elementary', [['excuse', 'মাফ করবেন', 'এক্সকিউজ'], ['directions', 'পথনির্দেশ', 'ডিরেকশনস']]),
  S('Go straight for two blocks and then turn left at the traffic light.', 'দুটো ব্লক সোজা যান, তারপর ট্রাফিক সিগন্যালে বাঁ দিকে ঘুরুন।', ['straight', 'turn'], T.tr, 'Elementary', [['straight', 'সোজা', 'স্ট্রেইট'], ['turn', 'ঘোরা', 'টার্ন']]),
  S('The next bus leaves in ten minutes, so we had better hurry.', 'পরের বাসটা দশ মিনিটে ছাড়বে, তাই আমাদের তাড়াতাড়ি করাই ভালো।', ['leaves', 'hurry'], T.tr, 'Elementary', [['leaves', 'ছেড়ে যায়', 'লিভস'], ['hurry', 'তাড়াহুড়ো করা', 'হারি']]),
  S('I have booked two tickets for the morning train to Kolkata.', 'আমি কলকাতার সকালের ট্রেনের দুটো টিকিট বুক করেছি।', ['booked', 'tickets'], T.tr, 'Elementary', [['booked', 'বুক করেছি', 'বুকড'], ['tickets', 'টিকিট', 'টিকিটস']]),
  S('Is this seat taken, or may I sit here?', 'এই আসনটা কি কেউ নিয়েছে, নাকি আমি এখানে বসতে পারি?', ['taken', 'may'], T.tr, 'Elementary', [['taken', 'দখল হয়েছে', 'টেকেন'], ['may', 'অনুমতি চাওয়ার শব্দ (পারি কি?)', 'মে']]),
  S('We got lost, so we asked a local person for help.', 'আমরা পথ হারিয়ে ফেলেছিলাম, তাই এক স্থানীয় মানুষের সাহায্য চাইলাম।', ['lost', 'local'], T.tr, 'Elementary', [['lost', 'পথ হারানো', 'লস্ট'], ['local', 'স্থানীয়', 'লোকাল']]),

  /* ---- Health & Emergency · Elementary ---- */
  S('I have had a headache since last night, so I should see a doctor.', 'গত রাত থেকে আমার মাথাব্যথা, তাই আমার ডাক্তার দেখানো উচিত।', ['headache', 'since'], T.he, 'Elementary', [['headache', 'মাথাব্যথা', 'হেডেক'], ['since', 'সেই থেকে', 'সিন্স']]),
  S('You had better take some rest and avoid cold drinks.', 'তোমার একটু বিশ্রাম নেওয়া আর ঠান্ডা পানীয় এড়িয়ে চলা ভালো।', ['rest', 'avoid'], T.he, 'Elementary', [['rest', 'বিশ্রাম', 'রেস্ট'], ['avoid', 'এড়িয়ে চলা', 'অ্যাভয়েড']]),
  S('Please call an ambulance immediately; it is an emergency.', 'অনুগ্রহ করে এখনই অ্যাম্বুলেন্স ডাকুন; এটা জরুরি অবস্থা।', ['ambulance', 'immediately'], T.he, 'Elementary', [['ambulance', 'অ্যাম্বুলেন্স', 'অ্যাম্বুলেন্স'], ['immediately', 'সঙ্গে সঙ্গে', 'ইমিডিয়েটলি']]),
  S('The doctor told me to take this medicine twice a day.', 'ডাক্তার আমাকে দিনে দুবার এই ওষুধটা খেতে বললেন।', ['medicine', 'twice'], T.he, 'Elementary', [['medicine', 'ওষুধ', 'মেডিসিন'], ['twice', 'দুইবার', 'টোয়াইস']]),
  S('I feel dizzy whenever I stand up too quickly.', 'খুব তাড়াতাড়ি উঠে দাঁড়ালেই আমার মাথা ঘোরে।', ['dizzy', 'whenever'], T.he, 'Elementary', [['dizzy', 'মাথা ঘোরা', 'ডিজি'], ['whenever', 'যখনই', 'হোয়েনএভার']]),
  S('He was rushed to the hospital after the accident.', 'দুর্ঘটনার পর তাকে তাড়াতাড়ি হাসপাতালে নেওয়া হয়েছিল।', ['rushed', 'accident'], T.he, 'Elementary', [['rushed', 'তাড়াহুড়ো করে নেওয়া হয়েছিল', 'রাশড'], ['accident', 'দুর্ঘটনা', 'অ্যাক্সিডেন্ট']]),

  /* ---- Opinions & Feelings · Intermediate ---- */
  S('In my opinion, learning from mistakes is better than being perfect.', 'আমার মতে, নিখুঁত হওয়ার চেয়ে ভুল থেকে শেখা ভালো।', ['opinion', 'perfect'], T.of, 'Intermediate', [['opinion', 'মতামত', 'ওপিনিয়ন'], ['perfect', 'নিখুঁত', 'পারফেক্ট']]),
  S('I wish I had started learning English earlier.', 'আমি যদি আরও আগে ইংরেজি শেখা শুরু করতাম!', ['wish', 'earlier'], T.of, 'Intermediate', [['wish', 'আফসোস / ইচ্ছা প্রকাশ', 'উইশ'], ['earlier', 'আরও আগে', 'আর্লিয়ার']]),
  S('I am not sure whether he will agree with this plan.', 'সে এই পরিকল্পনায় রাজি হবে কি না আমি নিশ্চিত নই।', ['whether', 'agree'], T.of, 'Intermediate', [['whether', 'কি না', 'হোয়েদার'], ['agree', 'একমত হওয়া', 'অ্যাগ্রি']]),
  S('Honestly, I was quite nervous before the interview.', 'সত্যি বলতে, ইন্টারভিউয়ের আগে আমি বেশ নার্ভাস ছিলাম।', ['honestly', 'nervous'], T.of, 'Intermediate', [['honestly', 'সত্যি বলতে', 'অনেস্টলি'], ['nervous', 'নার্ভাস / উদ্বিগ্ন', 'নার্ভাস']]),
  S('Although I was exhausted, I managed to finish the project.', 'ক্লান্ত থাকা সত্ত্বেও আমি প্রজেক্টটা শেষ করতে পেরেছিলাম।', ['exhausted', 'managed'], T.of, 'Intermediate', [['exhausted', 'অত্যন্ত ক্লান্ত', 'ইগজস্টেড'], ['managed', 'কোনোমতে পেরেছিলাম', 'ম্যানেজড']]),
  S('Whoever wins, we should respect the decision of the judges.', 'যে-ই জিতুক, আমাদের বিচারকদের সিদ্ধান্তকে সম্মান করা উচিত।', ['whoever', 'respect'], T.of, 'Intermediate', [['whoever', 'যে-ই হোক', 'হুএভার'], ['respect', 'সম্মান করা', 'রিসপেক্ট']]),
  S('I look forward to meeting you again, and I hope we can work together.', 'তোমার সঙ্গে আবার দেখা হওয়ার অপেক্ষায় আছি, আর আশা করি আমরা একসঙ্গে কাজ করতে পারব।', ['forward', 'hope'], T.of, 'Intermediate', [['forward', 'look forward to = অপেক্ষায় থাকা', 'ফরওয়ার্ড'], ['hope', 'আশা করা', 'হোপ']]),
  S('He apologized for the delay and promised it would not happen again.', 'সে দেরির জন্য ক্ষমা চাইল এবং প্রতিশ্রুতি দিল যে এমনটা আর হবে না।', ['apologized', 'delay'], T.of, 'Intermediate', [['apologized', 'ক্ষমা চাইল', 'অ্যাপোলজাইজড'], ['delay', 'দেরি', 'ডিলে']]),
  S('It is difficult to stay motivated unless you see small results.', 'ছোট ছোট ফল না দেখলে অনুপ্রাণিত থাকা কঠিন।', ['motivated', 'unless'], T.of, 'Intermediate', [['motivated', 'অনুপ্রাণিত', 'মোটিভেটেড'], ['unless', 'যদি না', 'আনলেস']]),
  S('The more you practice speaking, the more confident you become.', 'যত বেশি কথা বলার অনুশীলন করবে, তত বেশি আত্মবিশ্বাসী হবে।', ['practice', 'become'], T.of, 'Intermediate', [['practice', 'অনুশীলন করা', 'প্র্যাকটিস'], ['become', 'হয়ে ওঠা', 'বিকাম']]),

  /* ---- Daily Conversations · Intermediate ---- */
  S('I would rather stay at home than go out in this heat.', 'এই গরমে বাইরে যাওয়ার চেয়ে বাড়িতে থাকাই আমি বেশি পছন্দ করব।', ['rather', 'heat'], T.dc, 'Intermediate', [['rather', 'would rather = বরং ...ই করব', 'র‍্যাদার'], ['heat', 'গরম / তাপ', 'হিট']]),
  S('The restaurant, which opened last month, is already very popular.', 'রেস্তোরাঁটা, যেটা গত মাসে খুলেছে, ইতিমধ্যেই খুব জনপ্রিয়।', ['restaurant', 'popular'], T.dc, 'Intermediate', [['restaurant', 'রেস্তোরাঁ', 'রেস্টুরেন্ট'], ['popular', 'জনপ্রিয়', 'পপুলার']]),
  S('I did not expect the exam to be this difficult.', 'পরীক্ষাটা এত কঠিন হবে আমি আশা করিনি।', ['expect', 'difficult'], T.dc, 'Intermediate', [['expect', 'আশা / প্রত্যাশা করা', 'এক্সপেক্ট'], ['difficult', 'কঠিন', 'ডিফিকাল্ট']]),
  S('Could you possibly lend me some money until tomorrow?', 'আপনি কি দয়া করে কাল পর্যন্ত আমাকে কিছু টাকা ধার দিতে পারবেন?', ['possibly', 'lend'], T.dc, 'Intermediate', [['possibly', 'দয়া করে / সম্ভবত', 'পসিবলি'], ['lend', 'ধার দেওয়া', 'লেন্ড']]),
  S('By next year, I will have saved enough money to buy a laptop.', 'আগামী বছরের মধ্যে একটা ল্যাপটপ কেনার মতো যথেষ্ট টাকা আমি জমিয়ে ফেলব।', ['saved', 'enough'], T.dc, 'Intermediate', [['saved', 'জমিয়েছি', 'সেভড'], ['enough', 'যথেষ্ট', 'ইনাফ']]),
  S('She suggested that we should start the discussion a little earlier.', 'সে প্রস্তাব দিল আমরা যেন আলোচনাটা একটু আগে শুরু করি।', ['suggested', 'discussion'], T.dc, 'Intermediate', [['suggested', 'প্রস্তাব দিল', 'সাজেস্টেড'], ['discussion', 'আলোচনা', 'ডিসকাশন']]),
  S('If it had not rained, we would have gone to the lake.', 'বৃষ্টি না হলে আমরা লেকে যেতাম।', ['lake', 'rained'], T.dc, 'Intermediate', [['rained', 'বৃষ্টি হয়েছিল', 'রেইনড'], ['lake', 'হ্রদ / লেক', 'লেক']])
];

/* Old very-easy built-in sentences: skipped whenever enough harder ones exist. */
const RETIRED = new Set(["My name is Rahim and I am a student.", "I live in Dhaka with my family.", "I want to improve my English speaking skills.", "Nice to meet you, how are you doing?", "I usually study in the evening after dinner.", "Can you help me with this homework?", "Let's meet at the library tomorrow morning.", "I really enjoyed the movie last night.", "She is always kind and helpful to everyone.", "How much does this shirt cost?", "Could you give me a discount on this bag?", "I would like to buy two kilos of rice.", "Where is the nearest bus station?", "What time does the shop open?", "I am looking for a good English teacher.", "We should practice speaking every single day.", "He told me that he would come later.", "I forgot to bring my umbrella today.", "Please speak slowly so that I can understand.", "Although it was raining, we went to the market."]);
const isEasy = s => !!s && (RETIRED.has(s.en) || String(s.en || '').trim().split(/\s+/).length <= 6);

/* Essential spoken-English words (the AI generator rotates through these) */
const ESSENTIAL_WORDS = [
  /* verbs */ 'afford', 'appreciate', 'arrange', 'avoid', 'borrow', 'lend', 'cancel', 'postpone', 'confirm', 'complain', 'consider', 'decide', 'depend', 'describe', 'deserve', 'disagree', 'expect', 'explain', 'forgive', 'hesitate', 'ignore', 'imagine', 'manage', 'mention', 'notice', 'offer', 'persuade', 'prefer', 'promise', 'recommend', 'refuse', 'remind', 'rely', 'suggest', 'support', 'suppose', 'realize', 'receive', 'recover', 'regret', 'replace', 'require', 'struggle', 'threaten', 'wonder', 'apologize', 'attend', 'achieve', 'compare', 'handle',
  /* adjectives */ 'available', 'convenient', 'comfortable', 'urgent', 'necessary', 'possible', 'familiar', 'crowded', 'expensive', 'reasonable', 'nervous', 'confident', 'annoyed', 'exhausted', 'curious', 'responsible', 'honest', 'generous', 'stubborn', 'reliable', 'polite', 'rude', 'jealous', 'embarrassed', 'disappointed', 'grateful', 'anxious', 'ordinary', 'impossible', 'suitable', 'serious', 'harmful', 'useful', 'valuable', 'lazy', 'patient', 'awkward',
  /* adverbs & linkers */ 'actually', 'probably', 'definitely', 'eventually', 'apparently', 'obviously', 'recently', 'otherwise', 'however', 'therefore', 'meanwhile', 'besides', 'instead', 'unless', 'whenever', 'whether', 'although', 'despite', 'nearly', 'suddenly', 'especially', 'exactly', 'immediately', 'frequently', 'seldom', 'either', 'neither', 'anyway',
  /* phrasal verbs & expressions */ 'look forward to', 'get along with', 'run out of', 'turn down', 'set up', 'carry on', 'figure out', 'put off', 'come up with', 'pick up', 'drop by', 'catch up', 'give up', 'find out', 'take care of', 'make sure', 'cheer up', 'show up', 'work out', 'get over', 'fill in', 'look after', 'bring up', 'sort out', 'turn up', 'keep up with', 'used to', 'be about to', 'would rather', 'had better', 'it depends',
  /* people, place & daily-life nouns */ 'appointment', 'deadline', 'schedule', 'invitation', 'reservation', 'receipt', 'refund', 'complaint', 'neighbour', 'relative', 'colleague', 'stranger', 'customer', 'budget', 'salary', 'experience', 'opportunity', 'advice', 'argument', 'mistake', 'habit', 'situation', 'arrangement', 'excuse', 'favour', 'chance', 'reason', 'result', 'solution', 'traffic', 'luggage', 'ticket', 'pharmacy'
];

/* Tense / structure patterns the AI generator must mix in every batch */
const GRAMMAR_FOCUS = [
  'present simple for habits and facts',
  'present continuous for what is happening now or a plan',
  'present perfect (have/has + past participle) with ever, never, already, yet, for, since',
  'present perfect continuous (have been + ing)',
  'past simple storytelling',
  'past continuous (was/were + ing) with when or while',
  'past perfect (had + past participle)',
  'future with will (promises and quick decisions)',
  'going to for plans and predictions',
  'future perfect or future continuous',
  'first conditional (if + present, will)',
  'second conditional (if + past, would)',
  'third conditional or wish + past perfect',
  'modals: should, must, might, could, had better, would rather',
  'polite requests: Could you possibly / Would you mind + ing / I was wondering if',
  'passive voice (is done, was done, has been done)',
  'reported speech (he said that, she asked if)',
  'relative clauses with who, which, that, whose',
  'used to / be used to / get used to',
  'gerund vs infinitive (enjoy doing, decide to do, stop doing)',
  'comparatives and superlatives, the more ... the more ...',
  'question tags and indirect questions',
  'linkers: although, however, unless, as soon as, so that, in case',
  'phrasal verbs in natural sentences'
];

/* ===== State ===== */
let sb = null, P = null, Q = [], i = 0;
let mode = 'level', activeLevelNum = 1, activeTopic = null;
let rec = null, gen = false, testRes = [], round = { ok: 0, first: 0, total: 0 };
let passedCurrent = false;
let autoNextTimer = null;
let autoMic = L.getItem('auto_mic') !== '0', micBlocked = false, manualStop = false, tries = 0, idleTries = 0;
let speakToken = 0, bnAudio = null, speakRef = null;
let actx = null, bnSrc = null;
const bnCache = new Map();
let currentTipWord = null, currentNwObj = null;

let silentMode = L.getItem('silent_mode') === '1';
let silentTab = 'type';
let buildTiles = [], buildAnswer = [];

const wordCache = JSON.parse(L.getItem('wc') || '{}');
let savedWords = JSON.parse(L.getItem('saved_words') || '[]');
let seenIds = new Set(JSON.parse(L.getItem('seen_ids') || '[]'));

function markSeen(id) {
  if (!id) return;
  seenIds.add(id);
  L.setItem('seen_ids', JSON.stringify([...seenIds]));
}

function getUnlockedLevel() {
  const localLv = parseInt(L.getItem('unlocked_level') || '1', 10);
  const dbLv = P ? (P.round_count || 0) + 1 : 1;
  return Math.max(1, localLv, dbLv);
}
function setUnlockedLevel(n) { L.setItem('unlocked_level', String(n)); }

/* =====================================================================
   LOCAL FALLBACK CLIENT (works with no Supabase keys)
   ===================================================================== */
function localClient() {
  const KEY = 'local_db_v1';
  const persist = db => L.setItem(KEY, JSON.stringify(db));

  function load() {
    let db = null;
    try { db = JSON.parse(L.getItem(KEY) || 'null'); } catch (e) { db = null; }
    if (!db || !Array.isArray(db.sentences) || !db.sentences.length) {
      db = {
        profile: { id: 1, level: 'Beginner', score: 0, streak: 0, today_count: 0, today_date: today(), last_active: null, recent_acc: 0, round_count: 0 },
        sentences: SEED.map((s, k) => ({ id: k + 1, ...s })),
        mistakes: [],
        nextId: SEED.length + 1,
        seedV: SEED_VERSION
      };
      persist(db);
    }
    // Library upgrade: drop the old very-easy built-in sentences (unless they are in the
    // Mistake Bank) and add the new harder ones. Progress and profile are kept.
    if (db.seedV !== SEED_VERSION) {
      if (!Array.isArray(db.mistakes)) db.mistakes = [];
      const inMistakes = new Set(db.mistakes.map(m => String(m.sentence_id)));
      db.sentences = db.sentences.filter(s => !RETIRED.has(s.en) || inMistakes.has(String(s.id)));
      if (!db.nextId) db.nextId = db.sentences.reduce((m, s) => Math.max(m, Number(s.id) || 0), 0) + 1;
      const have = new Set(db.sentences.map(s => s.en));
      SEED.forEach(s => { if (!have.has(s.en)) db.sentences.push({ id: db.nextId++, ...s }); });
      db.seedV = SEED_VERSION;
      persist(db);
    }
    if (!db.profile) db.profile = { id: 1, level: 'Beginner', score: 0, streak: 0, today_count: 0, today_date: today(), last_active: null, recent_acc: 0, round_count: 0 };
    if (!Array.isArray(db.mistakes)) db.mistakes = [];
    return db;
  }

  function exec(st) {
    const db = load();
    if (!db[st.table]) db[st.table] = [];
    const rows = db[st.table];
    const match = r => st.filters.every(([c, v]) => String(r[c]) === String(v));

    if (st.op === 'select') {
      let data = rows.filter(match);
      if (st.table === 'mistakes') {
        data = data.map(r => ({ ...r, sentences: db.sentences.find(s => String(s.id) === String(r.sentence_id)) || null }));
      } else {
        data = data.map(r => ({ ...r }));
      }
      if (st.order) {
        data.sort((a, b) => {
          const x = a[st.order.col], y = b[st.order.col];
          return (x > y ? 1 : x < y ? -1 : 0) * (st.order.asc ? 1 : -1);
        });
      }
      if (st.limit) data = data.slice(0, st.limit);
      if (st.single || st.maybe) data = data[0] || null;
      return { data, error: null };
    }

    if (st.op === 'insert' || st.op === 'upsert') {
      const arr = Array.isArray(st.payload) ? st.payload : [st.payload];
      const out = [];
      arr.forEach(row => {
        if (st.table === 'user_profile') {
          const base = {
            level: 'Beginner', score: 0, streak: 0, today_count: 0,
            today_date: today(), last_active: null, recent_acc: 0, round_count: 0
          };
          const idx = rows.findIndex(r => String(r.id) === String(row.id));
          if (idx >= 0) rows[idx] = { ...base, ...rows[idx], ...row };
          else rows.push({ ...base, ...row });
          out.push({ ...base, ...row });
          return;
        }
        const conflict = st.opts && st.opts.onConflict;
        const idx = conflict ? rows.findIndex(r => String(r[conflict]) === String(row[conflict])) : -1;
        if (idx >= 0) {
          if (st.opts && st.opts.ignoreDuplicates) return;
          rows[idx] = { ...rows[idx], ...row };
          out.push(rows[idx]);
        } else {
          const nr = { id: db.nextId++, ...row };
          if (st.table === 'mistakes' && !nr.created_at) nr.created_at = new Date().toISOString();
          rows.push(nr);
          out.push(nr);
        }
      });
      persist(db);
      return { data: st.single ? (out[0] || null) : out, error: null };
    }

    if (st.op === 'update') {
      const targets = rows.filter(match);
      targets.forEach(r => Object.assign(r, st.payload));
      persist(db);
      return { data: targets, error: null };
    }

    if (st.op === 'delete') {
      db[st.table] = rows.filter(r => !match(r));
      persist(db);
      return { data: null, error: null };
    }
    return { data: null, error: null };
  }

  function from(table) {
    const st = { table, filters: [], order: null, limit: null, single: false, maybe: false, op: 'select', payload: null, opts: null };
    const api = {
      select() { return api; },
      eq(col, val) { st.filters.push([col, val]); return api; },
      order(col, o) { st.order = { col, asc: !(o && o.ascending === false) }; return api; },
      limit(n) { st.limit = n; return api; },
      single() { st.single = true; return exec(st); },
      maybeSingle() { st.maybe = true; return exec(st); },
      insert(rows) { st.op = 'insert'; st.payload = rows; return api; },
      upsert(rows, opts) { st.op = 'upsert'; st.payload = rows; st.opts = opts || null; return api; },
      update(patch) { st.op = 'update'; st.payload = patch; return api; },
      delete() { st.op = 'delete'; return api; },
      then(res, rej) { return Promise.resolve(exec(st)).then(res, rej); }
    };
    return api;
  }

  return { from, __local: true };
}

/* =====================================================================
   SAVED WORDS + GOOGLE SHEETS SYNC
   ===================================================================== */
function isSaved(word) {
  const k = clean(word);
  return savedWords.some(x => clean(x.w) === k);
}

function persistSaved() {
  L.setItem('saved_words', JSON.stringify(savedWords));
}

function toggleSaveWord(obj) {
  const k = clean(obj.w);
  if (!k) return false;
  if (isSaved(k)) {
    savedWords = savedWords.filter(x => clean(x.w) !== k);
    persistSaved();
    toast('Removed from saved words');
    renderSyncStatus();
    return false;
  }
  const item = {
    w: obj.w,
    bn: obj.bn || '',
    pr: obj.pr || '',
    ex: obj.ex || '',
    at: new Date().toISOString(),
    synced: false
  };
  savedWords.unshift(item);
  persistSaved();
  toast('Saved to vocabulary');
  if (cfg('sheet_auto') === '1' && cfg('sheet_url')) {
    syncWords([item]).catch(() => {});
  }
  renderSyncStatus();
  return true;
}

function sheetPayload(items) {
  return {
    source: 'Speak Easy',
    words: items.map(x => ({
      w: x.w,
      bn: x.bn || '',
      pr: x.pr || '',
      ex: x.ex || '',
      at: x.at || new Date().toISOString(),
      src: 'Speak Easy'
    }))
  };
}

async function postToSheet(items) {
  const url = cfg('sheet_url');
  if (!url) throw new Error('Add your Apps Script Web App URL in Settings');
  const body = JSON.stringify(sheetPayload(items));

  // text/plain avoids a CORS preflight; Apps Script accepts it.
  try {
    const r = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body,
      redirect: 'follow'
    });
    const txt = await r.text();
    try {
      const j = JSON.parse(txt);
      if (j && j.ok === false) throw new Error(j.error || 'Apps Script returned an error');
      return j;
    } catch (e) {
      if (e.message && /Apps Script returned/.test(e.message)) throw e;
      return { ok: true, raw: txt };
    }
  } catch (e) {
    // Fallback: fire-and-forget opaque request (still writes the row).
    await fetch(url, {
      method: 'POST',
      mode: 'no-cors',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body
    });
    return { ok: true, opaque: true };
  }
}

async function syncWords(items) {
  if (!items.length) return { ok: true, added: 0 };
  const res = await postToSheet(items);
  items.forEach(it => {
    const found = savedWords.find(x => clean(x.w) === clean(it.w));
    if (found) found.synced = true;
  });
  persistSaved();
  renderSyncStatus();
  return res;
}

async function manualSync() {
  const url = cfg('sheet_url');
  if (!url) { toast('Add your Apps Script URL in Settings'); return openSettings(); }
  const pending = savedWords.filter(x => !x.synced);
  if (!pending.length) { toast('Everything is already synced'); return; }
  const btn = $('#bSyncNow');
  btn.disabled = true;
  try {
    const res = await syncWords(pending);
    toast(res && res.added != null ? `Synced ${res.added} word(s) to Google Sheets` : `Synced ${pending.length} word(s)`);
  } catch (e) {
    toast('Sync failed: ' + (e.message || 'check the URL'));
  } finally {
    btn.disabled = false;
  }
}

function renderSyncStatus() {
  const el = $('#syncStatus');
  if (!el) return;
  const url = cfg('sheet_url');
  const pending = savedWords.filter(x => !x.synced).length;
  el.className = 'sync-status';
  if (!url) {
    el.textContent = 'Google Sheets sync is off · add your Web App URL in Settings';
  } else if (pending) {
    el.textContent = `${pending} word${pending > 1 ? 's' : ''} waiting to sync · auto-sync is ${cfg('sheet_auto') === '1' ? 'on' : 'off'}`;
    el.classList.add('bad');
  } else {
    el.textContent = `All ${savedWords.length} saved word${savedWords.length === 1 ? '' : 's'} backed up to Google Sheets`;
    el.classList.add('ok');
  }
}

/* =====================================================================
   PROGRESSIVE QUEUE
   ===================================================================== */
function buildProgressiveQueue(sentences, opts = {}) {
  const base = sentences.slice(0, opts.limit || UNIQUE_PER_LEVEL);
  const out = [];

  if (opts.perItem) {
    const counts = [];
    base.forEach(s => {
      const stages = s._open ? STAGES_OPEN : STAGES_NORMAL;
      counts.push(stages.length);
      for (let st = 0; st < stages.length; st++) out.push({ ...s, _stage: st });
    });
    out._perItem = true;
    out._counts = counts;
  } else {
    const stages = opts.stages || STAGES_NORMAL;
    for (let st = 0; st < stages.length; st++) {
      base.forEach(s => out.push({ ...s, _stage: st }));
    }
    out._per = base.length;
  }
  return out;
}

function stageKey(s) {
  const stages = s._open ? STAGES_OPEN : STAGES_NORMAL;
  return (stages[s._stage || 0] || stages[0]).key;
}
function isFinalStage(s) {
  const stages = s._open ? STAGES_OPEN : STAGES_NORMAL;
  return (s._stage || 0) === stages.length - 1;
}

function sentenceTokens(s) {
  return String(s.en || '').split(/\s+/).filter(Boolean);
}

function contentIndices(s) {
  const toks = sentenceTokens(s);
  const out = [];
  toks.forEach((t, idx) => {
    const k = clean(t);
    if (k.length >= 4 && !STOP.has(k)) out.push(idx);
  });
  return out;
}

function lightHidden(s) {
  const toks = sentenceTokens(s);
  const given = (s.hidden || []).map(clean).filter(Boolean);
  const fromGiven = toks.filter(t => given.includes(clean(t))).map(clean);
  if (fromGiven.length) return [fromGiven[0]];
  const ci = contentIndices(s);
  if (!ci.length) return [];
  return [clean(toks[ci[Math.floor(ci.length / 2)]])];
}

function heavyHidden(s) {
  const toks = sentenceTokens(s);
  const ci = contentIndices(s);
  if (!ci.length) return toks.map(clean).filter(Boolean);

  const edge = new Set([0, toks.length - 1]);
  let picks = ci.filter((idx, k) => k % 2 === 0 && !edge.has(idx));
  const target = Math.max(2, Math.ceil(ci.length * 0.55));
  if (picks.length < target) picks = ci.filter(idx => !edge.has(idx)).slice(0, target);

  const set = new Set(picks.map(idx => clean(toks[idx])));
  lightHidden(s).forEach(w => set.add(w));
  return [...set];
}

function hiddenForStage(s, stage) {
  if (s._open) return [];
  const key = (STAGES_NORMAL[stage] || STAGES_NORMAL[0]).key;
  if (key === 'light') return lightHidden(s);
  if (key === 'heavy') return heavyHidden(s);
  if (key === 'recall') return sentenceTokens(s).map(clean).filter(Boolean);
  return [];
}

/* =====================================================================
   UI HELPERS
   ===================================================================== */
function toast(t) {
  const e = $('#toast');
  e.textContent = t;
  e.hidden = false;
  clearTimeout(toast.t);
  toast.t = setTimeout(() => { e.hidden = true; }, 3200);
}

function setStatus(main, sub, cls = '') {
  const m = $('#statusMain'), s = $('#statusSub');
  m.textContent = main;
  m.className = 'p-status-main ' + cls;
  s.textContent = sub || '';
}

function updateUI() {
  const unlocked = getUnlockedLevel();
  const currentDef = getLevelDef(unlocked);
  $('#currentLevelLabel').textContent = `Level ${unlocked} · ${currentDef.title}`;
  if (P) {
    $('#sScore').textContent = P.score;
    $('#sStreak').textContent = P.streak;
    $('#dailyBar').style.width = Math.min(P.today_count, LEVEL_SIZE) / LEVEL_SIZE * 100 + '%';
    $('#dailyTxt').textContent = `${P.today_count} / ${LEVEL_SIZE}`;
    $('#pLevel').textContent = P.level || 'Beginner';
    $('#pScore').textContent = P.score;
    $('#pAcc').textContent = P.recent_acc + '%';
  }
  $('#pUnlocked').textContent = unlocked;
  renderLevelMap();
}

function getLevelDef(num) {
  if (num <= LEVELS.length) return LEVELS[num - 1];
  return { num, title: `Fluency stage ${num - LEVELS.length}`, topic: null, level: 'Intermediate' };
}

function renderLevelMap() {
  const unlocked = getUnlockedLevel();
  const totalToShow = Math.max(LEVELS.length, unlocked + 2);
  let html = '';

  for (let num = 1; num <= totalToShow; num++) {
    const lv = getLevelDef(num);
    const isDone = lv.num < unlocked;
    const isActive = lv.num === unlocked;
    const cls = isDone ? 'done' : isActive ? 'active' : 'locked';
    const sub = isDone ? 'Completed · 5-step mastery' : isActive ? 'Ready · 5 sentences × 5 steps' : 'Complete previous level to unlock';
    const icon = isDone ? SVG.check : isActive ? SVG.play : SVG.lock;

    html += `
      <button class="level-card ${cls}" data-level="${lv.num}">
        <span class="level-num num">${String(lv.num).padStart(2, '0')}</span>
        <div class="level-info">
          <strong>Level ${lv.num} · ${esc(lv.title)}</strong>
          <span>${sub}</span>
        </div>
        <span class="level-status">${icon}</span>
      </button>
    `;
  }
  $('#levelList').innerHTML = html;
}

function renderDots() {
  $('#pDots').innerHTML = Q.map((_, idx) => {
    const cls = idx < i ? 'done' : idx === i ? 'active' : '';
    return `<span class="p-dot ${cls}"></span>`;
  }).join('');
}

function showTab(t) {
  $$('.tab').forEach(e => { e.hidden = e.id !== t; });
  $$('#bottomNav button').forEach(b => b.classList.toggle('on', b.dataset.tab === t));
  if (t === 'topics') loadTopics();
  if (t === 'vocab') { loadMistakes(); renderSavedWords(); renderSyncStatus(); }
}

function openSettings() {
  $('#kG').value = cfg('gk');
  $('#kU').value = cfg('su');
  $('#kA').value = cfg('sk');
  $('#kSheet').value = cfg('sheet_url');
  $('#kAutoSync').checked = cfg('sheet_auto') === '1';
  $('#sheetTestMsg').textContent = '';
  $('#settings').showModal();
}

/* =====================================================================
   AUDIO
   ===================================================================== */
function stopSpeech() {
  speakToken++;
  if ('speechSynthesis' in window) speechSynthesis.cancel();
  if (bnAudio) { try { bnAudio.pause(); } catch (e) {} bnAudio = null; }
  if (bnSrc) { try { bnSrc.stop(); } catch (e) {} bnSrc = null; }
}

const wait = ms => new Promise(r => setTimeout(r, ms));

function loadVoices() {
  return new Promise(res => {
    if (!('speechSynthesis' in window)) return res([]);
    const v = speechSynthesis.getVoices();
    if (v.length) return res(v);
    const t = setTimeout(() => res(speechSynthesis.getVoices()), 1500);
    speechSynthesis.addEventListener('voiceschanged', () => { clearTimeout(t); res(speechSynthesis.getVoices()); }, { once: true });
  });
}

function utter(text, lang, voice, rate) {
  return new Promise(res => {
    const u = new SpeechSynthesisUtterance(text);
    if (voice) u.voice = voice;
    u.lang = voice ? voice.lang : lang;
    u.rate = rate;
    let fin = false;
    const end = ok => { if (!fin) { fin = true; clearTimeout(guard); res(ok); } };
    const guard = setTimeout(() => end(false), Math.max(5000, text.length * 180));
    u.onend = () => end(true);
    u.onerror = e => end(e.error === 'canceled' || e.error === 'interrupted');
    speakRef = u;
    speechSynthesis.speak(u);
  });
}

function playUrl(url) {
  return new Promise(res => {
    const a = new Audio(url);
    bnAudio = a;
    a.onended = () => res(true);
    a.onerror = () => res(false);
    a.play().catch(() => res(false));
    setTimeout(() => { if (a.paused && !a.ended) res(false); }, 5000);
  });
}

function bnChunks(t) {
  const parts = t.match(/[^।.?!,]+[।.?!,]?/g) || [t];
  const out = []; let cur = '';
  parts.forEach(p => { if ((cur + p).length > 180) { if (cur) out.push(cur); cur = p; } else cur += p; });
  if (cur.trim()) out.push(cur);
  return out.map(x => x.trim()).filter(Boolean);
}

function getCtx() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  if (!actx) actx = new AC();
  if (actx.state === 'suspended') actx.resume().catch(() => {});
  return actx;
}

async function geminiBn(text) {
  if (bnCache.has(text)) return bnCache.get(text);
  let err = 'no audio returned';
  for (const m of ['gemini-3.8-flash-lite-tts', 'gemini-3.8-flash-tts', 'gemini-3.1-flash-tts-preview']) {
    const ac = new AbortController();
    const t = setTimeout(() => ac.abort(), 12000);
    try {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent?key=${cfg('gk')}`, {
        method: 'POST', signal: ac.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text }] }],
          generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Kore' } } } }
        })
      });
      const j = await r.json();
      const part = ((j.candidates || [])[0]?.content?.parts || []).find(p => p.inlineData);
      if (part) { bnCache.set(text, part.inlineData.data); return part.inlineData.data; }
      err = (j.error && j.error.message) || err;
    } catch (e) {
      err = e.name === 'AbortError' ? 'timed out' : e.message;
    } finally { clearTimeout(t); }
  }
  throw new Error(String(err).slice(0, 90));
}

async function playPcm(b64) {
  const ctx = getCtx();
  if (!ctx) return false;
  if (ctx.state !== 'running') { try { await Promise.race([ctx.resume(), wait(800)]); } catch (e) {} }
  if (ctx.state !== 'running') return false;
  const bin = atob(b64), n = bin.length >> 1;
  const buf = ctx.createBuffer(1, n, 24000), ch = buf.getChannelData(0);
  for (let k = 0; k < n; k++) {
    let v = bin.charCodeAt(2 * k) | (bin.charCodeAt(2 * k + 1) << 8);
    if (v > 32767) v -= 65536;
    ch[k] = v / 32768;
  }
  return new Promise(res => {
    const src = ctx.createBufferSource();
    src.buffer = buf; src.playbackRate.value = BN_SPEED; src.connect(ctx.destination);
    bnSrc = src; src.onended = () => res(true);
    try { src.start(); } catch (e) { res(false); }
  });
}

async function speakBn(text) {
  if (!text) return false;
  stopSpeech();
  const my = speakToken;
  const why = [];

  if (cfg('gk')) {
    try {
      const d = await geminiBn(text);
      if (my !== speakToken) return false;
      if (await playPcm(d)) return my === speakToken;
      why.push('audio blocked, tap the screen once');
    } catch (e) { why.push('Gemini: ' + e.message); }
    if (my !== speakToken) return false;
  } else why.push('no Gemini key in Settings');

  const voices = await loadVoices();
  if (my !== speakToken) return false;
  const lg = v => (v.lang || '').toLowerCase().replace('_', '-');
  const voice = voices.find(v => lg(v) === 'bn-in') || voices.find(v => lg(v) === 'bn-bd') || voices.find(v => lg(v).startsWith('bn'));
  if (voice) {
    if (await utter(text, 'bn-IN', voice, BN_SPEED)) return my === speakToken;
    why.push('device voice silent');
  } else why.push('no Bengali voice on this device');
  if (my !== speakToken) return false;

  let ok = true;
  for (const c of bnChunks(text)) {
    if (my !== speakToken) return false;
    ok = await playUrl('https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=bn&q=' + encodeURIComponent(c));
    if (!ok) break;
  }
  if (ok) return my === speakToken;
  why.push('online voice blocked');
  toast('Bengali voice failed: ' + why.join(', '));
  return my === speakToken;
}

function speakEn(text, rate = 1) {
  if (!('speechSynthesis' in window) || !text) return;
  stopSpeech();
  setTimeout(() => {
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'en-US';
    u.rate = rate;
    speechSynthesis.speak(u);
  }, 60);
}

/* =====================================================================
   SPEECH RECOGNITION
   ===================================================================== */
function startListening(auto = false) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) return setStatus('Not supported', 'Please use Google Chrome', 'bad');
  if (rec) return;
  if (silentMode) return;
  if (stageKey(Q[i] || {}) === 'learn') return;
  if (auto && micBlocked) return;
  if (!auto) micBlocked = false;
  manualStop = false;

  clearTimeout(autoNextTimer);
  stopSpeech();

  rec = new SR();
  rec.lang = 'en-US';
  rec.interimResults = true;
  let txt = '';

  rec.onstart = () => {
    $('#mic').classList.remove('retry');
    $('#mic').classList.add('live');
    $('#micIcon').innerHTML = SVG.mic;
    $('#micLbl').textContent = 'Listening';
    $('#bStop').disabled = false;
    setStatus('Listening...', 'Speak the English sentence clearly');
  };

  rec.onresult = e => {
    txt = [...e.results].map(r => r[0].transcript).join(' ');
    $('#you').textContent = 'You: ' + txt;
    $('#you').hidden = false;
  };

  rec.onerror = e => {
    if (/not-allowed|service-not-allowed/.test(e.error)) micBlocked = true;
    setStatus('Mic error', e.error === 'no-speech' ? 'No speech detected, try again' : micBlocked ? 'Allow the microphone, then tap Start' : e.error, 'bad');
  };

  rec.onend = () => {
    rec = null;
    $('#mic').classList.remove('live');
    $('#bStop').disabled = true;
    if (txt) {
      checkAnswer(txt, 'voice');
    } else if (!passedCurrent) {
      $('#micLbl').textContent = 'Start';
      setStatus('Ready', 'Tap Start to speak');
      const cur = Q[i];
      if (autoMic && !micBlocked && !manualStop && idleTries < 2 && !$('#practiceView').hidden) {
        idleTries++;
        setTimeout(() => { if (Q[i] === cur && !rec && !passedCurrent) startListening(true); }, 500);
      }
    }
  };

  rec.start();
}

function stopListening() {
  manualStop = true;
  if (rec) rec.stop();
}

/* =====================================================================
   PROFILE
   ===================================================================== */
async function loadProfile() {
  let { data, error } = await sb.from('user_profile').select('*').eq('id', 1).maybeSingle();
  if (error) throw error;
  if (!data) {
    ({ data, error } = await sb.from('user_profile').insert({ id: 1, level: 'Beginner' }).select().single());
    if (error) throw error;
  }
  P = data;
  if (!P.level) P.level = 'Beginner';
  // Normalise counters: a freshly inserted row (or an older saved row) may not
  // contain every numeric column, which would otherwise produce NaN in the UI.
  ['score', 'streak', 'today_count', 'recent_acc', 'round_count'].forEach(k => {
    const n = Number(P[k]);
    P[k] = Number.isFinite(n) ? n : 0;
  });
  if (P.today_date !== today()) { P.today_count = 0; P.today_date = today(); }
  if (P.last_active && P.last_active !== today() && P.last_active !== yest()) P.streak = 0;
  updateUI();
}

function saveP() {
  if (!P || !sb) return;
  const { id, ...rest } = P;
  return sb.from('user_profile').update(rest).eq('id', 1).then(({ error }) => error && console.warn(error));
}

function award() {
  P.score++;
  P.today_count++;
  P.today_date = today();
  round.ok++;
  if (P.last_active !== today()) {
    P.streak = (P.last_active === yest() ? P.streak : 0) + 1;
    P.last_active = today();
  }
  $('#pSessionScore').textContent = '+' + round.ok;
  updateUI();
  saveP();
}

const addMistake = s => s.id && sb.from('mistakes').upsert({ sentence_id: s.id }, { onConflict: 'sentence_id', ignoreDuplicates: true });

/* =====================================================================
   PRACTICE FLOW
   ===================================================================== */
function openPracticeView() {
  $('#practiceView').hidden = false;
  document.body.style.overflow = 'hidden';
}

function closePracticeView() {
  clearTimeout(autoNextTimer);
  stopSpeech();
  stopListening();
  $('#tip').hidden = true;
  $('#practiceView').hidden = true;
  document.body.style.overflow = '';
  updateUI();
}

async function startLevel(lvlNum) {
  if (!sb) return openSettings();
  const unlocked = getUnlockedLevel();
  if (lvlNum > unlocked) return toast(`Complete Level ${unlocked} first`);

  activeLevelNum = lvlNum;
  mode = 'level';
  const def = getLevelDef(lvlNum);

  openPracticeView();
  $('#pTitle').textContent = `Level ${lvlNum} · ${def.title}`;
  $('#pSessionScore').textContent = '+0';
  $('#pSkel').hidden = false;
  $('#pCard').hidden = true;
  $('#learnCta').hidden = true;

  try {
    let { data, error } = await sb.from('sentences').select('*').order('id', { ascending: false }).limit(300);
    if (error) throw error;
    if (!data || !data.length) { closePracticeView(); return toast('No sentences found'); }

    // Skip the old very-easy sentences whenever enough harder ones are available.
    const harder = list => { const h = list.filter(s => !isEasy(s)); return h.length >= UNIQUE_PER_LEVEL ? h : list; };
    data = harder(data);
    let unseen = data.filter(s => !seenIds.has(s.id));

    if (unseen.length < UNIQUE_PER_LEVEL && cfg('gk')) {
      toast('Creating new sentences for this level...');
      await genBackground();
      const res = await sb.from('sentences').select('*').order('id', { ascending: false }).limit(300);
      if (res.data) {
        data = harder(res.data);
        unseen = data.filter(s => !seenIds.has(s.id));
      }
    }

    const seen = data.filter(s => seenIds.has(s.id));
    let primary = def.topic ? unseen.filter(s => s.topic === def.topic) : unseen.filter(s => s.level === def.level);
    let otherUnseen = unseen.filter(s => !primary.includes(s));
    const picked = [...shuf(primary), ...shuf(otherUnseen), ...shuf(seen)].slice(0, UNIQUE_PER_LEVEL);

    Q = buildProgressiveQueue(picked);
    i = 0; round = { ok: 0, first: 0, total: 0 };
    renderQuestion();
  } catch (e) {
    closePracticeView();
    toast(e.message || 'Failed to load');
  }
}

async function startTopicPractice(topicName) {
  if (!sb) return openSettings();
  activeTopic = topicName; mode = 'topic';
  openPracticeView();
  $('#pTitle').textContent = topicName;
  $('#pSessionScore').textContent = '+0';
  $('#pSkel').hidden = false; $('#pCard').hidden = true; $('#learnCta').hidden = true;

  const { data, error } = await sb.from('sentences').select('*').eq('topic', topicName).limit(100);
  if (error) { closePracticeView(); return toast(error.message); }
  if (!data.length) { closePracticeView(); return toast('No sentences in this topic'); }
  Q = buildProgressiveQueue(shuf(data));
  i = 0; round = { ok: 0, first: 0, total: 0 };
  renderQuestion();
}

async function startMistakePractice() {
  if (!sb) return openSettings();
  mode = 'mistake';
  openPracticeView();
  $('#pTitle').textContent = 'Mistake revision';
  $('#pSessionScore').textContent = '+0';
  $('#pSkel').hidden = false; $('#pCard').hidden = true; $('#learnCta').hidden = true;

  const { data, error } = await sb.from('mistakes').select('sentences(*)');
  if (error) { closePracticeView(); return toast(error.message); }
  const rows = shuf(data.map(r => r.sentences).filter(Boolean));
  if (!rows.length) { closePracticeView(); return toast('No mistakes to revise'); }
  Q = buildProgressiveQueue(rows);
  i = 0; round = { ok: 0, first: 0, total: 0 };
  renderQuestion();
}

function startTest() {
  mode = 'test'; testRes = [];
  Q = TEST.map(t => ({ ...t, hidden: [], words: [], _stage: 1 }));
  i = 0; round = { ok: 0, first: 0, total: 0 };
  openPracticeView();
  $('#pTitle').textContent = 'Level assessment';
  $('#pSessionScore').textContent = 'Test';
  renderQuestion();
}

/* =====================================================================
   "CREATE QUESTIONS" FROM SAVED VOCABULARY
   ===================================================================== */
async function startVocabQuestions() {
  if (!sb) return openSettings();
  if (savedWords.length < 2) return toast('Save at least 2 words first');

  mode = 'vocabq';
  openPracticeView();
  $('#pTitle').textContent = 'Questions from your words';
  $('#pSessionScore').textContent = '+0';
  $('#pSkel').hidden = false;
  $('#pCard').hidden = true;
  $('#learnCta').hidden = true;
  $('#stageStrip').innerHTML = '';

  const pool = savedWords.slice(0, 12);
  let items = [];

  if (cfg('gk')) {
    try {
      const res = await gem(`You are a Spoken English coach for a Bengali learner.
The learner saved these vocabulary words: ${JSON.stringify(pool.map(x => ({ word: x.w, bengali: x.bn, example: x.ex })))}
Create 5 NEW practice sentences, each built around ONE of these saved words (use each word naturally, 8-14 words per sentence). Use a DIFFERENT tense or structure in each sentence (for example past simple, present perfect, future, a conditional, passive voice, a modal like should/might). Avoid very simple sentences.
Return ONLY a JSON array of 5 items:
{"en":"English sentence","bn":"natural Bengali meaning","target":"the saved word used","hidden":["1-2 key words from en, lowercase"],"topic":"Vocabulary","level":"Beginner","words":[{"w":"target word","bn":"Bengali meaning","pr":"Bengali-script pronunciation"}]}`);
      const arr = Array.isArray(res) ? res : (Array.isArray(res && res.sentences) ? res.sentences : []);
      items = arr.filter(x => x && x.en && x.bn).slice(0, 5).map(x => ({
        en: String(x.en).trim(),
        bn: String(x.bn).trim(),
        target: clean(x.target || ''),
        hidden: Array.isArray(x.hidden) ? x.hidden.map(h => String(h).toLowerCase()) : [],
        topic: 'Vocabulary',
        level: 'Beginner',
        words: Array.isArray(x.words) ? x.words : []
      }));
    } catch (e) {
      console.warn('Vocab question AI failed', e);
      toast('AI unavailable — using your saved examples');
    }
  }

  if (!items.length) {
    items = pool.slice(0, 6).map(x => {
      const ex = (x.ex || '').trim();
      const hasEx = ex && ex.toLowerCase().includes(String(x.w).toLowerCase());
      return {
        en: hasEx ? ex : '',
        bn: x.bn ? `${x.w} = ${x.bn}` : x.w,
        target: clean(x.w),
        hidden: hasEx ? [clean(x.w)] : [],
        topic: 'Vocabulary',
        level: 'Beginner',
        words: [{ w: x.w, bn: x.bn || '', pr: x.pr || '' }],
        _open: !hasEx
      };
    });
  }

  Q = buildProgressiveQueue(items, { limit: 6, perItem: true });
  i = 0; round = { ok: 0, first: 0, total: 0 };
  renderQuestion();
}

/* =====================================================================
   RENDER QUESTION
   ===================================================================== */
function renderQuestion() {
  clearTimeout(autoNextTimer);
  const s = Q[i];
  if (!s) return;
  const key = stageKey(s);
  passedCurrent = false;
  tries = 0; idleTries = 0;

  $('#pSkel').hidden = true;
  $('#pCard').hidden = false;
  $('#pCard').className = 'p-card';
  $('#tip').hidden = true;
  $('#you').hidden = true;
  $('#you').textContent = '';
  $('#en').className = 'p-en';
  $('#en').innerHTML = '';
  $('#bNext').disabled = true;
  $('#bSilentNext').disabled = true;
  $('#bStop').disabled = true;
  $('#mic').className = 'circle-btn lg';
  $('#micIcon').innerHTML = SVG.mic;
  $('#micLbl').textContent = 'Start';
  $('#typeInput').value = '';
  $('#typeInput').className = '';
  $('#buildAnswer').innerHTML = '<span class="ba-ph">Tap the words below…</span>';
  $('#buildPool').innerHTML = '';
  buildTiles = []; buildAnswer = [];

  renderDots();
  renderStageStrip(s);
  renderCounter(s);
  renderHints(s, key);
  renderNewWord(s, key);
  renderSentence(s, key);
  renderControlsForStage(key);
  applySilentMode(false);

  $('#bn').textContent = s.bn || '';

  if (mode === 'test') {
    setStatus('Ready', 'Tap Start to speak');
  } else if (key === 'learn') {
    setStatus('Step 1 · Learn', s._open ? 'Read the word, meaning and example' : 'Read, listen, and understand every word');
  } else if (key === 'hint') {
    setStatus(s._open ? 'Step 2 · Example' : 'Step 2 · Word hints', s._open ? 'Say your own sentence with this word' : 'Speak the full sentence using the hint chips');
  } else if (key === 'light') {
    setStatus('Step 3 · Light blanks', 'Speak the full sentence — fill the missing word');
  } else if (key === 'heavy') {
    setStatus('Step 4 · Heavy blanks', 'Most words are hidden. Rebuild the sentence aloud');
  } else {
    setStatus(s._open ? 'Final step · Produce' : 'Step 5 · Full recall', s._open ? 'Make your own sentence with this word' : 'Only Bengali is shown. Say the full English sentence');
  }

  // Auto Bengali narration, then auto-listen (never on the Learn step)
  speakBn(s.bn).then(done => {
    if (cfg('gk') && Q[i] === s && Q[i + 1]) geminiBn(Q[i + 1].bn).catch(() => {});
    if (!done || !autoMic || silentMode || key === 'learn' || mode === 'test') return;
    setTimeout(() => {
      if (Q[i] === s && !rec && !passedCurrent && !$('#practiceView').hidden && !$('#done').open) startListening(true);
    }, 250);
  });

  if (key === 'learn' && !s._open) {
    // Play the English model sentence once after the Bengali prompt.
    setTimeout(() => {
      if (Q[i] === s && stageKey(s) === 'learn') speakEn(s.en, 0.92);
    }, 1400);
  }
}

function renderCounter(s) {
  const el = $('#pCounter');
  if (mode === 'test') { el.textContent = `Question ${i + 1} of ${Q.length}`; return; }
  if (Q._perItem && Q._counts) {
    let idx = i, item = 0;
    while (item < Q._counts.length - 1 && idx >= Q._counts[item]) { idx -= Q._counts[item]; item++; }
    el.textContent = `Word ${item + 1} of ${Q._counts.length} \u00b7 Step ${idx + 1} of ${Q._counts[item]}`;
  } else if (Q._per) {
    const per = Q._per;
    const stageIdx = Math.floor(i / per);
    const sentIdx = (i % per) + 1;
    el.textContent = `Sentence ${sentIdx} of ${per} · Step ${stageIdx + 1} of ${STAGES_NORMAL.length}`;
  } else {
    el.textContent = `Question ${i + 1} of ${Q.length}`;
  }
}

function renderStageStrip(s) {
  const strip = $('#stageStrip');
  if (mode === 'test') { strip.innerHTML = ''; strip.hidden = true; return; }
  strip.hidden = false;
  const stages = s._open ? STAGES_OPEN : STAGES_NORMAL;
  strip.innerHTML = stages.map((st, idx) => {
    const cls = idx < (s._stage || 0) ? 'done' : idx === (s._stage || 0) ? 'active' : '';
    return `<span class="stage-chip ${cls}"><b>${idx + 1}</b>${st.short}</span>`;
  }).join('');
}

function renderHints(s, key) {
  const row = $('#hintRow');
  const show = mode !== 'test' && (key === 'learn' || key === 'hint' || key === 'light');
  if (!show) { row.hidden = true; row.innerHTML = ''; return; }

  const words = Array.isArray(s.words) ? s.words : [];
  const focus = [...new Set([...lightHidden(s), ...heavyHidden(s)])];
  let chips = words.filter(w => w && w.w && w.bn && (focus.includes(clean(w.w)) || key === 'learn' || key === 'hint'));
  if (!chips.length) chips = words.filter(w => w && w.w && w.bn);
  chips = chips.slice(0, 4);

  if (!chips.length) { row.hidden = true; row.innerHTML = ''; return; }

  row.hidden = false;
  row.innerHTML = chips.map(w => `
    <button class="hint-chip" data-hint-word="${esc(w.w)}">
      <strong>${esc(w.w)}</strong><span>= ${esc(w.bn)}</span>
    </button>
  `).join('');
  row.querySelectorAll('[data-hint-word]').forEach(btn => {
    btn.onclick = () => speakEn(btn.dataset.hintWord, 0.9);
  });
}

function renderNewWord(s, key) {
  const wordsArr = Array.isArray(s.words) ? s.words : [];
  const focus = lightHidden(s);
  const spotlight = wordsArr.find(x => x && focus.includes(clean(x.w))) || wordsArr[0];

  if (spotlight && mode !== 'test' && (key === 'learn' || key === 'hint' || key === 'light')) {
    currentNwObj = { w: spotlight.w, bn: spotlight.bn, pr: spotlight.pr, ex: s.en };
    $('#nwWord').textContent = spotlight.w;
    $('#nwPron').textContent = spotlight.pr ? `(${spotlight.pr})` : '';
    $('#nwBn').textContent = spotlight.bn ? `= ${spotlight.bn}` : '';
    $('#bNwSave').classList.toggle('saved', isSaved(spotlight.w));
    $('#newWordBox').hidden = false;
    $('#newWordBox').classList.toggle('open', key === 'learn');
    $('#bNwEye').innerHTML = key === 'learn' ? SVG.eyeOff : SVG.eye;
    $('#bNwEye').setAttribute('aria-label', key === 'learn' ? 'Hide word' : 'Show word');
  } else {
    currentNwObj = null;
    $('#newWordBox').hidden = true;
  }
}

function renderSentence(s, key) {
  const en = $('#en');
  en.innerHTML = '';

  if (s._open) {
    if (key === 'recall') {
      en.className = 'p-en recall';
      en.innerHTML = `Use this word in your own sentence:<br><span class="recall-word">${esc(s.target || (s.words && s.words[0] && s.words[0].w) || '')}</span>`;
      return;
    }
    en.className = 'p-en recall';
    en.innerHTML = `Your word: <span class="recall-word">${esc(s.target || (s.words && s.words[0] && s.words[0].w) || '')}</span>`;
    if (s.en) {
      const p = document.createElement('p');
      p.style.cssText = 'margin-top:12px;font-size:0.95rem;font-weight:500;color:#4B5563;';
      p.textContent = 'Example: ' + s.en;
      en.appendChild(p);
    }
    return;
  }

  if (key === 'recall') {
    en.className = 'p-en recall';
    en.innerHTML = `<span style="font-size:0.82rem;font-weight:600;letter-spacing:0.08em;text-transform:uppercase;color:#9CA3AF;">Say it in English</span>`;
    return;
  }

  const hidden = hiddenForStage(s, s._stage || 0);
  const toks = sentenceTokens(s);

  toks.forEach(w => {
    const k = clean(w);
    const sp = document.createElement('span');
    if (k && hidden.includes(k)) {
      sp.className = 'blank';
      sp.dataset.k = k;
      sp.dataset.p = w.replace(/^[A-Za-z']+/, '');
      sp.textContent = '_'.repeat(Math.min(Math.max(k.length, 2), 7)) + sp.dataset.p;
    } else {
      sp.className = 'w';
      sp.textContent = w;
      sp.onclick = e => { e.stopPropagation(); showWordTip(sp, w); };
    }
    en.append(sp, ' ');
  });
}

function renderControlsForStage(key) {
  const learn = key === 'learn' && mode !== 'test';
  $('#learnCta').hidden = !learn;
  $('#pControls').hidden = learn;
  $('#silentPanel').hidden = true;
  if (learn) {
    $('#bNext').disabled = true;
    $('#bSilentNext').disabled = true;
  }
}

/* =====================================================================
   SILENT MODE
   ===================================================================== */
function applySilentMode(focus = true) {
  const s = Q[i];
  const key = s ? stageKey(s) : 'hint';
  const learn = key === 'learn' && mode !== 'test';
  const active = silentMode && !learn;

  $('#practiceView').classList.toggle('silent', silentMode);
  $('#bSilent').classList.toggle('on', silentMode);
  $('#bSilent').setAttribute('aria-pressed', String(silentMode));

  $('#silentPanel').hidden = !active;
  $('#pControls').hidden = silentMode || learn;

  if (!active) return;

  $('#silentPanel').querySelectorAll('.silent-tab').forEach(t => t.classList.toggle('on', t.dataset.sm === silentTab));
  $('#typePane').hidden = silentTab !== 'type';
  $('#buildPane').hidden = silentTab !== 'build';

  if (silentTab === 'build') renderBuildTiles(s);

  // In silent mode the mic instructions are irrelevant, so show typing guidance.
  if (!passedCurrent) {
    const prompts = {
      hint:   ['Type the sentence', 'Use the hint chips above if you get stuck'],
      light:  ['Type the sentence', 'Fill in the missing word'],
      heavy:  ['Type the sentence', 'Most words are hidden \u2014 rebuild it'],
      recall: ['Type from memory', 'No English shown \u2014 write the full sentence']
    };
    const pr = prompts[key] || ['Type your answer', 'Write the full sentence'];
    setStatus(pr[0], pr[1]);
  }

  if (focus && silentTab === 'type' && !passedCurrent) {
    setTimeout(() => { try { $('#typeInput').focus(); } catch (e) {} }, 80);
  }
}

function renderBuildTiles(s) {
  if (!s || s._open || stageKey(s) === 'recall') {
    // For recall, the learner must produce from memory, so no tiles are offered.
    $('#buildPool').innerHTML = '<span class="ba-ph" style="font-size:0.8rem;">No tiles in recall — type your answer instead.</span>';
    $('#buildAnswer').innerHTML = '<span class="ba-ph">Use the Keyboard tab for this step…</span>';
    return;
  }
  const toks = sentenceTokens(s).map(w => w.replace(/[.,!?;:]+$/, '')).filter(Boolean);
  buildTiles = shuf(toks.map((w, idx) => ({ id: idx, w })));
  buildAnswer = [];
  paintBuild();
}

function paintBuild() {
  const ans = $('#buildAnswer');
  if (!buildAnswer.length) {
    ans.innerHTML = '<span class="ba-ph">Tap the words below…</span>';
  } else {
    ans.innerHTML = buildAnswer.map(id => {
      const t = buildTiles.find(x => x.id === id);
      return `<button class="tile in-answer" data-ans="${id}">${esc(t ? t.w : '')}</button>`;
    }).join('');
  }
  $('#buildPool').innerHTML = buildTiles.map(t => {
    const used = buildAnswer.includes(t.id);
    return `<button class="tile ${used ? 'used' : ''}" data-tile="${t.id}">${esc(t.w)}</button>`;
  }).join('');

  ans.querySelectorAll('[data-ans]').forEach(b => {
    b.onclick = () => {
      buildAnswer = buildAnswer.filter(id => String(id) !== b.dataset.ans);
      paintBuild();
    };
  });
  $('#buildPool').querySelectorAll('[data-tile]').forEach(b => {
    b.onclick = () => {
      const id = Number(b.dataset.tile);
      if (!buildAnswer.includes(id)) { buildAnswer.push(id); paintBuild(); }
    };
  });
}

function switchSilentTab(tab) {
  silentTab = tab;
  $('#silentPanel').querySelectorAll('.silent-tab').forEach(t => t.classList.toggle('on', t.dataset.sm === tab));
  $('#typePane').hidden = tab !== 'type';
  $('#buildPane').hidden = tab !== 'build';
  if (tab === 'build') renderBuildTiles(Q[i]);
  if (tab === 'type') { try { $('#typeInput').focus(); } catch (e) {} }
}

function submitTyped() {
  const txt = $('#typeInput').value.trim();
  if (!txt) { toast('Type the sentence first'); return; }
  checkAnswer(txt, 'typed');
}

function submitBuild() {
  if (!buildAnswer.length) { toast('Tap some words first'); return; }
  const txt = buildAnswer.map(id => (buildTiles.find(x => x.id === id) || {}).w || '').join(' ');
  checkAnswer(txt, 'build');
}

/* =====================================================================
   ANSWER CHECKING
   ===================================================================== */
function lev(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, x) => [x]);
  for (let y = 1; y <= b.length; y++) d[0][y] = y;
  for (let x = 1; x <= a.length; x++) for (let y = 1; y <= b.length; y++)
    d[x][y] = Math.min(d[x - 1][y] + 1, d[x][y - 1] + 1, d[x - 1][y - 1] + (a[x - 1] === b[y - 1] ? 0 : 1));
  return d[a.length][b.length];
}
const same = (a, b) => a === b || (a.length >= 5 && b.length >= 5 && lev(a, b) <= 1);

function checkAnswer(txt, source) {
  const s = Q[i];
  if (!s) return;
  const key = stageKey(s);
  if (key === 'learn') return;

  const sw = norm(txt);
  const target = String(s.en || '');
  const toks = sentenceTokens(s);
  const hidden = hiddenForStage(s, s._stage || 0);
  let ok = 0, pos = 0, missedHidden = false;

  const spans = toks.map(w => {
    const sp = document.createElement('span');
    const k = clean(w);
    let j = -1;
    for (let x = pos; x < Math.min(sw.length, pos + 4); x++) if (same(sw[x], k)) { j = x; break; }
    const hit = j >= 0;
    if (hit) pos = j + 1; else if (hidden.includes(k)) missedHidden = true;
    ok += hit ? 1 : 0;
    sp.className = 'w ' + (hit ? 'good' : 'bad');
    sp.textContent = w;
    sp.onclick = e => { e.stopPropagation(); showWordTip(sp, w); };
    return sp;
  });

  const acc = toks.length ? ok / toks.length : 0;

  // Show what the learner said
  $('#you').textContent = (source === 'voice' ? 'You: ' : 'Your answer: ') + txt;
  $('#you').hidden = false;

  // Paint token-level feedback when the English is visible
  if (!s._open && key !== 'recall') {
    $('#en').replaceChildren(...spans.flatMap(x => [x, ' ']));
  }

  if (mode === 'test') {
    testRes.push(acc);
    passedCurrent = true;
    $('#pCard').classList.add('card-ok');
    setStatus('Recorded', 'Moving to next...', 'ok');
    $('#bNext').disabled = false;
    autoNextTimer = setTimeout(advance, 1100);
    return;
  }

  let pass;
  if (s._open) {
    const t = clean(s.target || (s.words && s.words[0] && s.words[0].w) || '');
    const said = sw.some(w => same(w, t) || w.includes(t) || t.includes(w));
    pass = said && sw.length >= 3;
  } else {
    pass = acc >= 0.8 && !missedHidden;
  }

  round.total++;
  if (pass) {
    passedCurrent = true;
    $('#pCard').className = 'p-card card-ok';
    $('#typeInput').classList.remove('bad');
    $('#typeInput').classList.add('good');
    const last = i === Q.length - 1;
    setStatus(last ? 'Session complete ✓' : 'GOOD', last ? 'Great work!' : 'Moving to next...', 'ok');
    if (tries === 0) round.first = (round.first || 0) + 1;
    const dot = $$('.p-dot')[i]; if (dot) dot.className = 'p-dot done';
    award();
    if (isFinalStage(s)) markSeen(s.id);
    $('#bNext').disabled = false;
    $('#bSilentNext').disabled = false;
    if (mode === 'mistake' && isFinalStage(s) && s.id) {
      sb.from('mistakes').delete().eq('sentence_id', s.id).then(() => {});
    }
    autoNextTimer = setTimeout(advance, 1300);
  } else {
    $('#pCard').className = 'p-card card-bad';
    setStatus('TRY AGAIN', source === 'voice' ? 'Tap Try Again and speak clearly' : 'Check the sentence and try once more', 'bad');
    $('#typeInput').classList.remove('good');
    $('#typeInput').classList.add('bad');
    addMistake(s);
    tries++;
    if (tries >= 3) {
      $('#bNext').disabled = false;
      $('#bSilentNext').disabled = false;
      setStatus('TRY AGAIN', 'Or tap Next to skip this one', 'bad');
    } else if (source === 'voice' && autoMic) {
      $('#mic').classList.add('retry');
      $('#micIcon').innerHTML = SVG.retry;
      $('#micLbl').textContent = 'Try Again';
      autoNextTimer = setTimeout(() => { if (Q[i] === s && !rec && !passedCurrent) startListening(true); }, 1600);
    }
  }
}

function advance() {
  clearTimeout(autoNextTimer);
  stopSpeech();
  stopListening();
  i++;
  if (i >= Q.length) {
    return mode === 'test' ? finishTest() : finishRound();
  }
  renderQuestion();
}

async function finishTest() {
  const passed = testRes.filter(a => a >= 0.7).length;
  P.level = passed >= 4 ? 'Intermediate' : passed >= 2 ? 'Elementary' : 'Beginner';
  await saveP();
  closePracticeView();
  toast('Assessment complete. Level: ' + P.level);
}

function finishRound() {
  const scored = round.total || 1;
  const acc = (round.first || 0) / scored;
  const pct = Math.round(acc * 100);
  P.recent_acc = pct;

  let title = 'Session complete';
  let msg = `You got ${round.first || 0} of ${scored} scored steps right on the first try (${pct}%).`;

  if (mode === 'level') {
    const currentUnlocked = getUnlockedLevel();
    if (activeLevelNum === currentUnlocked) {
      const nextLv = currentUnlocked + 1;
      setUnlockedLevel(nextLv);
      P.round_count = Math.max(P.round_count || 0, activeLevelNum);
      title = `Level ${activeLevelNum} complete`;
      msg += ` Level ${nextLv} is now unlocked.`;
    }
  }

  if (mode === 'vocabq') {
    title = 'Vocabulary questions complete';
    msg = `You practised ${scored} step${scored === 1 ? '' : 's'} built from your saved words.`;
  }

  if (acc >= 0.9 && P.level !== 'Intermediate') {
    P.level = LV[LV.indexOf(P.level) + 1] || 'Intermediate';
  }

  saveP();
  updateUI();

  $('#doneTitle').textContent = title;
  $('#doneTxt').textContent = msg;
  $('#doneNext').hidden = mode !== 'level';
  $('#done').showModal();

  if (mode !== 'vocabq') genBackground();
}

/* =====================================================================
   WORD POPOVER
   ===================================================================== */
function ensureTipExBox() {
  let box = $('#tipEx');
  if (!box) {
    box = document.createElement('div');
    box.id = 'tipEx';
    box.style.cssText = 'margin-top:8px;padding-top:8px;border-top:1px solid rgba(128,128,128,0.22);font-size:12.5px;line-height:1.45;';
    $('#tip').appendChild(box);
  }
  return box;
}

function renderTipExamples(box, exList) {
  if (!Array.isArray(exList) || !exList.length) {
    box.innerHTML = '';
    box.hidden = true;
    return;
  }
  box.hidden = false;
  box.innerHTML = `<div style="font-size:11px;opacity:.65;margin-bottom:4px;font-weight:600;">Examples (tap to listen):</div>` +
    exList.slice(0, 2).map(x => `
      <div class="tip-ex-item" data-ex-en="${esc(x.en)}" style="margin-bottom:6px;cursor:pointer;">
        <div style="font-weight:500;">• ${esc(x.en)}</div>
        <div style="opacity:.78;font-size:12px;">${esc(x.bn || '')}</div>
      </div>
    `).join('');
  box.querySelectorAll('.tip-ex-item').forEach(item => {
    item.onclick = e => { e.stopPropagation(); speakEn(item.dataset.exEn, 0.95); };
  });
}

async function showWordTip(el, rawWord) {
  const s = Q[i];
  const k = clean(rawWord);
  if (!k) return;

  const tip = $('#tip');
  const exBox = ensureTipExBox();
  const rect = el.getBoundingClientRect();
  let cached = wordCache[k];
  let m = cached || (s.words || []).find(x => clean(x.w) === k);

  currentTipWord = { w: k, bn: m ? m.bn : '', pr: m ? m.pr : '', ex: s.en };

  $('#tipWord').textContent = k;
  $('#tipPron').textContent = m && m.pr ? m.pr : '';
  $('#tipBn').textContent = m && m.bn ? m.bn : (cfg('gk') ? 'Loading meaning...' : 'Add Gemini key in Settings for auto meanings');

  const saved = isSaved(k);
  $('#bTipSave').classList.toggle('saved', saved);
  $('#tipSaveTxt').textContent = saved ? 'Saved' : 'Save';

  if (cached && Array.isArray(cached.ex) && cached.ex.length) {
    renderTipExamples(exBox, cached.ex);
  } else if (cfg('gk')) {
    exBox.hidden = false;
    exBox.innerHTML = '<div style="font-size:12px;opacity:.65;">Loading usage examples...</div>';
  } else {
    exBox.hidden = true;
  }

  tip.hidden = false;
  const left = Math.max(12, Math.min(rect.left, window.innerWidth - 270));
  const top = rect.bottom + 180 > window.innerHeight ? Math.max(12, rect.top - 175) : rect.bottom + 8;
  tip.style.left = left + 'px';
  tip.style.top = top + 'px';

  if ((!cached || !Array.isArray(cached.ex) || !cached.ex.length) && cfg('gk')) {
    try {
      const res = await gem(`Give the Bengali meaning, Bengali-script pronunciation, and 2 short practical daily-use example sentences (with natural Bengali meaning) for the English word "${k}". Return JSON only: {"bn":"","pr":"","ex":[{"en":"","bn":""},{"en":"","bn":""}]}`);
      wordCache[k] = {
        bn: res.bn || (m && m.bn) || '',
        pr: res.pr || (m && m.pr) || '',
        ex: Array.isArray(res.ex) ? res.ex : []
      };
      L.setItem('wc', JSON.stringify(wordCache));
      if (currentTipWord && currentTipWord.w === k) {
        currentTipWord.bn = wordCache[k].bn;
        currentTipWord.pr = wordCache[k].pr;
        $('#tipPron').textContent = wordCache[k].pr || '';
        $('#tipBn').textContent = wordCache[k].bn || 'Meaning not found';
        renderTipExamples(exBox, wordCache[k].ex);
      }
    } catch (e) {
      if (!m) $('#tipBn').textContent = 'Could not fetch meaning';
      exBox.hidden = true;
    }
  }
}

/* =====================================================================
   GEMINI
   ===================================================================== */
async function gem(p) {
  const models = ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-3.6-flash', 'gemini-3.8-flash'];
  let lastErr = 'Gemini থেকে কোনো উত্তর আসেনি';

  for (const m of models) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent?key=${cfg('gk')}`;
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        const r = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: p }] }],
            generationConfig: { responseMimeType: 'application/json', temperature: 0.8 }
          })
        });
        const j = await r.json();

        if (!j.error) {
          const txt = j.candidates?.[0]?.content?.parts?.[0]?.text;
          if (!txt) throw new Error('Empty response');
          return JSON.parse(txt.replace(/```json|```/g, '').trim());
        }

        lastErr = `${m}: ${j.error.message}`;
        if (r.status === 503 || /high demand|overloaded|temporarily/i.test(j.error.message)) {
          await wait(1200);
          continue;
        }
        break;
      } catch (e) {
        lastErr = `${m}: ${e.message}`;
      }
    }
  }
  throw new Error(lastErr);
}

async function genBackground() {
  if (!cfg('gk') || gen || !sb) return;
  gen = true;
  try {
    const [{ data: m }, { data: existing }] = await Promise.all([
      sb.from('mistakes').select('sentences(en,topic)').limit(10),
      sb.from('sentences').select('en').order('id', { ascending: false }).limit(50)
    ]);

    const weak = (m || []).map(r => r.sentences).filter(Boolean);
    const avoidList = (existing || []).map(r => r.en);
    const avoidSet = new Set(avoidList.map(x => String(x).trim().toLowerCase()));

    const curLevel = (P && P.level) || 'Beginner';
    const recentAcc = (P && P.recent_acc) || 0;

    let difficultyGuide = 'Move the learner beyond basic English. Most sentences should be 9 to 14 words (maximum 16 words), with natural clauses (because, when, if, that, who, although, so that) and useful vocabulary the learner probably does not know yet.';
    if (recentAcc >= 85) {
      difficultyGuide = 'The learner is doing very well, so raise the challenge: 11 to 16 words per sentence, with conditionals, passive voice, relative clauses, reported speech and idiomatic phrasal verbs, while still sounding like real spoken English (never bookish).';
    } else if (recentAcc < 60) {
      difficultyGuide = 'Keep sentences comfortable to speak (8 to 11 words) and avoid long clauses, but STILL introduce new vocabulary and use at least 4 different tenses.';
    }

    // Every batch rotates through different tenses/structures and essential words.
    const focus = shuf(GRAMMAR_FOCUS).slice(0, 8);
    const vocab = shuf(ESSENTIAL_WORDS).slice(0, 30);

    const res = await gem(`You are a friendly Spoken English coach for a Bengali Class 11 student. The student already knows basic English, so plain sentences such as "I live in Dhaka" or "She is kind" are TOO EASY. The goal is real progress: new vocabulary, varied tenses and natural spoken structures that help in real conversations.
Last round accuracy: ${recentAcc}%.
DIFFICULTY & STYLE RULE: ${difficultyGuide}
GRAMMAR MIX: Across the 15 sentences use at least 8 different patterns from this list, and never use the same pattern more than twice: ${JSON.stringify(focus)}.
VOCABULARY RULE: Every sentence must contain 1-2 key words the student probably does NOT know yet (upper-elementary to intermediate words that are common in real conversation, not bookish or academic). Prefer words and phrases from this essential list: ${JSON.stringify(vocab)}. You may use other equally useful words. Never use very easy words (good, nice, happy, big, like, go, eat) as a key word.
Recently missed sentences to practice subtly: ${JSON.stringify(weak)}.
STRICT RULE: Do NOT repeat or closely paraphrase any of these existing sentences: ${JSON.stringify(avoidList)}.
Create 15 NEW, natural spoken English sentences: 5 labelled Beginner (8-11 words, new vocabulary, one clause), 5 labelled Elementary (10-13 words, a clear tense, modal or conditional pattern), 5 labelled Intermediate (12-16 words, complex structures). Use ONLY English and Bengali, never Hindi. Avoid apostrophes and contractions (write "do not", "I am").
Return ONLY a JSON array of 15 items. Each item: {"en":"sentence","bn":"natural Bengali meaning","hidden":["1-2 key words from en, lowercase, no punctuation, written exactly as in en"],"topic":"Self-Introduction|Talking to Friends|Asking Questions|Shopping|Daily Conversations|Work & Study|Travel & Directions|Health & Emergency|Opinions & Feelings","level":"Beginner|Elementary|Intermediate","words":[{"w":"EVERY hidden word, lowercase, exactly as it appears in en","bn":"Bengali meaning","pr":"Bengali-script pronunciation"}]}`);

    const arr = Array.isArray(res) ? res : (Array.isArray(res?.sentences) ? res.sentences : []);
    const rows = arr
      .filter(x => x && x.en && x.bn && !avoidSet.has(String(x.en).trim().toLowerCase()))
      .slice(0, 15)
      .map(x => ({
        en: String(x.en).trim(),
        bn: String(x.bn).trim(),
        hidden: Array.isArray(x.hidden) ? x.hidden.map(h => String(h).toLowerCase()) : [],
        topic: x.topic || 'Daily Conversations',
        level: LV.includes(x.level) ? x.level : curLevel,
        words: Array.isArray(x.words) ? x.words : []
      }));

    if (!rows.length) throw new Error('No valid new sentences returned');

    let added = 0;
    try { added = await saveSentences(rows); } catch (e) { throw new Error('Supabase: ' + (e.message || e)); }

    toast(`${added} new sentences added`);
  } catch (e) {
    console.warn('Background generation failed', e);
    toast('Error: ' + (e.message || 'Check Gemini key'));
  } finally {
    gen = false;
  }
}

/* =====================================================================
   TOPICS, MISTAKES, SAVED WORDS
   ===================================================================== */
async function loadTopics() {
  if (!sb) return openSettings();
  const el = $('#topicList');
  el.innerHTML = '<div class="sk"></div><div class="sk"></div>';
  const { data, error } = await sb.from('sentences').select('topic');
  if (error) return toast(error.message);
  const counts = {};
  data.forEach(r => { const t = r.topic || 'Daily Life'; counts[t] = (counts[t] || 0) + 1; });
  el.innerHTML = Object.entries(counts).map(([t, n]) => `
    <button class="topic-card" data-t="${esc(t)}">
      <span class="topic-icon">${SVG.topic}</span>
      <strong>${esc(t)}</strong>
      <small class="num">${n} sentences</small>
    </button>
  `).join('');
}

async function loadMistakes() {
  if (!sb) return;
  const el = $('#mistList');
  const { data, error } = await sb.from('mistakes').select('sentences(id,en,bn)').order('created_at', { ascending: false });
  if (error) return toast(error.message);
  const rows = data.map(r => r.sentences).filter(Boolean);
  $('#mistCount').textContent = `${rows.length} sentences to revise`;
  $('#bRevise').hidden = !rows.length;
  el.innerHTML = rows.length
    ? rows.map(s => `
        <div class="item-card">
          <div><strong>${esc(s.en)}</strong><p>${esc(s.bn)}</p></div>
          <button class="icon-btn sm" data-speak-en="${esc(s.en)}" aria-label="Listen">${SVG.speak}</button>
        </div>
      `).join('')
    : '<div class="empty-state">No mistakes recorded yet.</div>';
}

function renderSavedWords() {
  $('#savedCount').textContent = `${savedWords.length} saved words`;
  const el = $('#savedList');
  el.innerHTML = savedWords.length
    ? savedWords.map(item => `
        <div class="item-card">
          <div>
            <strong>${esc(item.w)} ${item.pr ? `<span class="muted-meta">(${esc(item.pr)})</span>` : ''}</strong>
            <p>${esc(item.bn || 'Saved word')}</p>
          </div>
          <div class="item-actions">
            <button class="icon-btn sm" data-speak-en="${esc(item.w)}" aria-label="Listen">${SVG.speak}</button>
            <button class="icon-btn sm" data-del-word="${esc(item.w)}" aria-label="Remove">${SVG.trash}</button>
          </div>
        </div>
      `).join('')
    : '<div class="empty-state">Tap any English word during practice to save it here.</div>';
  renderSyncStatus();
}

/* =====================================================================
   EVENT LISTENERS
   ===================================================================== */
$$('#bottomNav button').forEach(b => { b.onclick = () => showTab(b.dataset.tab); });
$('#bStartMain').onclick = () => startLevel(getUnlockedLevel());
$('#levelList').onclick = e => { const c = e.target.closest('.level-card'); if (c) startLevel(parseInt(c.dataset.level, 10)); };
$('#topicList').onclick = e => { const c = e.target.closest('.topic-card'); if (c) startTopicPractice(c.dataset.t); };

$('#segMistakes').onclick = () => {
  $('#segMistakes').classList.add('active'); $('#segSaved').classList.remove('active');
  $('#mistakePanel').hidden = false; $('#savedPanel').hidden = true;
};
$('#segSaved').onclick = () => {
  $('#segSaved').classList.add('active'); $('#segMistakes').classList.remove('active');
  $('#savedPanel').hidden = false; $('#mistakePanel').hidden = true;
  renderSavedWords();
};

$('#bRevise').onclick = startMistakePractice;
$('#bMakeQuestions').onclick = startVocabQuestions;
$('#bSyncNow').onclick = manualSync;

$('#vocab').onclick = e => {
  const spk = e.target.closest('[data-speak-en]'); if (spk) speakEn(spk.dataset.speakEn, 1);
  const del = e.target.closest('[data-del-word]');
  if (del) { toggleSaveWord({ w: del.dataset.delWord }); renderSavedWords(); }
};

$('#bClosePractice').onclick = closePracticeView;
$('#bSpeakBn').onclick = () => Q[i] && speakBn(Q[i].bn);
$('#bSpeakEn').onclick = () => Q[i] && speakEn(Q[i].en, 1);
$('#bSlowEn').onclick = () => Q[i] && speakEn(Q[i].en, 0.7);

$('#bNwSpeak').onclick = () => currentNwObj && speakEn(currentNwObj.w, 0.9);
$('#bNwSave').onclick = () => {
  if (!currentNwObj) return;
  const nowSaved = toggleSaveWord(currentNwObj);
  $('#bNwSave').classList.toggle('saved', nowSaved);
};

$('#bTipSpeak').onclick = e => { e.stopPropagation(); if (currentTipWord) speakEn(currentTipWord.w, 0.9); };
$('#bTipSave').onclick = e => {
  e.stopPropagation();
  if (!currentTipWord) return;
  const nowSaved = toggleSaveWord(currentTipWord);
  $('#bTipSave').classList.toggle('saved', nowSaved);
  $('#tipSaveTxt').textContent = nowSaved ? 'Saved' : 'Save';
};

$('#bHint').onclick = () => {
  const s = Q[i]; if (!s) return;
  const blanks = $$('.blank');
  blanks.forEach(b => {
    const k = b.dataset.k || '';
    b.textContent = (k[0] || '') + '_'.repeat(Math.max(0, Math.min(k.length - 1, 5))) + (b.dataset.p || '');
    b.classList.add('revealed');
  });
  const clue = (s.words || []).filter(x => x && x.bn).slice(0, 3).map(x => `${x.w} = ${x.bn}`).join(' · ');
  setStatus('Hint', clue || 'First letters revealed');
};

$('#mic').onclick = () => startListening();
$('#bStop').onclick = stopListening;
$('#bNext').onclick = () => { if (passedCurrent || tries >= 3) advance(); };
$('#bSilentNext').onclick = () => { if (passedCurrent || tries >= 3) advance(); };
$('#learnCta').onclick = () => { if (stageKey(Q[i]) === 'learn') advance(); };

/* Silent mode */
$('#bSilent').onclick = () => {
  silentMode = !silentMode;
  L.setItem('silent_mode', silentMode ? '1' : '0');
  if (silentMode) { stopListening(); stopSpeech(); }
  applySilentMode();
  toast(silentMode ? 'Silent mode on — type or tap word tiles' : 'Voice mode on');
};
$('#bSilentOff').onclick = () => {
  silentMode = false;
  L.setItem('silent_mode', '0');
  applySilentMode(false);
  toast('Voice mode on');
};
$('#silentPanel').querySelectorAll('.silent-tab').forEach(t => {
  t.onclick = () => switchSilentTab(t.dataset.sm);
});
$('#bTypeCheck').onclick = submitTyped;
$('#typeInput').addEventListener('keydown', e => {
  if (e.key === 'Enter') { e.preventDefault(); submitTyped(); }
});
$('#bBuildCheck').onclick = submitBuild;
$('#bBuildClear').onclick = () => { buildAnswer = []; paintBuild(); };

/* Settings */
$('#bRetake').onclick = () => sb ? startTest() : openSettings();
$('#bSet').onclick = openSettings;
$('#closeCfg').onclick = () => $('#settings').close();
$('#saveCfg').onclick = () => {
  const oldU = cfg('su'), oldK = cfg('sk');
  L.setItem('gk', $('#kG').value.trim());
  L.setItem('su', $('#kU').value.trim());
  L.setItem('sk', $('#kA').value.trim());
  L.setItem('sheet_url', $('#kSheet').value.trim());
  L.setItem('sheet_auto', $('#kAutoSync').checked ? '1' : '0');
  $('#settings').close();
  if (cfg('su') !== oldU || cfg('sk') !== oldK) {
    location.reload();
  } else {
    toast('Settings saved');
    renderSyncStatus();
  }
};

$('#bTestSheet').onclick = async () => {
  const url = $('#kSheet').value.trim();
  if (!url) { $('#sheetTestMsg').textContent = 'Paste your Web App URL first'; return; }
  L.setItem('sheet_url', url);
  L.setItem('sheet_auto', $('#kAutoSync').checked ? '1' : '0');
  const pending = savedWords.filter(x => !x.synced);
  $('#sheetTestMsg').textContent = 'Sending…';
  try {
    if (!pending.length) {
      // Send a single test row so the connection can be verified.
      await postToSheet([{ w: '__test__', bn: 'sync test', pr: '', ex: 'Connection test from Speak Easy', at: new Date().toISOString() }]);
      $('#sheetTestMsg').textContent = 'Connected ✓ (test row added)';
    } else {
      const res = await syncWords(pending);
      $('#sheetTestMsg').textContent = `Connected ✓ ${res && res.added != null ? res.added + ' row(s) added' : pending.length + ' word(s) sent'}`;
    }
    renderSyncStatus();
  } catch (e) {
    $('#sheetTestMsg').textContent = 'Failed: ' + (e.message || 'check deployment access');
  }
};

$('#doneHome').onclick = () => { $('#done').close(); closePracticeView(); };
$('#doneNext').onclick = () => { $('#done').close(); startLevel(getUnlockedLevel()); };

document.addEventListener('click', e => {
  if (!e.target.closest('.w') && !e.target.closest('#tip')) $('#tip').hidden = true;
});

if ('speechSynthesis' in window) {
  speechSynthesis.onvoiceschanged = () => speechSynthesis.getVoices();
}

$('#bNwEye').onclick = () => {
  const o = $('#newWordBox').classList.toggle('open');
  $('#bNwEye').innerHTML = o ? SVG.eyeOff : SVG.eye;
  $('#bNwEye').setAttribute('aria-label', o ? 'Hide word' : 'Show word');
};

function paintAutoMic() {
  $('#bAutoMic').classList.toggle('on', autoMic);
  $('#bAutoMic').setAttribute('aria-pressed', String(autoMic));
}
$('#bAutoMic').onclick = () => {
  autoMic = !autoMic;
  L.setItem('auto_mic', autoMic ? '1' : '0');
  paintAutoMic();
  toast(autoMic ? 'Auto mic on' : 'Auto mic off');
};
paintAutoMic();

document.addEventListener('click', () => { getCtx(); }, true);
document.addEventListener('click', () => { try { speechSynthesis.speak(new SpeechSynthesisUtterance('')); } catch (e) {} }, { once: true });

/* Saves sentences that are not in the table yet, 20 rows at a time.
   Checks existing rows first, so it never depends on a unique constraint.
   If the table rejects the new topic names, it retries with the 5 original topics. */
const LEGACY_TOPICS = ['Self-Introduction', 'Talking to Friends', 'Asking Questions', 'Shopping', 'Daily Conversations'];
async function saveSentences(rows) {
  const { data: have, error: e0 } = await sb.from('sentences').select('en').limit(5000);
  if (e0) throw e0;
  const exist = new Set((have || []).map(r => String(r.en).trim().toLowerCase()));
  const fresh = rows.filter(r => !exist.has(String(r.en).trim().toLowerCase()));
  let added = 0;
  for (let k = 0; k < fresh.length; k += 20) {
    const chunk = fresh.slice(k, k + 20);
    let { error } = await sb.from('sentences').insert(chunk);
    if (error) {
      const mapped = chunk.map(r => ({ ...r, topic: LEGACY_TOPICS.includes(r.topic) ? r.topic : 'Daily Conversations' }));
      ({ error } = await sb.from('sentences').insert(mapped));
    }
    if (error) throw error;
    added += chunk.length;
  }
  return added;
}

/* One-time upload of the new harder sentences to Supabase (skips duplicates). */
async function upgradeLibrary() {
  if (!sb || sb.__local || L.getItem('seed_v' + SEED_VERSION) === '1') return;
  try {
    const rows = SEED.map(s => ({ en: s.en, bn: s.bn, hidden: s.hidden, topic: s.topic, level: s.level, words: s.words }));
    const added = await saveSentences(rows);
    L.setItem('seed_v' + SEED_VERSION, '1');
    toast(added ? `${added} new harder sentences added` : 'New sentences are already in your library');
  } catch (e) {
    console.warn('Library upgrade failed', e);
    toast('Could not add new sentences: ' + ((e && e.message) || e));
  }
}

/* =====================================================================
   BOOT
   ===================================================================== */
async function boot() {
  showTab('home');
  updateUI();
  renderSyncStatus();

  if (!cfg('su') || !cfg('sk')) {
    // Offline mode: everything works from the built-in library.
    sb = localClient();
    try {
      await loadProfile();
      toast('Offline mode · using built-in sentence library');
    } catch (e) {
      toast('Could not start: ' + (e.message || e));
    }
    if (cfg('sheet_auto') === '1' && cfg('sheet_url')) {
      const pending = savedWords.filter(x => !x.synced);
      if (pending.length) syncWords(pending).catch(() => {});
    }
    return;
  }

  try {
    sb = supabase.createClient(cfg('su'), cfg('sk'));
    await loadProfile();
    upgradeLibrary();
    if (cfg('sheet_auto') === '1' && cfg('sheet_url')) {
      const pending = savedWords.filter(x => !x.synced);
      if (pending.length) syncWords(pending).catch(() => {});
    }
  } catch (e) {
    toast('Supabase connection error: ' + (e.message || e));
  }
}

boot();
