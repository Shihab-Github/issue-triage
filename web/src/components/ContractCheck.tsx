import { issueSchema } from '../domain/issue';
import { invalidSamplePayload, validSamplePayload } from '../domain/samples';

/*
 * A temporary panel that makes the API contract visible in the browser. It
 * runs two sample payloads through the same schema the API client uses: one
 * is accepted, one is rejected with a list of exactly what is wrong.
 *
 * It is removed once the real issue detail pane exists (Milestone 5).
 */
export default function ContractCheck() {
  // safeParse never throws. It returns an object that says whether the data
  // matched the schema, and either the typed data or a list of problems.
  const validResult = issueSchema.safeParse(validSamplePayload);
  const invalidResult = issueSchema.safeParse(invalidSamplePayload);

  return (
    <div className="mt-8 grid gap-6 xl:grid-cols-2">
      <section aria-label="Valid payload" className="rounded-lg border border-slate-200 bg-white">
        <h3 className="border-b border-slate-200 px-4 py-3 text-sm font-semibold text-emerald-700">
          Accepted: matches the contract
        </h3>
        <pre className="overflow-x-auto px-4 py-3 text-xs text-slate-700">
          {JSON.stringify(validSamplePayload, null, 2)}
        </pre>
        {validResult.success ? (
          <p className="border-t border-slate-200 px-4 py-3 text-sm text-slate-600">
            Typed result: issue #{validResult.data.number} is a{' '}
            <strong>{validResult.data.classification.label}</strong> with{' '}
            {Math.round(validResult.data.classification.confidence * 100)}% confidence.
          </p>
        ) : null}
      </section>

      <section aria-label="Invalid payload" className="rounded-lg border border-slate-200 bg-white">
        <h3 className="border-b border-slate-200 px-4 py-3 text-sm font-semibold text-rose-700">
          Rejected: breaks the contract
        </h3>
        <pre className="overflow-x-auto px-4 py-3 text-xs text-slate-700">
          {JSON.stringify(invalidSamplePayload, null, 2)}
        </pre>
        {invalidResult.success ? null : (
          <ul className="space-y-1 border-t border-slate-200 px-4 py-3 text-sm text-slate-600">
            {invalidResult.error.issues.map((problem) => (
              <li key={`${problem.path.join('.')}-${problem.code}`}>
                <code className="rounded bg-slate-100 px-1 py-0.5 text-xs">
                  {problem.path.join('.') || '(root)'}
                </code>{' '}
                {problem.message}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
