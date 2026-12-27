import {
  database,
  field,
  view,
  type Database,
  type Data,
} from "../databases/engine";
import type { Field } from "../../../../packages/schemas/collections";
import { dateKey } from "../planning/engine";
export type Spec = { title: string; fields: Field[]; board?: boolean };
export const f = (
  name: string,
  type: Field["type"] = "Text",
  required = false,
): Field => ({ ...field(name, type), metric: name, required });
export const pick = (name: string, ...options: string[]): Field => ({
  ...f(name, "Single select"),
  options,
});
export const status = (...options: string[]): Field => ({
  ...f("Stage", "Status"),
  options,
});
export const date = () => f("Date", "Date", true);
export const notes = () => f("Notes", "Long text");
export const link = (name: string) => f(name, "Relationship");
export const num = (name: string) => f(name, "Number");
export const count = (name: string) => f(name, "Counter");
const duration = () => f("Duration", "Duration");
const rating = (name: string) => f(name, "Rating");
const activity = () =>
  pick(
    "Discipline",
    "Calisthenics",
    "Bodyweight",
    "Strength",
    "Cardio",
    "Yoga",
    "Mobility",
    "Stretching",
    "Breathing",
    "Custom",
  );
const macros = () =>
  ["Calories", "Protein g", "Carbs g", "Fat g", "Fibre g"]
    .map(num)
    .concat(f("Micronutrients", "Long text"));
export const body: Spec[] = [
  {
    title: "Workouts",
    fields: [
      date(),
      activity(),
      link("Exercise"),
      count("Sets"),
      count("Reps"),
      num("Load kg"),
      duration(),
      num("Rest seconds"),
      link("Plan"),
      notes(),
    ],
  },
  {
    title: "Exercise library",
    fields: [
      activity(),
      f("Equipment"),
      f("Instructions", "Long text"),
      f("Reference", "URL"),
    ],
  },
  {
    title: "Workout plans",
    fields: [
      date(),
      activity(),
      f("Schedule"),
      f("Sequence", "Long text"),
      duration(),
      status("Planned", "Active", "Done"),
      notes(),
    ],
  },
  {
    title: "Yoga",
    fields: [
      date(),
      f("Poses", "Long text"),
      duration(),
      f("Breathing practice"),
      rating("Effort"),
      notes(),
    ],
  },
  {
    title: "Meals",
    fields: [
      date(),
      pick("Meal", "Breakfast", "Lunch", "Dinner", "Snack"),
      link("Food or recipe"),
      num("Servings"),
      ...macros(),
      notes(),
    ],
  },
  { title: "Foods", fields: [f("Serving size"), ...macros(), notes()] },
  {
    title: "Recipes",
    fields: [
      f("Ingredients", "Long text"),
      f("Method", "Long text"),
      num("Servings"),
      ...macros(),
      notes(),
    ],
  },
  {
    title: "Meal plan",
    fields: [
      date(),
      link("Recipe"),
      f("Ingredients", "Long text"),
      status("Planned", "Purchased", "Prepared"),
      notes(),
    ],
  },
  {
    title: "Groceries",
    fields: [
      f("Quantity"),
      f("Store"),
      f("Purchased", "Boolean"),
      link("Meal"),
      notes(),
    ],
  },
  {
    title: "Hydration",
    fields: [date(), f("Water ml", "Number", true), notes()],
  },
  {
    title: "Sleep",
    fields: [
      f("Bedtime", "Date and time", true),
      f("Wake time", "Date and time", true),
      rating("Quality"),
      f("Nap", "Boolean"),
      notes(),
    ],
  },
  {
    title: "Measurements",
    fields: [
      date(),
      num("Body weight kg"),
      f("Metric"),
      num("Value"),
      f("Unit"),
      notes(),
    ],
  },
  {
    title: "Check-ins",
    fields: [
      date(),
      rating("Mood"),
      rating("Energy"),
      rating("Stress"),
      f("Symptoms", "Long text"),
      notes(),
    ],
  },
  {
    title: "Medication",
    fields: [
      date(),
      f("Schedule"),
      f("Time", "Time"),
      status("Scheduled", "Taken", "Skipped"),
      notes(),
    ],
  },
  {
    title: "Medical records",
    fields: [
      date(),
      pick("Type", "Appointment", "Report", "Prescription", "Other"),
      f("Provider"),
      f("Time", "Time"),
      f("Document", "Attachment"),
      notes(),
    ],
  },
  {
    title: "Personal care",
    fields: [
      date(),
      pick(
        "Routine",
        "Grooming",
        "Hygiene",
        "Skincare",
        "Hair care",
        "Dental care",
        "Custom",
      ),
      f("Schedule"),
      f("Completed", "Boolean"),
      notes(),
    ],
  },
];
const text = (name: string) => f(name, "Long text");
const file = () => f("Document", "Attachment");
const price = () => f("Cost", "Currency");
const time = () => f("Time", "Time");
const due = () => f("Due", "Date");
const contact = () => [
  f("Phone", "Phone"),
  f("Email", "Email"),
  f("Address"),
  notes(),
];
const list = (names: string[], fields: Field[]) =>
  names.map((title) => ({ title, fields }));
const tracking = () => [
  due(),
  status("Next", "In progress", "Done"),
  f("Progress", "Progress"),
  notes(),
];
const deen: Spec[] = [
  {
    title: "Salah",
    fields: [
      date(),
      pick("Prayer", "Fajr", "Dhuhr", "Asr", "Maghrib", "Isha", "Other"),
      time(),
      status("Scheduled", "Prayed", "Missed"),
      notes(),
    ],
  },
  {
    title: "Prayer schedule",
    fields: [
      date(),
      ...["Fajr", "Dhuhr", "Asr", "Maghrib", "Isha"].map((x) => f(x, "Time")),
      notes(),
    ],
  },
  ...list(
    [
      "Qur’an reading",
      "Memorisation",
      "Revision",
      "Tajweed",
      "Tafsir",
      "Hadith study",
      "Islamic learning",
    ],
    [
      date(),
      f("Reference"),
      f("Source"),
      text("Arabic"),
      duration(),
      due(),
      notes(),
    ],
  ),
  ...list(
    ["Dhikr", "Durood"],
    [date(), count("Count"), num("Target"), notes()],
  ),
  {
    title: "Duas",
    fields: [text("Arabic"), text("Meaning"), f("Source"), notes()],
  },
  {
    title: "Fasting",
    fields: [
      date(),
      f("Start", "Time"),
      f("End", "Time"),
      f("Completed", "Boolean"),
      notes(),
    ],
  },
  ...list(
    ["Charity", "Zakat"],
    [date(), f("Amount", "Currency"), f("Recipient"), notes()],
  ),
  {
    title: "Arabic vocabulary",
    fields: [f("Arabic"), f("Meaning"), due(), notes()],
  },
  { title: "Spiritual goals", fields: tracking() },
  {
    title: "Daily reflection",
    fields: [
      date(),
      text("Gratitude"),
      text("Self-assessment"),
      text("Tomorrow"),
    ],
  },
];
const career: Spec[] = [
  {
    title: "Job applications",
    board: true,
    fields: [
      status(
        "Considering",
        "Applied",
        "Interview",
        "Offer",
        "Accepted",
        "Closed",
      ),
      f("Company"),
      f("Location"),
      text("Job description"),
      f("Posting", "URL"),
      date(),
      f("Interview", "Date and time"),
      text("Preparation"),
      link("Resume"),
      link("Contact"),
      notes(),
    ],
  },
  {
    title: "Interviews",
    fields: [
      f("When", "Date and time"),
      link("Application"),
      text("Preparation"),
      text("Feedback"),
      notes(),
    ],
  },
  ...list(
    ["Resumes", "Certifications", "Achievements"],
    [date(), f("Issuer"), file(), f("Expiry", "Date"), notes()],
  ),
  ...list(
    ["Professional contacts", "Clients", "Companies"],
    [f("Company or role"), ...contact()],
  ),
  ...list(
    [
      "Career goals",
      "Skill development",
      "Programming revision",
      "Technical learning",
      "Business ideas",
    ],
    [...tracking(), f("Resource", "URL")],
  ),
  ...list(
    ["Portfolio projects", "Freelance projects"],
    [
      ...tracking(),
      link("Client"),
      f("Project URL", "URL"),
      f("Fee", "Currency"),
    ],
  ),
  { title: "Work log", fields: [date(), link("Project"), duration(), notes()] },
];
const life: Spec[] = [
  ...list(
    ["Shopping", "Packing", "Family responsibilities", "Household chores"],
    [
      due(),
      f("Quantity"),
      f("Assigned to"),
      f("Repeat"),
      status("Needed", "In progress", "Done"),
      notes(),
    ],
  ),
  ...list(
    ["Household inventory", "Personal inventory", "Wardrobe"],
    [
      num("Quantity"),
      f("Location"),
      f("Category"),
      price(),
      f("Warranty ends", "Date"),
      file(),
      notes(),
    ],
  ),
  ...list(
    ["Documents", "Warranties", "Digital subscriptions"],
    [f("Provider"), f("Expiry", "Date"), price(), file(), notes()],
  ),
  ...list(
    ["Maintenance", "Vehicle maintenance"],
    [date(), num("Odometer"), link("Item"), due(), price(), notes()],
  ),
  {
    title: "Travel",
    fields: [
      f("Departure", "Date"),
      f("Return", "Date"),
      f("Destination"),
      text("Itinerary"),
      link("Packing list"),
      file(),
      notes(),
    ],
  },
  ...list(
    ["Important dates", "Birthdays", "Anniversaries"],
    [date(), link("Person"), notes()],
  ),
  ...list(["Contacts", "Emergency information"], contact()),
  ...list(
    ["Gifts", "Wishlist", "Bucket list"],
    [
      due(),
      price(),
      link("Person"),
      f("URL", "URL"),
      f("Done", "Boolean"),
      notes(),
    ],
  ),
  ...body.filter((s) =>
    ["Groceries", "Recipes", "Meal plan"].includes(s.title),
  ),
];
export const catalogs = { body, deen, career, life };
export const preset = (area: Area, title: string) =>
  (area === "life" && body.some((s) => s.title === title) ? "body" : area) +
  "/" +
  title;

export type Area = keyof typeof catalogs;
export function build(area: Area, spec: Spec): Database {
  const d = database(spec.title);
  d.fields = spec.fields.map((x) => ({ ...x, id: crypto.randomUUID() }));
  d.preset = preset(area, spec.title);
  d.icon =
    area === "career"
      ? "Work"
      : area === "life"
        ? "Home"
        : area === "deen"
          ? "Star"
          : "Heart";
  const stage = d.fields.find((x) => x.type === "Status");
  const day = d.fields.find(
    (x) => x.type === "Date" || x.type === "Date and time",
  );
  if (day) {
    d.views[0].sort = day.id;
    d.views[0].descending = true;
    d.views.push({
      ...view(),
      layout: "Calendar",
      name: "Schedule",
      date: day.id,
    });
  }
  if (stage)
    d.views[spec.board ? "unshift" : "push"]({
      ...view(),
      layout: "Kanban",
      group: stage.id,
      name: "Board",
    });
  return d;
}
export const metric = (db: Database, key: string) =>
  db.fields.find((x) => x.metric === key && !x.retired);
export function read(db: Database, row: Data, key: string) {
  const field = metric(db, key);
  return field ? row.cells[field.id] : undefined;
}
export function prefill(db: Database, row: Data) {
  const field = metric(db, "Date");
  if (field) row.cells[field.id] = dateKey(Date.now());
  return row;
}
export function sleepMinutes(db: Database, row: Data) {
  const start = read(db, row, "Bedtime"),
    end = read(db, row, "Wake time");
  if (typeof start !== "string" || typeof end !== "string") return 0;
  return (Date.parse(end) - Date.parse(start)) / 60000;
}
export function validateLog(db: Database, row: Data) {
  if (!db.preset?.startsWith("body/") || row.template) return;
  if (
    db.preset === "body/Sleep" &&
    metric(db, "Bedtime") &&
    metric(db, "Wake time") &&
    !(sleepMinutes(db, row) > 0)
  )
    throw Error("Wake time must follow bedtime.");
  for (const key of [
    "Sets",
    "Reps",
    "Load kg",
    "Rest seconds",
    "Calories",
    "Water ml",
    "Servings",
    "Body weight kg",
    "Protein g",
    "Carbs g",
    "Fat g",
    "Fibre g",
  ]) {
    const n = read(db, row, key);
    if (n !== undefined && Number(n) < 0)
      throw Error(key + " cannot be negative.");
  }
}
