# Data model

SQLite (`DATA_DIR/pdfclaudeassistant.db`) through Drizzle ORM. Schema:
`apps/server/src/db/schema.ts`. Migrations: `apps/server/drizzle/`, applied
automatically on boot (`db/client.ts`) with WAL and `foreign_keys = ON`.

To change the schema:

1. Edit `schema.ts`.
2. Run `corepack pnpm --filter @pdfclaudeassistant/server db:generate` (or
   `npx drizzle-kit generate --name <name>` in `apps/server`).
3. Review the SQL. When `ALTER TABLE ADD COLUMN … REFERENCES` needs
   `ON DELETE cascade`, add it by hand (done in `0008`).
4. Commit the SQL and the `meta/` snapshot.

| Migration                    | Adds                                                                                             |
| ---------------------------- | ------------------------------------------------------------------------------------------------ |
| `0000_init`                  | `settings`, `auth_sessions`                                                                      |
| `0001_library`               | `subjects`, `topics`, `documents`, `pages`                                                       |
| `0002_pages_fts`             | FTS5 `pages_fts` (external content, `unicode61 remove_diacritics 2`) + triggers                  |
| `0003_chat`                  | `threads`, `messages`                                                                            |
| `0004_annotations`           | `annotations`                                                                                    |
| `0005_memory`                | `memory_items`, `concepts`, `exam_results`                                                       |
| `0006_study_sessions`        | `study_sessions`                                                                                 |
| `0007_flashcards`            | `flashcards`, `reviews`                                                                          |
| `0008_thread_scopes`         | `threads.topic_id`, `threads.subject_id` (cascade)                                               |
| `0009_annotation_display`    | `annotations.display_json` (note window: pinned, position, size)                                 |
| `0010_diagrams`              | `diagrams`                                                                                       |
| `0011_focus_sessions`        | `focus_sessions`                                                                                 |
| `0012_users`                 | `users`, `invitations`, `user_settings`; `user_id` on every owned table (hand-edited, see below) |
| `0013_drop_display_name`     | drops `users.display_name`                                                                       |
| `0014_flashcard_distractors` | `flashcards.distractors_json` (wrong options for multiple choice)                                |
| `0015_message_pointers`      | `messages.pointers_json` (Claude's marks on the PDF, shown again from the chat)                  |
| `0016_whiteboards`           | `whiteboards` (one per thread)                                                                   |
| `0017_whiteboard_snapshot`   | `whiteboards.snapshot_png`, `snapshot_bounds_json`, `student_edited_at`, `seen_at`               |
| `0018_server_claude`         | `users.server_claude`: the admin lets the account use the server's Claude credentials            |
| `0019_note_media`            | `annotation_images`, `saved_boards`, `whiteboards.linked_board_id`                               |
| `0020_chat_images`           | `chat_images` (screenshots and photos attached to chat questions)                                |
| `0021_chat_files`            | `chat_files` (PDF, Word and text files attached to chat questions)                               |
| `0013_drop_display_name`     | drops `users.display_name`: the username is the only name                                        |

## Users and ownership (multi-user, `0012`)

- **users** `id, username (unique, lower case; also the name shown), password_hash
(argon2), role (admin|user), claude_token_enc (AES-256-GCM, key derived from
SESSION_SECRET, see services/secrets.ts), server_claude (0/1, `0018`: may use the
server's Claude credentials when there is no personal token), disabled_at, last_login_at`.
  The migration inserts the admin with the fixed id `owner` and username `admin`,
  and an empty password hash that `UserService.syncAdminPassword()` fills from
  `APP_PASSWORD_HASH` on boot (again whenever that variable changes; the applied
  hash is remembered in `settings.admin_password_env`).
- **invitations** `token_hash (SHA-256), note, created_by, expires_at (7 days),
used_at, used_by`.
- **user_settings** `(user_id, key) → value (JSON)`: what `settings` used to hold
  (`palette`, `claude_model`, `study_timer`, `daily_brief`). `settings` now keeps
  only server-wide values.
- `user_id` (FK users, cascade) on `auth_sessions`, `subjects`, `topics`,
  `documents`, `threads`, `annotations`, `memory_items`, `concepts`,
  `exam_results`, `study_sessions`, `flashcards`, `reviews`, `diagrams` and
  `focus_sessions`. Pages and messages are reached through their document/thread.
  Every service is built per user (`services/scope.ts`) and filters on it.
- To add the column to tables with rows, `0012` uses `DEFAULT 'owner'` (all
  existing data becomes the admin's). SQLite only allows a REFERENCES column with a
  default while foreign keys are off, so `openDb` migrates with them off and runs
  `foreign_key_check` afterwards. `schema.ts` declares no default, so TypeScript
  requires `userId` on every insert.
- Deleting a user cascades through all those tables; `UserService.delete` then
  removes their PDFs, covers and `claude-users/<id>/`.

## Tables (main columns)

- **settings** `key, value(JSON)`: server-wide, `admin_password_env`.
- **user_settings** `user_id, key, value(JSON)`: `palette`, `claude_model`,
  `study_timer`, `daily_brief` (`{day, text, generatedAt}`).
- **auth_sessions** stores only the SHA-256 of the cookie token, with
  last-seen and expiry (sliding 90 days).
- **subjects** `id, name, color, position` → **topics** `id, subject_id
(cascade), name, position`.
- **documents**:
  - identity and file: `id, topic_id (set null), title, file_path, file_size`;
  - `page_count, has_ocr, has_cover, status (queued|ocr|indexing|ready|error),
error, source_url, outline_json`;
  - reading position: `last_page, last_scroll, position, last_opened_at`;
  - trash: `deleted_at` (non-null = in the trash), `trashed_from_topic_id`.
- **pages** `document_id (cascade), page_number, width, height (PDF points),
text, text_layer_json, viewed_at`.
  - `text_layer_json` holds `[str, x, y, w, h]` items, normalised to 0–1 with a
    top-left origin.
  - It is used by the server-side quote anchoring and by
    `get_pages`/search.
  - Progress % = pages with `viewed_at` / page count. Resetting it clears `viewed_at`
    and the reading position; `study_sessions` stay.
- **threads** `id, document_id | topic_id | subject_id (exactly one, cascade),
claude_session_id, title (first question), updated_at`.
- **messages** `thread_id (cascade), role, content, context_json ({mode,
context}), tool_events_json, pointers_json, status (complete|interrupted|error),
error_code`.
  `tool_events_json` items carry `annotationIds` when the tool created annotations
  (Claude's highlights, for "Deshacer"). `pointers_json` is the answer's
  `PointerGroup[]` (block anchors already resolved to rects), so its marks can be
  shown again after a reload.
  `context.selection.rects` (normalised) places the question marks on the page.
  Order is `created_at, rowid`.
- **annotations**:
  - `document_id (cascade), page, type (highlight|note|drawing|shape),
author (user|claude), status (active|proposed|rejected)`;
  - `color`: a palette key, `claude` or a hex value;
  - `anchor_json` and `content` (note text, proposal reason, or mark label);
  - `display_json` (nullable): the note window's state, `{ pinned, x, y, w, h }`.
    `x, y` are the window's top-left corner in page space (null = next to the
    annotation); `w, h` are CSS pixels (null = default / fit the content).
- **diagrams** `document_id? (cascade), title, source (Mermaid), from_page?,
to_page?, updated_at`.
- **whiteboards** `thread_id (PK, cascade), user_id, scene_json (Excalidraw
elements + files, saved by the browser), steps_json (BoardStep[] Claude drew, last
300), applied_json (step keys `messageId:wN` already merged into the scene),
updated_at` (a step may carry `remove`: ids it takes off the board), plus `snapshot_png` (data URL of the whole drawing on white, ≤1400 px,
  made by the browser on each save) with `snapshot_bounds_json` (board area it shows),
  `student_edited_at` (the student changed it) and `seen_at` (Claude last called
  `whiteboard_view`). PDF crops travel as PNG data URLs inside the steps and the scene.
- **whiteboards.linked_board_id** (`0019`): the saved board this thread's board is
  editing ("Editar en la pizarra"); each save also updates that saved board.
- **chat_images** (`0020`) `id, user_id, message_id? (cascade), position, mime, data (BLOB),
width, height`: pictures attached to chat questions (F-CHAT-10). Uploaded before the
  question (`message_id` null), then claimed by the user message that carries them, in
  order; deleting the thread deletes them with its messages. Unclaimed ones older than a
  day are dropped on the next upload. Same checks and shrinking as note pictures
  (`services/images.ts`); in SQLite, so the backup carries them.
- **chat_files** (`0021`) `id, user_id, message_id? (cascade), position, name, kind
(pdf|docx|text), mime, size, data (BLOB), part_count, parts_json`: files attached to chat
  questions for Claude to read (F-CHAT-11). Same life cycle as `chat_images`. `parts_json`
  is the extracted text read once on upload (`services/chatFiles.ts`): one string per PDF
  page, or chunks of about 6000 characters (split at paragraphs) of a Word document
  (Mammoth HTML turned into light Markdown, pictures left out) or a text file. Up to
  30 MB each in SQLite, so the backup carries them.
- **annotation_images** (`0019`) `id, user_id, document_id (cascade), annotation_id, mime,
data (BLOB), width, height, source (user|claude), source_url?, credit?, caption?,
orphaned_at?`: pictures in notes and highlights (max 12 each). Stored in SQLite, so the
  backup carries them. The server checks the real type by its first bytes and decodes it
  (PNG, JPEG, WebP, GIF; never SVG) and scales pictures over 2400 px or 3 MB down to WebP
  (`services/images.ts`); the browser already shrinks big photos to JPEG.
- **saved_boards** (`0019`) `id, user_id, document_id (cascade), annotation_id (unique),
scene_json, snapshot_png (data URL), pending_thread_id?, orphaned_at?`: a whiteboard
  copied into a note. `pending_thread_id` (Claude's proposal): the thread's board is
  copied when the note is accepted.
- `annotation_id` has **no foreign key** in both tables: deleting an annotation sets
  `orphaned_at` (`NoteMediaService.orphan`), restoring it with its id (undo) clears it,
  and media orphaned for more than a day are purged on the next delete.
- **memory_items** `scope (global|document), document_id?, category, content`.
- **concepts** `name, key (canonical name for merging), document_id?, page?,
mastery 0–1, times_failed, last_evidence, last_seen_at`.
- **exam_results** `document_id?, question, user_answer, correct,
concepts_json`.
- **study_sessions** `document_id, day (local), seconds` (unique per doc+day).
- **focus_sessions** study-timer blocks: `id` (client-generated, so a block is recorded
  once), `document_id?` (set null on delete), `day (local), seconds, completed, method`.
  User settings key `study_timer` holds the timer options.
- **flashcards**:
  - content and links: `document_id?, page?, concept_id?, front, back`;
  - `distractors_json?`: three wrong answers (JSON array) for multiple choice, written
    by Claude; null until then, and reset when the front or back is edited;
  - `author, status (active|proposed|rejected)`;
  - scheduling: `fsrs_json` (ts-fsrs Card) and `due_at`.
- **reviews** `flashcard_id (cascade), rating 1–4, reviewed_at, day (local)`.

## Anchors (normalised page space, 0–1, top-left)

Shared schemas are in `packages/shared/src/annotations.ts` and `chat.ts`.

- highlight: `{ quote?, rects?: NormRect[] }`. Browser-made highlights send the
  selection rects. Claude's proposals send a quote, and the server fills in the
  rects.
- note: `{ kind: 'point', x, y }` or `{ kind: 'text', quote?, rects?, pin? }` (`pin`:
  `{ x, y }` where the student dragged the note's marker; default the end of the passage).
- drawing: `{ strokes: [{ points: [x, y, pressure][], width (fraction of page
width), color }] }`.
- shape (a saved Claude mark): `{ shape: arrow|circle|rect|highlight|label,
rects?, quote? }`.
- pointer (ephemeral, WS only): `{ kind:'text', quote, occurrence? }` or
  `{ kind:'rect', x, y, w, h }`.

## Files under `DATA_DIR`

```
pdfclaudeassistant.db (+ -wal/-shm)
pdfs/<id>.pdf           served file (OCR'd copy if OCR ran)
pdfs/<id>.orig.pdf      original before OCR (only if OCR ran)
covers/<id>.webp
uploads/<id>.json|.part in-progress chunked uploads (purged after 24 h)
agent-cwd/              empty cwd for Claude Code
claude-home/            Claude Code config/session of the admin (CLAUDE_CONFIG_DIR). Never backed up.
claude-users/<userId>/  Claude Code config/sessions of every other user. Never backed up.
backups/                output of `node dist/backup.js`
```

Locally, the owner's `.env` sets `DATA_DIR=../../data` (the repo's `data/`,
which is gitignored and contains his real PDFs; don't touch it).
