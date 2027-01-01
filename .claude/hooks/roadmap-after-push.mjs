// PostToolUse hook: after a `git push`, tell Claude to sync the Notion roadmap.
// The steps live in "Agents Instructions/RoadmapSync.md".
let raw = ''
for await (const chunk of process.stdin) raw += chunk

let command = ''
try {
  command = JSON.parse(raw).tool_input?.command ?? ''
} catch {
  process.exit(0)
}

// `git push`, also with global options (`git -C <dir> push`), but not `git stash push`.
const option = String.raw`(?:-[Cc]\s+(?:"[^"]*"|'[^']*'|\S+)|--?[\w-]+(?:=\S+)?)`
const isPush = new RegExp(String.raw`(?:^|[\n;&|(]\s*)git(?:\s+${option})*\s+push(?![\w-])([^\n;&|]*)`).exec(command)
if (!isPush || /(?:^|\s)(?:--dry-run|-n)(?:\s|$)/.test(isPush[1])) process.exit(0)

console.log(
  JSON.stringify({
    hookSpecificOutput: {
      hookEventName: 'PostToolUse',
      additionalContext:
        'A git push just ran. If it succeeded, update the Notion page "Roadmap & Tasks" before ending this turn, ' +
        'following "Agents Instructions/RoadmapSync.md". The user asked for this after every push; do not ask again.',
    },
  }),
)
