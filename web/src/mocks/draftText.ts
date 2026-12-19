import type { Issue } from '../domain/issue';

/*
 * Writes the text of a draft reply for one issue.
 *
 * A real backend would call an LLM here. The mock builds the text from templates,
 * but from the issue's own data (author, label, duplicates), so each draft looks
 * different and plausibly "reads" the issue. The same issue always gets the same
 * text, which keeps the demo predictable.
 */
export function buildDraftText(issue: Issue): string {
  const greeting = `Hi @${issue.author}, thanks for opening this.`;

  let middle: string;
  if (issue.classification.label === 'bug') {
    middle =
      'This looks like a bug. We could not find a workaround yet, so we have marked it for the next maintenance release. Could you share the exact steps you took and the version you were using, so we can reproduce it?';
  } else if (issue.classification.label === 'feature') {
    middle =
      'This is a reasonable feature request. We have added it to our backlog. Upvote the issue if you would like to see it sooner, and tell us more about how you would use it.';
  } else {
    middle =
      'This sounds like a usage question. The documentation covers the basics, and if it does not answer your question, tell us which part is still unclear and we will improve it.';
  }

  const closing =
    issue.duplicates.length > 0
      ? `This also looks related to #${issue.duplicates[0]?.number ?? ''}, so we will keep the two in sync.`
      : 'We will follow up here as soon as we know more.';

  return `${greeting}\n\n${middle}\n\n${closing}`;
}

// Splits text into word-sized pieces that keep their trailing whitespace, so
// joining the pieces gives back exactly the original text. This imitates how an
// LLM emits a few characters at a time.
export function splitIntoChunks(text: string): string[] {
  return text.match(/\S+\s*|\s+/g) ?? [];
}
