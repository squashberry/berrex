# Adsterra setup for BerreX

BerreX has two reserved, responsive Adsterra Native Banner placements:

- Home feed: below the feature carousel.
- Markets: above the instrument list.

The placements remain hidden until their own Adsterra zone details are configured. No pop-under, forced redirect, or social-bar script is loaded.

## Configure the zones

Create two **Native Banner** zones in the Adsterra publisher dashboard and use their embed snippets to identify:

1. The external `invoke.js` script URL.
2. The exact container `<div>` ID that Adsterra generated.

Add these as repository Actions variables under **Settings → Secrets and variables → Actions → Variables**:

| Variable | Value |
| --- | --- |
| `VITE_ADSTERRA_HOME_SCRIPT_URL` | Home zone's script URL |
| `VITE_ADSTERRA_HOME_CONTAINER_ID` | Home zone's generated container ID |
| `VITE_ADSTERRA_MARKETS_SCRIPT_URL` | Markets zone's script URL |
| `VITE_ADSTERRA_MARKETS_CONTAINER_ID` | Markets zone's generated container ID |

Then run the **Deploy BerreX to GitHub Pages** workflow once. The slots appear only after the deployment containing those values.

The current integration expects the standard Native Banner `invoke.js + container div` embed. Do not paste a Popunder, Social Bar, Direct Link, or `atOptions` snippet into these variables. Send the exact embed code if Adsterra provides a different format, and the loader can be adapted to it.

## ads.txt

No publisher declaration is hard-coded. Add the exact Adsterra ads.txt line supplied by your publisher dashboard to `public/ads.txt` after the account provides it; the publisher ID must not be guessed.