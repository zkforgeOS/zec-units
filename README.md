# ZEC Units

[Open the application](https://zec-units.apps.zkforge.fun) | [Development timeline](https://zkforge.fun/applications/zec-units)

![Screenshot of ZEC Units](docs/screenshot.png)

Convert between ZEC, millizec (mZEC) and zatoshis with exact integer arithmetic. For developers, wallet testers and anyone who reads fees or raw transaction data and would rather not move a decimal point eight places by hand.

1 ZEC = 1,000 mZEC = 100,000,000 zatoshis.

## Features

- Three editable fields. Changing one updates the other two.
- Specific messages for more than 8 decimals of ZEC, 5 of mZEC or 0 of zatoshis, for negatives, and for amounts above 21,000,000 ZEC.
- Accepts pasted values with spaces, commas, apostrophes or underscores between thousands.
- A copy button for each unit, which copies plain digits without separators.
- A shareable link: `?zec=1.5`, `?mzec=1500` or `?zat=150000000`.
- A table of common amounts, including the ZIP 317 fees. Any row can be loaded into the converter.
- An optional US dollar value with its source and age.

## How it works

Input is checked as text, the decimal point is shifted by padding the digits, and the result is held as a `BigInt` number of zatoshis. Every field is formatted from that integer, so no amount passes through floating point. The dollar value also uses integer arithmetic and is rounded to the nearest cent.

The logic is in `src/lib/units.ts` (parsing and formatting), `src/lib/link.ts` (query string), `src/lib/price.ts` (price sources) and `src/lib/reference.ts` (common amounts).

There is no wallet connection, account or tracking. No price is requested until the US dollar value is switched on. The request does not contain your amount, but the price source sees your IP address, as with any web request.

## Data sources

| Data | Source |
| --- | --- |
| 100,000,000 zatoshis per ZEC, 21,000,000 ZEC maximum | [`src/amount.h` in zcash/zcash](https://github.com/zcash/zcash/blob/master/src/amount.h) |
| At most 8 decimals of ZEC | [ZIP 321](https://zips.z.cash/zip-0321) |
| Fee of 1,000 zatoshis per logical action, minimum 2,000 | [ZIP 317](https://zips.z.cash/zip-0317), revision 2, read on 2026-12-22 |
| ZEC price in US dollars, live | [Coinbase Exchange](https://exchange.coinbase.com), then [CoinGecko](https://www.coingecko.com) if Coinbase fails |

## Limitations

- A comma is always a thousands separator. `1,5` is refused, but `1,500` is read as one thousand five hundred, even if the writer meant a decimal comma.
- Separators must form groups of three, so Indian digit grouping is refused.
- The fee rows are fixed values from ZIP 317. They do not follow later changes to it.
- The dollar value is approximate and converts in one direction only. A price more than 10 minutes old by your device clock is treated as unavailable.
- The 21,000,000 ZEC maximum is a validity limit, not the current supply.

## Getting started

Requires Node.js 22 or later.

```sh
npm ci
npm run dev
```

`npm run build` writes the static site to `dist/`.

## Testing

```sh
npm test
npm run lint
npx playwright install chromium
npm run build && npm run e2e
```

Unit tests cover parsing, formatting, links and price validation. Browser tests run against the built application with stubbed prices, plus one that contacts the live source and accepts an outage. They include automated accessibility checks at 360 and 1280 pixels. Ids such as `[A1]` in test titles refer to the project's acceptance criteria.

## License

The code is released under the MIT License, see [LICENSE](LICENSE). Price data belongs to Coinbase and CoinGecko and is subject to their terms. The application is built with [React](https://react.dev) and [Vite](https://vite.dev).

ZEC Units is independent and not affiliated with the Electric Coin Company or the Zcash Foundation.
