export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { warnIfContactEmailMissing, warnIfDataDirMissing } = await import('./lib/siteConfig');
    warnIfContactEmailMissing();
    warnIfDataDirMissing();
    // Warm the library indexes, Top Rated indexes and the search pool after
    // boot so the first catalogue/search request is not the one paying for it.
    void import('./lib/searchServer')
      .then(({ warmSearchIndexes }) => warmSearchIndexes())
      .catch((error) => {
        console.warn('[MovieDekho] Search warm-up failed:', error instanceof Error ? error.message : error);
      });
  }
}
