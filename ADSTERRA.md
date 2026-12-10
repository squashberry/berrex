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

To add a second ad placement, create another **Native Banner** zone in Adsterra and use its distinct script URL and generated container ID for the Markets slot. Do not reuse the home zone's container ID or inject the same snippet twice.

No pop-under, forced redirect, or Social Bar script is loaded.

## ads.txt

No publisher declaration is hard-coded. Add the exact Adsterra ads.txt line supplied by the publisher dashboard to `public/ads.txt` after the account provides it; the publisher ID must not be guessed.
