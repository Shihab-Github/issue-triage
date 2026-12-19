import type { DuplicateCandidate, Issue, Label, ReviewStatus } from '../domain/issue';
import { LABELS } from '../domain/issue';

/*
 * Generates realistic fake issues for the mock backend.
 *
 * The output is DETERMINISTIC: the same seed always produces the same issues.
 * That keeps demos, screenshots and bug reports reproducible. We get this by
 * using a seeded random number generator instead of Math.random().
 */

// ---------------------------------------------------------------------------
// Seeded random numbers
// ---------------------------------------------------------------------------

// "mulberry32": a tiny, well-known seeded generator. Each call returns a number
// from 0 (inclusive) to 1 (exclusive), like Math.random(), but the sequence is
// fully determined by the seed.
function createRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

function pickOne<T>(items: readonly T[], random: () => number): T {
  const item = items[Math.floor(random() * items.length)];
  if (item === undefined) {
    // With noUncheckedIndexedAccess, an array lookup might be undefined, so we
    // handle that case explicitly. It only happens for an empty list.
    throw new Error('pickOne was called with an empty list.');
  }
  return item;
}

function between(min: number, max: number, random: () => number): number {
  return min + random() * (max - min);
}

function roundToTwoDecimals(value: number): number {
  return Math.round(value * 100) / 100;
}

// ---------------------------------------------------------------------------
// Raw material: topics, authors, environments
// ---------------------------------------------------------------------------

// A "topic" is one underlying problem or request. Several issues can share a
// topic with different wording. That is how real duplicates arise, and how we
// create them here.
type Topic = {
  label: Label;
  titles: readonly string[];
  body: string;
  reason: string;
};

const TOPICS: readonly Topic[] = [
  {
    label: 'bug',
    titles: [
      'App crashes when saving an empty form',
      'Unhandled exception on empty form submit',
      'Saving a blank form throws TypeError',
    ],
    body: 'Clicking Save with no fields filled in throws an unhandled exception and the page goes blank.',
    reason: 'Describes a crash with clear steps to reproduce.',
  },
  {
    label: 'bug',
    titles: [
      'Redirect loop after session expires',
      'Login page keeps reloading after being idle',
      'Infinite redirect when the token times out',
    ],
    body: 'After leaving the app open for a while, any click sends me back to the login page, which immediately redirects again.',
    reason: 'Unexpected behaviour with a reproducible trigger.',
  },
  {
    label: 'bug',
    titles: [
      'Date picker shows the wrong month',
      'Calendar opens on the previous month',
      'Date picker off by one month near month end',
    ],
    body: 'Opening the date picker on the 31st shows the previous month instead of the current one.',
    reason: 'Incorrect output compared with documented behaviour.',
  },
  {
    label: 'bug',
    titles: [
      'CSV export drops the last row',
      'Last record missing from exported CSV',
      'Export to CSV is one row short',
    ],
    body: 'The exported CSV always has one row fewer than the table on screen. The missing row is the last one.',
    reason: 'Data is lost in a clearly reproducible way.',
  },
  {
    label: 'bug',
    titles: [
      'Memory grows when switching tabs quickly',
      'Memory leak after repeated tab changes',
      'Browser slows down after switching views many times',
    ],
    body: 'Memory use climbs by roughly 20 MB on every switch between views and never comes back down.',
    reason: 'Reports a performance regression with measurable symptoms.',
  },
  {
    label: 'feature',
    titles: ['Add a dark mode', 'Please support a dark theme', 'Dark mode option in settings'],
    body: 'Working late with the bright theme is tiring. A dark mode, ideally following the system setting, would help a lot.',
    reason: 'Asks for new functionality that does not exist yet.',
  },
  {
    label: 'feature',
    titles: [
      'Keyboard shortcuts for navigation',
      'Allow moving between items with the keyboard',
      'Add vim-style shortcuts',
    ],
    body: 'It would speed up my workflow if I could move between items and take actions without touching the mouse.',
    reason: 'A request for an enhancement rather than a defect.',
  },
  {
    label: 'feature',
    titles: [
      'Export reports as PDF',
      'PDF export for reports',
      'Can reports be downloaded as PDF?',
    ],
    body: 'We need to attach reports to emails. A PDF export next to the existing CSV export would be perfect.',
    reason: 'Asks for a new export format.',
  },
  {
    label: 'feature',
    titles: [
      'Bulk edit for selected rows',
      'Edit many items at once',
      'Multi-select with batch actions',
    ],
    body: 'Changing the status of 50 items one at a time takes forever. Let me select several and edit them together.',
    reason: 'Proposes a new capability to save time.',
  },
  {
    label: 'question',
    titles: [
      'How do I configure a proxy?',
      'Proxy settings behind a corporate firewall',
      'Where do I set the HTTP proxy?',
    ],
    body: 'Our network requires a proxy. I could not find where to set it. Is there a config option or an environment variable?',
    reason: 'The author is asking how to use an existing feature.',
  },
  {
    label: 'question',
    titles: [
      'What is the difference between draft and published?',
      'Draft vs published states explained?',
      'When does a draft become visible to others?',
    ],
    body: 'The docs mention both states but I am not sure when a draft turns into a published item or who can see each.',
    reason: 'A request for clarification of documented behaviour.',
  },
  {
    label: 'question',
    titles: [
      'Is there an API rate limit?',
      'Rate limits for the REST API',
      'How many requests per minute are allowed?',
    ],
    body: 'We plan to call the API from a nightly job. Is there a rate limit I should design around?',
    reason: 'Asks for information, not a change.',
  },
  {
    label: 'question',
    titles: [
      'How do I migrate from v1 to v2?',
      'Upgrade guide from version 1?',
      'Breaking changes between v1 and v2',
    ],
    body: 'We are on v1 and want to move to v2. Is there a migration guide, and what are the breaking changes?',
    reason: 'The author wants guidance on a process.',
  },
];

const AUTHORS: readonly string[] = [
  'octocat',
  'mona-lisa',
  'devkaren',
  'tobias-w',
  'priya-codes',
  'jlee',
  'mariana-s',
  'noah-fischer',
  'ayasuda',
  'grace-h',
  'omar-dev',
  'liu-wen',
  'sven-k',
  'ingrid-b',
  'ravi-p',
  'chloe-m',
  'felix-r',
  'hana-t',
  'diego-a',
  'nina-v',
];

const PLATFORMS: readonly string[] = [
  'macOS 15',
  'Windows 11',
  'Ubuntu 24.04',
  'iOS 19',
  'Android 16',
];
const VERSIONS: readonly string[] = ['2.1.0', '2.2.3', '2.3.1', '2.4.0', '2.4.2'];

// ---------------------------------------------------------------------------
// Building one issue
// ---------------------------------------------------------------------------

function buildReply(label: Label): string {
  if (label === 'bug') {
    return 'Thanks for the report! We could reproduce this and are working on a fix. We will update this issue when it ships.';
  }
  if (label === 'feature') {
    return 'Thanks for the suggestion! We have added this to our backlog. Upvote the issue if you would like to see it sooner.';
  }
  return 'Thanks for asking! Please see the documentation linked below. If that does not answer your question, tell us what is still unclear.';
}

function chooseStatus(random: () => number): ReviewStatus {
  const roll = random();
  if (roll < 0.8) {
    return 'pending';
  }
  if (roll < 0.92) {
    return 'approved';
  }
  return 'rejected';
}

// About one issue in six gets a LOW-confidence classification, and half of
// those get the WRONG label. That gives a reviewer realistic work to do.
function classify(topic: Topic, random: () => number): Issue['classification'] {
  const isLowConfidence = random() < 0.18;

  if (!isLowConfidence) {
    return {
      label: topic.label,
      confidence: roundToTwoDecimals(between(0.62, 0.99, random)),
      reason: topic.reason,
    };
  }

  const otherLabels = LABELS.filter((label) => label !== topic.label);
  const isWrong = random() < 0.5;
  const label = isWrong ? pickOne(otherLabels, random) : topic.label;

  return {
    label,
    confidence: roundToTwoDecimals(between(0.35, 0.58, random)),
    reason: `Could be read as a ${label}, but the wording is ambiguous.`,
  };
}

// ---------------------------------------------------------------------------
// Public function
// ---------------------------------------------------------------------------

const FIRST_ISSUE_NUMBER = 101;
const NEWEST_ISSUE_TIME = Date.UTC(2026, 11, 18, 12, 0, 0); // 18 December 2026, 12:00 UTC
const HOUR_IN_MS = 60 * 60 * 1000;

export function generateIssues(count: number, seed: number): Issue[] {
  const random = createRandom(seed);
  const issues: Issue[] = [];

  // Remembers which earlier issues belong to each topic, so a new issue can
  // point back at them as possible duplicates.
  const earlierIssuesByTopic = new Map<number, Issue[]>();

  for (let index = 0; index < count; index += 1) {
    const topicIndex = Math.floor(random() * TOPICS.length);
    const topic = TOPICS[topicIndex];
    if (topic === undefined) {
      throw new Error(`No topic at index ${topicIndex}.`);
    }

    const number = FIRST_ISSUE_NUMBER + index;
    const hoursAgo = (count - 1 - index) * 2.5 + random();
    const createdAt = new Date(NEWEST_ISSUE_TIME - hoursAgo * HOUR_IN_MS).toISOString();

    // Bugs usually mention where they happen.
    const platform = topic.label === 'bug' ? pickOne(PLATFORMS, random) : null;
    const title = pickOne(topic.titles, random);
    const body =
      platform === null
        ? topic.body
        : `${topic.body}\n\nEnvironment: ${platform}, version ${pickOne(VERSIONS, random)}.`;

    // Link back to up to three earlier issues on the same topic, but only some
    // of the time. Not every issue has a duplicate.
    const earlierSameTopic = earlierIssuesByTopic.get(topicIndex) ?? [];
    const duplicates: DuplicateCandidate[] = [];
    if (random() < 0.6) {
      for (const earlier of earlierSameTopic.slice(-3)) {
        duplicates.push({
          number: earlier.number,
          title: earlier.title,
          similarity: roundToTwoDecimals(between(0.72, 0.97, random)),
        });
      }
      duplicates.sort((a, b) => b.similarity - a.similarity);
    }

    const status = chooseStatus(random);
    const classification = classify(topic, random);

    const issue: Issue = {
      number,
      title,
      body,
      author: pickOne(AUTHORS, random),
      createdAt,
      status,
      classification,
      duplicates,
      // Only approved issues have a reply, because approving is what sends it.
      reply: status === 'approved' ? buildReply(classification.label) : null,
    };

    issues.push(issue);
    earlierIssuesByTopic.set(topicIndex, [...earlierSameTopic, issue]);
  }

  // The API returns the newest issue first.
  return issues.reverse();
}
