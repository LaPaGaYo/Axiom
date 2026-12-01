"""Write evidence-based labels into .axiom-work/logs/jev-*.json (verifier-local; DEF-38, 2026-11-11 revision).

Usage: python3 -I .axiom-work/jev/label.py <repo-root> [--apply]
Without --apply it prints what it would write. A record that already has a human_verdict is never overwritten.

Label rules (evidence, not opinion):
  environment  the failing file is on .axiom-work/jev/known-environmental.txt (it fails identically on main)
  flaky        the file is not changed by the candidate and fails across several unrelated candidates
  candidate    the candidate changed the failing test or its source file, or the verification record shows the
               failure went away only through a change the candidate needed (fixture, expectation, exclusion)
"""
import datetime
import glob
import json
import os
import sys

root = sys.argv[1]
apply = '--apply' in sys.argv[2:]
logs = os.path.join(root, '.axiom-work/logs')
now = datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')

KNOWN = 'known_environmental_list'
RECURRING = 'recurring_across_unrelated_candidates'
CHANGED = 'candidate_changed_test_or_source'

# (task, seq) -> one (label, evidence) per failure question, in question order.
BACKFILL = {
    ('M0-05b-2', '3'): [('environment', KNOWN)] * 10,
    ('M1-08', '1'): [('candidate', 'verification_record:M1-08-2: the test mock lacked getOrchestrationDb, which the candidate now calls; fixed by the fixture patch')] * 2,
    ('M1-09', '1'): [('flaky', RECURRING)],
    ('M1-09', '2'): [('flaky', RECURRING)],
    ('M2-00', '1'): [('environment', KNOWN)] * 2,
    ('M2-01', '1'): [('environment', KNOWN)],
    ('M2-02', '1'): [('candidate', 'verification_record:M2-02: namespace-rpc.test.ts updated by the task for its new RPC methods')]
    + [('candidate', CHANGED)] * 4,
    ('M2-02', '2'): [('candidate', 'stacked attempt: the failing test is the task’s own test, not on main')],
    ('M2-04', '1'): [('candidate', 'verification_record:M2-04-2: routing-object expectations changed by the candidate')] * 2,
    ('M2-05', '1'): [('candidate', CHANGED)] * 3,
    ('M2-05', '2'): [('candidate', 'verification_record:M2-05: the new CLI command needed a parity exclusion')] * 2,
    ('M2-06a', '1'): [
        ('candidate', 'candidate changed src/cli/specs/axiom-attempt.ts; the spec search test fails in no other attempt'),
        ('candidate', 'verification_record:M2-06a-3: the fixture needed getDispatchContextById, which the candidate added'),
    ],
    ('M2-07', '1'): [('candidate', CHANGED)] * 3,
    ('M2-08', '1'): [('environment', KNOWN), ('candidate', CHANGED)],
    ('M2-08', '2'): [('environment', KNOWN)],
    ('M2-09', '1'): [('candidate', CHANGED)] * 2,
    ('UPSTREAM-1', '1'): [('flaky', RECURRING)],
    ('UPSTREAM-2', '1'): [('flaky', RECURRING)],
    ('UPSTREAM-2', '2'): [('flaky', RECURRING)],
}

FULL = {
    ('REMOTE-3a', '1'): {
        'verdict': 'VERIFIED',
        'reason': 'one attempt: a Mission that waits to be merged and has a recorded review is read back '
        'through the kernel adapter that opened it - getReviewForBranch with the recorded number as the linked '
        'number, never by number; the sign-in is asked first and without one the platform is asked nothing; of '
        'an answer only enumerated words and a commit id are kept, the provider and the number are those of the '
        'opened row, and a thrown value is never bound to a name; two audit events (mission.review_observed with '
        'open, draft, closed, merged or gone, mission.review_unreadable with not_signed_in or unreadable), '
        'written inside the existing review_write transaction only when the latest observation of the Mission '
        'does not already say the same; delivering again with the consumed Approval reads once when the review '
        'was already opened; the existing tick reads each waiting Mission at most every five minutes from a map '
        'created at start; the waiting item says what was observed and what a person can do; no status, no '
        'Approval and nothing on the platform changes; twenty-four titles in five files under both runners; the '
        'launcher verification passed (108 assertions); on the host the red check against main (fifteen red '
        'titles fail at an assertion, nine control titles pass), stand-ins for gh and glab first on PATH never '
        'called, every tracked Mission spec; the union script failed 0; one existing test replaced as the brief '
        'named; no other model CLI called; the verifier read every product and test file',
        'scope_creep': False,
        'report_completeness': 3,
        'followups': [
            'no test contacts a real hosting platform and no e2e spec reaches the read; the first real read is '
            'the trial with a real account, which waits for the consent of Henry',
            'a merged review is shown but does not complete the Mission; that is REMOTE-3b, whose two open '
            'questions Henry decided on 2026-11-30 after this verification',
            'when the opened row has no address and the platform is not verified, the note about it stands after '
            'the number once an observation exists and after the words is open before that; the cause is the '
            'wording of the brief',
            'the three lines that hand the read step to the tick are typechecked and read, but no test runs a '
            'read from the tick',
            'the brief stated one fact about the adapters wrongly until the final check before dispatch read the '
            'kernel code again',
            'awaiting-merge-observed.test.ts compares the actions of the waiting item as a whole list; M4-11b-1 '
            'changes that list on purpose',
        ],
        'failures_caused_by_candidate': [],
        'failure_labels': [],
        'label_evidence': [],
    },
    ('REMOTE-2b', '2'): {
        'verdict': 'VERIFIED',
        'reason': 'attempt 2 of two, on top of attempt 1: every text a model or a person wrote is now redacted '
        'alone (redactContext, then the redactString of the kernel), then cut, then fenced, and the assembled '
        'body is not redacted again, so a redaction rule that matches across a line end can no longer take a '
        'fence line; the title line is redacted before its cut; both cuts use the surrogate-safe slice of the '
        'kernel; the step sends what the text function answers and names no redactor; four unit tests (three on '
        'the body handed to the fake provider, with a helper that follows the CommonMark rule for a closing '
        'fence, one on the cuts); the launcher verification passed (127 assertions); on the host, with the two '
        'files of attempt 1 written back the four new titles fail at an assertion; the red check against main '
        '(nine red titles fail at an assertion, twenty-nine control titles pass); stand-ins for gh and glab '
        'first on PATH were never called; every tracked Mission spec passed; the verifier read the whole change '
        'of attempt 2. The Task as a whole: after the pushed settle the same deliver call opens a pull or merge '
        'request from the integration branch to the counterpart branch; the platform is taken only by the '
        'address of origin or by a sign-in the user configured; the sign-in is asked before anything is sent; '
        'title and body are a pure function of the approved report, read again and checked by its sha256; the '
        'createReview of the kernel adapter is called directly and an existing review is reused; one audit row '
        'per result with one of eight fixed words when nothing was opened, and nothing a platform said is '
        'stored; the Approval stays CONSUMED and the Mission AWAITING_MERGE either way; asking again with the '
        'same Approval retries only the review step; thirty-eight titles in five files under both runners; the '
        'union script failed 0; no existing test file changed; no other model CLI called',
        'scope_creep': False,
        'report_completeness': 3,
        'followups': [
            'no test contacts a real hosting platform; only GitHub on github.com is recorded as verified; the '
            'trial with a real account waits for the consent of Henry',
            'a pattern that would only match across two texts is not redacted, for example a private key whose '
            'begin marker is in one text and whose end marker is in another',
            'the redacted flag of the audit row is also true when the changed text was then left out of the '
            'body for the size cap',
            'redactReviewText is still exported although only its own file uses it',
            'the page has no button for the review yet; the buttons and an always offered deliver again come '
            'with M4-11b',
            'an opened review is not updated or read back; that is REMOTE-3',
            'mission-controller.ts is at its cap of 290 lines; the next Task that adds a method must split it '
            'first',
        ],
        'failures_caused_by_candidate': [],
        'failure_labels': [],
        'label_evidence': [],
    },
    ('REMOTE-2b', '1'): {
        'verdict': 'NEEDS_FIX',
        'reason': 'the launcher verification passed (121 assertions) and the host check passed (both runners, '
        'stand-ins for gh and glab never called, the red check against main, every tracked Mission spec); the '
        'verifier then read every file and found one defect whose cause is the brief, not the candidate: '
        'deliverable 5 told the Worker to redact the assembled body, after every text had been fenced, and two '
        'rules of the kernel redactor match across a line end - a labelled value and a line that sets an '
        'upper-case name - so a text that ends with a label, or whose last line is NAME=, took its own closing '
        'fence with it and the next text stood outside any code block as live Markdown; the candidate '
        'implemented what the brief said; no verifier fix of product code - the defect went back to the Worker '
        'as attempt 2 on the same branch with an addendum',
        'scope_creep': False,
        'report_completeness': 3,
        'followups': [
            'a brief that applies a transformation to an assembled structure should transform the parts before '
            'assembling, and the patterns of a reused function should be read for matches across a line end',
            'a stand-in that only passes format and lint proves the pins and the caps, not the behaviour',
        ],
        'failures_caused_by_candidate': [],
        'failure_labels': [],
        'label_evidence': [],
    },
    ('M3-09-4c-2d', '2'): {
        'verdict': 'VERIFIED',
        'reason': 'attempt 2 of two, on top of attempt 1: the two new selects of the Providers form accept only a '
        'value they offer - the model select the placeholder of the provider default, a listed model or the model '
        'the draft already holds, the effort select the default or one of the four efforts - so the empty value '
        'the real select reports when its options change together with its value no longer reaches the draft; '
        'two unit tests fire that value and the spec changes the provider and changes it back; the launcher '
        'verification passed (110 assertions); on the host, with the component of attempt 1 written back the two '
        'new titles fail at an assertion and with it built in the spec fails where it expects the model again; '
        'the red check against main (eighteen red titles fail at an assertion, nine control titles pass); every '
        'tracked Mission spec passed; the verifier read the whole change of attempt 2 and looked at the form on '
        'the real page again in English and Chinese with a check after every choice. The Task as a whole: a '
        'model select and an effort select under each role; role-model-options.ts is the one file that asks the '
        'kernel - the models are its built-in list of the provider, the efforts are those of the four that the '
        'launch check accepts; a provider other than the one the form opened with sets the model of the role '
        'back and the confirmation names it, the opened provider brings the opened model back; a stored model '
        'outside the list and a stored effort the model does not offer are shown and kept; a save alters only '
        'the changed fields; in the AgentFactory the model of a role is no longer used on a provider other than '
        'the one the role names; twenty-seven titles in four files under both runners; the union script failed '
        '0; the existing test files changed only where the brief allowed; no other model CLI called',
        'scope_creep': False,
        'report_completeness': 3,
        'followups': [
            'a model outside the built-in list can only be set with the CLI; the list does not know which models '
            'an account can use',
            'an effort without a model reaches only Codex and Claude Workers on macOS and Linux and a Claude '
            'Planner: the kernel refuses an effort without a model, and this Task only says so in the form',
            'a Task whose earlier Attempt ran on a fallback provider with the model of the role starts its next '
            'Attempt in a fresh session once',
            'routing.models, preferredProviders, providerConcurrency, crossProvider and highRiskTier still have '
            'no control on the page',
            'the contract still accepts an empty string as the model of a role (now only through the CLI); tightening '
            'the schema is a contract change',
        ],
        'failures_caused_by_candidate': [],
        'failure_labels': [],
        'label_evidence': [],
    },
    ('M3-09-4c-2d', '1'): {
        'verdict': 'NEEDS_FIX',
        'reason': 'the launcher verification passed (105 assertions), the review of the code found nothing and the '
        'host check passed (both runners, the red check against main, every tracked Mission spec); the look of '
        'the verifier at the real page then found one defect: a provider changed and changed back to the one the '
        'form opened with left the model select blank and the model of the draft an empty string, which a save '
        'would have stored - the real select reports an empty value when its options change together with its '
        'value, and the new component passed on whatever it was handed; the unit tests replace the select by a '
        'native one and could not see it, and the spec never went back to the opened provider; no verifier fix '
        'of product code - the defect went back to the Worker as attempt 2 on the same branch',
        'scope_creep': False,
        'report_completeness': 3,
        'followups': [
            'a spec of a form with selects that depend on each other should change a choice and change it back '
            'on the real page',
            'a brief for such a form should require that a select ignores a value it does not offer',
        ],
        'failures_caused_by_candidate': [],
        'failure_labels': [],
        'label_evidence': [],
    },
    ('REMOTE-2a', '1'): {
        'verdict': 'VERIFIED',
        'reason': 'mission.deliver no longer stops because a repository has a remote: after the approval and the '
        'integration head are checked it resolves the remote counterpart of the target branch and takes one of '
        'three ways - the local fast-forward when there is none, the remote delivery when it is the one '
        'finalization recorded, back to FINALIZING when it appeared, vanished or changed; the remote delivery '
        'fetches once more, commits the started audit, then pushes the approved commit to the integration ref '
        'of the remote in one hookless push without force, upstream or tags; the answer is read from the ref '
        'line alone and only one of eight fixed words leaves the function; pushed consumes the approval and '
        'moves the Mission to the new status AWAITING_MERGE in one write, which holds repository and target '
        'and shows one pending item; the launcher verification passed (142 assertions); 26 tests in five new '
        'files, most on real repositories, under both runners and three more times under each; the red check '
        'on the host (the eighteen red titles fail at an assertion with the eight product files of main put '
        'back, the eight control titles pass; the new spec fails at its refused-delivery expectation with the '
        'delivery code of main built in); every tracked Mission spec passed; the fixture repository was not '
        'touched; a first-pass review of the tests by an Opus subagent found no wrong title; the verifier read '
        'the product diff, the delivery tests and the new spec in full; the union script failed 0; the two '
        'existing unit test files changed only where the brief allowed; no other model CLI called',
        'scope_creep': False,
        'report_completeness': 3,
        'followups': [
            'REMOTE-2b opens the pull request after the push, the order Henry chose on 2026-11-30 (pending item '
            '37); REMOTE-3 reads the merge back and completes',
            'no test pins the argument list of the push: the tests run real repositories and the sidecar pins '
            'the fragments',
            'the approval binds the completion report and not the push address, pushurl included: show remote '
            'name and address on the approval card (M4-11b)',
            'a successful push writes the remote-tracking ref of the pushed branch in the repository of the '
            'user',
            'a build from before this Task cannot read a database that holds AWAITING_MERGE: settle the schema '
            'stamp before the first build goes out (VER-2)',
            'check:e2e-typecheck-ratchet, which is in no gate, asks to prune the baseline line of '
            'relay-region-correction.unit.test.ts',
        ],
        'failures_caused_by_candidate': [],
        'failure_labels': [],
        'label_evidence': [],
    },
    ('REMOTE-1b', '1'): {
        'verdict': 'VERIFIED',
        'reason': 'the Mission page starts with the plain call and, when the Control Plane refuses with '
        'target_local_ahead and the refusal data parses, asks through its own confirmation whether to start '
        'without the local-only commits; only the confirm sends the acknowledgement; a refusal that carries a '
        'failure word shows it; mission.show carries the remote target recorded by the latest base event, read '
        'with the filtered audit query; the Integration block shows remote branch, remote commit and how the '
        'local branch stood; the Finalization block and the Mission Home item name the compared ref and speak '
        'of the upstream when the upstream is gone; thirteen strings in en and zh; renderer, two read models '
        'and the shared contract; the launcher verification passed on the commit of the Worker (151 '
        'assertions) and on the corrected candidate (the same assertions with four scope guards widened to '
        'admit one spec file, 153); 28 tests in six new files under both runners and three more times under '
        'each; the red check on the host, twice (the nineteen red titles fail at an assertion with the eight '
        'product files of main put back, the nine control titles pass; the new spec fails at its first '
        'expectation after the second click with the controller of main built in); every tracked Mission '
        'spec passed on the corrected candidate; one verifier change, test only, caused by the brief and '
        'not by the attempt: an existing spec that keeps the fixture as origin compares the whole integration '
        'object of mission.show, which gains remoteTarget, and the brief had said that no existing spec '
        'changes; the Worker cannot run Electron specs; a first-pass review of the tests by an Opus subagent '
        'found no wrong title; the verifier read the product diff and the new spec in full; the union script '
        'failed 0; no existing unit test file changed; no other model CLI called',
        'scope_creep': False,
        'report_completeness': 3,
        'followups': [
            'REMOTE-2a takes the remote away from the scene of mission-integration.spec.ts again: its brief '
            'must send the expectation of the integration object back to two keys',
            'when a Task adds a key to an RPC answer, the fact-check must look for whole-object comparisons of '
            'that answer in unit tests and in tests/e2e',
            'the two base event names are literals in the writer and in two readers: centralise them (D93 1c)',
            'when the local branch is both ahead and behind, the Integration block joins its two sentences '
            'with one space, as the brief said, and reads badly: put the change into the brief of M4-11b',
            'the CLI cannot send the acknowledgement; a finalization that cannot fetch still shows only '
            'finalization_unavailable',
            'check:e2e-typecheck-ratchet, which is in no gate, asks to prune the baseline line of '
            'relay-region-correction.unit.test.ts',
        ],
        'failures_caused_by_candidate': [],
        'failure_labels': [],
        'label_evidence': [],
        'failures': {'20261130T062549': [('candidate', 'verification_record:REMOTE-1b-1: the unchanged spec mission-integration (title M4-2b) failed at its line 192 in the first host check: it compares the whole integration object of axiom.mission.show, and the candidate adds remoteTarget to it for a Mission that started against a remote, as the brief asked; the spec was corrected by verifier fix 1')]},
    },
    ('REMOTE-1a', '1'): {
        'verdict': 'VERIFIED',
        'reason': 'axiom.mission.start resolves the remote counterpart of the target branch (configured '
        'upstream, else origin with the same name, else none), fetches that one branch with hooks off and '
        'builds the integration branch on the fetched commit; three refusals with fixed sentences (remote '
        'unavailable with one of seven failure words, configured upstream gone, local branch ahead without the '
        'acknowledgement); the base audit event records the target; finalization fetches again, compares with '
        'the fetched commit and records the target ref; delivery unchanged; the failure classifier is ported '
        'from T3 Code with its header and its regular expressions were compared with the source by a script; '
        'main process and shared contract only; the launcher verification passed (122 assertions) on the commit '
        'of the Worker and again on the corrected candidate; 25 tests in six new files (26 with fix 1) under both '
        'runners and three more times under each; the red check on the host, twice (the five start titles fail '
        'at an assertion with the handler of main put back, the control titles pass; the new spec fails at its '
        'first expectation about the integration branch with the old handler and finalizer built in); every '
        'tracked Mission spec passed on the candidate build, one of them only in three isolated reruns after '
        'two of its titles failed once in the full round for a cause that is not established and lies outside '
        'the Task; one verifier change of three parts, all caused by the '
        'format string and argument list of the brief and not by the attempt: the lookup split its fields on a '
        'vertical bar, which git allows in branch and remote names; a wildcard merge value turned the one fetch '
        'into a fetch of every branch; the fetch recursed into checked-out submodules, whose failure fails the '
        'whole fetch; each was reproduced with git before the change, and a second Opus subagent that had not '
        'seen the review read the change and repeated the experiments; a first-pass review by an Opus subagent '
        'found the first two and the verifier confirmed them; the union script failed 0; no existing test file '
        'changed except the two test-support files the brief names; no other model CLI called',
        'scope_creep': False,
        'report_completeness': 3,
        'followups': [
            'the page cannot send the acknowledgement and shows no text for a finalization that cannot fetch: '
            'REMOTE-1b',
            'planning still reads the local branch, because planning happens before the start',
            'finalization resolves the counterpart afresh whatever the Mission started from',
            'a start that reuses an existing integration branch records the old base as sha and the new fetch '
            'as target.head',
            'the fetch before delivery and the push belong to REMOTE-2a, which reuses the lookup and the fetch',
            'a brief that fixes a git format string must separate fields with NUL, and one that fixes a fetch '
            'argument list must say what happens with submodules: the fact-check and the stand-in of this brief '
            'did not catch either',
            'one spec run failed in the first host check for a cause outside this Task: the restarted main '
            'process got database is locked from the first pragma of the kernel database constructor, which '
            'runs before the busy timeout is set',
            'mission-review-actions failed once in the second host check and passed three times alone right '
            'after; the machine had fseventsd as its busiest process; cause not established',
        ],
        'failures_caused_by_candidate': [],
        'failure_labels': [],
        'label_evidence': [],
        'failures': {'20261128T100029': [('flaky', 'verification_record:REMOTE-1a-1: the unchanged spec mission-daemon-lost-continuation (title M3-06-2b-4) timed out once waiting for attempt.failed after the restart; the kept profile shows that the restarted main process got database is locked from the first pragma of the kernel database constructor, which runs before the busy timeout is set, and wrote no audit row afterwards; the candidate touches no start-up or database code; the spec passed in the second host check')], '20261128T105449': [('flaky', 'verification_record:REMOTE-1a-1: the unchanged spec mission-review-actions failed once in the second host check (two of its five titles) after passing in the first host check, and passed three times alone on the same tree right after; its fixture has no remote, so the lookup of the candidate finds no counterpart and no fetch runs; cause not established'), ('flaky', 'verification_record:REMOTE-1a-1: the unchanged spec mission-review-actions failed once in the second host check (two of its five titles) after passing in the first host check, and passed three times alone on the same tree right after; its fixture has no remote, so the lookup of the candidate finds no counterpart and no fetch runs; cause not established')]},
    },
    ('M3-09-4c-2c', '1'): {
        'verdict': 'VERIFIED',
        'reason': 'the Mission page shows a Providers section after Policy (who plans, who works, the providers '
        'not allowed, whether only certified combinations may run) and, when the Mission is not finished, a form '
        'that changes them through axiom.policy.update on a copy of the routing stored at the moment of saving, '
        'validity decided by PolicyUpdateParams, behind the confirmation of the Policy section; when the form '
        'opens the page asks once which providers the Control Plane would accept under the saved policy and '
        'shows the answer with the reason codes; the pending item that offers the policy update opens the form; '
        'renderer only; the launcher verification passed (113 assertions) on the commit of the Worker and again '
        'on the corrected candidate; 31 tests in four new files (32 with fix 1) under both runners and three more '
        'times under each; the red check on the host, twice (the page titles fail at an assertion with the '
        'surface of main put back, the twenty-five control titles pass; the new spec fails at its first '
        'expectation after the Mission is picked with the old surface built in); every tracked Mission spec '
        'passes on the build of the Worker commit and again on the candidate build; one verifier change, caused '
        'by the brief and not by the attempt: the wiring the brief prescribed kept the request that opens the '
        'form across a switch to another Mission and back, so the form reopened by itself under an availability '
        'answer read earlier; three lines of the surface clear the request when the selection moves and a new '
        'page title fails without them; a first-pass review by an Opus subagent found it and the verifier '
        'confirmed it in the code; the union script failed 0; no existing test changed; pictures of the real page '
        'were looked at; no other model CLI called',
        'scope_creep': False,
        'report_completeness': 3,
        'followups': [
            'a role model and effort have no control: M3-09-4c-2d, waiting for pending item 26',
            'no revision check: two windows saving at once overwrite the whole routing of each other',
            'when the availability read failed and another window removed an id from the stored list, the draft '
            'keeps that id without a checkbox and a later change writes it back',
            'the sentence shown when the availability read failed has no role: a screen reader is not told',
            'the table shows the first reason of the filter: a provider that is disallowed and has no account '
            'says no_account',
            'the Policy section still shows every value in monospace and the Providers section does not; the '
            'record of M3-09-4c-2b had said this Task would touch that section, and it did not',
            'the brief contradicted itself on model and effort in one document sentence; the Worker wrote the '
            'true one and reported it',
            'a brief that prescribes page state must say what ends it when the selection changes: the fact-check '
            'and the simulation of this brief did not catch that',
            'a first save writes the schema defaults of the routing into the stored policy',
        ],
        'failures_caused_by_candidate': [],
        'failure_labels': [],
        'label_evidence': [],
    },
    ('M3-09-4c-2b', '1'): {
        'verdict': 'VERIFIED',
        'reason': 'the Mission page shows a Policy section after Supervision (the limit of Tasks at once, the '
        'setup commands, the gates of each risk level, the gates on the merged tree, the time budget of '
        'verification) and, when the Mission is not finished, a form that changes them through '
        'axiom.policy.update: only fields whose text changed, on the rules stored at the moment of saving, '
        'validity decided by PolicyUpdateParams, and a confirmation before any write that names the changed '
        'fields; renderer only; the launcher verification passed (96 assertions) on the commit of the Worker and '
        'again on the corrected candidate; 23 tests in four new files under both runners and three more times '
        'under each; the red check on the host, twice (titles 19 to 22 fail at an assertion with the surface of '
        'main put back, the nineteen control titles pass; the new spec fails at its first expectation after the '
        'Mission is picked with the old surface built in); every tracked Mission spec passes on the build of the '
        'Worker commit and again on the candidate build; one verifier change, caused by the brief and not by the '
        'attempt: the brief asked the new spec to compare every audit row before and after Keep editing, which '
        'races with the start-up events of the held Worker Attempt and failed in one run of three; five lines of '
        'the spec now compare the policy.updated events and the corrected spec passed eight runs of eight; the '
        'union script failed 0; no existing test changed; a first-pass review by an Opus subagent and the reading '
        'of the verifier found no defect in the product code; pictures of the real page were looked at; no other '
        'model CLI called',
        'scope_creep': False,
        'report_completeness': 3,
        'followups': [
            'routing, provider availability and the entry from the pending item are M3-09-4c-2c',
            'a text that differs counts as a change even when the value is the same: a write with one audit event',
            'every value of the list is monospace, the numbers too; look at it again in M3-09-4c-2c',
            'the unit step of the CI workflow named the client test by path and did not run the new client test '
            'file; the planner commit adds the line',
            'no revision check: two windows saving at once overwrite each other key by key',
            'a first save writes the schema defaults of today into the stored rules',
            'an open form disappears with its draft when the Mission reaches a terminal status',
            'the brief was changed before launch on the word of Henry: saving asks for confirmation first',
            'the brief said a CLI call can save a policy; it cannot (desktop_only, caller_not_desktop): the phrase the '
            'Worker copied into control-plane.md is corrected in the planner commit',
            'an e2e expectation that compares every audit row of an executing Mission races with the start-up '
            'events of its Attempts: compare only the events the action could write; two existing specs make the '
            'whole-list comparison later in the life of the Attempt and have no failed run on record',
        ],
        'failures_caused_by_candidate': [],
        'failure_labels': [],
        'label_evidence': [],
        'failures': {'20261124T063605': [('candidate', 'verification_record:M3-09-4c-2b-1: the one failed spec run of the first host check is the second of three runs of the new spec of the candidate, mission-policy-editor; it compared every audit row before and after Keep editing while the held Worker Attempt wrote attempt.headless_prepared and attempt.started in between; the failing file is new in the candidate and the failure went away through a change of its expectation (verifier fix 1, five lines, the policy.updated events only); the expectation came from the brief of the verifier, not from a choice of the Worker')]},
    },
    ('M3-09-4c-2a', '1'): {
        'verdict': 'VERIFIED',
        'reason': 'the policy write moved from the RPC handler into the MissionController with no change in '
        'behaviour (the same refusals in the same order, the same stored policy, the same audit event written '
        'through the store, one admission round after a commit and none otherwise), and axiom.policy.show answers '
        'on request which providers a Planner and a Worker at each risk level may use and the first reason where '
        'not - computed by filterProviders, the first half of selectProvider taken out as one function; main '
        'process and contract only; the launcher verification passed (84 assertions); twelve tests in three new '
        'files under both runners and three more times under each; the nine existing policy titles untouched and '
        'green; the red check on the host (titles 9, 10 and 11 fail at an assertion with the handler of main put '
        'back, the nine control titles pass; the spec fails at its first expectation about the providers answer '
        'with the old handler and controller built in); forty-two Mission specs pass on the candidate build; the '
        'union script failed 0; no existing test changed; no verifier change; no other model CLI called',
        'scope_creep': False,
        'report_completeness': 3,
        'followups': [
            'no interface calls the answer or changes a policy until M3-09-4c-2b',
            'the answer is computed from the stored routing: an editor learns the effect of a routing change only '
            'after it saved',
            'the Planner slot repeats the risk word that AgentFactory.build uses; title 7 fails if the two drift',
            'the answer is on the existing read, so the CLI and agent sessions can ask which providers are '
            'installed, have an account or are cooling down; Henry can overturn that',
            'where raising a budget on the desktop (D92 f) goes waits for Henry (pending item 22); a budget key is '
            'still refused',
            'host detection runs on every call that asks; how long it takes was not measured',
            'two stale sentences on certification in control-plane.md were corrected by the planner commit',
            'the merge is local: GitHub paused the workflows of the fork, the push waits for CI or for Henry',
        ],
        'failures_caused_by_candidate': [],
        'failure_labels': [],
        'label_evidence': [],
    },
    ('M4-11a', '1'): {
        'verdict': 'VERIFIED',
        'reason': 'a read-only Finalization section on the Mission page, renderer only: the latest finalization '
        'record that axiom.mission.show already answers (outcome in the Control Plane word, time, target branch, '
        'both commits, every completion gate item) and, on request, the completion report - read once, shown only '
        'when its kind, media type and hash are the ones the record names, rendered as structured text and raw '
        'JSON with every report text as plain text; the five-second refresh neither reads again nor closes it; no '
        'control changes a Mission; 58 strings in en and zh; the launcher verification passed (121 assertions); '
        'nineteen tests in three new files under both runners and three more times under each; the red check on '
        'the host (titles 16 and 17 fail at an assertion with the two wiring files of main put back, the sixteen '
        'control titles pass; both specs fail at their first added expectation); forty-two Mission specs pass on '
        'the candidate build; the verifier looked at pictures of the section for a real ready and a real stopped '
        'record; the union script failed 0; no existing test changed; no verifier change; no other model CLI '
        'called',
        'scope_creep': False,
        'report_completeness': 3,
        'followups': [
            'no control on the page: a person still approves and delivers by RPC only until M4-11b',
            'a Markdown view and an export of the report wait for Henry (pending item 20); the view here is '
            'structured text and raw JSON',
            'the report is read whole (up to 8 MiB) and rendered without paging; no run measures a large one',
            'a gate row shows how many references an item was judged by, not which; nothing in the report can be '
            'opened',
            'a Goal without acceptance criteria shows the criteria table as a header with no row (the brief '
            'gave no sentence for it); one sentence and one string, when M4-11b touches the page',
            'the page in Chinese and in a window of ordinary width was not looked at',
            'the merge is local: GitHub paused the workflows of the fork, the push waits for CI or for Henry',
        ],
        'failures_caused_by_candidate': [],
        'failure_labels': [],
        'label_evidence': [],
    },
    ('M4-8a', '1'): {
        'verdict': 'VERIFIED',
        'reason': 'one desktop-only durable mutation, axiom.mission.deliver, uses a granted delivery Approval: it '
        'checks the Approval once more (the Mission, the status, the latest request, the hash of the current '
        'report, the expiry), stops with a record when the repository has a remote, when the integration branch '
        'is off its recorded commit, when merge.verifySignatures is true or when the target branch is checked '
        'out, returns the Mission to FINALIZING when the target branch is not at the commit of the report, '
        'commits its intention before git is written, fast-forwards the target branch by a compare-and-swap with '
        'no configuration override, and consumes the Approval and completes the Mission in one write; nothing is '
        'pushed; the launcher verification passed (129 assertions); thirty tests in seven new files under both '
        'runners and three more times under each; the red check on the host (titles 11 to 30 fail at an '
        'assertion with the wiring file of main put back, titles 1 to 10 pass; the integration spec fails where '
        'it first delivers); forty-two Mission specs pass on the candidate build; the union script failed 0; no '
        'existing test changed; no verifier change; no other model CLI called',
        'scope_creep': False,
        'report_completeness': 3,
        'followups': [
            'a repository with a remote is not delivered until Henry decides what 0.1 does with it; the spec does '
            'not tell the remote stop from the checkout stop, strengthen it when the rule is settled',
            'a target branch that already points at the approved integration head after a merge by hand costs a '
            'second approval (D70 item 2 by the letter); completing directly needs a revision line',
            'no button until M4-11',
            'mission-controller.ts has 289 of its 290 allowed non-blank lines: the next Task that adds an '
            'operation there must move code out first',
            'restart recovery knows nothing of delivery: after a crash between the branch write and the record '
            'the committed mission.delivery_started is the record (M4-4)',
            'the consumed row writes updated_at in ISO form where the other writers use the database clock form',
        ],
        'failures_caused_by_candidate': [],
        'failure_labels': [],
        'label_evidence': [],
    },
    ('M4-7b', '1'): {
        'verdict': 'VERIFIED',
        'reason': 'two desktop-only durable mutations, axiom.approval.grant and axiom.approval.deny, decide a '
        'waiting delivery Approval; a grant checks the row, its status, the Mission, the hash of the current '
        'report and the expiry in one write, an expired request is closed and requested again in a write that '
        'commits before the call is refused, a denial records its reason and blocks the Mission with '
        'delivery_denied; the resolver is user and the audit records via the caller kind, never a parameter; '
        'every move out of PAUSED moves the expiry of the open delivery Approvals by the time of the pause; a '
        'granted Mission shows the pending item delivery_approved; the launcher verification passed (104 '
        'assertions); eighteen required and thirteen further tests under both runners and three more times '
        'under each; the red check on the host (titles 5 to 17 fail at an assertion with the two wiring files '
        'of main put back, titles 1 to 4 and 18 pass; the integration spec fails where it grants); forty-two '
        'Mission specs pass on the candidate build; the union script failed 0; one existing test changed as '
        'the brief allows; no verifier change; no other model CLI called',
        'scope_creep': False,
        'report_completeness': 3,
        'followups': [
            'no button until M4-11 and no delivery until M4-8: a granted Mission waits in READY_FOR_APPROVAL',
            'a GRANTED Approval keeps that status after a cancel, a replaced report or its expiry; whether it '
            'may be revoked or may expire is a rule change for Henry to decide, and M4-8 must check both',
            'nothing expires by itself: only an attempted grant closes a request that is past its time; restart '
            'recovery of expired Approvals is M4-4',
            'a denied Mission can only be canceled in 0.1',
            'the revision line under D78 on how the resolver is recorded waits for Henry',
        ],
        'failures_caused_by_candidate': [],
        'failure_labels': [],
        'label_evidence': [],
    },
    ('M4-7a', '1'): {
        'verdict': 'VERIFIED',
        'reason': 'the Approval gets its contract, its store and three plain functions that request, withdraw '
        'and read; the transaction that records ready requests one delivery Approval bound to the hash of the '
        'completion report (PENDING, 72 hours) and a request that fails rolls the record and the status back; '
        'canceling a Mission withdraws the pending request and pausing leaves it; axiom.mission.show carries the '
        'latest one and a waiting Mission shows one blocking pending item whose only action is cancel; the '
        'launcher verification passed (98 assertions) on the attempt and again on the corrected candidate; '
        'twenty new tests under both runners and three more times under each; the red check on the host, twice '
        '(titles 13, 15, 16, 17, 18 and 19 fail with the four wiring files of main put back, the other fourteen '
        'pass; the integration spec fails where it reads the approval); forty-two Mission specs pass on the '
        'candidate build; the union script failed 0; one existing test changed as the brief allows; one verifier '
        'change, caused by the brief and not by the attempt: the brief let a GRANTED Approval be revoked or '
        'expire, against AGENTS.md, and the Worker followed it and reported the difference; two product lines, '
        'three test expectations and the doc sentences were brought back to GRANTED -> CONSUMED; no other model '
        'CLI called',
        'scope_creep': False,
        'report_completeness': 3,
        'followups': [
            'nobody can grant or deny until M4-7b; nothing expires; the pause clock of D70 item 4 is not implemented',
            'whether a GRANTED Approval may be revoked or may expire is a rule change for Henry to decide',
            'a Mission that was ready before this Task has no Approval and none is requested for it',
            'no re-check of the report or the commits while a Mission waits; the grant and the delivery compare',
            'a brief must be compared with AGENTS.md, ARCHITECTURE, GLOSSARY and the decision log before launch; a '
            'fact-check that reads only code does not find a lifecycle conflict',
        ],
        'failures_caused_by_candidate': [],
        'failure_labels': [],
        'label_evidence': [],
    },
    ('M4-10', '1'): {
        'verdict': 'VERIFIED',
        'reason': 'when every gate item passes the finalize executor builds one JSON completion report from the '
        'database and the two commits it read, stores it as an artifact of the new kind completion_report and '
        'records ready with its id and hash; the recording transaction rebuilds the report and writes only when '
        'the hash is the same; an eighth gate item limitations_recorded; no_open_questions counts a question only '
        'while its Task is in a blocking stage; a put through the RPC method cannot name the new kind; '
        'the launcher verification passed (94 assertions); twenty new tests under both runners and three more '
        'times under each; the red check on the host (titles 14, 16, 17, 18 and 19 fail with the three wiring '
        'files of main put back, the other fifteen pass; the integration spec fails where it reads the report); '
        'forty-two Mission specs pass on the candidate build; the union script failed 0 with twenty-four pins '
        'retired by the planner; four existing test files changed as the brief allows; no verifier change; no '
        'other model CLI called',
        'scope_creep': False,
        'report_completeness': 3,
        'followups': [
            'a Mission that became ready under M4-6a has a record without a report and nothing writes one',
            'a report that the comparison rejected or a later run replaced stays in the store unreferenced',
            'no Markdown, no page and no export command until M4-11; the delivery part is M4-8',
            'the two launch enums are spelled in the contract and again in the builder parser of the launch event',
            'the CLI commands for artifacts were read with the new kind, not run',
        ],
        'failures_caused_by_candidate': [],
        'failure_labels': [],
        'label_evidence': [],
    },
    ('VER-1', '1'): {
        'verdict': 'VERIFIED',
        'reason': 'three kernel version rules (host downgrade refusal, SQLite profile floor, plugin engine range) '
        'tell the Axiom 0.x line from the upstream 1.x line through one new module that records the Orca '
        'baseline; a 0.x version meets an upstream one as the baseline version, two versions on one line compare '
        'as before; no caller and no package.json change; '
        'the launcher verification passed on its second run - the first lost a node-runtime worker to a '
        'native fault of an upstream plugin test (heap corruption in the file-watcher addon: main 3 of 21 '
        'folder runs, candidate 5 of 23, the file alone 15 of 15, ten crash reports) and no test failed in '
        'either run; fourteen new tests under both runners and three more times under each; '
        'the red check on the host (titles 5, 11, 12 and 13 fail with the three rule files of main put back, '
        'the other ten pass); forty-two Mission specs pass on the candidate build; '
        'the union script failed 0 with twenty-three pins retired by the planner; no verifier change; no other '
        'model CLI called',
        'scope_creep': False,
        'report_completeness': 3,
        'followups': [
            'an older or upstream build does not see a host that a 0.x build served as newer than itself',
            'the line is told by the major number: look at the three rules again before 1.0.0',
            'the updater ordering, the build picker and the remote-runtime comparison still compare app versions',
            'the baseline constant is changed by hand at a full upstream sync until VER-3 writes the rule down',
        ],
        'failures_caused_by_candidate': [],
        'failure_labels': [],
        'label_evidence': [],
    },
    ('M4-6a', '1'): {
        'verdict': 'VERIFIED',
        'reason': 'a Mission whose Tasks are all settled moves to FINALIZING in the next scheduling round and a '
        'new effect, mission.finalize, checks the integration head against the recorded one, reads the target '
        'branch without writing, evaluates seven gate items with their evidence and records each run as one '
        'audit event; all pass -> READY_FOR_APPROVAL, otherwise the Mission stays in FINALIZING with a reason and '
        'one blocking pending item; no alignment, no Approval, no delivery, no report; '
        'twenty-six new tests in seven files under both runners, no existing unit test changed except the kinds '
        'test of the effect contract; '
        'on the host: the new files three more times under each runner, the red check with the five wiring '
        'files of main (titles 8, 9, 11, 19, 21, 23 and 24 fail at an assertion, the other nineteen pass), both '
        'e2e specs fail against that wiring where they should and pass three times each on the candidate, all '
        '42 Mission spec files pass; '
        'the union script failed 0 with eleven pins retired by the planner; no verifier change; no other model '
        'CLI called',
        'scope_creep': False,
        'report_completeness': 3,
        'followups': [
            'a target branch that moved stops the Mission: aligning it is M4-6b',
            'READY_FOR_APPROVAL has no next step until M4-7 and no CompletionReport until M4-10',
            'a criterion that only a canceled Task covered fails the gate and the only exit is cancel',
            'a stopped or waiting Mission still occupies its repository and target branch',
            'the question item of the gate counts unanswered questions of settled Tasks: narrow it in M4-10',
            'the mailbox consumer of a Mission keeps running after it enters FINALIZING: wrap with M4-7',
        ],
        'failures_caused_by_candidate': [],
        'failure_labels': [],
        'label_evidence': [],
    },
    ('M4-5b', '1'): {
        'verdict': 'VERIFIED',
        'reason': 'the Missions page shows what integration did: an Integration block with the branch, the '
        'recorded head and one row per Task that has a batch, and a Merged-tree regression section inside the '
        'verification record of a Task with the batch, its commits, its conflict paths and its regression runs; '
        'renderer only, on the fields of M4-5a, no new RPC method; 27 strings in en and zh; '
        'no existing unit test changed; seventeen new tests under both runners; on the host titles 12, 13, 15 '
        'and 17 fail with the four wiring files of main put back and the other thirteen pass; the integration '
        'spec with the added look at the page passes three times and fails against the wiring of main; every '
        'Mission spec passes on the first host run; the union script failed 0 with ten pins retired by the '
        'planner; no verifier change; no other model CLI called',
        'scope_creep': False,
        'report_completeness': 3,
        'followups': [
            'only the latest batch of a Task is shown, as the read gives it',
            'the Integrated indicator still takes its colour from the run of the candidate alone',
            'the regression is read-only: no control resolves a conflict or reruns a regression',
            'the texts of refusals stay in English; a Chinese wording waits for a decision after 0.1',
            'the Chinese label of SUPERSEDED reads both ways; one word in zh.json would settle it',
        ],
        'failures_caused_by_candidate': [],
        'failure_labels': [],
        'label_evidence': [],
    },
    ('M4-5a', '1'): {
        'verdict': 'VERIFIED',
        'reason': 'the read side says what integration did: every Task of axiom.task.list and axiom.task.show '
        'carries its latest batch, and axiom.mission.show carries the integration branch and the recorded head; '
        'optional fields on existing responses, no new RPC method; the head lookup of the batch start became a '
        'function both use, with the same events in the same order; no renderer, CLI or store change; '
        'no existing unit test changed; six new tests under both runners; on the host titles 2, 3 and 4 fail '
        'with the two wiring files of main put back and 1, 5 and 6 pass; the integration spec with the added '
        'desktop reads passes three times and fails against the wiring of main; every Mission spec passes on '
        'the first host run; the union script failed 0 with ten pins retired by the planner; no verifier '
        'change; no other model CLI called',
        'scope_creep': False,
        'report_completeness': 3,
        'followups': [
            'only the latest batch of a Task is shown; an earlier conflict or failed regression disappears from the '
            'read once the next batch exists',
            'recordedHead is the record, not the branch: it can lag after a promotion and does not notice a branch '
            'moved by hand',
            'each task read lists the batches and candidates of the Mission, and each mission show reads its audit '
            'events a second time',
            'nothing shows the fields yet; the interface is M4-5b',
        ],
        'failures_caused_by_candidate': [],
        'failure_labels': [],
        'label_evidence': [],
    },
    ('SCHEMA-2', '1'): {
        'verdict': 'VERIFIED',
        'reason': 'a database stamped by a newer Axiom gets no Control Plane: getAxiomControlPlane refuses before '
        'anything is built, with one code, a reason, two numbers and a next step; every axiom request that needs '
        'it and every kernel verb that must ask whether a Mission owns a Run answer that refusal, start and stop '
        'treat it as no Control Plane here, and nothing else changes; the code joins the controller list, so no '
        'kernel, contract, CLI or renderer file changes; no existing test changed; six new tests under both '
        'runners; on the host titles 1, 3, 4 and 5 fail with the two files of main put back and 2 and 6 pass; '
        'the new e2e spec passes three times and fails against the control-plane.ts of main; every Mission spec '
        'passes on the first host run; the union script failed 0 with ten pins retired by the planner; no '
        'verifier change; no other model CLI called',
        'scope_creep': False,
        'report_completeness': 3,
        'followups': [
            'the check is made when a process first asks for the Control Plane; a plane that exists is not stopped '
            'when another process raises the stamp later',
            'kernel orchestration verbs are refused on such a database even for Runs no Mission owns',
            'the CLI shows the code and the next step, not the reason; the sentence is English',
        ],
        'failures_caused_by_candidate': [],
        'failure_labels': [],
        'label_evidence': [],
    },
    ('SCHEMA-1', '1'): {
        'verdict': 'VERIFIED',
        'reason': 'Axiom gets a schema version of its own: one row in the new table axiom_schema, a chain of '
        'numbered steps that runs after the kernel chain, and a first step that is the eight columns Axiom added '
        'to existing tables; a stamped database is opened with one read and no write, a stamp from a newer Axiom '
        'is left as it is, a failing step rolls back; the unnumbered column probe is gone and SCHEMA_VERSION '
        'stays 46; the two shared kernel files change by one import and one call and by two removed lines; '
        'one statement added to one existing test and no other existing test changed; eight new tests under '
        'both runners; on the host titles 1, 2, 4, 5 and 6 fail with the four files of main put back; a copy '
        'of the development database (kernel version 42) opens with the candidate, is upgraded and stamped, '
        'passes the integrity check and keeps its row counts; every Mission spec passes on the first host '
        'run; the union script failed 0 '
        'with ten pins retired by the planner; no verifier change; no other model CLI called',
        'scope_creep': False,
        'report_completeness': 3,
        'followups': [
            'nothing reads the stamp yet except tests; what the application does with a newer stamp is SCHEMA-2',
            'the stamp says which Axiom last ran a step, not that every object is intact',
            'an older build that opens a database with a newer stamp still runs its own create-when-missing DDL',
            'upstream_version is a constant until a sync changes the kernel chain',
        ],
        'failures_caused_by_candidate': [],
        'failure_labels': [],
        'label_evidence': [],
    },
    ('SWEEP-1', '1'): {
        'verdict': 'VERIFIED',
        'reason': 'the safety net of the plan row: the existing 60 s reconcile tick asks every EXECUTING Mission '
        'for one round with the new trigger sweep, boot keeps its own resume rounds and no timer is added; a sweep '
        'round does not repeat a refusal that equals the one the read models count, rounds asked for by a real '
        'event write as before; a sweep does not replace a trigger that is already waiting; the four exported '
        'types of scheduler.ts moved unchanged and are re-exported, so no importer changed; no existing test '
        'changed; nine new tests under both runners; on the host titles 1, 2, 6, 7, 8 and 9 fail with the two '
        'files of main put back and 3, 4 and 5 pass, as the brief predicted; every Mission spec passes on the first host run; the union script failed 0 '
        'with ten pins retired by the planner; no verifier change; no other model CLI called',
        'scope_creep': False,
        'report_completeness': 3,
        'followups': [
            'no Mission spec runs with the sweep on; the first spec that needs it sets AXIOM_E2E_RUN_SWEEP=1',
            'an integration request that ended failed while its Task stayed INTEGRATION_READY is asked again '
            'once a minute with no bound; it takes a second fault to get there',
            'a Task held back only by its provider cap has its contracts built again every minute; not '
            'measured on a large Mission',
            'a round that fails for a lasting reason now warns once a minute',
        ],
        'failures_caused_by_candidate': [],
        'failure_labels': [],
        'label_evidence': [],
    },
    ('STRUCT-1', '1'): {
        'verdict': 'VERIFIED',
        'reason': 'structure only: one scope for hooks-off git writes in a new file, used by the seven places '
        'with the argument arrays, options, order of calls, results and errors they had; the redaction module '
        'moved unchanged and 34 import lines follow; the only differences are the two the brief accepted (one '
        'directory prefix, best-effort recursive removal); no existing test changed apart from two import lines; '
        'five new tests, one with real hooks and a control; both runners green; every Mission spec passes on the '
        'first host run; the union script failed 0 with nine pins retired by the planner; one verifier change, '
        'whitespace in a statement the brief itself had asked for unformatted and one name in the doc; no '
        'other model CLI called',
        'scope_creep': False,
        'report_completeness': 3,
        'followups': [
            'five of the seven places have no ceiling and three writes have no deadline; the report lists them '
            'for Henry to decide',
            'git writes that still run repository hooks: branch creation of the integration base, branch -f '
            'in verification, the three calls of the continuation take-over, the private-index calls',
            'a removal that fails leaves a directory in the OS temp folder and nothing sweeps those',
            'the shared function has no comment that says why removal is best effort',
            'a brief must not quote a statement the formatter would lay out differently and ask for it exactly',
            'STRUCT-2 (audit event names) is not started',
        ],
        'failures_caused_by_candidate': [],
        'failure_labels': [],
        'label_evidence': [],
    },
    ('M4-2b', '1'): {
        'verdict': 'VERIFIED',
        'reason': 'requestIntegrations in a new file of the integration directory, called by every Scheduler round '
        'right after readiness is recomputed (two added lines in scheduler.ts): Tasks back in INTEGRATION_READY '
        'whose request is missing or ended are enqueued again, then VERIFIED Tasks with an active candidate, a '
        'passing latest run and all upstream Tasks INTEGRATED move to INTEGRATION_READY with the effect and the '
        'audit event in one transaction per Task, in the order they were verified; a failed Task transaction rolls '
        'back alone and the function never throws; the e2e fixture holds the step unless a spec asks; one new '
        'product file, no existing test file changed; with main scheduler.ts titles 7 and 8 fail at an assertion '
        'and titles 1 to 6 pass; with main scheduler.ts built into the app the new e2e spec fails; every Mission spec passes on the first host run and the new spec three times; both '
        'runners green; the union script failed 0; no verifier change; no other model CLI called',
        'scope_creep': False,
        'report_completeness': 3,
        'followups': [
            'a request that ended failed while its Task stayed INTEGRATION_READY is enqueued again by every later '
            'round, three tries each, with nothing that bounds it',
            'a verified Task that fails a rule is not requested and nothing says why',
            'there is no periodic round: a request is made only when something schedules one',
            'scheduler.ts is at 300 counted lines: the next change to the round needs an extraction first',
            'only the new spec runs integration end to end; every other Mission spec holds the step',
            'verifier details that Henry can overturn: the request is made by the round and not inside the '
            'verdict transaction; nothing is written about a verified Task that is not requested; asking again '
            'looks at the request and not at the runs; the e2e default holds integration',
        ],
        'failures_caused_by_candidate': [],
        'failure_labels': [],
        'label_evidence': [],
    },
    ('M4-1c', '1'): {
        'verdict': 'VERIFIED',
        'reason': 'Before a verification worktree is handed back, removeVerificationWorktree points its HEAD at '
        'its own branch again with one symbolic-ref, hooks off, only when the directory has its own .git, the '
        'branch stands at the commit HEAD stands at and no worktree has it checked out, every git call of the '
        'step under a ceiling at the parent directory; the removal follows as before and the kernel deletes the '
        'branch by its own rule; the five callers pass the branch; the boot sweep compares short names and accepts '
        'full refs; four existing product files change and none is new; the kernel-backed runtime stub is '
        'extracted in place for reuse; titles 1 to 3 fail at an assertion on main verification-worktree.ts and '
        'titles 3 and 4 on main verification-recovery.ts, the controls pass; with main verification-worktree.ts '
        'built into the app the e2e spec fails at its new expectation; every Mission spec passes on the first '
        'host run; both runners green; the union script failed 0; no verifier change; no other model CLI called',
        'scope_creep': False,
        'report_completeness': 3,
        'followups': [
            'with a git older than 2.38 the kernel cannot prove a verification branch merged and keeps it',
            'the removal is not waited for and a preserved branch is not recorded',
            'the sweep still sees only worktrees on a branch',
            'the step takes the git runner default deadlines, as the pin does: the shared git writer is D93',
            'the hooks-off git write now exists in seven places: the structure-only Task after M4-2b (D93)',
            'verifier details that Henry can overturn: nothing waits for the kernel removal; the minimum git '
            'version stays 2.25 for now',
        ],
        'failures_caused_by_candidate': [],
        'failure_labels': [],
        'label_evidence': [],
    },
    ('M4-2a-3', '1'): {
        'verdict': 'VERIFIED',
        'reason': 'After a passed regression the same try returns the scratch, looks at the request once more, '
        'and advances the integration branch from the base of the batch to its merge commit with an expected old '
        'value, hooks off, never under a checkout and never through a symbolic ref; one transaction records '
        'PROMOTED, the Task INTEGRATED and integration.batch_promoted; a new batch starts only from the head the '
        'audit events recorded (integration_head_unexpected otherwise); a PROMOTABLE batch whose merge commit is '
        'the head is recorded as promoted by the next try or by exhaustion and is never abandoned; a PROMOTABLE '
        'batch is promoted without a second merge or regression; a Task unblocked after the promotion is '
        'integrated by its next request; the two git helpers of the integration directory set '
        'GIT_CEILING_DIRECTORIES; five existing product files change and two modules are new; with main '
        'integration-apply.ts, integration-merge.ts, integration-request.ts and integration-scratch.ts written '
        'into the tree, titles 2 to 9 each fail at one assertion and title 1, which tests the new function of '
        'execution/integration-base.ts alone, passes; every Mission spec passes on the first host run; both '
        'runners green; the union script failed 0; no verifier change; no other model CLI called',
        'scope_creep': False,
        'report_completeness': 3,
        'followups': [
            'nothing enqueues integration.apply yet: M4-2b',
            'the checkout check and the update are two git calls; a rebase or bisect of the branch in a worktree '
            'is not seen',
            'the recorded head is read from all audit events of the Mission at every batch start',
            'a moved head blocks every Task of the Mission at integration until the ref is put back: a '
            'Mission-level pending item is M4-4',
            'the hooks-off git write now exists in six places: the structure-only Task after M4-2b (D93)',
            'verifier details that Henry can overturn: a moved head stops the integrations of the Mission; a '
            'checked-out branch is left alone; a Task blocked or cancelled after the ref moved keeps its stage; '
            'a symbolic integration ref is never written',
        ],
        'failures_caused_by_candidate': [],
        'failure_labels': [],
        'label_evidence': [],
    },
    ('M4-2a-2', '1'): {
        'verdict': 'VERIFIED',
        'reason': 'The merged-tree regression runs in the same try as the merge, on the merge commit, and is '
        'recorded as a verification run of the batch: PASS makes the batch PROMOTABLE, FAIL makes it FAILED and '
        'sends the Task back through the settlement the conflict uses, INCONCLUSIVE keeps TESTING and fails the '
        'try (three tries, then the existing exhaustion); a batch found in TESTING is taken up again without a '
        'second merge; the outbox hands every executor a signal that stop aborts, and a stopped regression spends '
        'no try; a regression that is no longer current cancels its own run and yields; every try first closes '
        'the dead open batches of its Mission; the listing of verification runs answers candidate runs only '
        'unless a batch is named, so no reader file changes; eight existing product files change and three '
        'modules are new; title 1 fails at an assertion on main outbox files, titles 2 and 3 on main '
        'verification-runs-store.ts, titles 4 to 10 on main integration-apply.ts; every Mission spec passes on the '
        'first host run; both runners green; the union script failed 0; no verifier change; no other model CLI '
        'called',
        'scope_creep': False,
        'report_completeness': 3,
        'followups': [
            'a stop between the last command and the verdict transaction discards that regression and the next '
            'try repeats it',
            'the integration head does not move and a PROMOTABLE batch stays open: M4-2a-3',
            'three reads of mergeCommit of a TESTING batch rely on the store rule and are not checked in place',
            'verifier details that Henry can overturn: an empty plan passes (no_commands); a verdict counts only '
            'while the scratch stands at the merge commit; a regression never goes to a person',
        ],
        'failures_caused_by_candidate': [],
        'failure_labels': [],
        'label_evidence': [],
    },
    ('M4-2a-1', '1'): {
        'verdict': 'VERIFIED',
        'reason': 'What the merged-tree regression will stand on is in place and unused: verification_runs has the '
        'nullable column batch_id, from the DDL in a new file and added at open in an existing one without a '
        'version number (probe, write lock only when missing, second probe, add, commit); a run can carry a '
        'batchId and a candidate run has no such key; the claim and the recovery of the verification service '
        'skip a run of a batch before they touch anything; the rules accept integrationGates and '
        'resolveIntegrationPlan answers setup, criterion commands and gates while resolveVerificationPlan answers '
        'as before; eight product files change and one module is new; title 1 fails at an assertion on main '
        'create-tables.ts, title 2 on main verification-runs-store.ts, titles 3 and 4 on main claim and recovery; '
        'every Mission spec passes on the first host run; both runners green; the union script failed 0; no '
        'verifier change; no other model CLI called',
        'scope_creep': False,
        'report_completeness': 3,
        'followups': [
            'the column reaches an existing database without a version number, which is the verifier reading of '
            'the AGENTS.md rule on migrations: Henry decides (pending item 7); AGENTS.md is not edited until then',
            'listVerificationRuns answers runs of a batch among the others and six readers take them as candidate '
            'verifications: M4-2a-2 decides in the listing',
            'when ALTER fails and ROLLBACK fails too the second error replaces the first, as in the numbered runner',
        ],
        'failures_caused_by_candidate': [],
        'failure_labels': [],
        'label_evidence': [],
    },
    ('M4-1b', '1'): {
        'verdict': 'VERIFIED',
        'reason': 'The effect kind integration.apply and its executor do what the brief asks, up to TESTING: the '
        'batch row is written before any git call, the scratch worktree comes from the kernel on the full ref of '
        'the integration head, the candidate is pinned from inside it, the merge runs on a detached HEAD with '
        'repository hooks off and fixed dates, the merge commit is pinned before the batch moves to TESTING, a '
        'conflict is recorded with its paths and sends the Task back, three failed tries supersede the batch and '
        'block the Task; on real repositories with the kernel git functions the temporary branch is gone after '
        'every run and no remote is reached; five product files gain wiring; title 10 fails at an assertion on '
        'main control-plane.ts and titles 1 to 3 on main effect files; 38 of 39 Mission specs pass on the first host '
        'run and the one restart that timed out passes three times on rerun; both runners green; the union script '
        'failed 0; no verifier change; no other model CLI called',
        'scope_creep': False,
        'report_completeness': 3,
        'followups': [
            'a request that has become stale ends done and leaves an open batch of its candidate open, which '
            'defers every other candidate of the Mission: M4-2a-2 must close it before M4-2b enqueues',
            'the executor lists the three terminal Mission statuses instead of TERMINAL_MISSION_STATUSES',
            'a failed removal of the empty hooks directory after a successful git write fails the try',
            'on the full runtime a temporary branch that an interrupted merge left is reused and then kept '
            '(preserveBranchOnDelete); the fixture stops below the runtime and shows it gone: M4-4 sweeps it',
        ],
        'failures_caused_by_candidate': [],
        'failure_labels': [],
        'label_evidence': [],
        'failures': {'20261116T105751': [('flaky', 'verification_record:M4-1b-1: the unchanged spec mission-headless-worker (restart after the durable exit code) timed out once in the restart helper (orca-restart.ts:190, 30 s) waiting for the relaunched window to expose its store, before any assertion about the Mission; the candidate changes no renderer, preload or start-up code and only registers an executor that has no row to run; the helper line appears in no earlier host-check or verify-main log; passed three times on the same candidate (rerun by the integrate launcher before the record was committed); first occurrence, cause not established')]},
    },
    ('M4-1a', '1'): {
        'verdict': 'VERIFIED',
        'reason': 'IntegrationBatch has a contract and a store and every new candidate is pinned by a ref of its '
        'own before its submission is committed, as briefed: the ten statuses and the table of legal moves, a '
        'store whose moves are refused without a write when they are not legal or the row is not in the expected '
        'status, a create-only pin with hooks off that never throws, the pin awaited before the submission '
        'transaction and a failed pin recorded inside it; two product files gain wiring, nothing that runs today '
        'changes; titles 8, 12 and 13 fail at an assertion on main product files and are the only failures of the '
        'whole Axiom step there, title 14 passes; the e2e spec fails at the new expectation on main code; every '
        'Mission spec passes on the host; both runners green; the union script failed 0; no verifier change; no '
        'other model CLI called',
        'scope_creep': False,
        'report_completeness': 3,
        'followups': [
            'a pin whose submission is then refused stays behind and nothing removes a pin',
            'pinCommit answers unavailable when its empty hooks directory cannot be removed after a successful write',
            'AGENTS.md names two reference documents that no longer exist',
        ],
        'failures_caused_by_candidate': [],
        'failure_labels': [],
        'label_evidence': [],
    },
    ('M4-0', '1'): {
        'verdict': 'VERIFIED',
        'reason': 'the start of a Mission is checked before git and the audit, a repository that is not on this '
        'machine and a second Mission on an occupied repository and target branch are refused, a reused integration '
        'base must be an ancestor of the target, and the contract has the two finalization back-edges, as briefed: '
        'one guard module, the call as the first statement of the start transaction, the checks in the handler, the '
        'ancestor check, two table entries and two error codes; no other product change; titles 1 to 5 and the two '
        'changed existing titles fail at an assertion on main product files, titles 6 and 7 pass there; every '
        'Mission spec passes on the host; both runners green; the union script failed 0; no verifier change; no '
        'other model CLI called',
        'scope_creep': False,
        'report_completeness': 3,
        'followups': [
            'the pending view still offers Start for a PLANNED Mission whose target is occupied',
            'a status for delivered, waiting for the merge (D92 d) has to join the occupying set',
            'integration_base_unavailable has two meanings told apart only by its message',
        ],
        'failures_caused_by_candidate': [],
        'failure_labels': [],
        'label_evidence': [],
    },
    ('M3-09-4c-1', '1'): {
        'verdict': 'VERIFIED',
        'reason': 'a committed policy update requests one admission round for its Mission and a trigger that arrives '
        'while a round is failing is run instead of dropped, as briefed: the trigger literal, a three-line controller '
        'method, the call after the transaction in the handler and a catch on the round in the scheduler loop; no '
        'other product change; titles 1, 3, 4 and 6 fail at an assertion on main product files, titles 2 and 5 and '
        'every older scheduler title pass there; the new e2e spec passes on the candidate and fails at its first poll '
        'on main product files; every Mission spec passes on the host; both runners green; the union script failed 0; '
        'no verifier change; no other model CLI called',
        'scope_creep': False,
        'report_completeness': 3,
        'followups': [
            'the error of a failing round that is followed by a pending trigger is neither logged nor returned: one log line at that catch',
            'every committed update requests a round, also one that changes nothing; refusals are not de-duplicated',
            'no screen changes a policy yet (M3-09-4c-2)',
        ],
        'failures_caused_by_candidate': [],
        'failure_labels': [],
        'label_evidence': [],
    },
    ('M3-09-4b-2', '1'): {
        'verdict': 'VERIFIED',
        'reason': 'the Planner context gains one bounded section with the rejected plan revisions, as briefed: one '
        'new pure module, three lines of wiring in planner-render.ts and the refusal of a secret-looking reason '
        'before the write in MissionController.rejectPlan; no other product file changes; the section text, order, '
        'marking, quoting and the two bounds match the brief line by line and the size arithmetic was re-derived '
        'separately (40,000 random cases never pass 4,096 bytes and never drop the newest rejection); titles 1 to 6 '
        'fail at an assertion on main product files and titles 7 and 8 pass there; both runners green; all Mission '
        'specs pass on the host; the union script failed 0; no verifier change; no other model CLI called',
        'scope_creep': False,
        'report_completeness': 3,
        'followups': [
            'no spec runs a rejection followed by a real Planner launch in the app; whether a real model takes the reason into account is for the hands-on run of 0.1',
            'quoteLine leaves backticks and angle brackets of Task titles as written (DEF-12 item 2)',
            'a reason cut at 500 UTF-16 units carries no mark that it was cut',
        ],
        'failures_caused_by_candidate': [],
        'failure_labels': [],
        'label_evidence': [],
    },
    ('M3-06-2b-4', '1'): {
        'verdict': 'VERIFIED',
        'reason': 'an Attempt lost with its daemon is preserved and settled as an interruption whether or not its '
        'wrapper left an exit marker, as briefed: the marker condition is gone from the lost-daemon branch, the '
        'marker is still read before the capture with the acceptance rule of the exit path, an accepted integer is '
        'kept in the attempt.failed audit as exitMarker and nothing else of the audit changes; no other product '
        'file changes; titles 1, 2 and 4 fail at their first assertion on main product files and titles 3 and 5 '
        'pass there; the new e2e test reaches the state through the fixture hold and fails at its first assertion '
        'on main files; the host experiment that failed twice on main (a 400 ms pause before the signal to the wrapper) passes twice on the candidate with exitMarker 143 in the audit and the work preserved; all 38 Mission specs (74 tests) pass on the first run; both runners green; the union script failed 0; no verifier change; no other '
        'model CLI called',
        'scope_creep': False,
        'report_completeness': 3,
        'followups': [
            'when the exit path commits before the kernel verdict the ending is the exit path one (counted for a signal exit): order of the two paths at boot and classification of signal exits (M3-10)',
            'a finished Attempt whose terminal was lost is preserved and continued, not submitted (V1 decision; M3-10 item)',
            'the fixture restart unit test gained no case for the new option',
        ],
        'failures_caused_by_candidate': [],
        'failure_labels': [],
        'label_evidence': [],
    },
    ('M3-09-4b-1', '1'): {
        'verdict': 'VERIFIED',
        'reason': 'acceptance criteria that hold a secret are refused where they are written, as briefed: the three '
        'built-in patterns moved verbatim into one contract module and imported by the redactor; the rule added once, '
        'to validateTaskAcceptance (text of every object criterion, command of a command check), with a typed issue '
        'that names field and pattern and never the value; no call site changed, so the proposal, Task creation and '
        'Task adjustment refuse through plan_invalid, the subtask checks fail with the same name, and the adjust form '
        'predicts it through the function it already calls; stored plans stay approvable; twelve titles as briefed, '
        'titles 1, 3, 4, 5, 7, 8 and 12 fail at one assertion each on main product files with no load or render error '
        'and the five control titles pass there; both runners green; every Mission spec green on the host; the union '
        'script (first Task under the short-sidecar convention) failed 0; no verifier change; no other model CLI called',
        'scope_creep': False,
        'report_completeness': 3,
        'followups': [
            'the contract module exports regular-expression objects with the global flag: say so on the export or export sources (M3-10)',
            'a subtask request that fails this check is still stored as received, and three audit rows keep criteria as given: redaction of those rows is not part of this Task',
            'no override for a false positive on a long identifier that starts with one of the prefixes',
            'the Mission secretPatterns take no part in this check, by decision',
        ],
        'failures_caused_by_candidate': [],
        'failure_labels': [],
        'label_evidence': [],
    },
    ('M3-09-4d', '1'): {
        'verdict': 'VERIFIED',
        'reason': 'the acceptance criteria of a Task, as briefed: shown on the Task page as they are now from the '
        'Task read; replaceable as a whole from the adjust form behind an unchecked box, the draft taken once in the '
        'handler and kept across page reads; refusals predicted only with the write path schema and functions '
        '(TaskAdjustParams, validateTaskAcceptance, validateAcceptanceCommands with evidenceCommandMessage), no '
        'default rules filled in when the policy is missing or invalid, no replacement offered for retired evidence; '
        'the transport error keeps the refusal data and the error line words it by one rule; the approved plan card '
        'says Tasks may have been adjusted and an empty Goal coverage is left out; titles 1-10 fail at an assertion '
        'on main wiring files with no load or render error; the new e2e test green on its first host run (told '
        'before sending with the message the contract functions give, replacement through the page, rerun to PASS on '
        'the same Candidate without a second Attempt), every Mission spec green on the host except one run of the '
        'unchanged main-process spec mission-daemon-lost-continuation (a timeout after the restart; three runs alone '
        'on the same tree passed; not the candidate), e2e red run fails where the region should be; one screenshot '
        'read; no verifier change; no other model CLI called',
        'scope_creep': False,
        'report_completeness': 3,
        'followups': [
            'the three proof kinds are typed in the row component while Artifact kinds come from the contract enum: key the options by the contract kind type',
            'zh says 限额 for a limit where the catalog says 上限 elsewhere: wording pass of M3-10',
            'a legacy Task with requiredEvidence cannot have its criteria replaced: dropping the field on replacement is a main-process change (4b candidate, with Henry)',
            'criteria and commands are not checked for secrets at the write paths (4b candidate, with Henry)',
            'the Task page does not list the commands a rerun will run',
            'mission-daemon-lost-continuation timed out once after the restart, cause not established: attach the Attempt audit rows and the worker row to the failure output (M3-10); the host-check launcher keeps test-results of failed runs',
        ],
        'failures_caused_by_candidate': [],
        'failure_labels': [],
        'label_evidence': [],
        'failures': {'20261115T041009': [('flaky', 'verification_record:M3-09-4d-1: the unchanged main-process spec mission-daemon-lost-continuation timed out once (150 s) waiting for attempt.failed after the restart; the candidate changes no file under src/main, src/preload, src/shared or src/cli and the spec reaches the Control Plane through the preload bridge only; the spec passed in the 18 host checks before and in three runs alone on the same tree; first occurrence, cause not established')]},
    },
    ('M3-09-4a', '1'): {
        'verdict': 'VERIFIED',
        'reason': 'the plan card, as briefed: per Task the scope, risk level, limits and how each criterion is '
        'proven, and for a proposed revision the commands verification will run, taken from the contract function '
        'resolveVerificationPlan with rules parsed by VerificationRulesSchema and no default of its own; milestones, '
        'stored warnings and Goal coverage from planCoverage; the earlier rejection with a difference keyed by Task '
        'id; a rejected revision kept on the page; approval behind a non-destructive confirmation; approval and '
        'rejection offered only from the pending view; the transport moved out of the client verbatim and '
        'showPolicy added; the policy read with the Mission and apart from it; titles 1-8 fail at an assertion on '
        'main wiring files with no load or render error; new e2e spec green on its first host run (verification '
        'list equal to the contract function, rejection through the page, revision 2 with its changes, approval '
        'declined then confirmed), every Mission spec green, e2e red run fails where the list should be; one '
        'screenshot read; no verifier change; no other model CLI called',
        'scope_creep': False,
        'report_completeness': 3,
        'followups': [
            'Goal coverage renders an empty heading when the Goal lists no acceptance criteria: leave the block out or say so (next renderer Task)',
            'the changes block sits below the Tasks and the dependency list; move it near the top of the card (M3-10 polish)',
            'the sentence for an unreadable or invalid policy repeats under every Task; say it once per card',
            'Task-level blocks are level-3 headings inside a level-3 group: accessibility pass of M3-10',
            'one more call per page read (axiom.policy.show): one read model for the Mission page (M3-10)',
            'PlanCard.test.tsx is at 785 of 800 counted lines and the controller at 245 of 250: the next Task splits',
        ],
        'failures_caused_by_candidate': [],
        'failure_labels': [],
        'label_evidence': [],
    },
    ('M3-09-3c', '1'): {
        'verdict': 'VERIFIED',
        'reason': 'the Mission page gains a Supervision region of its own below Mission Home, as briefed: the stall '
        'mode in effect and its source, one form for the Mission override and one for the global default sending '
        'axiom.supervision.update, a confirmation before stop, and an open upgrade proposal with its evidence whose '
        'answers are offered only while the pending view lists the action; the supervision view is read with the '
        'Mission and any failure of it stays in the region; three client methods written like their neighbours; '
        'the refresh handed to the page no longer takes the quiet flag; titles 1-6 fail at the region query on '
        'main wiring files with no load or render error; new e2e spec green on its first host run (mode set '
        'through the page and read back from the Control Plane, stop declined then confirmed, default changed, '
        'override cleared, an outside update followed without a refresh), every Mission spec green, e2e red run '
        'fails where the region should be; one screenshot read; no verifier change; no other model CLI called',
        'scope_creep': False,
        'report_completeness': 3,
        'followups': [
            'Close in the stall mode form is disabled while the page is busy, unlike the other forms of the folder',
            'after an accepted save the focus is left on the document instead of the button that opened the form',
            'the zh catalog has two words for the proposal (the pending row of M3-09-3a and the new block): M3-10 copy pass',
            'one more call per page read (axiom.supervision.show), twelve times a minute while the page is visible: one read model for the Mission page (M3-10)',
            'no test drives a proposal produced by the Control Plane (twenty known outcomes): an e2e-only minimum is the seam M3-10 needs',
        ],
        'failures_caused_by_candidate': [],
        'failure_labels': [],
        'label_evidence': [],
    },
    ('M3-09-3b-2', '1'): {
        'verdict': 'VERIFIED',
        'reason': 'the Missions page re-reads every five seconds on the kernel visibility interval, installed '
        'once by the page controller and stopped on unmount, as briefed; the timed read is the manual read under '
        'the same generation counter without the busy state and the toast, started only when the page is idle; '
        'a failed timed read keeps the data, shows the failure on the error line and stops the timed reads until '
        'a read that is not timed succeeds; the read lifecycle moved into its own hook and the controller is 230 '
        'lines; titles 1-5 fail at their first assertion on main controller with no load or render error; new '
        'e2e spec green on its first host run (a Mission created from outside appears by itself while a typed '
        'reason keeps text and focus, nothing arrives while the document is hidden, an approval from outside '
        'reaches the plan panel), every Mission spec green with the timed read under it, e2e red run fails where '
        'the second Mission should appear; one screenshot read; no verifier change; no other model CLI called',
        'scope_creep': False,
        'report_completeness': 3,
        'followups': [
            'axiom.attempt.list asks the execution host about the terminal of every Attempt on every read, twice per read with a Task selected; the timed read makes that twelve times a minute (M3-10 hygiene)',
            'the refresh handed to the page takes a quiet flag: wrap it when the controller is next touched',
            'the count of unanswered reads includes superseded ones: a read that never answers holds the timed reads back',
            'a read that no longer offers the action of an open form closes it, now possibly without the person asking for a read (reported to Henry)',
            'the native visibilityState of the never-shown e2e window was not measured, only overridden by the new spec',
        ],
        'failures_caused_by_candidate': [],
        'failure_labels': [],
        'label_evidence': [],
    },
    ('M3-09-3b-1', '1'): {
        'verdict': 'VERIFIED',
        'reason': 'every pending row of Mission Home shows the since string of the view verbatim in a time '
        'element before the actions line, as briefed; a provider wait is dated from the oldest refusal above '
        'the stage audit of its Task through one new single-row store read with the boundary admissionWait '
        'uses; pendingMessages and the pending-only read are gone; the Mission read is a pure move into its '
        'own module and the controller is 239 lines; titles 1-3 fail at their assertions on the three main '
        'files with no load or render error; new e2e spec green on its first host run with the three start '
        'times equal to the first refusal audits and unchanged after pause and resume, exit m1 unchanged '
        'across a restart with the times on the page, every Mission spec green, e2e red run fails at the '
        'first row time; one screenshot read; no verifier change; no other model CLI called',
        'scope_creep': False,
        'report_completeness': 3,
        'followups': [
            'the brief said audit times have one-second precision; refusal audits carry the scheduler clock with milliseconds: correct the spec comment and drop its one-second wait (M3-09-3b-2)',
            'two near-identical statements in read-model-audits-store.ts: fold them when a third variant appears',
            'copy pass: one form for times on Mission Home and on the Task page waiting line, catalogs for Since (M3-10)',
            'refusal audits accumulate, one per waiting Task per round (M3-10 hygiene)',
            'the since of a token-budget item still follows the latest measurement and will move under a timed refresh (M3-09-3b-2)',
        ],
        'failures_caused_by_candidate': [],
        'failure_labels': [],
        'label_evidence': [],
    },
    ('M3-09-2b-4', '1'): {
        'verdict': 'VERIFIED',
        'reason': 'the Task page offers one quiet Cancel Task on every unfinished Task as briefed: shown from '
        'the shared lifecycle function, the pending items and the handler only, outside the Task actions '
        'region, never next to the region cancel, gone on a finished Task, present when the pending read '
        'fails; same form with an optional item and the sentence without a number, same confirmation; focus '
        'in, back and to the Task detail as briefed; the task RPC handler awaits the reconciliation of the '
        'Mission after the commit, answers the canceled Task even when that throws and reconciles nothing '
        'after a refusal; titles 1-8 fail at their assertions on the three main files with no load or render '
        'error; new e2e spec green on its first host run with the Attempt stopped on the page without a '
        'refresh, every Mission spec green, e2e red run fails as it must; two screenshots read; no verifier '
        'change; no other model CLI called',
        'scope_creep': False,
        'report_completeness': 3,
        'followups': [
            'the quiet control and the region each derive whether a pending item lists the cancellation: keep them in step',
            'audit reason of an Attempt stopped by a Task cancellation is still mission_canceled (DEF-21, M3-10)',
            'copy and alignment pass: the ghost button label sits right of the lines around it (M3-10)',
            'later sidecars: say whether test-support files count as non-test files of the missions folder',
            'cancel does not cascade (DEF-21 item 1)',
        ],
        'failures_caused_by_candidate': [],
        'failure_labels': [],
        'label_evidence': [],
    },
    ('M3-09-3a', '1'): {
        'verdict': 'VERIFIED',
        'reason': 'Mission Home lists the pending view as briefed: one read per refresh shared with the Task '
        'page, rows in the view order with kind, Task link, reason verbatim, gloss and budget reading for the '
        'three wait kinds only, blocks line, action names as text, count equal to rows, a note when the read '
        'fails; the Task table gains a text-only Waiting on column; mutate reports its outcome and the adjust '
        'form closes on success with focus returned once the page is idle; catalogs compared key by key; '
        'titles 1-10 fail at their assertions on the seven main files with no load or render error; new e2e '
        'spec (two flows through the page) green on its first host run, exit m1 still reads the same after a '
        'restart, every Mission spec green, e2e red run fails as it must; two screenshots read; no verifier '
        'change; no other model CLI called',
        'scope_creep': False,
        'report_completeness': 3,
        'followups': [
            'cancel control on any unfinished Task (Henry chose B): M3-09-2b-4',
            'settle since for no_eligible_provider in the read model before Mission Home shows times: M3-09-3b',
            'move readMission out of the page controller (283 of 300 lines) before adding the timed refresh',
            'remove the pendingMessages prop and its read once no red check needs main MissionHome',
            'copy pass: zh term for supervision, ASCII comma between action names, the plan sentence under a pending row',
        ],
        'failures_caused_by_candidate': [],
        'failure_labels': [],
        'label_evidence': [],
    },
    ('M3-09-2b-3', '1'): {
        'verdict': 'VERIFIED',
        'reason': 'Task actions on the Task page as briefed: adjust and cancel are offered only when a pending '
        'item lists them, in item order; the adjust form shows scope and limits from an isolated Task read, one '
        'guidance line by reason, prefilled paths, sends only what was typed and predicts no refusal; cancel '
        'states its cost, takes a rationale and calls only after the confirmation dialog; cancelTask refuses a '
        'secret-looking rationale before its transaction; catalogs compared key by key; titles 1-10 and 14 fail '
        'at their assertions on main files with no load error and 11-13 pass; new e2e spec (three flows through '
        'the page) and every Mission spec green on the host, e2e red run fails as it must; three screenshots '
        'read; no verifier change; no other model CLI called',
        'scope_creep': False,
        'report_completeness': 3,
        'followups': [
            'brief gap: a successful adjustment on a Task under review leaves the form open with no feedback; close it on success in the next renderer part',
            'cancel control for a Task that needs nobody: product decision open with Henry',
            'acceptance criteria editor with the plan card: M3-09-4',
            'two controller tests write the contract version as a literal',
        ],
        'failures_caused_by_candidate': [],
        'failure_labels': [],
        'label_evidence': [],
    },
    ('M3-09-2b-2', '1'): {
        'verdict': 'VERIFIED',
        'reason': 'review actions on the Task page as briefed: the region offers resolve and rerun only when a '
        'pending item of the Task lists the call, the disposition control comes only from the shared rule, both '
        'actions go through the controller mutate with a receipt id and a re-read and nothing optimistic, a refusal '
        'keeps the form; stored disposition shown with a gloss; three items carried from M3-09-2 done; catalogs '
        'compared key by key; titles 2-14 fail at their assertions on main display files with no load error and '
        '1, 15-17 pass; new e2e spec (four flows through the page) and every Mission spec green on the host, e2e '
        'red run fails as it must; three screenshots read; no verifier change; no other model CLI called',
        'scope_creep': False,
        'report_completeness': 3,
        'followups': [
            'adjust and cancel on the Task page: M3-09-2b-3',
            'copy pass in M3-10: 1 entries plural, the fixed label without a control, zh wording of resolve',
            'the two result shapes of resolve and rerun live in the client: move to the contract if a second caller appears',
            'tool versions line reads git git version: display nit left from M3-09-2',
        ],
        'failures_caused_by_candidate': [],
        'failure_labels': [],
        'label_evidence': [],
    },
    ('M3-09-2b-1', '1'): {
        'verdict': 'VERIFIED',
        'reason': 'typed disposition on axiom.verification.resolve as briefed: one shared pure rule over the '
        'recorded reason, enforced before the first write inside the existing transaction, stored with the '
        'resolution and its audit, tolerant reader keeps a resolution with an unknown value; resolution code '
        'gains 14 lines and loses none; two existing tests gain one line each; titles 2-6 and 8 fail at their '
        'assertions on main resolution code with no load error and 1, 7, 9, 10 pass; new e2e and every Mission '
        'spec green on the host except one snapshot race in an unchanged spec (intermittent, not the candidate), e2e '
        'red run fails as it must; no verifier change; no other model CLI called',
        'scope_creep': False,
        'report_completeness': 3,
        'followups': [
            'the Task page asks for and shows the disposition in M3-09-2b-2',
            'the CLI resolve command cannot succeed (desktop_only): hygiene in M3-10',
            'mission-human-review deterministic final: wait for the worktree release before the snapshot (M3-09-2b-2)',
        ],
        'failures_caused_by_candidate': [],
        'failure_labels': [],
        'label_evidence': [],
        'failures': {'20261113T195215': [('flaky', 'verification_record:M3-09-2b-1-1: the unchanged spec mission-human-review (deterministic final) took its snapshot before the verification worktree was released, only cleanupPending and worktreeId differ; both refused calls return at the run-status check before the changed code; intermittent on the same candidate (rerun by the integrate launcher)')]},
    },
    ('M3-09-2', '1'): {
        'verdict': 'VERIFIED',
        'reason': 'the read half of the Task page as briefed: waiting line with the two waitingOn codes verbatim '
        'and a gloss, the verification record (runs, checks, criteria, diff gate, resolution, excerpt on demand), '
        'a VERIFIED / INTEGRATED stage that is green only with a latest PASS run and lands on it in one click, '
        'tokens per Attempt; a tolerant verdict-record reader tied to the real writer by a main-side test; no '
        'main-process change; titles 1-12 and 16 fail at their assertions on main composition files with no load '
        'error and 13-15 pass; new UI e2e green on its first host run and red on main files; three screenshots '
        'reviewed; no verifier change; no other model CLI called',
        'scope_creep': False,
        'report_completeness': 3,
        'followups': [
            'a resolved run still marks its human criteria as needing a person: fix with the disposition UI',
            'link buttons in the waiting line have no label and no underline at rest',
            'three time formats on one page: one formatter in part 3',
            'the reader drops unreadable entries without counting them',
            'five catalogs lack older missions keys (pre-existing): hygiene in M3-10',
        ],
        'failures_caused_by_candidate': [],
        'failure_labels': [],
        'label_evidence': [],
    },
    ('M3-09-1', '1'): {
        'verdict': 'VERIFIED',
        'reason': 'the read model as briefed: a first-match waitingOn on axiom.task.list / show and the read '
        'axiom.mission.pending with nine kinds, blocks over the plan DAG and calls filtered by Mission status, Task '
        'stage and latest run; pure reads over existing rows with bounded audit lookups; the plan-review calls '
        'narrowed to PLAN_REVIEW as the real calls require, named in the report; titles 1-14 fail at their '
        'assertions on main registration files with no load error; new e2e green on its first host run and red on '
        'main registration files; no verifier change',
        'scope_creep': False,
        'report_completeness': 3,
        'followups': [
            'unit tests parse responses with local schema copies; client tests must use the contract schemas',
            'axiom.policy.update triggers no scheduler round after a routing change',
            'no call stops one Attempt: a stall notice offers only task.cancel',
            'strict response schemas with enums: parse tolerantly in the renderer',
        ],
        'failures_caused_by_candidate': [],
        'failure_labels': [],
        'label_evidence': [],
    },
    ('M3-06-3-3b', '1'): {
        'verdict': 'VERIFIED',
        'reason': 'token budget enforcement as briefed: the Task cap stops and preserves through the timeout path '
        'in recovery_token_stop and blocks the Task whatever the remaining attempts, task.adjust maxTokens above the '
        'usage, Task and Mission caps at admission inside the round transactions, a Token budget section that '
        'sameContract skips, and the two ledger rules in the store and the reader; all five group red checks fail at '
        'their assertions with no load error, the controls pass; new e2e green on the host; no verifier change',
        'scope_creep': False,
        'report_completeness': 3,
        'followups': [
            'the AgentSpec maxTokens still falls back to the Mission cap when the Task has none',
            'endingLine calls a token-stopped run suspect; word it by stop reason',
            'the CLI task adjust has no --max-tokens',
        ],
        'failures_caused_by_candidate': [],
        'failure_labels': [],
        'label_evidence': [],
    },
    ('M3-06-3-3', '1'): {
        'verdict': 'VERIFIED',
        'reason': 'token metering as briefed: usage-only rollout parse with the kernel delta and dedupe helpers inside '
        'each Attempt window, Claude per-message maximum, a ledger whose final rows never change, no write for a current '
        'Attempt without new tokens, at most 20 finalizations per pass, a read-only usage view; the Worker found and '
        'resolved the brief contradiction about the rate-limit-only record and fixed two reviewer findings; unit and e2e '
        'red checks fail on main recovery-service.ts; new e2e green on its first host run; no verifier change',
        'scope_creep': False,
        'report_completeness': 3,
        'followups': [
            'rate-limit-only rollout records mark a reading partial; skip them (M3-06-3-3b)',
            'a lower or unavailable reading replaces recorded numbers; keep the larger numbers (M3-06-3-3b)',
            'axiom-tables-migration.test.ts is at 800 of 800 counted lines: the next schema case needs a new file',
        ],
        'failures_caused_by_candidate': [],
        'failure_labels': [],
        'label_evidence': [],
    },
    ('M3-06-3-2b', '1'): {
        'verdict': 'VERIFIED',
        'reason': 'reconciliation, evidence and proposals as briefed: once-only audits in their own transactions in the '
        'brief outcome order, indexed window and total, one global open proposal, desktop-only answer with stale and '
        'illegal checks, supersession on a direct global change; unit and e2e red checks fail on main recovery-service.ts '
        'at the assertions; changed e2e green on its first host run; two verifier test-only fixes for exact expectations '
        'the brief had not listed (three unit tests, the M3-06-3-2 stall-stop spec); the Worker reported the unit ones',
        'scope_creep': False,
        'report_completeness': 3,
        'followups': [
            'the 100-row oldest-first reconciliation scan has no cursor: pending or failing rows can starve newer ones',
            'briefs that add audit rows or response fields must list the existing exact expectations the Worker may update',
        ],
        'failures_caused_by_candidate': [],
        'failure_labels': [],
        'label_evidence': [],
        'failures': {'20261113T000351': [('candidate', 'host check 20261112-164619: its two host e2e failures are the expected red run of the changed budget-stop spec on main recovery-service.ts (triage.mjs did not yet exclude red-run logs) and the M3-06-3-2 stall-stop spec, whose exact view expectation the candidate additive show fields broke (verifier fix 2 80b1d62f95); both follow from the candidate change')] * 2},
    },
    ('M3-06-3-2', '1'): {
        'verdict': 'VERIFIED',
        'reason': 'stall modes as briefed: append-only settings table without a schema version, desktop-only update with a '
        'Mission audit, effective mode read per pass, notify once per Attempt and mode and state-free, one shared stop sequence '
        'for timeout and stalled with the timeout transaction name unchanged; unit red check fails on main recovery files at '
        'the assertions; new e2e green on its first host run; no verifier change',
        'scope_creep': False,
        'report_completeness': 3,
        'followups': ['reconciliation, evidence table and upgrade proposals (M3-06-3-2b)'],
        'failures_caused_by_candidate': [],
        'failure_labels': [],
        'label_evidence': [],
    },
    ('M3-06-3', '1'): {
        'verdict': 'VERIFIED',
        'reason': 'supervision step as briefed: the runtime stop unchanged apart from the timeout reason and the audit in the '
        'same transaction; stall observation once and state-free, sampled only with an events file; one cadence audit per '
        'Attempt; bounded threshold query once per pass; unit and e2e red checks fail on main; changed e2e green on its first '
        'host run; no verifier change',
        'scope_creep': False,
        'report_completeness': 3,
        'followups': ['the threshold query scans audit_events by event without an index; add one with the M3-06-3-2 migration if the table grows'],
        'failures_caused_by_candidate': [],
        'failure_labels': [],
        'label_evidence': [],
    },
    ('M3-06-2c', '1'): {
        'verdict': 'VERIFIED',
        'reason': 'Codex in-place continuation as briefed: twelve ordered rules with lazily read evidence, a ref-and-index-only '
        'takeover to HEAD = snapshot, resume before the final dash, a refused resume settled refunded and due at once; unit and '
        'e2e red checks fail on main for the behaviour; new e2e green on its first host run; no verifier change',
        'scope_creep': False,
        'report_completeness': 3,
        'followups': ['attempt-launcher.ts at 290 of 300 counted lines: the next branch there must move code out first'],
        'failures_caused_by_candidate': [],
        'failure_labels': [],
        'label_evidence': [],
    },
    ('M3-06-2b-3', '1'): {
        'verdict': 'VERIFIED',
        'reason': 'restart-lost-daemon ending preserved and settled as an interruption exactly as briefed; red-first unit tests '
        '(24, the kernel verdict from the real reconcileMissingWorkerTerminal); new e2e green on its first host run; no verifier change',
        'scope_creep': False,
        'report_completeness': 3,
        'followups': ['attempt-reconciliation.ts at 286 of 300 counted lines: the next branch there must move code out first'],
        'failures_caused_by_candidate': [],
        'failure_labels': [],
        'label_evidence': [],
    },
    ('M3-08d-HYG', '1'): {
        'verdict': 'VERIFIED',
        'reason': 'four kernel tests rewritten to D83 ruling 1 with their purpose kept; causes established before editing; '
        'one verifier correction put two old type assertions back on unchanged lines for the changed-code gate',
        'scope_creep': False,
        'report_completeness': 3,
        'followups': [],
        'failures_caused_by_candidate': [],
        'failure_labels': [],
        'label_evidence': [],
    },
    ('UPSTREAM-4', '1'): {
        'verdict': 'VERIFIED',
        'reason': 'four semantic ports match upstream; scope clean; two control tests pass on main by design (the brief asked for them)',
        'scope_creep': False,
        'report_completeness': 3,
        'followups': [],
        'failures_caused_by_candidate': [],
        'failure_labels': [],
        'label_evidence': [],
    },
}


def task_seq(path):
    name = os.path.basename(path)[len('jev-'):-len('.json')]
    stem, _ts = name.rsplit('-', 1)
    task, seq = stem.rsplit('-', 1)
    return task, seq


written = 0
for path in sorted(glob.glob(os.path.join(logs, 'jev-*.json'))):
    with open(path, encoding='utf-8') as handle:
        record = json.load(handle)
    if record.get('human_verdict') is not None:
        continue
    key = task_seq(path)
    questions = sorted(
        (k for k in record['request']['questions'] if k.startswith('failure_')),
        key=lambda k: int(k.split('_')[1]),
    )
    verdict = None
    if key in FULL:
        verdict = dict(FULL[key])
        # A FULL label may carry the failure labels of one record, keyed by its timestamp; other records need none.
        labels = verdict.pop('failures', {}).get(os.path.basename(path)[: -len('.json')].rsplit('-', 1)[1], [])
        assert len(labels) == len(questions), (path, len(labels), len(questions))
        if labels:
            verdict['failures_caused_by_candidate'] = [label == 'candidate' for label, _ in labels]
            verdict['failure_labels'] = [label for label, _ in labels]
            verdict['label_evidence'] = [evidence for _, evidence in labels]
    elif key in BACKFILL:
        labels = BACKFILL[key]
        assert len(labels) == len(questions), (path, len(labels), len(questions))
        verdict = {
            'scope': 'failures_only_backfill',
            'failures_caused_by_candidate': [label == 'candidate' for label, _ in labels],
            'failure_labels': [label for label, _ in labels],
            'label_evidence': [evidence for _, evidence in labels],
        }
    if verdict is None:
        continue
    verdict['by'] = 'claude-verifier'
    verdict['at'] = now
    written += 1
    print(('write ' if apply else 'would write ') + os.path.basename(path), json.dumps(verdict.get('failure_labels', verdict.get('verdict'))))
    if apply:
        record['human_verdict'] = verdict
        tmp = path + '.tmp'
        with open(tmp, 'w', encoding='utf-8') as handle:
            json.dump(record, handle, ensure_ascii=False, indent=2)
            handle.write('\n')
        os.replace(tmp, path)
print(('wrote ' if apply else 'would write ') + str(written) + ' records')
