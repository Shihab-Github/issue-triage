# Labeling rules (draft, edit these to match your own judgment)

These rules decide what counts as "correct" in the evaluation set.
The same rules should end up in the classifier's system prompt.

## Judge only what the classifier can see

Label each issue from its **title and body only**. Do not use the repo's
label, the comments, or what you know about how the issue was resolved,
because the classifier never sees those.

## The three labels

**bug**: the library does not behave as it should.
- Crashes, exceptions, wrong output, rendering errors, regressions.
- Still a bug if it is phrased as a question ("why does X crash?") and the
  cause looks like the library.
- Still a bug if a workaround exists.

**feature**: the user wants something the library does not do today.
- New options, new APIs, new chart types.
- Changing a default, improving performance, redesigning internals.

**question**: the user wants help using the library.
- "How do I ...?", configuration help, unexpected behavior that is
  actually the documented behavior.
- No change to the library is needed to answer it.

## Ambiguous

If two labels are both reasonable, press `a` in the review tool, pick your
best guess, and add a short note. Ambiguous issues stay in the data and are
reported separately.

## Tie-breakers

- Unexpected behavior that is by design: **question**.
- Unexpected behavior that is not by design: **bug**.
- "It would be nice if ...": **feature**.
- Several problems in one issue: label by the main one, or mark ambiguous.
