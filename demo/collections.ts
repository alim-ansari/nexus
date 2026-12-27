import type { Context } from "./workspace";
import {
  catalogs,
  build,
  validateLog,
  type Area,
} from "../apps/web/src/life/catalog";
import {
  record,
  checked,
  database,
  view,
  type Database,
} from "../apps/web/src/databases/engine";
import { validateCells, type Cell } from "../packages/schemas/collections";

export function collections({ add, base, day, now }: Context) {
  const dbs = new Map<string, { id: string; db: Database }>();
  function define(db: Database) {
    dbs.set(db.title, { id: add(checked(db)), db });
  }
  for (const area of Object.keys(catalogs) as Area[])
    for (const spec of catalogs[area]) {
      if (!dbs.has(spec.title)) define(build(area, spec));
    }
  function row(
    name: string,
    title: string,
    cells: Record<string, Cell | number>,
    offset = 0,
  ) {
    const def = dbs.get(name);
    if (!def) throw Error(name);
    const { id, db } = def;
    const r = { ...record(id), ...base(title, "", "", Math.min(0, offset)) };
    r.created = r.updated;
    if (db.fields.some((f) => f.name === "Date")) cells.Date ??= day(offset);
    for (const [key, value] of Object.entries(cells)) {
      const field = db.fields.find((f) => f.name === key);
      if (!field) throw Error(name + " / " + key);
      r.cells[field.id] = typeof value === "number" ? String(value) : value;
    }
    validateCells(db.fields, r.cells);
    validateLog(db, r);
    return { ref: add(r) };
  }
  const exercise = row("Exercise library", "Goblet squat", {
    Discipline: "Strength",
    Equipment: "Kettlebell",
    Instructions: "Log a set after each round.",
  });
  const plan = row(
    "Workout plans",
    "Three mornings a week",
    {
      Discipline: "Strength",
      Schedule: "Mon • Wed • Fri",
      Sequence: "Warm-up, squats, rows, cooldown",
      Duration: 35,
      Stage: "Active",
    },
    -24,
  );
  const oats = row("Foods", "Overnight oats", {
    "Serving size": "One bowl",
    Calories: 380,
    "Protein g": 16,
    "Carbs g": 53,
    "Fat g": 12,
    "Fibre g": 8,
  });
  const recipe = row("Recipes", "Lemon rice with chickpeas", {
    Ingredients: "Rice, lemon, chickpeas, peanuts",
    Method: "Fold the chickpeas into warm rice with lemon and toasted peanuts.",
    Servings: 2,
    Calories: 1040,
    "Protein g": 36,
    "Carbs g": 156,
    "Fat g": 30,
  });
  const meal = row(
    "Meal plan",
    "Lunch for two",
    {
      Recipe: recipe,
      Stage: "Planned",
      Ingredients: "Lemon, rice and chickpeas",
    },
    1,
  );
  for (const [title, quantity, bought] of [
    ["Lemons", "4", false],
    ["Chickpeas", "500 g", true],
    ["Brown rice", "1 kg", false],
  ] as const)
    row("Groceries", title, {
      Quantity: quantity,
      Purchased: bought,
      Store: "Corner market",
      Meal: meal,
    });
  for (let i = 0; i < 21; i++) {
    const date = day(-i);
    row(
      "Sleep",
      "Night of " + day(-i - 1),
      {
        Bedtime: day(-i - 1) + "T23:" + ["10", "25", "40", "05"][i % 4],
        "Wake time": date + "T06:" + ["30", "55", "15"][i % 3],
        Quality: [4, 5, 3, 4][i % 4],
        Nap: false,
      },
      -i,
    );
    row(
      "Hydration",
      "Water • " + date,
      { "Water ml": 1800 + ((i + 2) % 5) * 200 },
      -i,
    );
    if (i % 2 === 0)
      row(
        "Workouts",
        "Goblet squats",
        {
          Discipline: "Strength",
          Exercise: exercise,
          Plan: plan,
          Sets: 3,
          Reps: 12 - (i % 3),
          "Load kg": 16 - Math.floor(i / 6) * 2,
          Duration: 30 + (i % 4) * 5,
          "Rest seconds": 60,
        },
        -i,
      );
    else
      row(
        "Yoga",
        "Sunrise mobility",
        {
          Poses: "Mountain, cat and cow, child’s pose",
          Duration: 15 + (i % 3) * 5,
          Effort: 3,
        },
        -i,
      );
    if (i < 7) {
      row(
        "Meals",
        "Oats and fruit",
        {
          Meal: "Breakfast",
          "Food or recipe": oats,
          Servings: 1,
          Calories: 380,
          "Protein g": 16,
          "Carbs g": 53,
          "Fat g": 12,
          "Fibre g": 8,
        },
        -i,
      );
      row(
        "Meals",
        "Lemon rice",
        {
          Meal: "Lunch",
          "Food or recipe": recipe,
          Servings: 1,
          Calories: 520,
          "Protein g": 18,
          "Carbs g": 78,
          "Fat g": 15,
          "Fibre g": 9,
        },
        -i,
      );
      row(
        "Meals",
        "Dal, vegetables and roti",
        {
          Meal: "Dinner",
          Servings: 1,
          Calories: 645,
          "Protein g": 28,
          "Carbs g": 85,
          "Fat g": 21,
          "Fibre g": 12,
        },
        -i,
      );
      row(
        "Check-ins",
        "Evening check-in",
        { Mood: 5 - (i % 2), Energy: 3 + (i % 3), Stress: 1 + (i % 3) },
        -i,
      );
    }
  }
  row("Measurements", "Weekly measurements", {
    "Body weight kg": 68.4,
    Metric: "Walk distance",
    Value: 4.6,
    Unit: "km",
  });
  row(
    "Medication",
    "Refill reminder",
    { Schedule: "Check travel kit", Time: "09:00", Stage: "Scheduled" },
    4,
  );
  row(
    "Medical records",
    "Annual eye check",
    { Type: "Appointment", Provider: "Orchard Vision Centre", Time: "11:30" },
    9,
  );
  row("Personal care", "Evening routine", {
    Routine: "Skincare",
    Completed: true,
    Schedule: "Daily",
  });
  const prayers = {
    Fajr: "05:30",
    Dhuhr: "12:30",
    Asr: "16:00",
    Maghrib: "18:10",
    Isha: "19:30",
  };
  row("Prayer schedule", "Sample schedule", {
    ...prayers,
    Notes: "Illustrative times only.",
  });
  for (const [Prayer, Time] of Object.entries(prayers)) {
    row("Salah", Prayer, { Prayer, Time, Stage: "Prayed" }, -1);
    row("Salah", Prayer, {
      Prayer,
      Time,
      Stage: Time < now.toTimeString().slice(0, 5) ? "Prayed" : "Scheduled",
    });
  }
  for (const [name, title] of Object.entries({
    "Qur’an reading": "Morning reading",
    Memorisation: "Short passage practice",
    Revision: "Review yesterday’s passage",
    Tajweed: "Pronunciation practice",
    Tafsir: "Study circle notes",
    "Hadith study": "Kindness to neighbours",
    "Islamic learning": "Weekly class",
  }))
    row(
      name,
      title,
      {
        Duration: 20,
        Source: "Personal study notebook",
        Due: day(2),
        Notes: "Bring questions to the next study circle.",
      },
      -1,
    );
  row("Dhikr", "Morning remembrance", { Count: 80, Target: 100 });
  row("Durood", "Evening practice", { Count: 50, Target: 50 });
  row("Duas", "For learning", {
    Arabic: "رَبِّ زِدْنِي عِلْمًا",
    Meaning: "My Lord, increase me in knowledge.",
  });
  row(
    "Fasting",
    "Personal fast",
    { Start: "05:00", End: "18:05", Completed: true },
    -6,
  );
  row(
    "Charity",
    "Library fund",
    { Amount: 1500, Recipient: "Community library" },
    -4,
  );
  row(
    "Zakat",
    "Annual contribution",
    { Amount: 5000, Recipient: "Community relief fund" },
    -36,
  );
  row("Arabic vocabulary", "Notebook", {
    Arabic: "دَفْتَر",
    Meaning: "Notebook",
    Due: day(2),
  });
  row("Spiritual goals", "Build a reading habit", {
    Progress: 65,
    Stage: "In progress",
    Due: day(20),
  });
  row("Daily reflection", "An hour with friends", {
    Gratitude: "Friends who make time to volunteer.",
    Tomorrow: "Check in on a neighbour.",
  });
  const resume = row(
    "Resumes",
    "Product design résumé",
    {
      Issuer: "Samira Khan",
      Document: {
        filename: "samira-design.txt",
        data: btoa(
          "Samira Khan | Demo portfolio | Product designer working on inclusive maps and public services.",
        ),
      },
    },
    -8,
  );
  const contact = row("Professional contacts", "Zara Ali", {
    "Company or role": "Juniper Studio • Design lead",
    Email: "zara@example.org",
  });
  for (const [i, Stage] of [
    "Considering",
    "Applied",
    "Interview",
    "Offer",
    "Accepted",
    "Closed",
  ].entries()) {
    const Company = [
      "Maple Works",
      "River Labs",
      "Juniper Studio",
      "Studio North",
      "Paper Kite",
      "Orbit Office",
    ][i];
    const application = row(
      "Job applications",
      [
        "Product designer",
        "UX researcher",
        "Senior designer",
        "Design systems lead",
        "Freelance illustrator",
        "Service designer",
      ][i],
      {
        Company,
        Stage,
        Resume: resume,
        Location: i % 2 ? "Remote" : "Bengaluru",
        ...(i === 2
          ? {
              Contact: contact,
              Interview: day(2) + "T15:00",
              Preparation: "Walk through the wayfinding case study.",
            }
          : {}),
      },
      -i - 1,
    );
    if (i === 2)
      row("Interviews", "Juniper portfolio round", {
        Application: application,
        When: day(2) + "T15:00",
        Preparation: "Explain two iterations of the bus map.",
      });
  }
  row(
    "Certifications",
    "Accessible interfaces",
    { Issuer: "Cedar Learning", Expiry: day(300) },
    -42,
  );
  row(
    "Achievements",
    "Community design award",
    { Issuer: "Neighbourhood library" },
    -16,
  );
  const client = row("Clients", "Green Lane Trust", {
    "Company or role": "Workshop sponsor",
    Email: "studio@example.org",
  });
  row("Companies", "Juniper Studio", {
    "Company or role": "Civic design consultancy",
    Address: "Bengaluru",
  });
  for (const [name, title] of Object.entries({
    "Career goals": "Lead a civic design team",
    "Skill development": "Facilitate interviews",
    "Programming revision": "Review array methods",
    "Technical learning": "TypeScript fundamentals",
    "Business ideas": "Accessible map templates",
  }))
    row(name, title, { Stage: "In progress", Progress: 55, Due: day(18) });
  row("Portfolio projects", "Wayfinding for everyone", {
    Stage: "In progress",
    Progress: 75,
    Due: day(18),
  });
  const job = row(
    "Freelance projects",
    "Workshop illustrations",
    { Stage: "Done", Client: client, Fee: 9500, Progress: 100, Due: day(-4) },
    -4,
  );
  row(
    "Work log",
    "Transit icons",
    { Project: job, Duration: 90, Notes: "Delivered final SVG files." },
    -4,
  );
  const pack = row("Packing", "Sketchbook and pencils", {
    Quantity: 1,
    Stage: "Needed",
    Due: day(10),
  });
  row("Travel", "A weekend in Mysuru", {
    Destination: "Mysuru",
    Departure: day(12),
    Return: day(14),
    Itinerary: "Market walk, palace gardens, breakfast with Noor.",
    "Packing list": pack,
  });
  row("Shopping", "Replacement water bottle", {
    Stage: "Needed",
    Quantity: 1,
    Due: day(4),
  });
  row("Family responsibilities", "Plan the family lunch", {
    Stage: "In progress",
    "Assigned to": "Samira",
    Due: day(3),
  });
  row("Household chores", "Water the balcony herbs", {
    Stage: "Needed",
    Repeat: "Every other day",
    Due: day(1),
  });
  const bike = row("Personal inventory", "City bicycle", {
    Category: "Transport",
    Location: "Garage",
    Cost: 17000,
    Quantity: 1,
  });
  const kettle = row("Household inventory", "Electric kettle", {
    Category: "Kitchen",
    Location: "Pantry",
    Cost: 2200,
    Quantity: 1,
    "Warranty ends": day(110),
  });
  row("Wardrobe", "Linen travel jacket", {
    Location: "Hall closet",
    Category: "Outerwear",
    Cost: 1800,
    Quantity: 1,
  });
  row("Documents", "Library membership", {
    Provider: "Community library",
    Expiry: day(35),
  });
  row("Warranties", "Kettle warranty", {
    Provider: "Kitchen Works",
    Expiry: day(110),
  });
  row("Digital subscriptions", "Design library", {
    Provider: "Studio Shelf",
    Expiry: day(5),
    Cost: 450,
  });
  row("Maintenance", "Descale kettle", { Item: kettle, Due: day(16) }, -14);
  row(
    "Vehicle maintenance",
    "Bicycle tune-up",
    { Item: bike, Cost: 650, Odometer: 950, Due: day(40) },
    -8,
  );
  const person = row("Contacts", "Noor Ahmed", {
    Email: "noor@example.org",
    Address: "Mysuru",
    Notes: "Walking tour host and sketching buddy.",
  });
  row("Emergency information", "Building reception", {
    Address: "Ground floor, east entrance",
    Notes: "Meet at the courtyard.",
  });
  for (const [i, name] of [
    "Important dates",
    "Birthdays",
    "Anniversaries",
  ].entries())
    row(
      name,
      ["Sketch club reunion", "Noor’s birthday", "First sketch walk"][i],
      { Person: person, Notes: "Send a handwritten card." },
      10 + i * 12,
    );
  for (const [i, name] of ["Gifts", "Wishlist", "Bucket list"].entries())
    row(
      name,
      ["Watercolour set", "Pocket camera", "Sketch the Western Ghats"][i],
      {
        Due: day(20 + i * 30),
        Cost: [1250, 18500, 7000][i],
        Done: false,
        ...(i === 0 ? { Person: person } : {}),
      },
    );
  const inventory = database("Inventory");
  inventory.title = "Workshop supplies";
  inventory.pinned = true;
  inventory.views.push(
    { ...view(), layout: "Gallery", name: "Kit at a glance" },
    {
      ...view(),
      layout: "Chart",
      name: "Stock",
      measure: inventory.fields[0].id,
      group: inventory.fields[3].id,
      aggregate: "Sum",
    },
  );
  define(inventory);
  for (const [title, Quantity, Price, Category] of [
    ["Large-print maps", 24, 18, "Printing"],
    ["Route cards", 48, 5, "Printing"],
    ["Marker sets", 6, 115, "Stationery"],
    ["Clipboards", 12, 75, "Stationery"],
    ["Name badges", 24, 8, "Printing"],
  ] as const)
    row(inventory.title, title, { Quantity, Price, Category });
}
