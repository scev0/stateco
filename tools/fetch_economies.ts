// Downloads the list of economies (countries, territories and aggregates) of the World Bank
// and saves it to the database: data/wb_economies.dat
//
// Run: node tools/fetch_economies.ts

import { DatabaseWriter } from "./database_writer.ts";
import { FetchWbPages } from "./wb/wb_client.ts";
import { ConvertCountries, TERRITORY_CODES } from "./wb/wb_convert.ts";
import type { IWbCountry } from "./wb/wb_types.ts";

const COUNTRIES_URL = "https://api.worldbank.org/v2/country";


async function FetchEconomies(): Promise<void> {
	const wb_countries = await FetchWbPages<IWbCountry>(COUNTRIES_URL);
	const economies = ConvertCountries(wb_countries);

	// The list of territories is maintained by hand: warn if it does not match the data
	const codes = new Set(economies.map((economy) => economy.code));
	const missing_territories = Array.from(TERRITORY_CODES).filter((code) => !codes.has(code));
	if(missing_territories.length > 0) {
		console.warn(`Warning: territory codes not found in the list of countries: ${missing_territories.join(", ")}`);
	}

	const file_path = await DatabaseWriter().SaveEconomies(economies);

	const count = (type: string) => economies.filter((economy) => economy.type === type).length;
	console.log(`Saved ${economies.length} economies to file: ${file_path}`
		+ ` (countries: ${count("country")}, territories: ${count("territory")}, aggregates: ${count("aggregate")})`);
}

FetchEconomies().catch((error: unknown) => {
	console.error("Error:", error instanceof Error ? error.message : String(error));
	process.exitCode = 1;
});
