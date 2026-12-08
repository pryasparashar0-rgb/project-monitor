import { addDays, today, toDayString } from "./dates";
import type { Priority, Project, ProjectStatus, Task, TaskStatus, Update } from "./types";
import type { Snapshot } from "./store";

interface Seed {
  name: string;
  manager: string;
  description: string;
  status: ProjectStatus;
  startOffset: number;
  endOffset: number;
  budget: number;
  progress: number;
  costFactor: number; // actual cost ÷ earned value (1.2 = 20% over)
  pace: number[]; // relative pace per check-in, shapes the progress curve
  tasks: [string, TaskStatus, Priority, number | null][];
}

const SEEDS: Seed[] = [
  {
    name: "Campus Library Renovation",
    manager: "Ananya Rao",
    description: "Full interior renovation of the central library: new reading halls, lighting, air conditioning and a digital catalogue zone.",
    status: "active", startOffset: -92, endOffset: 30, budget: 4_800_000, progress: 58, costFactor: 1.22,
    pace: [1.2, 1.1, 1, 0.8, 0.7, 0.6, 0.6],
    tasks: [
      ["Demolish old shelving", "done", "medium", -70],
      ["Electrical rewiring", "done", "high", -40],
      ["Install AC ducting", "doing", "high", -6],
      ["False ceiling and lighting", "doing", "medium", 8],
      ["Flooring", "todo", "medium", 18],
      ["Furniture delivery", "todo", "low", 25],
      ["Fire safety inspection", "todo", "high", 28],
    ],
  },
  {
    name: "Hostel Wi-Fi Upgrade",
    manager: "Rohit Verma",
    description: "Replace old routers across 4 hostel blocks with managed mesh access points and a central controller.",
    status: "active", startOffset: -40, endOffset: 22, budget: 1_200_000, progress: 72, costFactor: 0.93,
    pace: [1, 1, 1.1, 1.1, 1.2],
    tasks: [
      ["Site survey of all blocks", "done", "high", -34],
      ["Order access points", "done", "high", -25],
      ["Install Block A and B", "done", "medium", -8],
      ["Install Block C", "doing", "medium", 4],
      ["Install Block D", "todo", "medium", 12],
      ["Speed test and sign-off", "todo", "low", 20],
    ],
  },
  {
    name: "Smart Parking System",
    manager: "Kabir Shah",
    description: "Sensors and a display board showing free parking slots at the main gate, with a live web view.",
    status: "active", startOffset: -125, endOffset: -6, budget: 1_800_000, progress: 86, costFactor: 1.31,
    pace: [1, 0.9, 0.8, 0.7, 0.6, 0.5, 0.4],
    tasks: [
      ["Sensor vendor shortlist", "done", "medium", -110],
      ["Install ground sensors", "done", "high", -60],
      ["Gate display board", "doing", "high", -12],
      ["Web dashboard", "doing", "medium", -4],
      ["Security audit", "todo", "high", -2],
    ],
  },
  {
    name: "Solar Rooftop Installation",
    manager: "Meera Iyer",
    description: "150 kW rooftop solar plant on the academic block with net metering.",
    status: "active", startOffset: -60, endOffset: 75, budget: 2_500_000, progress: 51, costFactor: 0.88,
    pace: [0.8, 1, 1.2, 1.3, 1.3],
    tasks: [
      ["Structural load check", "done", "high", -50],
      ["Panel procurement", "done", "high", -30],
      ["Mounting structures", "doing", "medium", 10],
      ["Inverter installation", "todo", "medium", 35],
      ["Net metering approval", "todo", "high", 60],
    ],
  },
  {
    name: "College Fest Website",
    manager: "Pryas Parashar",
    description: "Registration, schedule and live results website for the annual fest.",
    status: "completed", startOffset: -80, endOffset: -30, budget: 150_000, progress: 100, costFactor: 0.9,
    pace: [1, 1.2, 1.1, 1],
    tasks: [
      ["Design pages", "done", "medium", -70],
      ["Registration with payments", "done", "high", -50],
      ["Live results board", "done", "medium", -35],
    ],
  },
  {
    name: "Chemistry Lab Equipment",
    manager: "Dr. S. Nair",
    description: "Procure and install new fume hoods and spectrometers for the chemistry lab.",
    status: "planning", startOffset: 12, endOffset: 70, budget: 3_200_000, progress: 0, costFactor: 1,
    pace: [],
    tasks: [
      ["Collect quotations", "todo", "high", 20],
      ["Purchase committee approval", "todo", "medium", 30],
    ],
  },
];

const uid = () => crypto.randomUUID();
const iso = (d: Date) => d.toISOString();

export function buildDemoData(): Snapshot {
  const now = today();
  const projects: Project[] = [];
  const tasks: Task[] = [];
  const updates: Update[] = [];

  for (const s of SEEDS) {
    const id = uid();
    const start = addDays(now, s.startOffset);
    const actual = Math.round(s.budget * (s.progress / 100) * s.costFactor);
    const lastUpdate = s.pace.length ? addDays(now, -Math.min(3, Math.max(0, -s.endOffset))) : start;
    projects.push({
      id, name: s.name, manager: s.manager, description: s.description, notes: "",
      status: s.status, start_date: toDayString(start), deadline: toDayString(addDays(now, s.endOffset)),
      budget: s.budget, actual_cost: actual, progress: s.progress, share_token: null,
      created_at: iso(start), updated_at: iso(s.pace.length ? lastUpdate : start),
    });

    // Progress check-ins spread from the start to the most recent update, shaped by `pace`.
    if (s.pace.length) {
      const total = s.pace.reduce((a, b) => a + b, 0);
      const endDay = s.status === "completed" ? addDays(now, s.endOffset - 2) : lastUpdate;
      const span = Math.max(1, Math.round((endDay.getTime() - start.getTime()) / 86_400_000));
      let acc = 0;
      s.pace.forEach((w, i) => {
        acc += w;
        const at = addDays(start, Math.round((span * (i + 1)) / s.pace.length));
        at.setHours(10 + (i % 6), 15 * (i % 4));
        if (at.getTime() > Date.now()) at.setTime(Date.now() - 3_600_000);
        const prog = Math.round((s.progress * acc) / total);
        updates.push({
          id: uid(), project_id: id, progress: prog,
          actual_cost: Math.round(s.budget * (prog / 100) * s.costFactor),
          note: i === s.pace.length - 1 ? "Latest site review" : "", created_at: iso(at),
        });
      });
    }

    s.tasks.forEach(([title, status, priority, due], i) => {
      const created = addDays(start, 1);
      tasks.push({
        id: uid(), project_id: id, title, status, priority,
        due_date: due === null ? null : toDayString(addDays(now, due)), position: i,
        created_at: iso(created),
        completed_at: status === "done" ? iso(addDays(now, (due ?? 0) - 1)) : null,
      });
    });
  }
  return { projects, tasks, updates };
}
