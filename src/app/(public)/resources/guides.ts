import "server-only";
import { springIntake } from "@/shared/programme";
import { readRoadmap } from "../data";

type Guide = {
  category: "Technical" | "Research" | "Interview practice";
  title: string;
  description: string;
  steps: [string, string][];
};

type Entry = {
  track: "studio" | "dsa";
  topic: string;
} & Guide;

// Short exercises based on the published curriculum. Keep source files and private
// facilitator materials out of the shelf, even when they cover the same topic.
const guides: Entry[] = [
  {
    track: "dsa", topic: "Algorithmic thinking, Big O, arrays and strings",
    category: "Interview practice", title: "Big O with arrays and strings",
    description: "Compare two ways to spot a repeated character and explain the cost of each.",
    steps: [
      ["Agree on the input", "Try “tea”, “teat” and an empty string. Should “T” and “t” count as the same character? Write down your rule before you start."],
      ["Count comparisons", "Compare each character with every character after it. If all n characters are distinct, the first needs n − 1 comparisons, the next n − 2, and so on. That gives O(n²) time and O(1) extra space."],
      ["Trade memory for time", "Scan once, keeping a set of characters already seen. Stop at the first repeat. Assuming constant-time set operations on average, the scan takes O(n) time and uses up to O(n) extra space."],
      ["Change one assumption", "Suppose the input can contain only lowercase English letters. How many entries could the set hold now? Explain what changes in your space bound."],
    ],
  },
  {
    track: "studio", topic: "Git, GitHub and team workflow",
    category: "Technical", title: "Git and pull requests",
    description: "Take one issue through a branch, a peer review and a clean merge on GitHub.",
    steps: [
      ["Pick a small change", "Try fixing a missing setup step in the README. Open an issue describing where a new teammate gets stuck and what should happen instead."],
      ["Work on a branch", "From an up-to-date default branch, run git switch -c docs/setup. Edit the instructions, check git diff, then stage only the README and commit the change."],
      ["Make the review reproducible", "Push the branch and open a pull request. Link the issue, explain the change and ask a teammate to try the revised steps from a clean checkout."],
      ["Close the loop", "Address the review comments, resolve any conflicts and repeat the setup check. After merging, check the instructions on the default branch."],
    ],
  },
  {
    track: "studio", topic: "Debugging, code clarity and automated tests",
    category: "Technical", title: "A regression test for a bug",
    description: "Reproduce a defect, write a failing check and show that the fix holds.",
    steps: [
      ["Make the bug repeatable", "Record the smallest input that triggers the problem. For example, a form might accept a title made entirely of spaces."],
      ["Test the expected behaviour", "Pass a whitespace-only title to the validator. Assert that it rejects the title. Run the test and confirm it fails because the validator accepted the input."],
      ["Check the fix", "Change the validation rule and rerun the same test. Pair it with a valid title that contains spaces between words, then run the full suite."],
      ["Explain the limit", "Share the command and both results with a reviewer. A validator test still leaves a question for the interface. Does the user see a useful error and keep the rest of their work?"],
    ],
  },
  {
    track: "studio", topic: "HTTP and API contracts",
    category: "Technical", title: "API contract checklist",
    description: "Specify a request, its response and the errors a client needs to handle.",
    steps: [
      ["Describe one operation", "For a practice task list, try POST /tasks. Define the required title field, its type and whether you trim spaces before validating it."],
      ["Write a successful example", 'Send a JSON body such as {"title": "Review notes"}. Agree on a 201 response that includes the new task’s id and title.'],
      ["Describe failure", "Try a missing title, an empty string and a number. Choose a consistent validation status and name the field and the problem in the response."],
      ["Swap clients", "Ask a teammate to send the same examples using only the contract. Turn the examples into automated tests that check both status and response body."],
    ],
  },
  {
    track: "studio", topic: "CI, deployment and observability",
    category: "Technical", title: "Release and handover",
    description: "Verify a preview deployment, check a key task and rehearse a rollback.",
    steps: [
      ["Identify the release", "Record the commit and the last working version. Confirm that the pipeline ran lint, tests and build on the commit you plan to deploy."],
      ["Check the preview", "Choose a small user journey, such as creating a sample task and reloading the list. Write down the expected result and run the steps on the preview."],
      ["Follow a failure", "If a step fails, note the time, the request and the visible symptom. Look for the corresponding log entry and check which version served it."],
      ["Rehearse recovery", "On the practice preview, restore the last working version and repeat the same check. Ask a teammate to follow your notes and verify the result independently."],
    ],
  },
  {
    track: "studio", topic: "Problem discovery and team dynamics",
    category: "Research", title: "Your first user interview",
    description: "Ask about a real task, get consent and separate observations from assumptions.",
    steps: [
      ["Ask permission", "Explain what you want to learn, what you plan to record and who will see it. Ask before taking notes and let the person skip questions or stop."],
      ["Start with the last time", "Try “Walk me through the last time you had to organise this task.” Follow up with “What did you do next?” and “Where did you need help?”"],
      ["Keep evidence and interpretation separate", "“Checked the list twice” is an observation. “Didn’t trust the list” is a possible explanation. Ask what prompted the second check."],
      ["Compare accounts", "Remove identifying details. Write down the task, the current workaround and any evidence that challenges your interpretation. Decide what to check in the next interview."],
    ],
  },
  {
    track: "dsa", topic: "Mock interviews and integration",
    category: "Interview practice", title: "A 30-minute mock interview",
    description: "Pair up and practise explaining an unfamiliar problem under time pressure.",
    steps: [
      ["3 minutes · Clarify", "Choose a candidate and an interviewer. Have the candidate restate the task, confirm constraints and walk through a small example."],
      ["5 minutes · Establish a baseline", "Describe a straightforward solution. Trace it on the example and identify where it repeats work."],
      ["10 minutes · Improve the approach", "Compare alternatives and choose a data structure. Explain why the new approach still handles every valid input."],
      ["7 minutes · Write the code", "Implement the approach without relying on an IDE. Talk through each decision and explain how you handle a hint."],
      ["5 minutes · Check the result", "Trace a typical case and a boundary case. Justify time and space costs. Share one useful observation, then swap roles for the next round."],
    ],
  },
];

export type Resource = {
  title: string;
  description: string;
  category: Guide["category"] | "Programme";
  href: string;
  track: string;
  week?: number;
  steps?: Guide["steps"];
};

export async function readResources() {
  const [studio, dsa] = await Promise.all([readRoadmap(springIntake.studio.roadmap), readRoadmap(springIntake.dsa.roadmap)]);
  const roadmaps = { studio: studio.data, dsa: dsa.data };
  const labels = { studio: "Friday Studio", dsa: "LeetCode and DSA" };
  const resources: Resource[] = [];
  for (const track of ["studio", "dsa"] as const) {
    const roadmap = roadmaps[track];
    if (roadmap) resources.push({
      title: `${labels[track]} roadmap`, category: "Programme", track: labels[track],
      href: `/roadmaps/${roadmap.slug}`, description: springIntake[track].description,
    });
  }
  for (const { track, topic, ...guide } of guides) {
    const roadmap = roadmaps[track];
    const week = roadmap?.weeks.find(item => item.title === topic);
    if (roadmap && week) resources.push({
      ...guide, track: labels[track], week: week.weekNumber,
      href: `/roadmaps/${roadmap.slug}#week-${week.weekNumber}`,
    });
  }
  return { resources, unavailable: studio.unavailable || dsa.unavailable };
}
