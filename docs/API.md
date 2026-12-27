# API reference

Everything under `/api` and `/ws` needs the session cookie, except
`POST /api/auth/login`, `GET /api/auth/session`, `GET /api/auth/invitations/:token`,
`POST /api/auth/signup` and `GET /api/health`. `/api/admin/*` also needs the admin
role (`403 forbidden` otherwise).

Every route runs as the logged-in user and only sees that user's rows: an id that
belongs to someone else answers as if it did not exist (`404`, or `400
unknown_topic`/`unknown_subject` where the route validates a parent). Request
bodies are validated with Zod schemas from `packages/shared/src/*`; invalid input
returns `400 { error: 'invalid_request' }`. Errors are always `{ error: code }`.
Ids are 10-char base36 strings.

## Auth and status

| Method | Path                           | Notes                                                                                                                         |
| ------ | ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------- |
| POST   | `/api/auth/login`              | `{ username, password }` → `SessionInfo`. 5 attempts per minute per IP (the e2e server raises it); `401 invalid_credentials`. |
| POST   | `/api/auth/logout`             |                                                                                                                               |
| GET    | `/api/auth/session`            | `{ authenticated, user?: CurrentUser }`                                                                                       |
| GET    | `/api/auth/invitations/:token` | `{ valid }` (rate limited).                                                                                                   |
| POST   | `/api/auth/signup`             | `{ token, username, password }` → 201 `SessionInfo`, logged in. `410 invitation_invalid`, `409 username_taken`.               |
| GET    | `/api/health`                  | `{ ok: true }`                                                                                                                |
| GET    | `/api/claude/status?refresh=1` | The user's own `ClaudeStatus` (cached 10 min per user unless refresh). `not_configured` without a token (admin excepted).     |

## Own account

| Method | Path                        | Notes                                                                                        |
| ------ | --------------------------- | -------------------------------------------------------------------------------------------- |
| GET    | `/api/account`              | `CurrentUser`                                                                                |
| PATCH  | `/api/account`              | `{ username? }` → `CurrentUser`; `409 username_taken`.                                       |
| POST   | `/api/account/password`     | `{ currentPassword, newPassword }` → 204; logs out the other sessions; `403 wrong_password`. |
| PUT    | `/api/account/claude-token` | `{ token }` (`claude setup-token` output), stored encrypted → `CurrentUser`.                 |
| DELETE | `/api/account/claude-token` | → `CurrentUser`                                                                              |

## Administration (admin only)

| Method | Path                         | Notes                                                                                                                                                                                                                   |
| ------ | ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/api/admin/users`           | `AdminUser[]` (no user data beyond name, PDF count, token yes/no, last login).                                                                                                                                          |
| POST   | `/api/admin/users`           | `{ username, password }` → 201 `AdminUser`.                                                                                                                                                                             |
| PATCH  | `/api/admin/users/:id`       | `{ disabled?, password?, serverClaude? }`; the first two log the user out; `serverClaude` lets the user run on the server's (admin's) Claude credentials when they have no token. The admin cannot be disabled (`409`). |
| DELETE | `/api/admin/users/:id`       | Deletes the account, its rows (cascade) and files. Not the admin (`409 cannot_delete_admin`).                                                                                                                           |
| GET    | `/api/admin/invitations`     | `Invitation[]`, newest first.                                                                                                                                                                                           |
| POST   | `/api/admin/invitations`     | `{ note? }` → 201 `CreatedInvitation` with the one-time `token` (link `/invite/<token>`, 7 days).                                                                                                                       |
| DELETE | `/api/admin/invitations/:id` | Revokes it.                                                                                                                                                                                                             |

## Library

| Method | Path                                                       | Body / query → response                                                                                           |
| ------ | ---------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| GET    | `/api/library`                                             | `LibraryTree` (subjects → topics → `DocumentSummary[]`).                                                          |
| POST   | `/api/subjects`                                            | `{ name, color? }`                                                                                                |
| PATCH  | `/api/subjects/:id`                                        | `{ name?, color? }`                                                                                               |
| DELETE | `/api/subjects/:id`                                        | Its topics are deleted and their PDFs go to the trash.                                                            |
| POST   | `/api/subjects/reorder`                                    | `{ ids }`                                                                                                         |
| POST   | `/api/topics`                                              | `{ subjectId, name }`                                                                                             |
| PATCH  | `/api/topics/:id`                                          | `{ name?, subjectId? }`                                                                                           |
| DELETE | `/api/topics/:id`                                          | Its PDFs go to the trash.                                                                                         |
| POST   | `/api/topics/reorder`                                      | `{ ids }` (all ids in the same subject).                                                                          |
| GET    | `/api/documents/:id`                                       | `DocumentDetail`: summary + pageSizes + outline + lastScroll + subject/topic names.                               |
| PATCH  | `/api/documents/:id`                                       | `{ title?, topicId? }`                                                                                            |
| DELETE | `/api/documents/:id`                                       | Moves the document to the trash.                                                                                  |
| POST   | `/api/documents/reorder`                                   | `{ ids }` (same topic).                                                                                           |
| PUT    | `/api/documents/:id/position`                              | `{ page, scroll 0–1, viewed?: number[], seconds?, day? }` → `{ progressPct }`. Records progress and reading time. |
| DELETE | `/api/documents/:id/progress`                              | Progress back to 0 % and position to page 1. Reading time stays.                                                  |
| GET    | `/api/documents/:id/file`                                  | The PDF (private cache headers). `?download=1` sends it as an attachment named after the title (`no-store`).      |
| GET    | `/api/documents/:id/cover`                                 | WebP cover.                                                                                                       |
| GET    | `/api/trash`                                               | `TrashedDocument[]`                                                                                               |
| POST   | `/api/trash/:id/restore`                                   | `{ topicId }`                                                                                                     |
| DELETE | `/api/trash/:id` · `/api/trash`                            | Purge one / empty the trash.                                                                                      |
| GET    | `/api/search?q=&scope=doc\|topic\|subject\|all&id=&limit=` | `SearchHit[]`; snippets mark matches with `\u0002…\u0003`.                                                        |
| GET    | `/api/pdfjs/:dir/:file`                                    | PDF.js data files (cmaps, standard_fonts, wasm, iccs) for the browser.                                            |

## Uploads (chunked, resumable)

1. `POST /api/uploads` with `{ topicId, filename, size }` returns
   `{ id, size, received, chunkSize (32 MiB) }`. Returns 413 if `MAX_UPLOAD_MB`
   is exceeded.
2. `PUT /api/uploads/:id?offset=N`, `content-type: application/octet-stream`,
   with the raw chunk. The offset must equal `received`; otherwise the response
   is `409 { error:'offset_mismatch', received }`. The first chunk is checked
   for the `%PDF-` magic (415 `not_a_pdf`).
3. `GET /api/uploads/:id` returns the progress, for resuming.
4. `POST /api/uploads/:id/complete` returns `DocumentSummary` and queues
   ingestion. Returns 409 `upload_incomplete` if bytes are missing.
5. `DELETE /api/uploads/:id` cancels. Abandoned uploads are purged after 24 h.

`POST /api/documents/import-url` with `{ topicId, url }` returns
`DocumentSummary`. Possible errors: `url_not_allowed`, `invalid_url`,
`not_a_pdf`, `file_too_large`, `url_fetch_failed`, `url_timeout`.

## Chat threads

`:scope` is `documents`, `topics` or `subjects`.

| Method | Path                             | Notes                                                                                                                                                                                                                                                                      |
| ------ | -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/api/:scope/:id/threads`        | `ThreadSummary[]`, most recent first.                                                                                                                                                                                                                                      |
| GET    | `/api/:scope/:id/threads/active` | The most recent thread, created if missing.                                                                                                                                                                                                                                |
| POST   | `/api/:scope/:id/threads`        | New thread.                                                                                                                                                                                                                                                                |
| GET    | `/api/threads/:id/messages`      | `{ running, messages: ChatMessage[] }`                                                                                                                                                                                                                                     |
| POST   | `/api/chat-images`               | `{ dataUrl }` (PNG/JPEG/WebP/GIF data URL, body limit 25 MB) → `ChatImage { id, width, height }` (201): a picture for the next question, sent by id in `user_message.imageIds`. Errors: `unsupported_image`, `image_too_large` (413). Unsent ones are dropped after a day. |
| GET    | `/api/chat-images/:id`           | The picture's bytes (private, immutable cache, `nosniff`).                                                                                                                                                                                                                 |
| POST   | `/api/chat-files`                | Raw bytes (`application/octet-stream`, up to 30 MB) with the URI-encoded name in `x-file-name` → `ChatFile { id, name, kind: pdf                                                                                                                                           | docx | text, size, parts }`(201): a file for the next question, sent by id in`user_message.fileIds`. The type comes from the bytes (`%PDF-`, a .docx zip, or UTF-8 text without NULs). Errors: `unsupported_file`(e.g. old .doc),`unreadable_file`(broken or encrypted),`file_too_large` (413). Unsent ones are dropped after a day. |
| GET    | `/api/chat-files/:id`            | The file's bytes: `inline` for a PDF, `attachment` otherwise (private, immutable cache, `nosniff`).                                                                                                                                                                        |
| GET    | `/api/documents/:id/questions`   | `DocumentQuestion[]`: questions asked about a selection or drawn area, with the answer that followed, oldest first.                                                                                                                                                        |
| DELETE | `/api/threads/:id`               | 409 `busy` while a turn runs.                                                                                                                                                                                                                                              |

## WebSocket `/ws/chat`

Same-origin check on the handshake. The server pings every 30 s. Types live in
`packages/shared/src/chat.ts`.

Client → server:

```jsonc
{ "type": "user_message", "threadId": "…", "clientId": "uuid", "text": "…",
  "mode": "free|eli5|summary|exam|relate",
  "context": { "docId": "…" /* or topicId / subjectId, exactly one */,
               "currentPage": 12, "selection": { "page": 12, "text": "…" },
               // Area marked with freehand drawings (document chats only). The server
               // renders it with the drawings on top and sends Claude the image.
               "mark": { "page": 12, "rect": { "x": 0.1, "y": 0.2, "w": 0.4, "h": 0.1 },
                         "annotationIds": ["…"], "text": "text inside the area" },
               "summaryFormat": "prose|outline|glossary" },
  // Pictures uploaded with POST /api/chat-images (max 6, not sent before). Any
  // unknown, foreign or already sent id rejects the question (error, nothing stored).
  "imageIds": ["…"],
  // Files uploaded with POST /api/chat-files (max 4, not sent before), same rules.
  "fileIds": ["…"] }
{ "type": "stop", "threadId": "…" }
```

Server → client (`ServerChatEvent`):

- `user_message` (`clientId` + stored message; `images: ChatImage[]` / `files: ChatFile[]` when it carries them)
- `assistant_start`
- `assistant_delta` (`text`)
- `tool_event` (`ToolEvent`: `name`, `summary`, `status`, plus `annotationIds` for
  the highlights Claude created)
- `pointer` (`PointerGroup`: `id` (`m1`, `m2`… within the answer), `messageId`,
  `docId`, `page`, `shapes`, `deferred`). A deferred group is shown when the answer
  reaches `[[mark:ID]]` (or when it is spoken in voice mode); unreferenced ones at
  the end of the answer. Stored messages carry their groups in `pointers`.
- `clear_pointers`
- `data_changed` (`scope`: `annotations` | `memory` | `flashcards`)
- `assistant_done` (the final stored message)
- `error` (`code`: `rate_limited` | `auth_expired` | `busy` | `internal`, plus an
  optional `messageId`)

## Annotations

| Method | Path                                  | Notes                                                                                                                    |
| ------ | ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| GET    | `/api/documents/:id/annotations`      | Non-rejected `Annotation[]`.                                                                                             |
| POST   | `/api/documents/:id/annotations`      | `{ items: CreateAnnotation[], ids? }`. `ids` restores deleted ones (undo). Quote-only anchors get server-computed rects. |
| PATCH  | `/api/annotations/:id`                | `{ color?, content?, status?, anchor?, display? }` (`display`: note window, see DATA_MODEL)                              |
| POST   | `/api/annotations/status`             | `{ ids, status: active\|rejected\|proposed }` (accept or discard proposals).                                             |
| POST   | `/api/annotations/delete`             | `{ ids }`                                                                                                                |
| GET    | `/api/documents/:id/export-annotated` | Downloads a copy of the PDF with standard annotations.                                                                   |

`Annotation` also carries `images: NoteImage[]` (`id, width, height, source user|claude,
sourceUrl, credit, caption`) and `board: { id, updatedAt, pending } | null` (a whiteboard
saved in the note; `pending`: Claude's proposal, copied when accepted).

| Method | Path                          | Notes                                                                                                                                                                                                      |
| ------ | ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| POST   | `/api/annotations/:id/images` | `{ dataUrl, caption? }` (PNG/JPEG/WebP/GIF data URL, body limit 25 MB) on a note or highlight → `Annotation` (201). Errors: `unsupported_image`, `image_too_large` (413), `too_many_images` (409, max 12). |
| GET    | `/api/note-images/:id`        | The picture's bytes (private, immutable cache, `nosniff`).                                                                                                                                                 |
| PATCH  | `/api/note-images/:id`        | `{ caption }` → `Annotation`.                                                                                                                                                                              |
| DELETE | `/api/note-images/:id`        | → `Annotation` without it.                                                                                                                                                                                 |
| POST   | `/api/documents/:id/boards`   | "Guardar en el PDF": `{ threadId, page, anchor (note anchor), color?, content? }` → a note holding a copy of that thread's board (201); 409 `board_empty`.                                                 |
| GET    | `/api/boards/:id/snapshot`    | PNG of a saved board (a pending proposal shows the conversation's board as it is). 404 when there is none.                                                                                                 |

## Diagrams

Mermaid schemas saved by Claude (`create_diagram` / `update_diagram`). Diagrams
of PDFs in the trash are hidden; purging a PDF deletes them.

| Method | Path                          | Notes                                 |
| ------ | ----------------------------- | ------------------------------------- |
| GET    | `/api/diagrams`               | `Diagram[]`, newest first (all PDFs). |
| GET    | `/api/documents/:id/diagrams` | `Diagram[]` of one PDF.               |
| GET    | `/api/diagrams/:id`           | `Diagram` (with `documentTitle`).     |
| PATCH  | `/api/diagrams/:id`           | `{ title }`                           |
| DELETE | `/api/diagrams/:id`           | 204.                                  |

The chat context also accepts `pageRange: { from, to }` (the scope of a diagram).

## Whiteboard

One board per chat thread (`Whiteboard` in `packages/shared/src/whiteboard.ts`).

| Method | Path                                  | Notes                                                                                                                                                                                            |
| ------ | ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| GET    | `/api/threads/:id/whiteboard`         | `{ threadId, scene, steps, applied, linked, updatedAt }` (`scene` null until first drawn; `linked`: `{ boardId, annotationId, documentId, page }` while editing a note's board).                 |
| PUT    | `/api/threads/:id/whiteboard`         | `{ scene: { elements, files }, applied, snapshot?: { png, bounds } \| null, studentEdited? }` from the browser; body limit 25 MB (images). While linked, also updates the note's board.          |
| POST   | `/api/threads/:id/whiteboard/replace` | `{ boardId }`: puts a note's board on the thread's board, linked ("Editar en la pizarra"); `{ boardId: null }`: a blank board ("Nueva pizarra"). Claude's steps count as merged. → `Whiteboard`. |
| POST   | `/api/threads/:id/whiteboard/unlink`  | Stops saving into the note ("Terminar"); the drawing stays. → `Whiteboard`.                                                                                                                      |

WebSocket `navigate` (`docId`, `page`, `quote?`, `side?`): `go_to_page` /
`show_side_by_side`. The chat context also accepts `pointed` (`page`, `rect`,
`labels?`, `text`): one of Claude's marks the student clicked "?" on.

WebSocket: `board_step` (`BoardStep`: `id` `w1`…, `messageId`, `elements`, `mermaid?`,
`files?`, `clear?`) when Claude draws; the browser draws it when the answer reaches
`[[mark:wN]]` and saves the scene.

## Voice (F-CHAT-09)

| Method | Path       | Notes                                                                                                     |
| ------ | ---------- | --------------------------------------------------------------------------------------------------------- |
| GET    | `/api/tts` | `{ available }`: Supertonic is installed (`SUPERTONIC_DIR`). Otherwise the web uses the browser's voices. |
| POST   | `/api/tts` | `{ text (≤1000), voice: "f1"                                                                              | "m1" }`→`audio/wav`(44.1 kHz). One sentence per request, synthesised one at a time; 240/min.`503` without Supertonic. |

The chat context also accepts `voice: true` (spoken, tutor-style answer) and
`interruptedAfter` (the last sentence heard before the student cut in). Settings
carry `voice: { voice, rate }`.

## Memory, review, stats, settings, backup

| Method | Path                                             | Notes                                                                                                        |
| ------ | ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------ |
| GET    | `/api/memory`                                    | `MemoryOverview` (read-only).                                                                                |
| GET    | `/api/flashcards?subjectId&topicId&documentId`   | Active and proposed cards.                                                                                   |
| POST   | `/api/flashcards`                                | `{ cards: [{front, back, documentId?, page?}] }` (user cards).                                               |
| POST   | `/api/flashcards/distractors`                    | `{ ids }` (≤ 20): Claude writes the 3 wrong options of cards without them → updated cards.                   |
| POST   | `/api/flashcards/:id/hint`                       | Claude writes a hint that does not give the answer away → `{ hint }`.                                        |
| POST   | `/api/flashcards/generate`                       | `{ subjectIds?, topicIds?, documentIds?, count }`: Claude writes cards from read pages (409 `nothing_read`). |
| PATCH  | `/api/flashcards/:id`                            | `{ front?, back?, status?: active\|rejected }`                                                               |
| DELETE | `/api/flashcards/:id`                            |                                                                                                              |
| POST   | `/api/flashcards/:id/review`                     | `{ rating: 1..4, day: 'YYYY-MM-DD' }` → rescheduled card.                                                    |
| GET    | `/api/review/queue?subjectId&topicId&documentId` | `ReviewQueue` (due cards, next intervals, proposals, total).                                                 |
| GET    | `/api/review/today?day=`                         | `DailyBrief` (cached text for that day, or null).                                                            |
| POST   | `/api/review/today?day=`                         | Generates the brief with Claude (and, once a day, a few cards from read pages: `claudeCards`).               |
| GET    | `/api/stats?day=`                                | `StudyStats`. `day` is the client's local day (streaks).                                                     |
| GET    | `/api/settings`                                  | `{ palette, claudeModel, studyTimer }`                                                                       |
| PATCH  | `/api/settings`                                  | `{ palette?, claudeModel?, studyTimer? }`                                                                    |
| POST   | `/api/focus-sessions`                            | Study-timer block `{ id, documentId, day, seconds, completed, method }`; idempotent by `id`, 204.            |
| GET    | `/api/backup`                                    | `pdfclaudeassistant-backup-YYYY-MM-DD.tar.gz` with every user's data: admin only (`403`).                    |

With `WEB_DIR` set, any other GET outside `/api` and `/ws` returns `index.html`
(SPA fallback), and unknown `/api/*` paths return `404 { error: 'not_found' }`.
