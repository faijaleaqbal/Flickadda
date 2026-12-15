import styles from './login.module.css';

/**
 * Shown while a client-side navigation resolves /login. It mirrors the real
 * card so the sign-in form shape is visible immediately instead of the
 * homepage skeleton, and the real (server-rendered) form replaces it in place.
 */
export default function LoginLoading() {
  return (
    <main className="profile-entry" aria-busy="true">
      <section className={styles.card} data-mode="login" aria-label="Sign in to FlickAdda">
        <div className={styles.rail} aria-hidden="true" />
        <div className={styles.hero} aria-hidden="true">
          <div className={styles.heroTrack}>
            <div className={styles.caption}>
              <h1>Welcome back</h1>
              <p>Sign in to FlickAdda</p>
            </div>
          </div>
        </div>
        <div className={styles.panel}>
          <div className={styles.form} aria-hidden="true">
            <p className={styles.prompt}>Loading sign-in options…</p>
            <div className="login-field">
              <span>Email</span>
              <span className={styles.control}>
                <span className="skeleton" style={{ display: 'block', height: 44, borderRadius: 10 }} />
              </span>
            </div>
            <div className="login-field">
              <span>Password</span>
              <span className={styles.control}>
                <span className="skeleton" style={{ display: 'block', height: 44, borderRadius: 10 }} />
              </span>
            </div>
            <span className="skeleton" style={{ display: 'block', height: 44, borderRadius: 10 }} />
          </div>
        </div>
      </section>
    </main>
  );
}
