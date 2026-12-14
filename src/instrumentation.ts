export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { warnIfContactEmailMissing } = await import('./lib/siteConfig');
    warnIfContactEmailMissing();
  }
}
