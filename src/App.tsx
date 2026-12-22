import { useEffect, useRef, useState } from "react";
import { readEntry, writeEntry, type Entry } from "./lib/link";
import { formatAge, formatPrice, formatUsd } from "./lib/price";
import { REFERENCE, REFERENCE_DATE } from "./lib/reference";
import { formatGrouped, formatPlain, parseAmount, UNITS, type Unit } from "./lib/units";
import { usePrice } from "./usePrice";

const REPOSITORY = "https://github.com/zkforgeOS/zec-units";

const FIELDS: Record<Unit, { label: string; symbol: string; note: string }> = {
  zec: { label: "ZEC", symbol: "ZEC", note: "Up to 8 decimals" },
  mzec: { label: "Millizec", symbol: "mZEC", note: "1,000 per ZEC, up to 5 decimals" },
  zat: { label: "Zatoshis", symbol: "zatoshis", note: "100,000,000 per ZEC" },
};

const SOURCE_LINKS = {
  "Coinbase Exchange": "https://exchange.coinbase.com",
  CoinGecko: "https://www.coingecko.com",
} as const;

const symbolFor = (zatoshis: bigint, unit: Unit) =>
  unit === "zat" && zatoshis === 1n ? "zatoshi" : FIELDS[unit].symbol;

type Copied = { target: Unit | "link"; ok: boolean } | null;

export function App() {
  const [entry, setEntry] = useState<Entry>(() => readEntry(window.location.search) ?? { unit: "zec", text: "1" });
  const [edited, setEdited] = useState(false);
  const [copied, setCopied] = useState<Copied>(null);
  const [showUsd, setShowUsd] = useState(false);
  const inputs = useRef<Partial<Record<Unit, HTMLInputElement | null>>>({});
  const usd = usePrice(showUsd);

  const parsed = parseAmount(entry.text, entry.unit);
  const zatoshis = parsed.kind === "valid" ? parsed.zatoshis : null;
  const query = writeEntry(entry.unit, zatoshis);

  // Keep the address bar in step. The delay stays under browser limits on history updates.
  useEffect(() => {
    if (!edited) return;
    const timer = setTimeout(() => {
      window.history.replaceState(null, "", `${window.location.pathname}${query}`);
    }, 250);
    return () => clearTimeout(timer);
  }, [edited, query]);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(null), 2500);
    return () => clearTimeout(timer);
  }, [copied]);

  const change = (unit: Unit, text: string) => {
    setEntry({ unit, text });
    setEdited(true);
    setCopied(null);
  };

  const valueOf = (unit: Unit) => {
    if (unit === entry.unit) return entry.text;
    return zatoshis === null ? "" : formatPlain(zatoshis, unit);
  };

  const copy = async (target: Unit | "link") => {
    if (zatoshis === null) return;
    const text =
      target === "link"
        ? `${window.location.origin}${window.location.pathname}${query}`
        : formatPlain(zatoshis, target);
    try {
      await navigator.clipboard.writeText(text);
      setCopied({ target, ok: true });
    } catch {
      setCopied({ target, ok: false });
    }
  };

  const copyLabel = (target: Unit | "link", idle: string) =>
    copied?.target === target ? (copied.ok ? "Copied" : "Failed") : idle;

  const status = !copied
    ? ""
    : !copied.ok
      ? "The browser blocked copying. Select the text and copy it instead."
      : copied.target === "link"
        ? "Link copied."
        : `${FIELDS[copied.target].label} amount copied.`;

  return (
    <div className="page">
      <header className="head">
        <h1>ZEC Units</h1>
        <p>Exact conversion between ZEC, millizec and zatoshis. Edit any field.</p>
      </header>

      <main>
        <section className="panel" aria-label="Converter">
          {UNITS.map((unit) => {
            const field = FIELDS[unit];
            const message = unit === entry.unit && parsed.kind === "error" ? parsed.message : null;
            return (
              <div className="row" key={unit} data-invalid={message ? "" : undefined}>
                <div className="unit">
                  <label htmlFor={unit}>
                    {field.label}
                    {unit === "mzec" && <span className="symbol"> (mZEC)</span>}
                  </label>
                  <span id={`${unit}-note`}>{field.note}</span>
                </div>
                <div className="entry">
                  <input
                    id={unit}
                    ref={(node) => {
                      inputs.current[unit] = node;
                    }}
                    className="num"
                    type="text"
                    inputMode={unit === "zat" ? "numeric" : "decimal"}
                    autoComplete="off"
                    autoCorrect="off"
                    spellCheck={false}
                    value={valueOf(unit)}
                    aria-invalid={message ? true : undefined}
                    aria-describedby={`${unit}-note ${unit}-detail`}
                    onChange={(event) => change(unit, event.target.value)}
                    onBlur={() => {
                      // Tidy "1,500.50" to "1500.5" once editing ends.
                      if (unit === entry.unit && zatoshis !== null) {
                        setEntry({ unit, text: formatPlain(zatoshis, unit) });
                      }
                    }}
                  />
                  {message ? (
                    <p key="error" id={`${unit}-detail`} className="detail bad" role="alert">
                      {message}
                    </p>
                  ) : (
                    <p key="value" id={`${unit}-detail`} className="detail num">
                      {zatoshis === null ? "No amount" : `${formatGrouped(zatoshis, unit)} ${symbolFor(zatoshis, unit)}`}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  disabled={zatoshis === null}
                  aria-label={`Copy ${field.label} amount`}
                  onClick={() => void copy(unit)}
                >
                  {copyLabel(unit, "Copy")}
                </button>
              </div>
            );
          })}

          <div className="row usd">
            <div className="unit">
              <label className="switch">
                <input type="checkbox" checked={showUsd} onChange={(event) => setShowUsd(event.target.checked)} />
                US dollar value
              </label>
              <span>Optional, approximate</span>
            </div>
            <div className="entry" data-testid="usd">
              {!showUsd ? (
                <p className="detail">Off. Turning it on requests a price from Coinbase, or CoinGecko if that fails.</p>
              ) : usd.price ? (
                <>
                  <output className="num dollars" htmlFor={UNITS.join(" ")}>
                    {zatoshis === null ? "No amount" : formatUsd(zatoshis, usd.price)}
                  </output>
                  <p className="detail">
                    {formatPrice(usd.price)} per ZEC,{" "}
                    <a href={SOURCE_LINKS[usd.price.source]} rel="noreferrer">
                      {usd.price.source}
                    </a>
                    , {formatAge(usd.now - usd.price.time)}
                    {usd.failed && ". The last refresh failed"}
                  </p>
                </>
              ) : (
                <p className="detail" role="status">
                  {usd.loading || !usd.failed
                    ? "Requesting a price"
                    : "Live price unavailable. Unit conversion is not affected."}
                </p>
              )}
            </div>
            {showUsd && (
              <button type="button" disabled={usd.loading} aria-label="Refresh price" onClick={usd.refresh}>
                Refresh
              </button>
            )}
          </div>

          <div className="actions">
            <p role="status">{status}</p>
            <button
              type="button"
              disabled={entry.text === ""}
              onClick={() => {
                change("zec", "");
                inputs.current.zec?.focus();
              }}
            >
              Clear
            </button>
            <button type="button" className="primary" disabled={zatoshis === null} onClick={() => void copy("link")}>
              {copyLabel("link", "Copy link")}
            </button>
          </div>
        </section>

        <section className="reference" aria-labelledby="reference-title">
          <h2 id="reference-title">Common amounts</h2>
          <table role="table">
            <thead role="rowgroup">
              <tr role="row">
                <th role="columnheader" scope="col">Amount</th>
                <th role="columnheader" scope="col">ZEC</th>
                <th role="columnheader" scope="col">mZEC</th>
                <th role="columnheader" scope="col">Zatoshis</th>
                <th role="columnheader" scope="col"><span className="hidden">Action</span></th>
              </tr>
            </thead>
            <tbody role="rowgroup">
              {REFERENCE.map((row) => (
                <tr role="row" key={row.name}>
                  <th role="rowheader" scope="row">{row.name}</th>
                  {UNITS.map((unit) => (
                    <td role="cell" className="num" key={unit} data-unit={symbolFor(row.zatoshis, unit)}>
                      {formatGrouped(row.zatoshis, unit)}
                    </td>
                  ))}
                  <td role="cell" className="use">
                    <button
                      type="button"
                      aria-label={`Use ${row.name}`}
                      onClick={() => {
                        change(row.unit, formatPlain(row.zatoshis, row.unit));
                        inputs.current[row.unit]?.focus();
                      }}
                    >
                      Use
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="footnote">
            Fees follow <a href="https://zips.z.cash/zip-0317">ZIP 317</a> revision 2, in effect from Mainnet block
            3,590,000, as read on {REFERENCE_DATE}. A transaction with more than two logical actions pays more than the
            minimum. The maximum is a validity limit in{" "}
            <a href="https://github.com/zcash/zcash/blob/master/src/amount.h">zcashd</a>, not the current supply.
          </p>
        </section>
      </main>

      <footer>
        <p>
          Unit constants: zcashd source and <a href="https://zips.z.cash/zip-0321">ZIP 321</a>. Prices: Coinbase
          Exchange and CoinGecko.
        </p>
        <p>
          Independent, and not affiliated with the Electric Coin Company or the Zcash Foundation.{" "}
          <a href={REPOSITORY}>Source code</a>
        </p>
      </footer>
    </div>
  );
}
