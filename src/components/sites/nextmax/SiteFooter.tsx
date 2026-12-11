import Image from 'next/image';
import Link from 'next/link';

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="footer-inner">
        <div className="footer-top">
          <div className="footer-brand">
            <Image
              src="/assets/brand/flickadda-mark.svg"
              alt="FlickAdda"
              width={56}
              height={56}
            />
            <p>
              A catalogue of films and series. Open any poster for
              the full record, then play it in a third-party player.
            </p>
          </div>

          <div className="footer-columns">
            <div className="footer-col">
              <h3>Browse</h3>
              <ul>
                <li>
                  <Link href="/movies">Movies</Link>
                </li>
                <li>
                  <Link href="/shows">Shows</Link>
                </li>
                <li>
                  <Link href="/anime">Anime</Link>
                </li>
                <li>
                  <Link href="/kids">Kids</Link>
                </li>
                <li>
                  <Link href="/my-list">My List</Link>
                </li>
                <li>
                  <Link href="/calendar">Release calendar</Link>
                </li>
                <li>
                  <Link href="/search">Search</Link>
                </li>
              </ul>
            </div>

            <div className="footer-col">
              <h3>Site</h3>
              <ul>
                <li>
                  <Link href="/credits">Credits</Link>
                </li>
                <li>
                  <Link href="/privacy">Privacy</Link>
                </li>
                <li>
                  <Link href="/terms">Terms</Link>
                </li>
                <li>
                  <Link href="/dmca">DMCA</Link>
                </li>
                <li>
                  <Link href="/contact">Contact</Link>
                </li>
              </ul>
            </div>
          </div>
        </div>

        <div className="footer-bottom">
          <p>
            Catalogue metadata includes data from TMDB. This product is not endorsed or certified by
            TMDB. Catalogue data and artwork by TMDB; series artwork may fall
            back to TVmaze.
          </p>
          <p>
            FlickAdda hosts no media. Availability, advertising and content rights
            vary by provider and region.
          </p>
          <span className="footer-meta-line">
            © 2026 FLICKADDA · GUEST LIBRARY IN BROWSER (24H) · ACCOUNT SYNC WHEN SIGNED IN
          </span>
        </div>
      </div>
    </footer>
  );
}
