import { formatEur, overview, tiers } from "./data";

export function App() {
  return (
    <main className="mx-auto max-w-5xl px-6 py-12">
      <h1 className="text-3xl font-semibold tracking-tight text-[#003580]">
        Finland Spends / Suomi kuluttaa
      </h1>
      <p className="mt-2 text-[#5a574f]">
        General government consolidated expenditure ({overview.latestActualYear}):{" "}
        <span className="figures font-medium text-[#1a1a18]">
          {formatEur(overview.generalGovConsolidatedSpendingEur, "en")}
        </span>
      </p>
      <ul className="mt-6 grid gap-3 sm:grid-cols-2">
        {tiers.map((tier) => (
          <li
            key={tier.tier}
            className="border border-[#dcd6ca] bg-white p-4"
          >
            <div className="text-sm text-[#5a574f]">{tier.esaSectorCode}</div>
            <div className="font-medium">{tier.name.en}</div>
            <div className="figures mt-1 text-lg">
              {formatEur(tier.esaTotalSpendingEur, "en")}
            </div>
          </li>
        ))}
      </ul>
    </main>
  );
}
