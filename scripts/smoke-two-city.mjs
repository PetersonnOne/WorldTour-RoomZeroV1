// The previous command now verifies the first two chapters of the active journey.
process.argv.push('--through','paris','--hand','right');
await import('./smoke-journey.mjs');
