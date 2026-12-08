# Private payout (Safe App)

[![license](https://img.shields.io/badge/license-MIT-blue)](LICENSE)
[![live](https://img.shields.io/badge/live-eph.money%2Fsafe--app-blue)](https://eph.money/safe-app/)

A Safe App that pays an ERC-5564 stealth meta-address from a Safe. One Safe transaction holds two calls:
the transfer to a fresh one-time address and the announcement on the canonical ERC-5564 Announcer
(`0x55649E01B5Df198D18D95b5cc5051630cfD45564`). They execute together or not at all.

- Native ETH and any ERC-20 (decimals read from the token).
- Recipient: paste `st:eth:0x...`, or a normal address that registered in the canonical ERC-6538 Registry
  (`0x6538E6bf4B0eBd30A8Ea093027Ac2422ce5d6538`, scheme 1).
- Networks: Ethereum, Base, Arbitrum One, Sepolia. Off elsewhere.
- No keys, no backend. Uses `@ephmoney/stealth-receive` 0.3.0 and `@safe-global/safe-apps-sdk`.
- The recipient finds and spends the payment with any ERC-5564 receiver (ephemeral /receive, the MetaMask Snap).

## Run
    npm i && npm test && npm run typecheck && npm run build
    npm run e2e      # headless Chrome inside a simulated Safe host (postMessage), ETH, ERC-20, registry miss, junk input

## Use in Safe{Wallet}
Live custom app: https://eph.money/safe-app/

In Safe{Wallet}: Apps, My custom apps, Add custom app, paste that URL. Safe App Store listing is paused by Safe, so this is a custom app.

## Status
Deployed at https://eph.money/safe-app/. Tests: 9 unit tests plus the e2e script in a simulated Safe host. A programmatic Sepolia payout is documented separately. Opening the flow inside the Safe{Wallet} web UI still needs a browser.
