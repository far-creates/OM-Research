/**
 * Sample library used to seed the local SQLite database on first run.
 * Everything in this file is fixture data — replace it with a real library
 * import once the Reader and Station folder indexing land.
 */

export type SeedStation = {
  id: string;
  name: string;
  summary: string;
  folderPath: string;
  createdMsAgo: number;
};

export type SeedPaper = {
  id: string;
  stationId: string;
  title: string;
  authors: string;
  year: number;
  pageCount: number;
  currentPage: number;
  minutesLeft: number;
  openedMsAgo: number;
};

export type SeedQuestion = {
  id: string;
  paperId: string;
  body: string;
  answered: boolean;
  createdMsAgo: number;
};

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

export const seedStations: SeedStation[] = [
  {
    id: "stn-llm-education",
    name: "LLM in Education",
    summary: "Classroom trials, scaffolding studies and policy reviews from 2023 onwards.",
    folderPath: "~/Research/LLM-in-Education",
    createdMsAgo: 74 * DAY,
  },
  {
    id: "stn-research-methods",
    name: "Research Methods",
    summary: "Mixed-methods design, coding schemes and validity checklists.",
    folderPath: "~/Research/Research-Methods",
    createdMsAgo: 51 * DAY,
  },
  {
    id: "stn-knowledge-management",
    name: "Knowledge Management",
    summary: "Personal knowledge bases, zettelkasten practice and organisational memory.",
    folderPath: "~/Research/Knowledge-Management",
    createdMsAgo: 38 * DAY,
  },
  {
    id: "stn-causal-inference",
    name: "Causal Inference",
    summary: "DAGs, natural experiments and sensitivity analysis for observational data.",
    folderPath: "~/Research/Causal-Inference",
    createdMsAgo: 27 * DAY,
  },
  {
    id: "stn-reading-queue",
    name: "To Read This Month",
    summary: "Inbox station: everything imported this month that still needs a first pass.",
    folderPath: "~/Research/Inbox",
    createdMsAgo: 9 * DAY,
  },
];

export const seedPapers: SeedPaper[] = [
  {
    id: "pap-scaffolded-reading",
    stationId: "stn-llm-education",
    title: "Scaffolded reading with generative models in secondary classrooms",
    authors: "A. Okafor, M. Lindqvist, R. Bhatt",
    year: 2025,
    pageCount: 62,
    currentPage: 41,
    minutesLeft: 24,
    openedMsAgo: 2 * HOUR,
  },
  {
    id: "pap-station-metadata",
    stationId: "stn-research-methods",
    title: "Metadata retention when research folders are reorganised",
    authors: "S. Iyer, T. Nakamura",
    year: 2024,
    pageCount: 34,
    currentPage: 9,
    minutesLeft: 31,
    openedMsAgo: 1 * DAY,
  },
  {
    id: "pap-zettelkasten-scale",
    stationId: "stn-knowledge-management",
    title: "Zettelkasten at scale: what breaks past 10,000 notes",
    authors: "J. Meier, P. Osei",
    year: 2023,
    pageCount: 48,
    currentPage: 22,
    minutesLeft: 18,
    openedMsAgo: 3 * DAY,
  },
  {
    id: "pap-dag-critique",
    stationId: "stn-causal-inference",
    title: "A practical critique of DAG-first study design",
    authors: "L. Fournier",
    year: 2024,
    pageCount: 29,
    currentPage: 0,
    minutesLeft: 29,
    openedMsAgo: 5 * DAY,
  },
  {
    id: "pap-annotation-taxonomy",
    stationId: "stn-reading-queue",
    title: "An annotation taxonomy for long-form technical reading",
    authors: "H. Adeyemi, C. Rossi",
    year: 2025,
    pageCount: 21,
    currentPage: 0,
    minutesLeft: 21,
    openedMsAgo: 6 * DAY,
  },
];

export const seedQuestions: SeedQuestion[] = [
  {
    id: "q-1",
    paperId: "pap-scaffolded-reading",
    body: "How does the study separate model fluency from scaffolding effect?",
    answered: false,
    createdMsAgo: 90 * 60 * 1000,
  },
  {
    id: "q-2",
    paperId: "pap-scaffolded-reading",
    body: "Does the p.41 protocol apply to undergraduate seminars or only K-12?",
    answered: false,
    createdMsAgo: 70 * 60 * 1000,
  },
  {
    id: "q-3",
    paperId: "pap-scaffolded-reading",
    body: "Where is the effect size reported for the delayed post-test?",
    answered: false,
    createdMsAgo: 45 * 60 * 1000,
  },
  {
    id: "q-4",
    paperId: "pap-station-metadata",
    body: "Is the folder-hash approach stable across operating systems?",
    answered: true,
    createdMsAgo: 2 * DAY,
  },
];

/** Five weeks of focus sessions, denser in the last seven days. */
export function seedSessions(now: number) {
  const plan = [3, 1, 4, 2, 0, 2, 3, 4, 3, 1, 0, 2, 4, 3, 2, 5, 4, 2, 3, 1, 4, 3, 2, 5, 4, 3, 2, 4];
  const sessions: { id: string; stationId: string; startedAt: string; minutes: number }[] = [];
  plan.forEach((count, dayIndex) => {
    for (let i = 0; i < count; i += 1) {
      const started = now - (plan.length - dayIndex) * DAY + (9 + i * 2) * HOUR;
      sessions.push({
        id: `focus-${dayIndex}-${i}`,
        stationId: i % 2 === 0 ? "stn-llm-education" : "stn-knowledge-management",
        startedAt: new Date(started).toISOString(),
        minutes: 25,
      });
    }
  });
  return sessions;
}
