import {
  item,
  linkedItems,
  type Item,
  type LinkedItem,
} from "../packages/schemas";
import { dateKey } from "../apps/web/src/planning/engine";
import { collections } from "./collections";
import { wealth } from "./wealth";

export function context(now: Date) {
  const rows: LinkedItem[] = [];
  function time(offset: number, hour = 10, minute = 0) {
    const d = new Date(now);
    d.setDate(d.getDate() + offset);
    d.setHours(hour, minute, 0, 0);
    return d.getTime();
  }
  const day = (offset = 0) => dateKey(time(offset));
  function add(value: Item) {
    const id = crypto.randomUUID();
    rows.push({ id, value: item.parse(value) });
    return id;
  }
  function base(title: string, body = "", tag = "", offset = 0) {
    return {
      title,
      body,
      schema: 2 as const,
      tags: tag ? [tag] : [],
      archived: false as const,
      remindAt: null,
      updated: Math.min(now.getTime(), time(offset, 17)),
    };
  }
  return { rows, add, base, day, time, now };
}
export type Context = ReturnType<typeof context>;

export function workspace(now = new Date()) {
  const ctx = context(now);
  const { add, base, day, time, rows } = ctx;
  const milestones = (...names: string[]) =>
    names.map((name, i) => ({ name, done: i < 2 }));
  const goal = add({
    ...base(
      "Teach 60 people accessible design",
      "Run three hands-on workshops at the neighbourhood library.",
      "community",
    ),
    kind: "goal",
    due: day(45),
    review: day(5),
    target: 60,
    progress: 38,
    unit: "participants",
    milestones: milestones(
      "First workshop",
      "Second workshop",
      "Final workshop",
    ),
    log: [
      { at: time(-34), value: 18 },
      { at: time(-12), value: 38 },
    ],
  });
  const reading = add({
    ...base(
      "Read 12 books this year",
      "Keep a short note for each book.",
      "learning",
    ),
    kind: "goal",
    due: day(90),
    review: day(12),
    target: 12,
    progress: 8,
    unit: "books",
    milestones: milestones("Four books", "Eight books", "Twelve books"),
    log: [
      { at: time(-26), value: 7 },
      { at: time(-5), value: 8 },
    ],
  });
  const project = add({
    ...base(
      "Design for Everyone",
      "A practical workshop on designing a more accessible city map. The library has room for 24 people.",
      "workshop",
    ),
    kind: "project",
    due: day(6),
    goalId: goal,
    milestones: milestones(
      "Book library hall",
      "Recruit volunteers",
      "Print maps",
      "Host workshop",
    ),
    resources: "Library hall B • 24 seats • projector • large-print maps",
  });
  const trip = add({
    ...base(
      "Weekend in Mysuru",
      "Two nights, one train ride and a sketchbook.",
      "travel",
    ),
    kind: "project",
    due: day(12),
    goalId: null,
    milestones: milestones(
      "Buy train tickets",
      "Book guesthouse",
      "Pack for the trip",
    ),
    resources: "Station meeting point, platform 2",
  });
  const portfolio = add({
    ...base(
      "Portfolio refresh",
      "Publish a case study about wayfinding.",
      "career",
    ),
    kind: "project",
    due: day(18),
    goalId: null,
    milestones: milestones(
      "Collect sketches",
      "Choose metrics",
      "Write case study",
    ),
    resources: "Use anonymised feedback only.",
  });
  function task(
    title: string,
    offset: number,
    projectId: string | null,
    minutes: number,
    priority: "High" | "Normal" | "Low" = "Normal",
    done = false,
    body = "",
  ) {
    const completed = done ? Math.min(time(offset, 16), +now - 60000) : null;
    return add({
      ...base(
        title,
        body,
        projectId === project
          ? "workshop"
          : projectId === trip
            ? "travel"
            : projectId
              ? "career"
              : "personal",
        Math.min(0, offset),
      ),
      kind: "task",
      projectId,
      minutes,
      priority,
      due: day(offset),
      completed,
      history: completed ? [completed] : [],
      repeat: "Never",
      postponed: offset < 0 && !done ? 2 : 0,
    });
  }
  const maps = task(
    "Review large-print maps",
    0,
    project,
    45,
    "High",
    false,
    "Check contrast on the bus routes. Test the legend in grayscale.",
  );
  const talk = task("Rehearse the workshop opening", 0, project, 25);
  task("Return library books", 0, null, 15, "Low");
  task("Choose three portfolio sketches", 0, portfolio, 40, "Normal", true);
  task("Confirm volunteer headcount", -1, project, 10, "High");
  task("Send the print order", 1, project, 20, "High");
  task("Book a walking tour", 1, trip, 15);
  task("Edit the wayfinding case study", 2, portfolio, 90);
  task("Collect feedback cards", 5, project, 20);
  task("Pack travel sketchbook", 10, trip, 10);
  add({
    ...base(
      "Weekly money review",
      "Check the grocery budget and reconcile receipts.",
      "money",
    ),
    kind: "task",
    projectId: null,
    minutes: 20,
    due: day(2),
    completed: null,
    priority: "Normal",
    repeat: "Weekly",
    history: [time(-12), time(-5)],
    remindAt: time(2, 18),
  });
  add({
    ...base(
      "Call the library desk",
      "Ask about the portable microphone.",
      "workshop",
    ),
    kind: "task",
    due: day(),
    priority: "Normal",
    repeat: "Never",
    history: [],
    completed: null,
    remindAt: +now - 120000,
  });
  for (const [i, title] of [
    "Book the workshop room",
    "Draw three route options",
    "Invite accessibility volunteers",
    "Count spare pencils",
    "Test the bus stop icons",
    "Send invites to students",
    "Draft workshop exercises",
    "Collect the projector",
    "Photograph paper prototypes",
    "Share the route preview",
    "Order name badges",
    "Walk the test route",
    "Prepare the feedback form",
    "Confirm the library booking",
  ].entries()) {
    const offset = i - 14;
    const taskId = task(title, offset, project, 30, "Normal", true);
    const minutes = [25, 45, 60, 30][i % 4];
    add({
      ...base(title, "", "workshop", offset),
      kind: "focus",
      started: time(offset),
      runningSince: null,
      elapsed: minutes * 60000,
      finished: time(offset) + minutes * 60000,
      minutes,
      mode: i % 2 ? "Deep work" : "Pomodoro",
      taskId,
      projectId: project,
      distractions: i % 3,
    });
  }
  for (const [title, d, h, m, calendar, taskId] of [
    ["Map review", 0, 10, 45, "Studio", maps],
    ["Lunch with Amina", 0, 13, 60, "Personal", null],
    ["Workshop rehearsal", 0, 17, 30, "Studio", talk],
    ["Volunteer check-in", 1, 11, 30, "Community", null],
    ["Portfolio interview", 2, 15, 60, "Studio", null],
    ["Design for Everyone", 6, 10, 120, "Community", null],
    ["Train to Mysuru", 12, 8, 150, "Travel", null],
    ["Arabic study circle", -7, 19, 45, "Personal", null],
  ] as const) {
    const repeat = title === "Arabic study circle";
    add({
      ...base(title),
      kind: "event",
      start: time(d, h),
      end: time(d, h) + m * 60000,
      calendar,
      taskId,
      zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      allDay: false,
      repeat: repeat ? "Weekly" : "Never",
      until: repeat ? day(42) : null,
      remindAt: d > 0 ? time(d, h) - 1800000 : null,
    });
  }
  const days = [0, 1, 2, 3, 4, 5, 6];
  const habits = [
    "Morning walk",
    "Read before bed",
    "Arabic vocabulary",
    "Screen-free breakfast",
    "Drink water",
  ].map((title, i) => {
    const target = [30, 15, 5, 1, 8][i],
      unit = ["minutes", "pages", "words", "breakfast", "glasses"][i];
    const log: Record<string, number> = {};
    for (let n = 28; n >= 0; n--)
      if ((n + i) % 8 !== 4 && (n > 0 || i === 0 || i === 3))
        log[day(-n)] = (n + 2 * i) % 9 === 7 ? Math.floor(target / 2) : target;
    return add({
      ...base(title),
      kind: "habit",
      goalId: i === 1 ? reading : null,
      startDay: day(-28),
      target,
      unit,
      reduce: false,
      days,
      log,
    });
  });
  add({
    ...base("A quiet start"),
    kind: "routine",
    days,
    habitIds: [habits[0], habits[3], habits[2]],
  });
  add({
    ...base("Evening reset"),
    kind: "routine",
    days,
    habitIds: [habits[4], habits[1]],
  });
  for (const title of [
    "Ask Noor about the community garden",
    "Save the train timetable for offline use",
    "Look into a Sunday pottery class",
    "Compare two quotes for the map prints",
  ])
    add({ ...base(title), kind: "inbox" });
  for (const title of [
    "Find a frame for the city sketch",
    "Try the new library scanner",
  ])
    add({
      ...base(title, "", "someday"),
      kind: "task",
      due: null,
      completed: null,
      history: [],
      priority: "Low",
      repeat: "Never",
    });
  const note = add({
    ...base(
      "Workshop field guide",
      "## Design for Everyone\n\nStart with a paper map. Ask partners to find the library from the station without using colour.\n\n## Materials\n\n- 24 route cards\n- Large-print legends\n- Thick black markers\n\n**Leave ten minutes for feedback.**",
      "workshop",
    ),
    kind: "note",
    folder: "Studio",
    favorite: true,
    versions: [
      {
        at: time(-4),
        title: "Workshop field guide",
        body: "Print maps and test the route.",
      },
    ],
  });
  add({
    ...base(
      "Field test observations",
      "Two readers mistook the river for the blue bus line. A dashed line was easier to follow.",
      "workshop",
    ),
    kind: "note",
    parentId: note,
    folder: "Studio",
  });
  add({
    ...base(
      "Mysuru weekend itinerary",
      "## Saturday\nWalk through the market and sketch the clock tower.\n\n## Sunday\nBreakfast with Noor, then catch the afternoon train.",
      "travel",
    ),
    kind: "note",
    favorite: true,
    folder: "Travel",
  });
  add({
    ...base(
      "Weekly reflection",
      "## What worked?\n\n## What needs to change?\n\n## One small experiment",
    ),
    kind: "note",
    template: true,
  });
  add({
    ...base(
      "Last season’s workshop checklist",
      "Bring paper maps and spare pins.",
      "workshop",
      -32,
    ),
    kind: "note",
    archived: true,
  });
  add({
    ...base(
      "Wayfinding without colour",
      "Pair every colour with a symbol or a line style. Give each stop a short, unique name.",
      "design",
    ),
    kind: "article",
    related: [note],
    favorite: true,
  });
  add({
    ...base(
      "A walking library of neighbourhood stories",
      "Put a short audio interview at each landmark on the printed map.",
      "community",
    ),
    kind: "idea",
    related: [note],
  });
  add({
    ...base(
      "Test the smallest useful thing",
      "Ask someone to use a paper prototype before opening the design tool.",
      "design",
    ),
    kind: "principle",
  });
  for (const [i, body] of [
    "The print proof is finally legible from across the table. Tomorrow I’ll test it with fresh eyes.",
    "A long walk helped me decide which sketches belong in the portfolio.",
    "Noor found the library using just the new icons. The simpler legend worked.",
    "I left the phone in the hallway and finished a chapter before breakfast.",
    "We moved the map exercise earlier to make time for feedback.",
    "The study circle helped me remember the names of places in Arabic.",
    "I booked the train today. I want to leave one afternoon completely unplanned.",
  ].entries())
    add({
      ...base(
        [
          "Small wins",
          "A clearer plan",
          "First field test",
          "A slower morning",
          "Reworking the agenda",
          "Learning together",
          "Room to wander",
        ][i],
        body,
        "reflection",
        -i,
      ),
      kind: "journal",
      date: day(-i),
      mood: ["Happy", "Calm", "Excited", "Grateful"][i % 4],
      prompt: "What stood out today?",
    });
  const courseId = add({
    ...base(
      "Arabic for everyday life",
      "Practise by labelling places on a city map.",
      "learning",
    ),
    kind: "course",
    subject: "Arabic",
    lessons: [
      "Greetings",
      "Places",
      "Directions",
      "Travel",
      "At the market",
    ].map((title, i) => ({ title, done: i < 3 })),
    review: day(),
    deadline: day(28),
    sessions: [1, 3, 4, 6, 9].map((n) => ({
      date: day(-n),
      minutes: 25,
      notes: "Reviewed five vocabulary cards.",
    })),
  });
  for (const [i, [title, body]] of [
    ["مَكْتَبَة", "Library"],
    ["سُوق", "Market"],
    ["بَيْت", "House"],
    ["مَدْرَسَة", "School"],
    ["طَرِيق", "Road"],
  ].entries())
    add({
      ...base(title, body),
      kind: "flashcard",
      deck: "Places",
      courseId,
      due: day(i < 3 ? 0 : 2),
      interval: 3,
      reviews: [{ at: time(-3), grade: "Good" }],
    });
  for (const [title, author, pages, page] of [
    ["The Art of Noticing", "Rob Walker", 256, 148],
    ["The Design of Everyday Things", "Don Norman", 368, 368],
    ["The Creative Act", "Rick Rubin", 432, 0],
  ] as const)
    add({
      ...base(title),
      kind: "book",
      author,
      pages,
      page,
      status: !page ? "Reading list" : page === pages ? "Completed" : "Reading",
      rating: page === pages ? 5 : 0,
      highlights: page
        ? "My observation • people follow landmarks before they read signs."
        : "",
      lessons: page ? "Try sketching the street from memory." : "",
      sessions: page
        ? [
            {
              date: day(page === pages ? -5 : -1),
              minutes: 35,
              page,
              notes: "Added a note to the workshop plan.",
            },
          ]
        : [],
    });
  for (const [title, trigger, effect, content] of [
    [
      "Sunday reflection",
      "Weekly",
      "Weekly review",
      "What did I learn this week?",
    ],
    [
      "Budget check",
      "Budget threshold",
      "Create reminder",
      "Review food spending",
    ],
    [
      "After a workout",
      "Workout completed",
      "Journal prompt",
      "How did the session feel?",
    ],
  ] as const)
    add({
      ...base(title),
      kind: "rule",
      trigger,
      effect,
      content,
      enabled: false,
      since: time(-7),
      key: crypto.randomUUID(),
      contains: "",
      category: trigger === "Budget threshold" ? "Food" : "",
      priority: "Any",
      threshold: "80",
      date: day(-now.getDay()),
      time: "18:00",
      target: null,
      runner: null,
    });
  add({
    ...base("Workshop planning", "Created two workshop tasks.", "workshop", -2),
    kind: "activity",
    origin: "Assistant",
    targets: [maps, talk],
  });
  const recap = add({
    ...base(
      "Sunday review",
      "I finished the map legend and practised Arabic on five mornings. Next week I’ll protect an hour for the portfolio.",
      "reflection",
      -7,
    ),
    kind: "note",
    folder: "Reviews",
    automated: true,
  });
  add({
    ...base("Sunday reflection", "Created a weekly review.", "reflection", -7),
    kind: "activity",
    origin: "Automation",
    targets: [recap],
  });
  add({
    ...base(
      "Balcony herb garden",
      "Mint likes the shaded corner. Rotate the basil planter on Saturday and check the drip line.",
      "home",
      -2,
    ),
    kind: "note",
    folder: "Home",
  });
  wealth(ctx);
  collections(ctx);
  return linkedItems.parse(rows);
}
