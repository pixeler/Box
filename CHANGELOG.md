# Changelog

All notable changes to this project are documented here.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and
this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.5.0] - 2026-12-24

### Added
- **Note width & editor tools**: note width slider with zoom-aware width
  scaling, full-width mode, note editor context menu, uncapped title height,
  and a view type picker.
- **Anthropic — Claude** preset in the assistant's provider list, and a general
  **thinking-level (`reasoning_effort`)** control in Assistant Settings for
  reasoning-capable models across providers (defaulting to unset so standard
  models are unaffected, and `max` for OpenCode).
- **OpenCode** and **OpenCode Go** in the assistant's provider list. The base
  URL is fixed, the model defaults to `deepseek-v4.1-flash`, and only the API
  key is needed. OpenCode Go requests carry its required session header and
  read the model list from `/inference/go/v1/models`.
- **Linux AppImage updates**: pinned `Box-${version}-amd64.AppImage`, embedded
  `appimagetool` update metadata (`gh-releases-zsync`), and generated/published
  `.AppImage.zsync` in the release workflow.

### Changed
- **Task & Today UX**: Escape closes the task editor, the last task stays above
  the floating bubble, and Today number spacing was fixed.
- **Font settings**: the app font is now Dana or Estedad, and the real Estedad
  variable font ships with the app (contributed by @JooyanDevs in #2). Darvish
  is no longer a whole-app font; a new checkbox, *تایتل‌ها با فونت درویش*, uses
  it for headings and page titles only.
- **Messages**: a failure now shows a red toast with its own icon instead of a
  green check, and the toast is a live region, so a screen reader reads it.
- **Error card**: a failed on-demand screen now says that a part of the app did
  not load, and each card has a *بارگذاری مجدد* button.
- **Delete a folder**: the bin in the sheet no longer opens a browser dialog.
  It hands the folder to the app's own delete card, which asks first.
- **Texts**: *کار انجام شد* and *کار حذف شد* replace the mixed «تسک» wording.
- **Boxes header**: at a narrow width the page title no longer gets cut to
  «باک…», and the last toolbar button no longer slips past the edge.

### Removed
- The unused 1,100-line `ProfileView` screen. Only its two types were in use;
  they now live in `src/components/profile/settingsTypes.ts`.

## [0.4.0] - 2026-12-09

### Added
- **Demo mode** in Settings → About. One small button fills the workspace with
  sample tasks, notes, labels, boxes, events and focus sessions across the
  current month and year, for screenshots and videos. It runs in its own local
  database and turns cloud sync off, so real data is never touched; *exit demo
  mode* in the same place returns to the real workspace.
- A screenshot of the app in the README, taken in demo mode.
- Windows builds beyond the portable executable: an `nsis` setup installer and a
  `zip`, through `pnpm desktop:dist:win`.

- A floating assistant that runs on the user's own model key (Gemini's free
  tier, OpenAI, OpenRouter or any OpenAI-compatible server). It reads tasks and
  notes and can create, edit and delete them through one shared tool layer.
- A local, token-protected **MCP server** in the desktop build, so any MCP
  client works with the same tools and the same data.
- A **دستیار و MCP** settings section, and a first-run explanation that links
  straight to a free Google AI Studio key.

## [0.3.0] - 2026-11-08

### Added
- **One tasks surface.** Today, week, month, year and *all tasks* share a single
  header: the period title in the middle, the day/week/month/year/all pills on
  the right and the list ↔ calendar/board switch on the left next to `+`.
  Week, month and year open as a calendar; *all tasks* opens as a kanban board.
- A **table of contents** in every note, built from its own headings, so long
  notes stay navigable.
- **Note zoom** with an animation and a one-click reset, closed by clicking
  outside the popover.
- Repository scaffolding for the open-source release: README, MIT license,
  contribution, security and conduct guides, issue and pull request templates,
  CI and release workflows.

### Changed
- The `/` menu is one compact line instead of a tall popover.
- Calendar arrows point in their real direction (right = previous, left = next),
  and the period pills keep a 52px minimum width with a 2px gap so the header no
  longer shifts as their labels change.
- The day stream and the calendar run chromeless inside the tasks header, and
  the sidebar and tab bar call the section **کارها** rather than splitting it by
  period.

### Fixed
- Typing a space in a note no longer throws the caret into a task list: the
  note's task cards and add-task row can neither take focus nor swallow the
  space bar, and the editor keeps the keyboard.

### Security
- The desktop window refuses to navigate away from the app, and only `http`,
  `https` and `mailto` links reach the system browser, so note content can no
  longer launch local files or registered protocol handlers.
- The renderer runs in the OS sandbox, and camera, microphone, location and
  MIDI permission requests are refused instead of prompted.
- Note PDF export prints in a sandboxed renderer with scripting off, and
  exported documents keep only web and mail links (`javascript:` and `file:`
  links lose their anchor).
- The app shell ships a Content-Security-Policy: own-bundle scripts, no
  plugins, no foreign frames and no eval.
- The PDF bridge sanitises its suggested file name instead of trusting the
  renderer's string, and the app protocol handler rejects malformed URLs.

## [0.2.1] - 2026-11-03

### Fixed
- The release build no longer loses its Android job: `gradlew` keeps LF line
  endings, and a `.gitattributes` rule stops Windows checkouts from rewriting
  the shebang.
- The release workflow publishes whatever platform builds succeeded, instead of
  discarding the whole release when one runner fails.


## [0.2.0] - 2026-11-03

### Added
- A **review** screen in the account menu: this week’s completed tasks and focus
  minutes with week-over-week deltas, a 26-week heatmap, a ten-week trend,
  weekday and hour-of-day breakdowns, and short, non-judgemental insights.
- A weekly reflection that opens by itself every Saturday: four questions, saved
  per week as you type.
- Linux desktop packages (deb and AppImage) next to the Windows portable build.
  The release workflow now publishes Windows, Linux, macOS and Android artifacts
  for the same tag.

### Changed
- The review screen leads with icon-led stat cards, a highlighted peak hour and
  tone-coded insight cards instead of flat lists.
- The habits experiment is parked outside the app for a later rebuild.

### Fixed
- Dragging a task card inside a note re-inserts the block at the drop target
  instead of calling a BlockNote API that no longer exists.


## [0.1.0] — 2026-11-02

First public release. Box was built as a private second-brain app and this
tag marks the point where it became open source.

### Added
- Block editor on BlockNote with custom task, task-reference and **bookmark**
  blocks, slash-menu entries and Persian UI strings.
- Notes: templates with icon/cover/colour, notebooks, nested folders, tags,
  version history, Markdown and PDF export.
- Tasks: inbox and project lists, priorities, due dates, repeats, kanban view,
  and inline task blocks inside notes.
- Jalali calendar with month/week/day views and a merged day stream of notes,
  tasks and events.
- Focus sessions with ambient soundscapes, desktop badge/title countdown and
  focus history.
- Quick capture, full-text search and resurfacing of older notes.
- Local-first storage on Dexie with optional Supabase cloud sync.
- Desktop shell for Windows (Electron) and an Android build (Capacitor).

### Changed
- Pasted content now prefers HTML over plain text, so formatting survives a
  paste; a bare URL on an empty line becomes a bookmark card.
- The product, window title, manifest and artifacts are named **Box**
  consistently; the Android application id is `com.pixeler.box` and the desktop
  scheme is `box://`. A profile folder left by the interim naming is migrated
  on first launch.

### Fixed
- Space and Enter no longer activate controls inside note task blocks, which
  used to move the caret out of the paragraph being edited.

### Removed
- Dead code from earlier designs: the legacy `lime` design system, unused
  calendar and notebook views, and orphaned assets.
