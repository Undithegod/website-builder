<div align="center">

<img src="resources/future.png" alt="Future Trader" width="108" />

# Future Trader

**A free, open-source Kalshi auto-trading desktop app.**

Whale tracker, momentum scanner and a configurable trading engine in one clean app — your keys and data never leave your machine.

[![License: MIT](https://img.shields.io/badge/License-MIT-22E2FF)](LICENSE)
&nbsp;[![Windows 10 | 11](https://img.shields.io/badge/Windows-10%20%7C%2011-0078D4?logo=windows&logoColor=white)](#download)
&nbsp;[![Status: beta](https://img.shields.io/badge/status-beta-F59E0B)](#download)
&nbsp;[![Price: free](https://img.shields.io/badge/Price-free-2563EB)](#download)

</div>

---

Future Trader watches the public Kalshi markets for whale orders and momentum, scores them with built-in heuristics, and can size and place trades for you — wrapped in a modern desktop UI instead of a script you have to babysit. Your API keys and every trade stay in a local SQLite database on your machine; the only thing it talks to is Kalshi (and CoinGecko for crypto prices).

> [!WARNING]
> **This app places real orders on your Kalshi account — trading carries real financial risk.** The bundled strategies are heuristics with **no proven, fee-adjusted edge** and may lose money. This is **not financial advice**. It ships on Kalshi's **demo** environment with **dry-run on**, so nothing trades for real until you flip both off. Please read the full [**Disclaimer**](DISCLAIMER.md).

## What it does

- **Whale tracker** — watches the live Kalshi trade feed for big taker orders and surfaces the highest-edge ones in real time.
- **Momentum scanner** — flags volume spikes, price moves and trade clusters, with a contrarian mode that fades the crowd.
- **15-minute crypto** — monitors Kalshi's 15-min BTC, ETH, SOL and other crypto markets with a configurable momentum strategy and an optional paper/live executor.
- **Auto-trader** — sizes positions by edge, places limit-cross orders, tracks fills and resolutions, and reconciles its book against Kalshi on every restart.
- **Profiles & Discord** — save, import and export tuned configs, with an optional Discord webhook for trade notifications and Rich Presence.
- **Local-first** — keys and trade history live under `%APPDATA%/Future Trader/`. No account, no telemetry, no middleman server.

## Safe by default

- Starts in **demo + dry-run** — you have to turn both off before a single real order goes out. (The 15-minute crypto tab has its own separate live switch.)
- A **daily stop-loss / take-profit, trading-hours windows and a master kill-switch** gate the engine.
- **Credentials are encrypted at rest** on Windows (DPAPI), tied to your user account — never sent anywhere.
- A **fee-aware backtest** (`npm run py:backtest`) measures the net-of-fee edge on *your own* resolved signals — run it before trusting any preset.

## Download

Build it from source (below). The packaged Windows installer lands in `/release`.

> Builds aren't code-signed, so the first launch may show a SmartScreen prompt — click **More info → Run anyway**.

## Build from source

```bash
npm install
npm run dev      # auto-creates python/.venv on first run (~30s)
npm run dist     # build the Windows installer into /release
```

Requires [Node.js](https://nodejs.org) 18+ and [Python](https://python.org) 3.10+ on PATH. Development runs on macOS/Linux/Windows; building the packaged installer needs Windows.

## Need a Kalshi account?

Sign up at <https://kalshi.com/sign-up>, fund your account, then connect your API key + RSA private key on the **API Keys** page.

## Optional: Discord notifications

Future Trader can post trade and status updates to a Discord channel via a webhook. Create a webhook in your Discord server (**Server Settings → Integrations → Webhooks**) and paste its URL into the app's notification settings — it stays local to your machine.

## Links

- **Contributing** — see [CONTRIBUTING.md](CONTRIBUTING.md)

## License

Released under the [MIT License](LICENSE). Provided **as-is, with no warranty**; see the [Disclaimer](DISCLAIMER.md).

Future Trader is a personal rebrand of the open-source [Krypt Trader](https://github.com/scripflipped/Krypt-Trader) (MIT). The original copyright notice is retained in [LICENSE](LICENSE).
