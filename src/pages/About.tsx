import { ExternalLink, FolderOpen, Gift } from 'lucide-react';
import { useApp } from '../state/AppStateProvider';
import { Card, Page, Section } from '../components/common';
import { KALSHI_SIGNUP_URL } from '../utils/links';

export function AboutPage() {
  const { appVersion, backend, config } = useApp();

  const open = (url: string) => () => void window.krypt.app.openExternal(url);

  const showFolder = async (): Promise<void> => {
    const p = await window.krypt.app.getUserDataPath();
    await window.krypt.app.showItemInFolder(p);
  };

  return (
    <Page title="About" subtitle="Version, links, support, and credits.">
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <div className="flex items-start gap-4">
            <div className="grid h-16 w-16 place-items-center rounded-2xl bg-krypt-glow shadow-krypt-strong">
              <span className="font-pixel text-sm">F</span>
            </div>
            <div>
              <div className="font-pixel text-sm">FUTURE TRADER</div>
              <div className="mt-1 text-sm text-krypt-muted">
                Free Kalshi auto-trading bot · v{appVersion}
              </div>
              <div className="mt-1 text-xs text-krypt-dim">
                Backend: {backend.status} · {config?.kalshiEnv?.toUpperCase()} · pid {backend.pid ?? '—'}
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <button onClick={showFolder} className="krypt-btn-default">
                  <FolderOpen className="h-4 w-4" /> Open data folder
                </button>
              </div>
            </div>
          </div>
          <p className="mt-6 text-sm text-krypt-muted">
            Future Trader is a free, local-first Kalshi auto-trading app. Everything
            runs on your machine — your API keys and trade history never leave it.
            Run it in demo + dry-run until you trust your config, then flip to live
            when you&apos;re ready.
          </p>
        </Card>

        <Card>
          <div className="text-sm text-white">Quick links</div>
          <div className="mt-3 flex flex-col gap-1.5 text-sm">
            <LinkRow label="Kalshi public site" onClick={open('https://kalshi.com')} />
            <LinkRow label="Kalshi demo dashboard" onClick={open('https://demo.kalshi.co')} />
            <LinkRow label="Kalshi API docs" onClick={open('https://trading-api.readme.io')} />
          </div>
        </Card>
      </div>

      <Section title="Sign up to Kalshi">
        <Card>
          <div className="flex flex-col items-start gap-4 md:flex-row md:items-center">
            <div className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-krypt-glow shadow-krypt-soft">
              <Gift className="h-5 w-5 text-white" />
            </div>
            <div className="flex-1">
              <div className="text-sm text-white">
                Don&apos;t have a Kalshi account yet?
              </div>
              <p className="mt-0.5 text-xs text-krypt-muted">
                Create a Kalshi account and connect your API keys to start trading.
              </p>
            </div>
            <button onClick={open(KALSHI_SIGNUP_URL)} className="krypt-btn-primary">
              <Gift className="h-4 w-4" /> Sign up to Kalshi <ExternalLink className="h-3 w-3" />
            </button>
          </div>
        </Card>
      </Section>

      <Section title="Risk &amp; disclosure">
        <Card>
          <p className="text-xs leading-relaxed text-krypt-muted">
            Future Trader is provided as-is, free of charge. Auto-trading event
            contracts is risky. There is no guarantee of profitability and no
            liability is accepted for any losses incurred while using this tool. You
            are responsible for complying with Kalshi&apos;s terms of service and any
            applicable laws in your jurisdiction. Always paper-trade (demo + dry-run)
            until you trust your config.
          </p>
        </Card>
      </Section>

      <Section title="Credits">
        <Card>
          <p className="text-xs text-krypt-muted">
            UI built with <span className="text-white">Electron · React · Tailwind · Recharts</span> ·
            backend in <span className="text-white">Python (httpx + cryptography)</span> ·
            packaged with <span className="text-white">PyInstaller + electron-builder</span>.
            Based on the open-source Krypt Trader (MIT).
          </p>
        </Card>
      </Section>
    </Page>
  );
}

function LinkRow({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="flex items-center justify-between rounded-md border border-krypt-border bg-krypt-surface2 px-3 py-2 text-left text-xs hover:border-krypt-borderHi hover:bg-white/5"
    >
      <span>{label}</span>
      <ExternalLink className="h-3.5 w-3.5 text-krypt-muted" />
    </button>
  );
}
