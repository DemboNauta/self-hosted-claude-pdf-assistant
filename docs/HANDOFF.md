# Handoff: context for the next Claude Code session

Last updated: 2026-12-27 (reading progress, F-VIS-05 / F-LIB-07, **revision `6111d97` deployed on 2026-12-27**). See [`README.md`](README.md) for the reading order.

## Who and how

- Owner and admin, **Edgar**, Spanish speaker (the app is multi-user since
  2026-09-26; he is the admin). Talk to him in Spanish. Code,
  comments, commits and docs are in English; UI text is in Spanish
  (`apps/web/src/i18n/es.ts`).
- Standing instruction from the owner (latest): **keep going through the phases
  and do not ask questions until everything is ready for deployment.** Take
  reasonable defaults and record them in `DECISIONS.md` as provisional.
  Otherwise his general rule is to ask about product, UX or data questions; he
  leaves technology choices to Claude.
- Work directly on `main`, one commit per milestone, Conventional Commits with a
  scope (`feat(reader): …`) and feature IDs in the body.
- Commit author must be `Edgar <edgarmila_10@outlook.com>` (local git config).
  **Never** add `Co-Authored-By` or anything that attributes commits to Claude.
- **Never put the domain, the VPS IP or any VPS detail in the repo** (files,
  commits, docs). They live only in the VPS `.env`, the VPS Caddyfile and
  environment variables on the owner's PC. Ask him for them when needed.
- The repo is on GitHub (`origin`, pushed on the owner's request on 2026-09-28).
  Ask before pushing.
- **Don't touch the owner's local data** (`data/` at the repo root). He uses the
  app with his own PDFs, and copying or reading them is off-limits (it was
  denied once). For manual tests, use the sandbox e2e server or a temp
  `DATA_DIR` with generated PDFs (see `DEVELOPMENT.md`).

## Where the work stopped

Session of 2026-12-27 (owner's request): **reading progress**. The reader shows the %
read under the title, updated on every position save (`PUT …/position` now answers
`{ progressPct }`), and library cards show it from 0 %. "Reiniciar progreso" in the card
menu sets it back to 0 % (`DELETE …/progress`). No migration. e2e `progress.spec.ts`.
**Deployed on 2026-12-27 (`6111d97`).**

Later on 2026-12-26 (owner report: page text a bit blurry): page boxes had fractional
sizes and the browser stretched the canvas to fit. Boxes and canvases are now whole screen
pixels (`features/reader/pixels.ts`), and pages are drawn again when the pixel ratio
changes (browser zoom, another monitor). e2e `sharpness.spec.ts` compares the screen with
the canvas pixel by pixel. The owner's own PDF was not opened (it needs his login).
**Deployed on 2026-12-26 (`f999227`).**

Session of 2026-12-26 (owner's request): **download the uploaded PDF** (F-LIB-06): card
menu and reader toolbar (original or annotated), `GET /api/documents/:id/file?download=1`.
No migration. **Deployed on 2026-12-26 (`df8e890`).**

Session of 2026-10-24 (owner's request): **files in the chat** (F-CHAT-11, see DECISIONS
"Files in the chat"). PDF, Word (.docx) and text files go with a question (paperclip
button, paste, drop; max 4, 30 MB each) for Claude to read, never opened in the reader.
Text extracted on upload (`services/chatFiles.ts`, Mammoth for Word), inlined up to 60k
characters, the rest through `read_attachment` / `get_attachment_page_image`. Migration
`0021_chat_files`, `POST/GET /api/chat-files`, new dependency `mammoth` (the deploy
installs it). Server tests in `chat.test.ts`, `chat-files.test.ts`, `users.test.ts`; e2e
`chat-files.spec.ts`. **Deployed on 2026-10-24 (`02ddca2`), not tried with real Claude yet**: check that it
uses the inlined text, reads further parts when needed and names files instead of
writing `[[cite:…]]` for them.

Session of 2026-10-18 (owner's request): **screenshots in the chat** (F-CHAT-10, see
DECISIONS "Screenshots in the chat"). Paste, drop or attach pictures (max 6) to any
question; Claude gets them as image blocks; they stay in the history. Migration
`0020_chat_images`, `services/chatImages.ts`, `POST/GET /api/chat-images`. Server
tests in `chat.test.ts` and `users.test.ts`, e2e `chat-images.spec.ts`. **Deployed on 2026-10-18 (`e64f3ea`), not
tried with real Claude yet**: check that it reads real screenshots well (small
text, formulas).

Later on 2026-10-04 (owner): Claude saves directly, with no accepting step (margin notes,
boards on the PDF, flashcards; "Deshacer" in the chat and delete on the note), and every
note marker can be dragged on the page (board thumbnails covering the text; text notes
keep their passage via `pin`). Claude's board note follows the board until the next
question.

Session of 2026-10-04, owner's requests and choices (DECISIONS "Whiteboards on the PDF
and pictures in notes"): the whiteboard is saved as an editable copy inside a note
("Guardar en el PDF" / "Guardar pizarra aquí"), shown on the page as a thumbnail,
opened again with "Editar en la pizarra" (linked: saves go to the note) and "Nueva
pizarra"; Claude proposes saving its board (`save_whiteboard_to_pdf`). Notes and
highlights hold pictures (file, camera, paste, drop), and Claude adds free pictures from
Wikimedia Commons to its margin notes (`search_web_images`). Server tests
`note-media.test.ts`, e2e `note-media.spec.ts`. **Not tried with real Claude yet**:
check that it uses `search_web_images` sparingly and picks fitting pictures, and that
it proposes saving boards at sensible moments. Deployed; Commons answers from the VPS.

Session of 2026-09-28 (later), tablet use, owner's requests and choices (DECISIONS
"Tablet use"): the whiteboard opens next to the PDF, a highlighter tool highlights by
painting over the text (S Pen only with the tool chosen), and the chat is a side panel
on landscape tablets and a sheet with a free height in portrait. e2e `tablet.spec.ts`
(desktop project, simulated sizes). **Not tried on the owner's real tablet yet**: check
the S Pen with the highlighter and the grips there.

Session of 2026-09-28: the owner asked for an admin option to let an account use
his Claude subscription, for demo accounts that he uses himself (see DECISIONS).
`/admin` → "Dejar usar mi Claude" (`users.server_claude`, migration `0018`,
`claude/credentials.ts`); a personal token wins. Server test in `users.test.ts`, e2e
in `users.spec.ts`. Deploy it with the rest (migrations `0015`–`0018`).

Session of 2026-09-27 (later): **visual interaction, block 1** (owner's plan, see
DECISIONS "Visual interaction with the PDF"), not deployed yet:

- `get_page_layout` (`ingest/layout.ts`): text blocks, figures (images and vector
  drawings) and their labels with ids; `point_at` accepts `{"kind":"block","id"}`.
- `[[mark:ID]]`: marks appear when the answer reaches them (also spoken), chips show
  them again, and marks are stored with the message (migration `0015`).
- `highlight_key_ideas` now highlights directly in the student's colours, with
  "Deshacer" in the chat (owner's choice).
- Not yet tried with the real Claude: check that it calls `get_page_layout` before
  pointing at figures, writes `[[mark:ID]]` and picks sensible colours. Layout
  heuristics were only tested on generated PDFs: check them on the owner's real PDFs
  (through Claude, never by reading `data/`).
- **Block 2 done (same day):** the whiteboard ("Pizarra" tab, `features/whiteboard`,
  `whiteboard_draw`, migration `0016`). Not tried with real Claude: check that it
  draws readable layouts and uses `[[mark:wN]]`.
- **Block 3 done (same day):** the student draws and Claude looks (`whiteboard_view`,
  snapshot saved by the browser, migration `0017`) and corrects on the board;
  "Revisar mi pizarra". Not tried with real Claude.
- **Block 4 done (same day):** "Seguir a Claude" toggle (off: offer button),
  `go_to_page`, split view (`show_side_by_side`), `number` / `callout` marks, "?" on
  Claude's marks to ask about them. Not tried with real Claude.
- Owner's first real board had overlapping text: `whiteboard_draw` now returns a
  preview image and the overlaps (`claude/board.ts`), boxes take a body `text`, and
  `amend` fixes a step in place. The deploy copies `apps/server/assets` (font).
- Fixed (owner report): switching to "Conversación" and back wiped the whiteboard
  (Excalidraw empties its scene while unmounting; the board now keeps the last scene it
  reported). Regression e2e in `whiteboard.spec.ts`.
- **Next:** try all four blocks with the real Claude and the owner's PDFs, then deploy
  (migrations `0015`–`0017`; the web build now carries Excalidraw's fonts).

Phases 1, 2 and 3 of SPEC §13 are implemented, with unit and e2e tests (see
`FEATURES.md`).

Session of 2026-09-27 (owner's requests, deployed after each commit):

- Highlights on dark PDF pages use `screen` blending (they were barely visible).
- Claude's pointer marks fade once the answer (and its speech) ends, with a × to
  dismiss them on the page.
- Claude points inside figures: `get_page_image` takes `region` (zoom) and
  `grid` (labelled page-fraction coordinates); `point_at` arrows take `to` to
  connect two parts. Saved connectors keep their target (`to` / `toQuote`).
- Claude margin notes: `add_margin_notes` proposes comments next to passages
  (`MarginNotes.tsx`), outside the page when there is room, folded into a tab
  otherwise; accepting turns one into a regular note. Not yet tried with the
  real Claude.
- Stats chart: per-day time, cards and pomodoros on hover/focus/tap.
- Claude-written flashcards (owner's choice: new cards, ready to review, not
  proposals): "Crear tarjetas con Claude" in Repaso (pick subjects/topics/PDFs;
  only pages already read, uncovered pages first, existing cards not repeated)
  and 5 a day with the Home brief on the first visit (`services/cardgen.ts`).
  Home also shows mini stats (streak, cards, retention, weak concepts, 30-day
  chart). Not yet tried with the real Claude.
- Multiple-choice cards (owner: all cards, 4 options, auto-rated): wrong
  answers stored in `flashcards.distractors_json`; Claude writes them with new
  cards, and the review screen asks for missing ones in the background (next 10
  due; classic "Mostrar respuesta" until they arrive). Wrong = Otra vez, right =
  Bien, or Fácil if faster than `fastLimitMs`. Editing a card clears them.
- After the owner's first real cards: "Pedir pista a Claude" (P) during multiple
  choice (right after a hint = «Difícil»); the cards prompt forbids questions about
  the notes' structure/order; new cards are shuffled.
- Chat scrolling (owner: the chat dragged the view down while Claude wrote): a new
  question is scrolled to the top and the answer grows below it without moving
  the view (spacer below the list), "↓" jumps to the end. The e2e fake streams a
  long answer when the question says "larga".
- Voice (2026-09-27): the owner found Piper robotic; Claude now speaks with
  Supertonic 3 (F1/M1, 5 steps, see DECISIONS "Voice mode"). Not deployed yet: the
  next deploy downloads ~400 MB into `runtime/supertonic` and removes
  `runtime/piper`. After it, check on the VPS how long the first sentence takes and
  the service's memory (`systemctl status pdfclaudeassistant`) with voice mode and
  Claude running together.
- Pending, asked by the owner: improve how Claude talks in voice mode (owner not
  convinced by it). Two flaky/failing e2e tests were flagged as separate tasks
  (review.spec desktop Home brief; reader.spec mobile selection menu).

Session of 2026-09-26: the owner tried the app locally (fresh clone, see
`DEVELOPMENT.md` "Fresh clone") and asked, **before the deployment**, for:

- Note windows that fit the screen (bottom sheet on phones), resize, move and
  can be pinned open; saved on the server (`annotations.display_json`).
- Sticky notes and drawings movable by dragging.
- "Preguntar" about freehand drawings: pen toolbar button (drawings since the
  last question) or the drawing's window. Claude gets the text inside the area
  plus a server-rendered image with the drawing (`renderMarkImage`). Tried with
  the real SDK.
- Fix: reopening a document inside the app resumed at the stale page (cached
  detail); now the detail query is dropped on leaving the reader.

Later the same day the owner asked for a mark on the page wherever he asked Claude
about a selection, to find the question and the answer again. Done as "question
marks" (`apps/web/src/features/chat/QuestionMarks.tsx`, `GET
/api/documents/:id/questions`); see `DECISIONS.md`. It was built in a cloud session
on branch `claude/zen-turing-8lrljs` and merged into `main`.

Then visual schemas: an "Esquema visual" chat mode (whole PDF or pages) and a
selection action. Claude draws Mermaid (`create_diagram` / `update_diagram`),
shown in the chat and kept in the reader's "Esquemas" panel and the `/diagrams`
page (`apps/web/src/features/diagrams`). Only tried with the fake Claude: check
with real Claude that its Mermaid renders well on real PDFs.

Then a study timer (Pomodoro and other methods): floating, draggable widget, break
screen, chime and pomodoros in the statistics (`apps/web/src/features/timer`,
`POST /api/focus-sessions`). Built in a cloud session on branch
`claude/nifty-noether-7b2tc8`, reviewed and fast-forwarded into `main`; the owner
has not tried it yet.

The owner tried the diagrams in production ("parece que lo hace bien") and asked
for a better viewer: the full-screen viewer is now a canvas with free zoom and pan
(wheel or trackpad pinch around the pointer, drag, two-finger pinch on touch,
double click, keyboard), no scrollbars (`features/diagrams/PanZoom.tsx`).

Then **multi-user** (built in a cloud session on branch
`claude/nifty-noether-7b2tc8`). The owner decided: each user brings their own
Claude token, accounts come from the admin or single-use invitation links, data is
fully isolated, and the existing data goes to the admin (`DECISIONS.md`).

- Server:
  - migration `0012` (users, invitations, `user_settings`, `user_id` everywhere);
  - per-user services (`services/scope.ts`), `UserService`, `SecretBox`
    (encrypted tokens);
  - `claude/credentials.ts`: whose subscription a turn uses; per-user status.
- Web: login with username, `/invite/:token`, Ajustes → Tu cuenta and «Tu token
  de Claude», `/admin` (accounts and invitations; sidebar "Usuarios" for the admin).
- **Before deploying**, tell the owner: after the deploy he logs in as **`admin`**
  with his current password. He can rename the account in Ajustes. Not tried yet
  with real Claude for a second user (needs a second subscription's token).

Then the owner asked for a single name per account (the username; migration `0013`
drops `display_name`) and for **voice mode** (F-CHAT-09, see `DECISIONS.md` "Voice
mode"): always-open microphone, Claude explains out loud (teaching with examples,
never reading the PDF), can be interrupted with a question and then carries on.
Claude's voice is Supertonic 3 on the VPS since 2026-09-27 (voices picked by the
owner by ear: F1 female, M1 male; it replaced Piper, see DECISIONS); listening is the browser's speech recognition. Tested with a fake
microphone/voice/Claude (e2e) and the real Supertonic on Windows; **not yet tried on the
owner's Android** nor with real Claude in voice mode. Things to watch there: whether
Claude's voice triggers false interruptions (the text echo filter in
`features/voice/speech.ts` `isEcho` is the safety net; headphones avoid it),
Android Chrome's recognition restarts, and the quality of Claude's spoken answers. The owner's first try (desktop, loud headphones) had Claude cutting itself off; fixed with echo cancellation and a voice-level gate (see DECISIONS). On his Android phone (Chrome) voice mode did not respond at all: the recognition refuses the microphone while the echo-cancelled one is open, and a `not-allowed` error was taken as a denied permission. Now `Listener` falls back by itself (`MicMode`: track → meter → plain) and starts inside the tap. Not yet re-checked on the phone. Diagnostics on screen: open the app with `?vozdebug=1` (`=0` to turn off); the voice bar then lists the mic mode, level, errors and what was heard. Later: podcast style (Claude carries on by itself until interrupted or `[[voice-end]]`) and the screen wake lock. The owner asked whether it can run with the phone screen off: not supported (see the answer given on 2026-09-26: the browser pauses the microphone with the screen off); a listen-only background mode with lock-screen controls is a possible next step if he wants it. Second phone test: still no microphone and sentences cut short; now half-duplex on Android (see DECISIONS) and the player resumes a sentence after an unexpected pause. Still to confirm on his phone.

Decisions are in `DECISIONS.md` (2026-09-26 entries). The owner may still have
feedback on these; then continue with the deployment below.

The **deployment** milestone:

- Done:
  - The server serves the built web app (`WEB_DIR`, SPA fallback,
    `src/routes/web.ts`). The Docker image builds web + server and runs as one
    container. Compose publishes only `127.0.0.1:${APP_PORT:-3000}`. The bundled
    Caddy is an optional compose profile (`--profile caddy`).
  - Native deploy (2026-09-26): the VPS (same as `garmin-ia`) has no Docker,
    so the app runs as a systemd service behind the shared Caddy.
    `scripts/deploy.ps1` + `scripts/deploy-remote.sh`; details in
    `DEPLOYMENT.md`. The first deploy is done: release installed, unit enabled,
    Caddy block live.
- **In production since 2026-09-26** and Phase 0 accepted (see
  `DEPLOYMENT.md` "Status"). Deploy new commits with `.\scripts\deploy.ps1`
  (`PCA_DEPLOY_HOST` and `PCA_DOMAIN` set in the shell; the host is the
  `known_hosts` entry of the `garmin-ia` VPS). Commits since the last push are unpushed; the
  Docker image (alternative) is only built by CI.

## Verification done so far

- `apps/server`: 117 unit/integration tests pass (`vitest`, 2026-10-24), 9 of them for
  multi-user isolation, invitations, admin rights and per-user Claude
  (`test/users.test.ts`), 4 for voice (`test/tts.test.ts`).
- `apps/web`: 26 unit tests pass. The Playwright suite (2026-10-04) has 68 runs over
  the desktop and mobile projects: 54 pass, 12 are skipped by design (pointer drag,
  drawing, keyboard shortcuts, desktop-only board flows), and two known flaky tests
  (diagrams desktop, reader mobile selection) pass when run again.
- Real Claude, run through the owner's subscription with a temp data dir and
  generated PDFs:
  - A document question: Claude used `get_pages`, answered with correct
    citations and quotes, in about 9 s.
  - A pointing request: `point_at` highlighted the right quote with a label.
- Not yet tried against real Claude: exam mode (with `record_exam_result`),
  `highlight_key_ideas`, `create_flashcards`, the daily brief, topic chat and
  `get_page_image`. They are covered only by the fake Claude.
- The owner saw the library and the viewer locally. He has not tried the later
  features yet.

## Known limitations / ideas not done

- `get_page_image` and the OCR re-extraction run synchronously on the main
  thread (page render) or in the ingest queue (OCR). This is fine for a single
  user.
- The Chromium bundled in some sandboxes is older than what pdfjs-dist needs
  (`Map.prototype.getOrInsertComputed`), so PDF pages never render there and every
  reader e2e test fails. Running the suite with that method polyfilled via
  `page.addInitScript` makes it pass. Real browsers the owner uses may need the
  same check.
- Pointer marks are ephemeral and not restored after a reload (by design, F-POINT-03).
- A multi-page text selection highlights only the first page's part.
- The main web chunk is ~1.5 MB (pdf.js + KaTeX + app; the pdf.js worker is a separate
  1.3 MB file). Code-splitting the
  reader would help first load.
- Semantic search (F-SRC-04, Phase 4) is not implemented.
