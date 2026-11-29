// Common code of the scripts which download an indicator with a value per year from the World Bank
// (fetch_pop.ts, fetch_gdp.ts, fetch_gdp_pc.ts): download, conversion to the items of the database, saving.

import { DatabaseWriter } from "./database_writer.ts";
import type { IDatabaseWriter } from "./database_writer.ts";
import { FetchWbPages } from "./wb/wb_client.ts";
import { ConvertIndicatorItems } from "./wb/wb_convert.ts";
import type { IWbIndicatorItem } from "./wb/wb_types.ts";
import type { IYearlyItem } from "../src/database/types.ts";

export { RunFetchIndicator };
export type { IFetchIndicatorConfig };


interface IFetchIndicatorConfig {
	indicator_code: string;      // for example "SP.POP.TOTL"
	title: string;               // name of the indicator for the messages
	value_divisor: number;       // a value is divided by it and rounded: 1000 - the database stores thousands
	// Saves the items with the method of the database which belongs to the indicator
	Save: (database: IDatabaseWriter, items: IYearlyItem[]) => Promise<string>;
}

const INDICATOR_URL = "https://api.worldbank.org/v2/country/all/indicator/";

// First year kept in the database
const START_YEAR = 1990;


// Runs the script: an error is printed and sets the exit code
function RunFetchIndicator(config: IFetchIndicatorConfig): void {
	FetchIndicator(config).catch((error: unknown) => {
		console.error("Error:", error instanceof Error ? error.message : String(error));
		process.exitCode = 1;
	});
}

async function FetchIndicator(config: IFetchIndicatorConfig): Promise<void> {
	// The years which have no data yet (for example the current one) come with empty values and are dropped below
	const url = `${INDICATOR_URL}${config.indicator_code}?date=${START_YEAR}:${new Date().getFullYear()}`;
	const wb_items = await FetchWbPages<IWbIndicatorItem>(url);

	const converted = ConvertIndicatorItems(wb_items, {
		indicator_code: config.indicator_code,
		start_year: START_YEAR,
		value_divisor: config.value_divisor
	});
	if(converted.items.length === 0) {
		throw new Error(`No ${config.title} data in the answer of the World Bank`);
	}
	if(converted.names_without_code.length > 0) {
		console.warn(`Warning: items without a code are dropped: ${converted.names_without_code.join(", ")}`);
	}

	// Consistency check with the economies saved by fetch_economies.ts
	const database = DatabaseWriter();
	const economies = await database.GetEconomies();
	if(economies === null) {
		console.warn("Warning: the economies are not saved yet, run fetch_economies.ts");
	} else {
		const known_codes = new Set(economies.map((economy) => economy.code));
		const unknown_codes = Array.from(new Set(converted.items.map((item) => item.economy_code)))
			.filter((code) => !known_codes.has(code));
		if(unknown_codes.length > 0) {
			console.warn(`Warning: no economy for the items of: ${unknown_codes.join(", ")}`);
		}
	}

	const file_path = await config.Save(database, converted.items);

	const years = converted.items.map((item) => item.year);
	const economy_count = new Set(converted.items.map((item) => item.economy_code)).size;
	console.log(`Saved ${converted.items.length} ${config.title} items of ${economy_count} economies,`
		+ ` years ${Math.min(...years)}-${Math.max(...years)}, to file: ${file_path}`);
}
