import { SecondBrainDatabase } from '@/lib/db/dexie';
import { DEMO_DB_NAME, setDemoMode } from '@/lib/demoMode';
import { addJalaliDays, getTodayJalaliKey } from '@/lib/jalali';
import type { Box, EventItem, FocusSession, Note, Tag, Task } from '@/types/models';

/**
 * A demo workspace for screenshots and videos.
 *
 * It lives in its own database, so nothing here can mix with the person's real
 * tasks and notes. Entering rebuilds it from scratch (a demo should always look
 * the same), and leaving simply points the app back at the real database.
 */

const today = getTodayJalaliKey();
const day = (offset: number) => addJalaliDays(today, offset);

/** An ISO timestamp `offset` days from now, for created/updated stamps. */
const isoDay = (offset: number) => {
  const date = new Date();
  date.setDate(date.getDate() + offset);
  date.setHours(9, 30, 0, 0);
  return date.toISOString();
};

const TAG_WORK = 'demo-tag-work';
const TAG_PERSONAL = 'demo-tag-personal';
const TAG_HEALTH = 'demo-tag-health';
const TAG_LEARN = 'demo-tag-learn';
const TAG_HOME = 'demo-tag-home';

const NOTE_MEETING = 'demo-note-meeting';
const NOTE_IDEA = 'demo-note-idea';
const NOTE_BOOK = 'demo-note-book';
const NOTE_LAUNCH = 'demo-note-launch';

const TAGS: Tag[] = [
  {
    id: TAG_WORK,
    name: 'کاری',
    description: 'کارهای دفتر، مشتری و پروژه‌ها',
    color: 'slate',
    pinned: true,
    source: 'manual',
    created_at: isoDay(-320),
    updated_at: isoDay(-12),
  },
  {
    id: TAG_PERSONAL,
    name: 'شخصی',
    description: 'خانواده، دوستان و کارهای خودم',
    color: 'amber',
    source: 'manual',
    created_at: isoDay(-320),
    updated_at: isoDay(-30),
  },
  {
    id: TAG_HEALTH,
    name: 'سلامت',
    description: 'ورزش، خواب و تغذیه',
    color: 'lime',
    pinned: true,
    source: 'manual',
    created_at: isoDay(-300),
    updated_at: isoDay(-7),
  },
  {
    id: TAG_LEARN,
    name: 'یادگیری',
    description: 'کتاب، دوره و تمرین',
    color: 'coral',
    source: 'manual',
    created_at: isoDay(-280),
    updated_at: isoDay(-20),
  },
  {
    id: TAG_HOME,
    name: 'خانه',
    description: 'خرید، نظافت و کارهای خانه',
    color: 'rose',
    source: 'manual',
    created_at: isoDay(-260),
    updated_at: isoDay(-9),
  },
];

const BOXES: Box[] = [
  {
    id: 'demo-box-product',
    title: 'راه‌اندازی نسخه ۲ باکس',
    kind: 'project',
    status: 'active',
    image: 'Box 1.png',
    icon: 'RiRocketLine',
    description: 'طرح‌ریزی، طراحی و انتشار نسخه دوم محصول',
    progress_mode: 'auto',
    order: 0,
    board_columns: [
      { id: 'later', title: 'بعداً', color: 'gray' },
      { id: 'doing', title: 'در حال انجام', color: 'blue' },
      { id: 'done', title: 'انجام شد', color: 'green', is_done: true },
    ],
    created_at: isoDay(-90),
    updated_at: isoDay(-2),
  },
  {
    id: 'demo-box-books',
    title: 'کتاب‌های امسال',
    kind: 'goal',
    status: 'active',
    image: 'Box 3.png',
    icon: 'RiBookOpenLine',
    description: '۲۴ کتاب تا پایان سال',
    progress_mode: 'manual',
    manual_progress: 46,
    order: 1,
    created_at: isoDay(-310),
    updated_at: isoDay(-15),
  },
  {
    id: 'demo-box-health',
    title: 'سلامت و ورزش',
    kind: 'project',
    status: 'active',
    image: 'Box 5.png',
    icon: 'RiHeartPulseLine',
    description: 'روتین هفتگی ورزش و خواب منظم',
    progress_mode: 'auto',
    order: 2,
    created_at: isoDay(-250),
    updated_at: isoDay(-1),
  },
];

const NOTES: Note[] = [
  {
    id: NOTE_MEETING,
    entry_id: null,
    box_id: 'demo-box-product',
    type: 'note',
    title: 'خلاصه جلسه تیم محصول',
    icon: '📝',
    date_key: day(0),
    body: [
      'جلسه با مینا، سامان و رضا — ۴۵ دقیقه',
      '',
      'تصمیم‌ها:',
      '• صفحه پرداخت اولویت اول نسخه ۲ است. سامان سه حالت (موفق، خطای کارت، در انتظار تأیید) را تا پنج‌شنبه می‌بندد.',
      '• دکمه «امروز» در فهرست کارها باید با یک کلیک باز شود. رضا زمان بارگذاری را اندازه می‌گیرد.',
      '• تست داخلی ده روز قبل از انتشار، با پنج نفر از تیم پشتیبانی.',
      '',
      'باز مانده:',
      '• بودجه تبلیغات هنوز تأیید نشده. پیگیری با مینا، جلسه بعد سه‌شنبه ساعت ۱۱:۰۰.',
    ].join('\n'),
    tag_ids: [TAG_WORK],
    created_at: isoDay(0),
    updated_at: isoDay(0),
  },
  {
    id: NOTE_IDEA,
    entry_id: null,
    type: 'idea',
    title: 'ایده: حالت تمرکز با صدای باران',
    icon: '💡',
    date_key: day(-2),
    body: [
      'تایمر تمرکز که در پایان با یک نفس آرام تمام شود، نه با زنگ تیز.',
      'هم‌زمان یک لایه صدای محیط پخش شود (باران یا کافه) و شدتش با پیشرفت تایمر کم شود.',
      'برای هفته بعد: نیم‌ساعت تست با سه نفر. اگر کسی صدا را خاموش کرد، پیش‌فرض خاموش شود.',
    ].join('\n'),
    tag_ids: [TAG_WORK],
    pinned: true,
    created_at: isoDay(-2),
    updated_at: isoDay(-1),
  },
  {
    id: NOTE_BOOK,
    entry_id: null,
    box_id: 'demo-box-books',
    type: 'note',
    title: 'یادداشت کتاب: عادت‌های اتمی — فصل ۳ و ۴',
    icon: '📚',
    date_key: day(-6),
    body: [
      'هایلایت‌ها (صفحه ۴۷ تا ۷۲):',
      '',
      '۱. «هدف مسیر را می‌گوید، سیستم پیشرفت را.» — ص ۵۱',
      '۲. «عادت خوب را آسان کن، عادت بد را سخت.» — ص ۶۳',
      '۳. هویت مهم‌تر از نتیجه است: «کسی که ورزش می‌کند»، نه «کسی که می‌خواهد وزن کم کند». — ص ۷۰',
      '',
      'تمرین این هفته: کفش ورزش را کنار در بگذارم تا صبح پیاده‌روی سخت نباشد.',
    ].join('\n'),
    tag_ids: [TAG_LEARN, TAG_PERSONAL],
    created_at: isoDay(-6),
    updated_at: isoDay(-5),
  },
  {
    id: NOTE_LAUNCH,
    entry_id: null,
    box_id: 'demo-box-product',
    type: 'note',
    title: 'چک‌لیست انتشار نسخه ۲',
    icon: '🚀',
    date_key: day(4),
    body: [
      '- [x] طرح نهایی صفحه پرداخت — سامان',
      '- [x] تست جریان ساخت حساب با ایمیل واقعی',
      '- [x] متن صفحه تغییرات نسخه ۲',
      '- [ ] ضبط ویدیوی معرفی (۶۰ ثانیه)',
      '- [ ] ایمیل به ۴۲۰ کاربر فعلی',
      '- [ ] بررسی صفحه پرداخت در حالت دمو',
    ].join('\n'),
    tag_ids: [TAG_WORK],
    created_at: isoDay(-4),
    updated_at: isoDay(0),
  },
  {
    id: 'demo-note-journal',
    entry_id: null,
    type: 'note',
    title: 'سه چیز خوب امروز',
    icon: '🌿',
    date_key: day(0),
    body: [
      '۱. ساعت ۶:۴۰ بیدار شدم و ۳۰ دقیقه پیاده‌روی کردم. هوا سرد بود، خیابان خالی.',
      '۲. طرح صفحه پرداخت بالاخره جمع شد. فقط حالت خطای کارت مانده.',
      '۳. شام با خانواده، بدون گوشی روی میز. از دیروز بهتر بود.',
    ].join('\n'),
    tag_ids: [TAG_PERSONAL, TAG_HEALTH],
    created_at: isoDay(0),
    updated_at: isoDay(0),
  },
  {
    id: 'demo-note-shopping',
    entry_id: null,
    type: 'note',
    title: 'فهرست خرید هفته',
    icon: '🛒',
    date_key: day(1),
    body: [
      'نان سنگک — ۲ عدد',
      'پنیر لیقوان — ۲۵۰ گرم',
      'گوجه و خیار — ۱ کیلو',
      'قهوه دانه — ۵۰۰ گرم (همان نوع قبلی)',
      'شامپو بچه — ۱ عدد',
      'باتری ریموت — سایز AAA',
    ].join('\n'),
    tag_ids: [TAG_HOME],
    created_at: isoDay(-1),
    updated_at: isoDay(-1),
  },
  {
    id: 'demo-note-trip',
    entry_id: null,
    type: 'note',
    title: 'برنامه سفر نوروز',
    icon: '🏔️',
    date_key: day(42),
    body: [
      'مقصد: کاشان و ابیانه — سه شب، ۲۲ تا ۲۵ فروردین.',
      '',
      '• اقامتگاه: خانه‌باغ در ابیانه. بیعانه ۳ میلیون پرداخت شد، شماره پیگیری در پیامک.',
      '• بلیت قطار تهران تا کاشان، دو نفر، رفت ساعت ۷ صبح.',
      '• ماشین برای جاده ابیانه، دو روز.',
      '• دوربین، دو باتری و کارت حافظه ۶۴.',
    ].join('\n'),
    tag_ids: [TAG_PERSONAL],
    created_at: isoDay(-10),
    updated_at: isoDay(-3),
  },
  {
    id: 'demo-note-retro',
    entry_id: null,
    type: 'note',
    title: 'بازنگری هفته گذشته',
    icon: '🔁',
    date_key: day(-7),
    body: [
      'چه چیزی خوب پیش رفت؟ صبح‌ها ۴ روز از ۵ روز، ۵۰ دقیقه بدون وقفه.',
      'چه چیزی سخت بود؟ دو جلسه بعدازظهر برنامه روز را جابه‌جا کرد.',
      'عددهای هفته: ۱۴ کار بسته شد، ۳ کار عقب افتاد، ۶ ساعت تمرکز.',
      'قدم هفته بعد: جلسه فقط روزهای زوج. کارهای عقب‌افتاده شنبه صبح.',
    ].join('\n'),
    tag_ids: [TAG_WORK],
    created_at: isoDay(-7),
    updated_at: isoDay(-7),
  },
  {
    id: 'demo-note-client',
    entry_id: null,
    box_id: 'demo-box-product',
    type: 'note',
    title: 'تماس با آریا درباره فاکتور آذر',
    icon: '☎️',
    date_key: day(-1),
    body: [
      'با خانم موسوی، واحد مالی شرکت آریا صحبت کردم.',
      '',
      '• فاکتور آذر با شماره ۲۴۱۰ را دوباره بفرست. نسخه قبلی به دستشان نرسیده.',
      '• پرداخت ۳۰ روزه از تاریخ فاکتور است، نه از تاریخ تحویل.',
      '• برای قرارداد سال بعد، جلسه اوایل بهمن، با مدیر فنی.',
      '',
      'داخلی: ۲۱۴',
    ].join('\n'),
    tag_ids: [TAG_WORK],
    created_at: isoDay(-1),
    updated_at: isoDay(-1),
  },
  {
    id: 'demo-note-bug',
    entry_id: null,
    type: 'idea',
    title: 'باگ: تایمر تمرکز بعد از قفل صفحه صفر می‌شود',
    icon: '🐞',
    date_key: day(-2),
    body: [
      'گزارش کاربر: وقتی تایمر تمرکز در حال اجراست و صفحه قفل می‌شود، بعد از باز شدن، تایمر روی صفر برمی‌گردد.',
      '',
      'بازتولید: اندروید ۱۴، تایمر ۵۰ دقیقه، قفل صفحه دو دقیقه.',
      'حدس: وضعیت تایمر فقط در حافظه است و ذخیره نمی‌شود.',
    ].join('\n'),
    tag_ids: [TAG_WORK],
    created_at: isoDay(-2),
    updated_at: isoDay(-2),
  },
  {
    id: 'demo-note-link',
    entry_id: null,
    type: 'link',
    title: 'مقاله: جدول زمانی سازنده و مدیر',
    icon: '🔗',
    date_key: day(-5),
    body: 'https://www.paulgraham.com/makersschedule.html',
    description: 'چرا یک جلسه وسط روز نصف روز برنامه‌نویس را می‌گیرد.',
    tag_ids: [TAG_LEARN],
    created_at: isoDay(-5),
    updated_at: isoDay(-5),
  },
];

type DemoTaskInput = Partial<Omit<Task, 'created_at' | 'updated_at'>> & { title: string };
type DemoTaskExtra = Omit<DemoTaskInput, 'title'>;

let taskSequence = 0;

const buildTask = (input: DemoTaskInput, createdOffset = -20, updatedOffset = 0): Task => {
  taskSequence += 1;
  return {
    entry_id: null,
    status: 'open',
    time_of_day: 'anytime',
    priority: 2,
    tag_ids: [TAG_WORK],
    subtasks: [],
    ...input,
    id: `demo-task-${taskSequence}`,
    created_at: isoDay(createdOffset),
    updated_at: isoDay(updatedOffset),
  };
};

/** A task that was finished on the day it was due. */
const finishedTask = (title: string, offset: number, extra: DemoTaskExtra = {}): Task =>
  buildTask(
    {
      time_of_day: 'day',
      ...extra,
      title,
      status: 'done',
      due_date: day(offset),
      done_dates: [day(offset)],
    },
    offset - 6,
    offset
  );

const TASKS: Task[] = [
  // امروز — روز اصلی برای عکس گرفتن
  buildTask(
    {
      title: 'بررسی بازخورد کاربران و جمع‌بندی',
      description:
        'سه مصاحبه آخر را مرور کن: مینا، سعید و کاربر شرکت آریا. دنبال دو نکته‌ای بگرد که هر سه گفته‌اند.',
      time_of_day: 'morning',
      priority: 3,
      due_date: day(0),
      due_time: '09:30',
      duration_minutes: 45,
      box_id: 'demo-box-product',
      board_column_id: 'doing',
      tag_ids: [TAG_WORK],
      subtasks: [
        { id: 'demo-subtask-1', title: 'گوش دادن به ضبط مصاحبه اول', done: true },
        { id: 'demo-subtask-2', title: 'نوشتن دو نکته مشترک', done: false },
      ],
      linked_note_ids: [NOTE_MEETING],
    },
    -6,
    0
  ),
  buildTask({
    title: 'جلسه هفتگی تیم محصول',
    description: 'دستور جلسه: بازبینی صفحه پرداخت و زمان تست داخلی. گزارش پیشرفت با مینا.',
    time_of_day: 'morning',
    priority: 2,
    due_date: day(0),
    due_time: '11:00',
    duration_minutes: 60,
    box_id: 'demo-box-product',
    tag_ids: [TAG_WORK],
    linked_note_ids: [NOTE_MEETING],
    location: 'اتاق جلسه — طبقه سوم',
  }),
  buildTask(
    {
      title: 'نوشتن طرح اولیه صفحه پرداخت',
      description: 'سه حالت: موفق، خطای کارت و در انتظار تأیید. فایل طراحی را برای سامان بفرست.',
      time_of_day: 'day',
      priority: 3,
      due_date: day(0),
      duration_minutes: 120,
      box_id: 'demo-box-product',
      board_column_id: 'doing',
      tag_ids: [TAG_WORK],
    },
    -4,
    0
  ),
  buildTask(
    {
      title: 'پاسخ به ایمیل‌های دیروز',
      description: '۱۲ ایمیل باز مانده. دو تای اول از مشتری‌های قدیمی است، اول آن‌ها.',
      time_of_day: 'morning',
      priority: 1,
      due_date: day(0),
      duration_minutes: 30,
      tag_ids: [TAG_WORK],
    },
    -3,
    0
  ),
  finishedTask('پیاده‌روی ۳۰ دقیقه‌ای صبحگاهی', 0, {
    time_of_day: 'morning',
    priority: 1,
    tag_ids: [TAG_HEALTH],
    duration_minutes: 30,
  }),
  finishedTask('مطالعه فصل سوم کتاب طراحی', 0, {
    time_of_day: 'evening',
    priority: 2,
    tag_ids: [TAG_LEARN],
    duration_minutes: 40,
    box_id: 'demo-box-books',
  }),
  finishedTask('مرتب کردن میز کار', 0, {
    time_of_day: 'anytime',
    priority: 1,
    tag_ids: [TAG_HOME],
  }),
  buildTask({
    title: 'تماس با خانواده',
    description: 'درباره سفر نوروز و کارت بانکی مامان بپرس.',
    time_of_day: 'evening',
    priority: 2,
    due_date: day(0),
    due_time: '20:30',
    tag_ids: [TAG_PERSONAL],
  }),

  // روزهای گذشته این ماه — تقویم را پر نگه می‌دارد
  finishedTask('بازبینی طرح‌های صفحه اصلی', -1, { time_of_day: 'morning', priority: 3, tag_ids: [TAG_WORK] }),
  finishedTask('خرید هفتگی خانه', -1, { time_of_day: 'evening', priority: 1, tag_ids: [TAG_HOME] }),
  finishedTask('تمرین کششی و حرکات کمر', -1, { time_of_day: 'morning', priority: 1, tag_ids: [TAG_HEALTH] }),
  finishedTask('نوشتن گزارش هفتگی تیم', -2, { time_of_day: 'day', priority: 2, tag_ids: [TAG_WORK], box_id: 'demo-box-product' }),
  finishedTask('پاسخ به تیکت‌های پشتیبانی', -2, { priority: 2, tag_ids: [TAG_WORK] }),
  finishedTask('جلسه بازبینی با تیم طراحی', -3, { time_of_day: 'morning', priority: 3, tag_ids: [TAG_WORK] }),
  finishedTask('به‌روزرسانی مستندات محصول', -3, { time_of_day: 'day', priority: 2, tag_ids: [TAG_WORK], box_id: 'demo-box-product' }),
  finishedTask('برنامه‌ریزی هفته', -4, { time_of_day: 'morning', priority: 2, tag_ids: [TAG_WORK] }),
  finishedTask('رفتن به باشگاه', -4, { time_of_day: 'evening', priority: 2, tag_ids: [TAG_HEALTH] }),
  finishedTask('پیگیری سفارش چاپ', -5, { time_of_day: 'day', priority: 1, tag_ids: [TAG_WORK] }),
  finishedTask('مطالعه ۲۰ صفحه کتاب', -5, { time_of_day: 'evening', priority: 1, tag_ids: [TAG_LEARN], box_id: 'demo-box-books' }),
  finishedTask('تمیز کردن آشپزخانه', -6, { time_of_day: 'day', priority: 1, tag_ids: [TAG_HOME] }),
  finishedTask('آماده کردن اسلاید ارائه', -8, { time_of_day: 'day', priority: 3, tag_ids: [TAG_WORK], box_id: 'demo-box-product' }),
  finishedTask('دویدن سبک در پارک', -9, { time_of_day: 'morning', priority: 2, tag_ids: [TAG_HEALTH] }),
  finishedTask('بازبینی بودجه ماه', -11, { time_of_day: 'day', priority: 1, tag_ids: [TAG_PERSONAL] }),
  finishedTask('تماس با مشتری قدیمی', -13, { time_of_day: 'day', priority: 2, tag_ids: [TAG_WORK] }),
  finishedTask('خرید هدیه تولد', -16, { time_of_day: 'day', priority: 2, tag_ids: [TAG_PERSONAL] }),
  finishedTask('جلسه یک‌به‌یک با مینا', -19, { time_of_day: 'morning', priority: 2, tag_ids: [TAG_WORK] }),
  finishedTask('پرداخت قبض‌ها', -22, { time_of_day: 'day', priority: 1, tag_ids: [TAG_HOME] }),
  finishedTask('مرور اهداف ماه', -25, { time_of_day: 'day', priority: 3, tag_ids: [TAG_PERSONAL] }),
  finishedTask('نصب قفسه دیواری', -28, { time_of_day: 'day', priority: 1, tag_ids: [TAG_HOME] }),

  // کارهای عقب‌افتاده — بنر «عقب‌افتاده» و رنگ بحرانی را نشان می‌دهد
  buildTask(
    {
      title: 'فرستادن فاکتور آذر به شرکت آریا',
      description: 'فاکتور شماره ۲۴۱۰ با سربرگ جدید. نسخه قبلی به دست واحد مالی نرسیده.',
      time_of_day: 'morning',
      priority: 3,
      due_date: day(-3),
      duration_minutes: 20,
      tag_ids: [TAG_WORK],
      box_id: 'demo-box-product',
      board_column_id: 'doing',
      linked_note_ids: ['demo-note-client'],
    },
    -9,
    -3
  ),
  buildTask(
    {
      title: 'تمدید دامنه و گواهی SSL سایت',
      description: 'دامنه آخر ماه منقضی می‌شود. تمدید دو ساله تخفیف دارد.',
      time_of_day: 'day',
      priority: 3,
      due_date: day(-9),
      duration_minutes: 15,
      tag_ids: [TAG_WORK],
    },
    -30,
    -9
  ),
  buildTask(
    {
      title: 'فرستادن فایل‌های نهایی به چاپخانه',
      description: 'کاتالوگ ۱۶ صفحه‌ای. PDF با فونت‌های پیوست‌شده و رنگ CMYK.',
      time_of_day: 'day',
      priority: 3,
      due_date: day(-2),
      due_time: '14:00',
      duration_minutes: 30,
      tag_ids: [TAG_WORK],
      box_id: 'demo-box-product',
      board_column_id: 'doing',
      subtasks: [
        { id: 'demo-subtask-10', title: 'تبدیل رنگ‌ها به CMYK', done: true },
        { id: 'demo-subtask-11', title: 'پیوست کردن فونت‌ها', done: false },
        { id: 'demo-subtask-12', title: 'گرفتن تأیید نهایی سامان', done: false },
      ],
    },
    -8,
    -2
  ),
  buildTask(
    {
      title: 'پاسخ به پیام علی درباره قرارداد',
      description: 'بند ۴ درباره مالکیت کد روشن نیست. تا روشن نشود امضا نکن.',
      time_of_day: 'evening',
      priority: 2,
      due_date: day(-1),
      due_time: '18:00',
      tag_ids: [TAG_WORK],
    },
    -6,
    -1
  ),
  buildTask(
    {
      title: 'رزرو نوبت سرویس خودرو',
      description: 'کیلومتر به ۹۵ هزار رسیده. روغن و لنت ترمز.',
      priority: 2,
      due_date: day(-6),
      tag_ids: [TAG_PERSONAL],
      location: 'تعمیرگاه خیابان ولیعصر',
    },
    -14,
    -6
  ),
  buildTask(
    {
      title: 'پیگیری بیمه تکمیلی',
      description: 'کپی مدارک را دوباره بفرست و شماره پیگیری بگیر.',
      time_of_day: 'day',
      priority: 1,
      due_date: day(-14),
      tag_ids: [TAG_PERSONAL],
    },
    -40,
    -14
  ),

  // روزهای پیش‌رو — «پیش‌رو» و نمای هفته را زنده می‌کند
  buildTask({ title: 'ارسال طرح نهایی به مشتری', time_of_day: 'morning', priority: 3, due_date: day(1), due_time: '10:00', duration_minutes: 60, tag_ids: [TAG_WORK], box_id: 'demo-box-product', board_column_id: 'doing' }),
  buildTask({ title: 'ورزش صبحگاهی', time_of_day: 'morning', priority: 2, due_date: day(1), duration_minutes: 45, tag_ids: [TAG_HEALTH] }),
  buildTask({ title: 'نوشتن متن ویدیوی معرفی', time_of_day: 'day', priority: 3, due_date: day(2), duration_minutes: 90, tag_ids: [TAG_WORK], box_id: 'demo-box-product', board_column_id: 'doing' }),
    buildTask({
    title: 'پیدا کردن قیمت هاست و دامنه جدید',
    description: 'سه سرویس را مقایسه کن: قیمت سالانه، پشتیبانی فارسی و محل سرور.',
    tag_ids: [TAG_WORK],
  }),
  buildTask({
    title: 'نوشتن پیش‌نویس معرفی برای خبرنامه',
    description: 'سه پاراگراف: چه چیزی ساخته شد، برای چه کسی، و چطور شروع کند.',
    tag_ids: [TAG_WORK],
  }),
  buildTask({
    title: 'جلسه با تیم بازاریابی', time_of_day: 'morning', priority: 2, due_date: day(3), due_time: '11:30', tag_ids: [TAG_WORK] }),
  buildTask({ title: 'تست جریان پرداخت', time_of_day: 'day', priority: 3, due_date: day(3), duration_minutes: 50, tag_ids: [TAG_WORK], box_id: 'demo-box-product', board_column_id: 'later' }),
  buildTask({ title: 'خرید هدیه و کارت تولد', time_of_day: 'evening', priority: 2, due_date: day(4), tag_ids: [TAG_PERSONAL] }),
  buildTask({ title: 'بازبینی نهایی چک‌لیست انتشار', time_of_day: 'day', priority: 3, due_date: day(5), duration_minutes: 40, tag_ids: [TAG_WORK], box_id: 'demo-box-product', linked_note_ids: [NOTE_LAUNCH] }),
  buildTask({ title: 'مطالعه نصف کتاب جدید', time_of_day: 'evening', priority: 1, due_date: day(6), tag_ids: [TAG_LEARN], box_id: 'demo-box-books' }),
  buildTask({ title: 'پیگیری قرارداد همکاری', time_of_day: 'day', priority: 2, due_date: day(9), tag_ids: [TAG_WORK] }),
  buildTask({ title: 'حضور در رویداد طراحی', time_of_day: 'day', priority: 2, due_date: day(12), due_time: '17:00', location: 'خانه هنرمندان' }),
  buildTask({ title: 'بازبینی سه ماهه محصول', time_of_day: 'day', priority: 3, due_date: day(20), tag_ids: [TAG_WORK], box_id: 'demo-box-product' }),
  buildTask({ title: 'رزرو بلیت سفر نوروز', time_of_day: 'day', priority: 2, due_date: day(25), tag_ids: [TAG_PERSONAL] }),

  // تکرارشونده‌ها
  buildTask(
    {
      title: 'مطالعه ۲۰ صفحه کتاب',
      time_of_day: 'evening',
      priority: 1,
      recurrence_rule: 'daily',
      recurrence_start_date: day(-120),
      due_date: day(-120),
      tag_ids: [TAG_LEARN],
      box_id: 'demo-box-books',
      done_dates: [day(-1), day(-2), day(-3), day(-4), day(-6), day(-7)],
    },
    -120,
    -120
  ),
  buildTask(
    {
      title: 'ورزش هوازی',
      time_of_day: 'morning',
      priority: 2,
      recurrence_rule: 'workdays',
      recurrence_start_date: day(-80),
      due_date: day(-80),
      tag_ids: [TAG_HEALTH],
      box_id: 'demo-box-health',
      done_dates: [day(-1), day(-2), day(-4)],
    },
    -80,
    -80
  ),
  buildTask(
    {
      title: 'بازبینی هفتگی برنامه',
      time_of_day: 'evening',
      priority: 2,
      recurrence_rule: 'weekly',
      recurrence_start_date: day(-70),
      due_date: day(-70),
      tag_ids: [TAG_WORK],
      done_dates: [day(-7), day(-14), day(-21)],
    },
    -70,
    -70
  ),

  // ماه‌های دیگر سال — تقویم سالانه و مرور کلی
  finishedTask('مرور سال گذشته و نوشتن سه هدف', -330, { time_of_day: 'day', priority: 3, tag_ids: [TAG_PERSONAL] }),
  finishedTask('شروع دوره طراحی محصول', -300, { tag_ids: [TAG_LEARN] }),
  finishedTask('تحویل پروژه بازطراحی وبسایت', -270, { time_of_day: 'day', priority: 3 }),
  finishedTask('ثبت‌نام کلاس زبان', -240, { tag_ids: [TAG_PERSONAL] }),
  finishedTask('راه‌اندازی خبرنامه شخصی', -210, { tag_ids: [TAG_WORK] }),
  finishedTask('بازبینی بودجه شش‌ماهه', -180, { tag_ids: [TAG_PERSONAL] }),
  finishedTask('ارتقای سرور و انتقال داده‌ها', -150, { tag_ids: [TAG_WORK] }),
  finishedTask('انتشار نسخه ۱٫۵ باکس', -120, { time_of_day: 'day', priority: 3, box_id: 'demo-box-product' }),
  finishedTask('جشن تولد دوست', -95, { time_of_day: 'evening', tag_ids: [TAG_PERSONAL] }),
  finishedTask('جلسه بازبینی با تیم طراحی', -60, { tag_ids: [TAG_WORK] }),
  finishedTask('پیگیری قرارداد همکاری', -35, { tag_ids: [TAG_WORK] }),
  buildTask({ title: 'ارائه دمو به سرمایه‌گذار', time_of_day: 'morning', priority: 3, due_date: day(30), tag_ids: [TAG_WORK], box_id: 'demo-box-product' }),
  buildTask({ title: 'سفر کاری', time_of_day: 'day', priority: 2, due_date: day(60), tag_ids: [TAG_WORK] }),
  buildTask({ title: 'کنفرانس سالانه طراحی', time_of_day: 'day', priority: 2, due_date: day(120), tag_ids: [TAG_LEARN] }),
  buildTask({ title: 'بازبینی نیم‌سال و تنظیم اهداف', time_of_day: 'day', priority: 3, due_date: day(180), tag_ids: [TAG_PERSONAL] }),
  buildTask({ title: 'انتشار نسخه ۳ باکس', time_of_day: 'day', priority: 3, due_date: day(240), tag_ids: [TAG_WORK], box_id: 'demo-box-product' }),
  buildTask({ title: 'جشن پایان سال تیم', time_of_day: 'evening', priority: 1, due_date: day(300), tag_ids: [TAG_WORK] }),
];

const EVENTS: EventItem[] = [
  {
    id: 'demo-event-1',
    entry_id: null,
    title: 'جلسه هفتگی تیم محصول',
    start_at: `${day(0)} 11:00`,
    end_at: `${day(0)} 12:00`,
    location: 'اتاق جلسه — طبقه سوم',
    notes: 'دستور جلسه: بازبینی صفحه پرداخت و زمان‌بندی انتشار',
    tag_ids: [TAG_WORK],
    created_at: isoDay(-12),
    updated_at: isoDay(-2),
  },
  {
    id: 'demo-event-2',
    entry_id: null,
    title: 'ناهار با سارا',
    start_at: `${day(0)} 13:30`,
    end_at: `${day(0)} 14:30`,
    location: 'کافه کنار پارک',
    tag_ids: [TAG_PERSONAL],
    created_at: isoDay(-4),
    updated_at: isoDay(-4),
  },
  {
    id: 'demo-event-3',
    entry_id: null,
    title: 'کلاس زبان انگلیسی',
    start_at: `${day(1)} 18:00`,
    end_at: `${day(1)} 19:30`,
    recurrence_rule: 'weekly',
    tag_ids: [TAG_LEARN],
    created_at: isoDay(-30),
    updated_at: isoDay(-30),
  },
  {
    id: 'demo-event-4',
    entry_id: null,
    title: 'ویزیت دندان‌پزشکی',
    start_at: `${day(2)} 10:00`,
    end_at: `${day(2)} 10:45`,
    tag_ids: [TAG_HEALTH],
    created_at: isoDay(-9),
    updated_at: isoDay(-9),
  },
  {
    id: 'demo-event-5',
    entry_id: null,
    title: 'ارائه طرح به مشتری',
    start_at: `${day(4)} 16:00`,
    end_at: `${day(4)} 17:00`,
    tag_ids: [TAG_WORK],
    created_at: isoDay(-3),
    updated_at: isoDay(-1),
  },
  {
    id: 'demo-event-6',
    entry_id: null,
    title: 'همایش سالانه طراحان',
    start_at: `${day(18)} 09:00`,
    end_at: `${day(18)} 18:00`,
    location: 'مرکز همایش‌های شهری',
    tag_ids: [TAG_WORK, TAG_LEARN],
    created_at: isoDay(-20),
    updated_at: isoDay(-20),
  },
  {
    id: 'demo-event-7',
    entry_id: null,
    title: 'پرواز به کاشان',
    start_at: `${day(42)} 07:30`,
    tag_ids: [TAG_PERSONAL],
    created_at: isoDay(-10),
    updated_at: isoDay(-10),
  },
  {
    id: 'demo-event-8',
    entry_id: null,
    title: 'جشن تولد برادرزاده',
    start_at: `${day(75)} 19:00`,
    tag_ids: [TAG_PERSONAL],
    created_at: isoDay(-15),
    updated_at: isoDay(-15),
  },
];

const FOCUS_SESSIONS: FocusSession[] = [
  { offset: 0, minutes: 50, title: 'نوشتن طرح اولیه صفحه پرداخت' },
  { offset: 0, minutes: 25, title: 'پاسخ به ایمیل‌ها' },
  { offset: -1, minutes: 50, title: 'بازبینی طرح‌های صفحه اصلی' },
  { offset: -1, minutes: 25, title: 'مطالعه کتاب' },
  { offset: -2, minutes: 45, title: 'نوشتن گزارش هفتگی' },
  { offset: -3, minutes: 50, title: 'جلسه بازبینی طراحی' },
  { offset: -5, minutes: 30, title: 'مرور مستندات' },
  { offset: -8, minutes: 50, title: 'آماده کردن اسلاید ارائه' },
].map((session, index) => ({
  id: `demo-focus-${index + 1}`,
  task_id: null,
  task_title: session.title,
  date_key: day(session.offset),
  start_at: `${day(session.offset)} 10:00`,
  end_at: `${day(session.offset)} 10:${session.minutes}`,
  duration_minutes: session.minutes,
  completed: true,
  created_at: isoDay(session.offset),
}));

async function seedDemoWorkspace(target: SecondBrainDatabase): Promise<void> {
  await target.transaction(
    'rw',
    [target.tags, target.boxes, target.notes, target.tasks, target.events, target.focus_sessions],
    async () => {
      await target.tags.bulkPut(TAGS);
      await target.boxes.bulkPut(BOXES);
      await target.notes.bulkPut(NOTES);
      await target.tasks.bulkPut(TASKS);
      await target.events.bulkPut(EVENTS);
      await target.focus_sessions.bulkPut(FOCUS_SESSIONS);
    }
  );
}

/**
 * Rebuilds the demo database and switches the app to it. The caller reloads so
 * every screen opens against the demo database; the real one is untouched.
 */
export async function enterDemoMode(): Promise<void> {
  const demoDb = new SecondBrainDatabase(DEMO_DB_NAME);
  try {
    await demoDb.open();
    await Promise.all(demoDb.tables.map((table) => table.clear()));
    await seedDemoWorkspace(demoDb);
  } finally {
    demoDb.close();
  }
  setDemoMode(true);
}

/** Switches the app back to the person's own database. */
export function exitDemoMode(): void {
  setDemoMode(false);
}
