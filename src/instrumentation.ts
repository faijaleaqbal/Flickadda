export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { warnIfContactEmailMissing, warnIfDataDirMissing } = await import('./lib/siteConfig');
    warnIfContactEmailMissing();
    warnIfDataDirMissing();
  }
}
