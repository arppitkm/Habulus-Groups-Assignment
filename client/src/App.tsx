import { Header } from './components/Header';
import { ErrorNote } from './components/ErrorNote';
import { BuyerWorkspace } from './buyer/BuyerWorkspace';
import { useSession } from './lib/useSession';

export function App() {
  const { session, error, switching, switchTo, retry } = useSession();

  return (
    <>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <Header session={session} switching={switching} onSwitch={switchTo} />
      <main id="main" tabIndex={-1}>
        {error && (
          <div className="page-width start-error">
            <ErrorNote error={error} onRetry={retry} />
          </div>
        )}
        {session?.role === 'Buyer' && <BuyerWorkspace buyerName={session.userName} />}
        {session?.role === 'Agent' && (
          <div className="page-width start-error">
            <p>The Agent workspace comes next.</p>
          </div>
        )}
      </main>
      <footer className="footer">
        <div className="page-width">
          <span className="wordmark">Habulus Estates</span>
          <span>Illustrations are drawn from each listing's details. They are not photos of the homes.</span>
        </div>
      </footer>
    </>
  );
}
