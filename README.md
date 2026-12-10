# BerreX

A glossy, yellow-accented markets app with a built-in **Demo Arena** for practice trading and an **AI Analyse** screen ready for your own model.

React 19 · TypeScript · Vite. No backend: prices come from a simulated market feed, so everything works offline.

## Features

**Main app**
- Animated looping logo, splash and onboarding
- Home with portfolio card, watchlist, top movers, market pulse, calendar and headlines
- Markets for forex, crypto, metals and stocks, with line and candle charts and technical indicators
- Trade-plan ticket (market, limit, stop, stop loss, take profit), wallet and holdings, price alerts
- Tools: risk calculator, converter, heatmap, currency strength, compare, calendar, news, lessons with quizzes
- Light and dark themes. Pages and popups stack on top of each other.

**Demo Arena** (the yellow section, switched from the centre tab button)
- $10,000 virtual account with market, limit and stop orders
- Stop loss and take profit, leverage, partial close, margin calls
- Equity curve, trade history, levels, XP and badges

**AI Analyse**
- Pick any market and timeframe, get a Buy, Sell or Wait call with signal strength, a validity countdown, a timeframe check, trade levels and reasons
- "Buy now" / "Sell now" opens a demo order with stop loss and take profit already filled in

## Run it

```bash
npm install
npm run dev      # development
npm run build    # type-check and production build
npm run preview  # serve the build
```

## Connect your AI model

All AI wiring lives in `src/engine/ai.ts`. The UI only calls `requestAnalysis()`. Replace the marked block inside it with a call to your model and return an `AnalysisResult`.

The request you receive has the market, timeframe, current price and the last 120 candles. Your result must include:

| Field | Meaning |
| --- | --- |
| `action` | `'buy'`, `'sell'` or `'wait'` |
| `strength` | 0 to 100 |
| `at`, `validUntil` | Timestamps in ms. You choose how long the signal stays valid; a missing or earlier-than-`at` value shows as expired |
| `window`, `rr` | Expected holding time (text) and reward-to-risk ratio |
| `levels` | Entry, stop loss, take profit, support, resistance (second take profit optional) |
| `reasons`, `factors`, `scenarios`, `risks`, `summary`, `headline`, `bias` | Text shown in the report |
| `mtf` | Optional: what each timeframe says |
| `source` | Set to `'model'` to remove the yellow "Preview" tag |

Until you replace it, a placeholder built from simple indicators is shown, marked "Preview".

## Project layout

```
src/engine/   market simulator, instruments, indicators, AI seam, content
src/store/    navigation, settings, demo account, toasts
src/pages/    screens (Home, Markets, Asset, Analyse, Demo, ...)
src/sheets/   popups and dialogs
src/ui/       logo, charts, shared components
```

## Notes

- Prices are simulated and for education only. Nothing here is investment advice.
- `worker/`, `supabase/` and `DESIGN_REFERENCE.md` belong to the previous version of the app and are not used by the current one.
- GitHub Pages deploy: `.github/workflows/deploy.yml` builds with the `/berrex/` base path.
