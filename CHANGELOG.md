# Changelog

## [1.6.0] - 2026-12-28

### Added
- Daily Most Important Tasks (MIT), limited to three tasks per day.
- Task timeboxing with 24-hour start/end times and estimated duration.
- Actual task time entries and planned-versus-actual summaries.
- A capture-first task inbox and scheduling into daily logs.
- Lightweight project records and task-to-project assignment.
- Weekly review records keyed by Monday's date.
- Markdown export for individual daily logs and all daily logs, compatible with Obsidian and other Markdown tools.

### Compatibility
- Existing v1.5.0 data is retained; missing collections are initialized on load.
- Existing APIs and storage key remain unchanged.
- Stale instances now fail writes rather than overwriting a newer stored snapshot; storage write failures are surfaced.
- Inbox scheduling rolls back its in-memory changes if persistence fails.
- JSON backups retain all v1.6.0 collections; restore them with v1.6.0 or newer.
- No runtime dependencies added.

## [1.5.0]
- Habit tracking, streaks, tags, filtering, task priorities, task statuses, and search.

## [1.0.0] - 2025-11-15
- Initial release with daily, monthly, and yearly logs, localStorage persistence, and JSON import/export.
