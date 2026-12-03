// Downloads data from the World Bank and saves it to the database (data/*.dat files):
//
// Run: node tools/fetch_wb.ts {command} or npm run fetch {command}

import { DatabaseWriter } from "./db-writer.ts";
import { WorldBankClient } from "./wb/wb-client.ts";
import type { IWbCountry, IWbIndicatorItem } from "./wb/wb-types.ts";
import { ConvertCountries, TERRITORY_CODES, ConvertIndicatorItems } from "./wb/wb-convert.ts";

import type { IEconomy, IYearlyItem } from "../src/database/db-types.ts";


// First year kept in the database
const START_YEAR = 1990;

const CommandType = {
	Economies 		: "economies",
	Gdp 			: "gdp",
	GdpPpp			: "gdp-ppp",
	GdpPerCapita 	: "gdp-pc",
	GdpPerCapitaPpp : "gdp-pc-ppp",
	Population 		: "pop",
};

async function FetchWorldBankData(): Promise<void> {
	const args: string[] = process.argv.slice(2);
	if(args.length === 0) {
		_ShowHelp();
		return;
	}

	const wb_client = WorldBankClient();
	const db_writer = DatabaseWriter();

	const command = args[0];

	if(command === CommandType.Economies) {
		const wb_countries = await wb_client.GetCountries();
		await _SaveEconomies(wb_countries, (economies) => db_writer.SaveEconomies(economies));
		return;
	}

	const economies = await db_writer.GetEconomies();
	if(economies === null) {
		console.warn("Warning: the economies are not saved yet, run fetch_economies.ts");
		return;
	}

	if(command === CommandType.Gdp) {
		const wb_items = await wb_client.GetGdp(START_YEAR);
		await _SaveIndicator(wb_items, economies,
			wb_client.GetGdpIndicatorCode(),
			"GDP",
			1000000,
			(items) => db_writer.SaveGdpItems(items)
		);
	} else if(command === CommandType.GdpPpp) {
		const wb_items = await wb_client.GetGdpPpp(START_YEAR);
		await _SaveIndicator(wb_items, economies,
			wb_client.GetGdpPppIndicatorCode(),
			"GDP PPP",
			1000000,
			(items) => db_writer.SaveGdpPppItems(items)
		);
	} else if(command === CommandType.GdpPerCapita) {
		const wb_items = await wb_client.GetGdpPerCapita(START_YEAR);
		await _SaveIndicator(wb_items, economies,
			wb_client.GetGdpPerCapitaIndicatorCode(),
			"GDP per capita",
			1,
			(items) => db_writer.SaveGdpPerCapitaItems(items)
		);
	} else if(command === CommandType.GdpPerCapitaPpp) {
		const wb_items = await wb_client.GetGdpPerCapitaPpp(START_YEAR);
		await _SaveIndicator(wb_items, economies,
			wb_client.GetGdpPerCapitaPppIndicatorCode(),
			"GDP per capita, PPP",
			1,
			(items) => db_writer.SaveGdpPerCapitaPppItems(items)
		);
	} else if(command === CommandType.Population) {
		const wb_items = await wb_client.GetPopulation(START_YEAR);
		await _SaveIndicator(wb_items, economies,
			wb_client.GetPopulationIndicatorCode(),
			"Total population",
			1000,
			(items) => db_writer.SavePopulationItems(items)
		);
	} else {
		console.log(`Unknown command: ${command}\n`);
		_ShowHelp();
	}
	return;


	function _ShowHelp(): void {
		console.log(
			`Enter command, for example: node path/to/fetch_wb.ts ${CommandType.Economies}`
			+ "\nAvailable commands:"
			+ `\n    ${CommandType.Economies} - get all economies/countries with code, name and type`
			+ `\n    ${CommandType.Gdp} - GDP (current USD)`
			+ `\n    ${CommandType.GdpPpp} - GDP, PPP (current international USD)`
			+ `\n    ${CommandType.GdpPerCapita} - GDP per capita (current USD)`
			+ `\n    ${CommandType.GdpPerCapitaPpp} - GDP per capita, PPP (current USD)`
			+ `\n    ${CommandType.Population} - total population`
		);
	}
}

async function _SaveEconomies(wb_countries: IWbCountry[],
							  OnSave: (economies: IEconomy[]) => Promise<string>
							  ): Promise<void>
{
	// the list of economies (countries, territories and aggregates)
	const economies = ConvertCountries(wb_countries);

	// The list of territories is maintained by hand: warn if it does not match the data
	const codes = new Set(economies.map((economy) => economy.code));
	const missing_territories = Array.from(TERRITORY_CODES).filter((code) => !codes.has(code));
	if(missing_territories.length > 0) {
		console.warn(`Warning: territory codes not found in the list of countries: ${missing_territories.join(", ")}`);
	}

	const file_path = await OnSave(economies);

	const count = (type: string) => economies.filter((economy) => economy.type === type).length;
	console.log(`Saved ${economies.length} economies to file: ${file_path}`
		+ ` (countries: ${count("country")}, territories: ${count("territory")}, aggregates: ${count("aggregate")})`);
}

async function _SaveIndicator(wb_items: IWbIndicatorItem[],
							  economies: IEconomy[],
							  indicator_code: string,
							  indicator_title: string,
							  value_divisor: number,
							  OnSave: (items: IYearlyItem[]) => Promise<string>,
							  ): Promise<void>
{
	// Common code for downloads of indicator with a value per year from the World Bank
	const converted = ConvertIndicatorItems(wb_items, {
		indicator_code: indicator_code,
		start_year: START_YEAR,
		value_divisor: value_divisor
	});

	if(converted.items.length === 0) {
		throw new Error(`No ${indicator_title} data in the answer of the World Bank`);
	}
	if(converted.names_without_code.length > 0) {
		console.warn(`Warning: items without a country code are dropped: ${converted.names_without_code.join(", ")}`);
	}
	// Consistency check with the economies saved by fetch_wb.ts economies
	const known_codes = new Set(economies.map((economy) => economy.code));
	const unknown_codes = Array.from(new Set(converted.items.map((item) => item.economy_code)))
		.filter((code) => !known_codes.has(code));
	if(unknown_codes.length > 0) {
		console.warn(`Warning: no economy for the items of: ${unknown_codes.join(", ")}`);
	}

	const file_path = await OnSave(converted.items);

	const years = converted.items.map((item) => item.year);
	const economy_count = new Set(converted.items.map((item) => item.economy_code)).size;
	console.log(`Saved ${converted.items.length} ${indicator_title} items of ${economy_count} economies,`
		+ ` years ${Math.min(...years)}-${Math.max(...years)}, to file: ${file_path}`);
}


FetchWorldBankData().catch((error: unknown) => {
	console.error("Error:", error instanceof Error ? error.message : String(error));
	process.exitCode = 1;
});
