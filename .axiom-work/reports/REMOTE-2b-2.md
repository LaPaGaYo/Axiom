# REMOTE-2b attempt 2 — keep redaction inside each authored text

Date: 2026-11-30. Assigned branch: `axiom/attempt/REMOTE-2b/2`. Starting HEAD: `15725f25cc`; sidecar base `main`: `792f5e3eb5`; attempt 1 candidate: `70f1f17d28`. This is the bounded NEEDS_FIX correction in the attempt 2 addendum, not a new delivery phase. Attempt 1's report remains unchanged. Local checks below are implementation evidence for the independent verifier, not Candidate verification or Mission completion.

## Changes and execution order

Changed only:

- `src/main/axiom/delivery/review-text.ts`: redaction now belongs to the pure text function; reuse `sliceAtCodeUnitLimit`; budget the final strings only; return `redacted` along with `title` and `body`.
- `src/main/axiom/delivery/review-step.ts`: destructure those three results, send `title` and `body` unchanged, record `redacted`, hash the sent body. This file names no redactor.
- `src/main/axiom/delivery/review-text.test.ts`: add the surrogate-boundary test; all original tests unchanged.
- `src/main/axiom/delivery/review-step.test.ts`: add the three fence regressions and import their shared assertion helper; the only change to an original test is title 17's whole-argument comparison, which now spells out `title: text.title` and `body: text.body` instead of spreading the enlarged return object into provider inputs.
- New `src/main/axiom/delivery/review-fence.test-support.ts`: one CommonMark fence scanner and shared fixture/assertion setup for the three new step tests.
- `docs/reference/control-plane.md`: only the caps and redaction paragraphs in `### Review on the hosting platform（REMOTE-2b）` change.
- This report. No other product code, test, spec, document, operating file, or dependency changes.

The verified defect was the order of operations: redacting the assembled Markdown allowed a rule with cross-line whitespace to consume the closing fence as a value. The next text then appeared outside a code block. A private-key pattern spanning two report texts could similarly consume the intervening fences. The initial failing run reproduced all three and the surrogate cut before product edits.

For each authored body text:

1. Pass that text alone through `redactContext`, then the kernel's `redactString`, via the existing `redactReviewText` export. Neither receives the skeleton, another report field, or a fence line.
2. Compare the redacted text with the original and accumulate the per-invocation `redacted` flag. No report object is mutated and no clock, randomness, I/O, or model is used.
3. If needed, cut the redacted text with the existing `sliceAtCodeUnitLimit` from `src/shared/surrogate-safe-text-slice.ts`. The 2,000 UTF-16-unit budget still includes the newline and fixed notice `[Full text is in the local completion report.]`; a cut through a surrogate pair moves back one unit.
4. Compute a fence at least three backticks wide and strictly longer than every backtick run remaining in that text. Then put the text inside it. For example, a remaining run of four backticks gets a five-backtick fence.
5. Assemble the existing body sections unchanged. The body budget counts their final lengths, including fences, and stays below 60,000 UTF-16 units; whole trailing Task sections and the existing large-list fallback are unchanged. There is no second redaction pass over a section or over the body.

This applies to the objective, constraints, criteria, Task titles, summaries, limitations, risks, follow-ups, open questions, cancel rationales, human verification rationales, plan risk descriptions and mitigations, and verification commands. Axiom's headings, status words, ids, hashes and other identifiers are untouched.

For the title, select the first usable objective line using the existing whitespace/control-character normalization; redact that line alone in the same order; then use `sliceAtCodeUnitLimit` with a 100-unit limit. An empty objective still uses the existing Mission-id fallback. The title remains a title rather than a fenced body field.

`reviewText(report, artifactId, hash)` now returns `{ title, body, redacted }`. `openDeliveryReview` forwards exactly `title` and `body`, leaves `draft: false` and `useTemplate: false` unchanged, and records `bodySha256: sha256(body)` and the returned `redacted`. Its provider/error containment, call arguments, write, approval and state handling are unchanged. `review-step.ts` contains none of `redactContext`, `redactString`, or `redactReviewText`.

## Four regression tests

1. `a text that ends with a label keeps its closing fence in what is sent`: an integrated Task's summary ends with a label and colon assembled at runtime; its limitation contains a runtime-built issue-closing reference and mention. The assertion inspects the actual body handed to the fake provider, verifies both texts remain, and verifies neither the issue reference nor mention exists outside code blocks.
2. `a last line that sets a variable to nothing keeps its closing fence in what is sent`: the same setup with an uppercase variable name followed by an empty assignment on the summary's last line. It proves the environment-line rule cannot take the closing fence.
3. `private key markers in two texts do not join their code blocks in what is sent`: a runtime-built begin marker is in the summary; a runtime-built end marker is in the limitation, followed by four backticks and the issue reference and mention. It proves that redaction across separate report fields cannot remove their fences and expose the issue text. Both original texts remain in the sent body.
4. `a cut never leaves half a character behind`: an emoji straddles the title's 100-unit boundary, and another straddles the free-text payload boundary after reserving the fixed notice within 2,000 units. Both returned strings must be well formed; the title is exactly the 99-unit prefix, and the body contains the intact prefix followed by the notice, without a replacement or dangling surrogate.

The first three share `outsideBlocks`: a line containing only N backticks, N >= 3, opens a block; the next backtick-only line with at least N backticks closes it. Shorter lines do not close it. The scanner removes all block lines and contents (an unclosed block runs to the end) and returns only outside text. It is deliberately different from the old text test's exact-width regular expression; that old title and helper remain unchanged.

The step test still replaces both kernel entry points for the entire file. `forge-provider` is wholly replaced with `getForgeProviderById: vi.fn()`, returning arranged fake providers only. `hosted-review-creation-provider` keeps the original pure copy function and replaces `isProviderAuthenticated` with a fake. Existing unexpected-operation assertions remain active. The shared new assertion uses the same arranged provider and no real CLI or HTTP path. No real service, `gh`, `glab`, model CLI, browser, or checkout remote was used.

## Red checks and restoration

Initial test-first run: `/tmp/remote-2b-2-initial-red.log`, direct Bun runner on the two changed test files, **4 assertion failures / 17 passes**. After the fix, `/tmp/remote-2b-2-focused-green.log` has **21 passes**.

Attempt 1 substitution: saved both current product files to a fresh OS temporary directory; wrote `git show 70f1f17d28:src/main/axiom/delivery/review-text.ts` and `git show 70f1f17d28:src/main/axiom/delivery/review-step.ts` to their respective paths; ran all five REMOTE-2b unit files without typechecking the substituted tree; restored both files in `finally` and compared their bytes with the saved versions. **4 failures / 34 passes**. Each of the three fence titles fails at `expect(outside).not.toContain(issue)` in the shared helper: the issue text is outside a CommonMark block. The cut title fails at `expect(title.isWellFormed()).toBe(true)`, receiving false. All failures are `AssertionError`, with no load failure, TypeError, ReferenceError or timeout. No original title fails, including title 17's updated comparison. Evidence: `/tmp/remote-2b-2-attempt1-red.log` and `.json`; backup directory `/var/folders/71/dmf5g_3n6dz5jyfqcn85_rhm0000gn/T/remote-2b-2-attempt1-backup-wrmul_f4`.

Main substitution: saved the six brief-named files, wrote each from `git show main:<path>`, ran the same five test files without typechecking, then restored all six in `finally` and verified their bytes. **9 failures / 29 passes**. The four original delivery red titles (24–26 and 28) fail at the missing first review audit expectation. The five original read-model red titles (29–31, 33–34) fail on the absent review or approval sentence. The four added tests all pass with the six main files substituted. Every failure is an assertion, with no load/runtime/timeout failure. Evidence: `/tmp/remote-2b-2-main-red.log` and `.json`; backup directory `/var/folders/71/dmf5g_3n6dz5jyfqcn85_rhm0000gn/T/remote-2b-2-main-backup-2iyz8cvx`.

## Documentation

`docs/reference/control-plane.md:690` now counts the post-redaction free text and title in UTF-16 units, documents the surrogate-safe cuts, and budgets only the assembled final strings rather than both pre- and post-redaction forms. It preserves the existing limits, omission notices and whole-section strategy.

`docs/reference/control-plane.md:692` now specifies independent redaction before truncation and fencing, no redaction of the assembled body or Axiom identifiers, the fence-consuming cross-line failure this avoids, the new `{title, body, redacted}` return/forwarding behavior, and the cross-text-pattern limitation. Its existing local-evidence and broad labelled/environment-value caveats remain.

No heading or other section changed. Attempt 1's report is intentionally left as its historical account; this report and the current reference subsection describe attempt 2.

## Verification commands and results

Used this checkout's existing toolchain: Node 24.21.0 selected by prepending `/Users/henry/.nvm/versions/node/v24.21.0/bin` to PATH; pnpm 12.14.0; the pinned Bun runner and Vitest 5.0.5. No installation, rebuild, dependency change or node_modules manipulation.

`pnpm test`, `pnpm tc`, and `pnpm run typecheck:e2e` each failed in the wrapper's `build:packages` / `tsx` step with `listen EPERM`. As instructed, I did not debug that step and used the authorized direct stages. These wrappers are not reported as passing. Their logs are `/tmp/remote-2b-2-test-wrapper.log`, `/tmp/remote-2b-2-tc-wrapper.log`, and `/tmp/remote-2b-2-e2e-wrapper.log`.

The five-file test target below is, in order: `src/main/axiom/delivery/review-text.test.ts`, `src/main/axiom/delivery/review-gate.test.ts`, `src/main/axiom/delivery/review-step.test.ts`, `src/main/axiom/delivery/mission-deliver-review.test.ts`, and `src/main/axiom/read-models/awaiting-merge-review.test.ts`.

| Command / check | Observed result | Evidence |
|---|---|---|
| `pnpm exec oxfmt` on the five changed/new TypeScript files | Exit 0; retained formatter output; no Markdown, JSON or unrelated file formatted | Tool output; final diff |
| Direct Bun runner on the two changed test files before and after the fix | 4 expected assertion failures / 17 passes before; 21 passes after | `remote-2b-2-initial-red.log`, `remote-2b-2-focused-green.log` in `/tmp` |
| `node config/scripts/run-vitest.mjs run --config config/vitest.config.ts <five files>` on the restored final tree | **38/38 pass**, five files | `/tmp/remote-2b-2-green-bun.log` |
| `ORCA_BACKGROUND_LAUNCH=1 pnpm exec vitest run --config config/vitest.config.ts <five files>` | **38/38 pass** under Node, five files | `/tmp/remote-2b-2-green-node.log` |
| Attempt 1's two product files substituted, all five test files | **4 expected assertion failures / 34 passes**, both files restored byte for byte | `/tmp/remote-2b-2-attempt1-red.log`, `.json` |
| Main's six product files substituted, all five test files | **9 expected assertion failures / 29 passes**, all files restored byte for byte | `/tmp/remote-2b-2-main-red.log`, `.json` |
| `node config/scripts/run-vitest.mjs run --config config/vitest.config.ts $(sed -n 's/^targets: //p' .axiom-work/briefs/REMOTE-2b.verify)` | **5,338 passes, 4 socket EPERM failures, 7 existing skips**; 647 passing files, 2 failing, 1 skipped. No Axiom/review-test failure | `/tmp/remote-2b-2-bun-full.log` |
| `bash .axiom-work/scripts/ci-axiom-unit.sh` | **3,052 passes, 1 existing skip**; all 403 files pass in CI's Node step | `/tmp/remote-2b-2-node-ci.log` |
| `node config/scripts/run-typecheck-projects-in-parallel.mjs`, three sequential runs | **All three exit 0**, four compiler projects clean each time | `/tmp/remote-2b-2-tc-1.log`, `-2.log`, `-3.log` |
| `pnpm run check:code-quality:changed` | **Exit 0**, zero new findings in all seven reported categories across the 22 files changed from main | `/tmp/remote-2b-2-quality.log` |
| `pnpm lint` | **Exit 0**, including RPC catalog and all repository gates | `/tmp/remote-2b-2-lint.log` |
| `node config/scripts/run-e2e-typecheck.mjs` | 226 existing errors in 123 files, including 5 imported mobile errors; no diagnostic in the remote delivery spec | `/tmp/remote-2b-2-e2e-types.log` |
| E2E ratchet's `main` function on that captured compiler output, plus per-file count comparison | **221 tests/ errors vs baseline 222; zero per-file increases**. Strict ratchet exit 1 requests only pruning the existing `relay-region-correction.unit.test.ts` entry (now 0, baseline 1) | `/tmp/remote-2b-2-e2e-ratchet.log` |

The four broad Bun failures are exactly the documented sandbox socket failures in `UnixSocketTransport.start`, left untouched:

- `src/main/runtime/orchestration-message-delivery-identity.test.ts`: `keeps the built CLI count and Delivery output aligned with isolated SQLite state`.
- `src/main/runtime/orchestration-cli-subprocess.test.ts`: `emits newline-flushed JSON keepalives to stderr while waiting`.
- Same file: `validates reset scopes against an isolated runtime through the built CLI`.
- Same file: `creates a late dependent as ready through the built CLI and runtime`.

Registering the new report with the checkout's index was refused with `index.lock: Operation not permitted`. Scope/pin checks therefore use an isolated index and object directory: `GIT_INDEX_FILE=/tmp/remote-2b-2-git-uoqdi2nk/index`, `GIT_OBJECT_DIRECTORY=/tmp/remote-2b-2-git-uoqdi2nk/objects`, `GIT_ALTERNATE_OBJECT_DIRECTORIES=/Users/henry/Documents/Axiom/.git/objects`. That index was initialized with `git read-tree HEAD`; both new files were registered with `git add --intent-to-add -f`. The support file was also registered successfully in the checkout before the report registration failed. None of these Git environment variables was passed to any test or compiler run.

All **127 assertions** from `.axiom-work/briefs/REMOTE-2b.verify` passed, executed individually against the final product/test tree using that temporary index. This includes the new four titles, the second report, no redactor in the step, all original literals and file/line/scope bans. `/tmp/remote-2b-2-sidecar.log` records:

- `python3 .axiom-work/scripts/upstream3-seam-check.py`: **137 touchpoints, 0 dropped**.
- `python3 -I .axiom-work/scripts/union-sidecar-check.py "$PWD"`: **retired 31; ran 3532 skipped 1079 failed 0 unique 4642**.
- Task sidecar total: **REMOTE-2b assertions 127 failed 0**.

The attempt 2 diff is exactly the seven allowed paths listed above. No baseline substitution remains. Current new product-file total against main is **548 lines**, below 640; `control-plane.md` remains **35 added / 1 removed** against main. Changed TypeScript sizes: text 145, step 147, text test 98, step test 289, new support 58; every file is below 300. `git diff --check main` is clean. No attempt 1 report, other test/support file, heading, read model, gate, report loader, retry path, controller, RPC, spec, or kernel/shared/renderer file was altered by attempt 2.

## Limits and differences

The required new limitation is explicit: a pattern that matches only by joining two separate authored texts no longer matches. In particular, a private-key block whose begin marker is in one field and end marker is in another is not redacted as a single secret. Each text is still independently redacted and fenced. No additional pattern table was added.

The function still uses the same two redactors, which can rewrite ordinary labelled values and environment-shaped lines. Matching within one text still happens before truncation, so redaction can expand a short value and the transmitted limit still applies. Unpaired surrogates already present in input are not repaired; the shared slicer prevents this operation from introducing a split pair.

All attempt 1 limits remain. No real hosting platform was tested. Platform handling of issue-closing words inside code blocks is not established by these local tests. Every Mission e2e spec, the application build and host wrappers remain the independent verifier's host work; no e2e spec was changed or run for this attempt. The known strict e2e ratchet prune remains outside scope.

No implementation deviation from the addendum. The surrogate-safe cut reuses an existing shared function without changing shared code. The helper is in one permitted new `review-*.test-support.ts` file so the step test remains under 300 lines; existing tests are otherwise untouched. No commit, push, remote operation, deployment or integration is performed by this attempt; the launcher owns the immutable Candidate and the verifier owns acceptance.

Delivery state: implementation, regression proofs, documentation and report are ready for independent verification. Keep `axiom/attempt/REMOTE-2b/2` and this assigned worktree as they are for the launcher. The remaining host checks and independent acceptance are not claimed complete, and this correction does not mark a Mission or milestone completed.
