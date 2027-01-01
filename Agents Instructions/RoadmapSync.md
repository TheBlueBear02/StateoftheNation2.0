# Roadmap sync: after every push

The Notion page [Roadmap & Tasks](https://app.notion.com/p/448684c504928194b2a1d81c47d003c2) is the one list of what is
done, where the project is, and what comes next. Update it after every `git push`, without asking.

`.claude/settings.json` runs `.claude/hooks/roadmap-after-push.mjs` after each push made by Claude Code and points here.
Other agents (Cursor, cloud agents) have no hook and should follow this file themselves. Pushes and merges made
elsewhere are caught at the next sync, because each sync starts from the commit the page last recorded.

## Steps

1. Run `git fetch`, then fetch the Notion page. Its top box has the last synced commit of `main`.
2. Read `git log <last synced>..origin/main`, plus the commits just pushed on any other branch.
3. Update the page with small targeted edits (`update_content`). Never replace the whole page: Amir edits it too.
   - **Finished and on `main`:** remove the task from every list it is in (Next steps, its milestone, Backlog) and add one
     `- [x] What changed (D Mon, `commit`)` line at the top of the current month in Done. Add a month toggle if missing.
   - **Pushed but not on `main`:** keep the task where it is and add `(on branch X, not merged)`.
   - **Partly done:** keep the task open and reword it to what is left.
   - **Work that was not on the list:** add it straight to Done. Group small commits into one line.
   - **New follow-ups the work left:** add them to the matching milestone or the Backlog.
   - **Ticked by Amir in Notion:** move to Done as well.
4. Refresh "Where we are", the milestone table's Status column, and Next steps (about 5 to 7 tasks, in working order).
5. Set "Last synced" to today and the new `origin/main` commit.
6. Tell Amir in a line or two what moved.

## Rules

- Mark a task done only when the code or Amir confirms it. A commit message that sounds close is not enough.
- Don't delete or reorder Amir's own tasks, and don't start anything under "On hold until Amir says go".
- No passwords, keys or other secrets on the page.
- If Notion can't be reached, say so. The next sync catches up from the last recorded commit.
