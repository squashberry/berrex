# Adsterra setup for BerreX

BerreX has a responsive Native Banner placement on the home feed, below the feature carousel. The Markets placement is reserved for a separate zone and stays hidden until its own unique Adsterra snippet is configured.

The current home placement uses this publisher-provided zone:

- Script URL: `https://bauval.org/21/0d2f4309b77cfe6a223f583b3d1cadbc`
- Container ID: `container-0d2f4309b77cfe6a223f583b3d1cadbc`

## Cloudflare Pages configuration

For the production environment of the `berrex` Pages project, set:

| Variable | Value |
| --- | --- |
| `VITE_ADSTERRA_HOME_SCRIPT_URL` | `https://bauval.org/21/0d2f4309b77cfe6a223f583b3d1cadbc` |
| `VITE_ADSTERRA_HOME_CONTAINER_ID` | `container-0d2f4309b77cfe6a223f583b3d1cadbc` |

Redeploy after changing build-time variables. The current loader adds the script asynchronously, with high fetch priority and `data-cfasync="false"`.

Markets, the popup and the optional second popup ad use the Home zone by default. Each of those copies runs inside its own iframe, so it is a separate page context with its own request to the network, and the same container id never appears twice in the app page. Home itself loads directly. To give any of them a zone of its own, set that zone's variables (below) and it loads directly like Home.

## Zones

A zone with its own variables uses its own Native Banner zone. A zone with none reuses the Home zone, in its own iframe. If Home is not configured either, the zone renders nothing.

| Zone | Where it shows | Variables |
| --- | --- | --- |
| Home | Home feed, below the watchlist | `VITE_ADSTERRA_HOME_SCRIPT_URL`, `VITE_ADSTERRA_HOME_CONTAINER_ID` |
| Markets | In the Markets list after the 6th row (above the grid in tile view) | `VITE_ADSTERRA_MARKETS_SCRIPT_URL`, `VITE_ADSTERRA_MARKETS_CONTAINER_ID` |
| Popup | First ad in the random popup | `VITE_ADSTERRA_POPUP_SCRIPT_URL`, `VITE_ADSTERRA_POPUP_CONTAINER_ID` |
| Popup 2 (optional) | Second ad stacked under the first in some popups | `VITE_ADSTERRA_POPUP2_SCRIPT_URL`, `VITE_ADSTERRA_POPUP2_CONTAINER_ID` |

## Popup behaviour

The popup is BerreX's own dialog holding the banner zone(s), not a network pop-under. Its rules are constants at the top of `src/ui/AdPopup.tsx`:

- Opens at random after entering a new page or tab, or after placing or closing a demo trade.
- Not in the first 45 seconds, then a random 75 to 180 second cooldown, at most 6 per session.
- Never over checkout, plans, confirmations or order tickets, and only on the free plan.
- Appears 0.7 to 1.5 seconds after the tap so it is not under the user's finger.
- The close button counts 3, 2, 1 before it works. If no ad has rendered after 4 seconds the popup closes by itself and does not count.

No pop-under, forced redirect, or Social Bar script is loaded.

## ads.txt

No publisher declaration is hard-coded. Add the exact Adsterra ads.txt line supplied by the publisher dashboard to `public/ads.txt` after the account provides it; the publisher ID must not be guessed.
