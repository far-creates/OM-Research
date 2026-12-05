# Conventions

## Guards (added after a mistake repeated)
- Before finishing, stop the servers and background commands you started; long-lived work goes in a job or the preview.
- Only edit files explicitly named or directly required by the user's request; never refactor unrelated components.
- Never use undefined Tailwind token classes: always verify custom color utilities exist under `@theme inline` in `src/app/globals.css`. Primary buttons across the app use `inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-sm)] bg-accent px-4 text-sm font-medium text-white transition-colors hover:bg-accent-hover disabled:opacity-60`.
- When replacing a UI flow or removing boilerplate, delete unused components, routes, and default Next.js SVG assets in the same step.
- Validate edits with `npm run typecheck` (`tsc --noEmit`) rather than repeated `npm run build` runs.
