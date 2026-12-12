# Contributing to Insights

Small fixes, clearer setup instructions and interface translations are welcome. Start with the [setup guide](setup/README.md) and [project instructions](AGENTS.md). Run `pnpm typecheck`, `pnpm lint`, `pnpm test` and `pnpm build`. Use invented data. For launcher changes run `node --test setup/test.mjs` from the repository root.

## Share an improvement with your AI agent

You can ask your agent to do the Git work. For example, share a fix for a chart that skips days with no data. Keep the account names, private reports and real figures private.

Copy this into your agent after you have tried the change locally.

> Help me share this improvement. Read CONTRIBUTING.md, check for similar work and prepare a small pull request. Show me exactly what would be public. Wait for my approval before you publish anything.

### Steps for the agent

1. Search [issues](https://github.com/Gathered-Type/gathered-type-insights/issues) and [pull requests](https://github.com/Gathered-Type/gathered-type-insights/pulls) for the same problem. If someone is already working on it, offer to help there. Discuss new features in an issue first. Report security concerns privately to the maintainers. Get approval before any public action, including opening an issue.

2. Start a clean branch from the public project’s latest `main`. Bring over just the reusable change. Never push the installation’s history. Use invented examples and only material the contributor has permission to share.

3. Test locally. Show the contributor the diff, commit details, proposed text and any screenshots. Check for credentials, personal data and private URLs. Explain what will become public. If they prefer to keep it local, leave a private patch or summary and stop.

4. With their approval, use their own Git identity and push the branch to their fork. Open one focused pull request against [`Gathered-Type/gathered-type-insights`](https://github.com/Gathered-Type/gathered-type-insights) on `main`. Explain the problem, what changed, which checks ran and how AI helped. Link related issues and follow any pull request template.

5. Give the contributor the link and help them respond to review. They should understand the change and be able to explain how they tested it.
