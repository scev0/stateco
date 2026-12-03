// Access to the database in Node: the data is written to the .dat files of the "data" folder.
// The files are read in the browser by src/database/db_reader.ts.

import * as fs from "node:fs/promises";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import { DATABASE_FILE_NAMES, ParseEconomies, SerializeEconomies, SerializeYearlyItems } from "../src/database/db-serializer.ts";
import type { IEconomy, IGdpItem, IGdpPppItem, IGdpPerCapitaItem, IGdpPerCapitaPppItem, IPopulationItem } from "../src/database/db-types.ts";

export { DatabaseWriter };
export type { IDatabaseWriter };


interface IDatabaseWriter {
	// Saved economies, null if the file does not exist yet. The scripts use it to check their data.
	GetEconomies(): Promise<IEconomy[] | null>;
	// Every method replaces the whole file; the path of the file is returned
	SaveEconomies(economies: IEconomy[]): Promise<string>;
	// Population, thousands of people
	SavePopulationItems(items: IPopulationItem[]): Promise<string>;
	// GDP, millions of US dollars
	SaveGdpItems(items: IGdpItem[]): Promise<string>;
	// GDP PPP, millions of current international US dollars
	SaveGdpPppItems(items: IGdpPppItem[]): Promise<string>;
	// GDP per capita, US dollars
	SaveGdpPerCapitaItems(items: IGdpPerCapitaItem[]): Promise<string>;
	// GDP per capita, PPP, current international US dollars
	SaveGdpPerCapitaPppItems(items: IGdpPerCapitaPppItem[]): Promise<string>;
}


/**
 * Writer of the database.
 *
 * @param data_dir_path folder of the files, the "data" folder of the repository by default
 */
function DatabaseWriter(data_dir_path?: string): IDatabaseWriter {

	const m_data_dir_path = data_dir_path || path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "data");


	return {
		GetEconomies,
		SaveEconomies: (economies) => _Save(DATABASE_FILE_NAMES.economies, SerializeEconomies(economies)),
		SavePopulationItems: (items) => _Save(DATABASE_FILE_NAMES.population, SerializeYearlyItems(items)),
		SaveGdpItems: (items) => _Save(DATABASE_FILE_NAMES.gdp, SerializeYearlyItems(items)),
		SaveGdpPppItems: (items) => _Save(DATABASE_FILE_NAMES.gdp_ppp, SerializeYearlyItems(items)),
		SaveGdpPerCapitaItems: (items) => _Save(DATABASE_FILE_NAMES.gdp_per_capita, SerializeYearlyItems(items)),
		SaveGdpPerCapitaPppItems: (items) => _Save(DATABASE_FILE_NAMES.gdp_per_capita_ppp, SerializeYearlyItems(items)),
	};


	async function GetEconomies(): Promise<IEconomy[] | null> {
		try {
			return ParseEconomies(await fs.readFile(path.join(m_data_dir_path, DATABASE_FILE_NAMES.economies), "utf8"));
		} catch(error) {
			if((error as { code?: string }).code === "ENOENT") {
				return null;
			}
			throw error;
		}
	}

	// The text is made before the call, so nothing is written if the data is wrong
	async function _Save(file_name: string, text: string): Promise<string> {
		await fs.mkdir(m_data_dir_path, { recursive: true });

		const file_path = path.join(m_data_dir_path, file_name);
		await fs.writeFile(file_path, text, "utf8");
		return file_path;
	}
}
