// Access to the database in the browser: the data is read from the .dat files of the "data" folder.
// The files are written by the scripts of the "tools" folder (tools/db_writer.ts).

import economies_url from "../../data/wb-economies.dat";
import population_url from "../../data/wb-pop-total.dat";
import gdp_url from "../../data/wb-gdp-cur-usd.dat";
import gdp_pc_url from "../../data/wb-gdp-pc-cur-usd.dat";

import { ParseEconomies, ParseYearlyItems } from "./db-serializer";
import type { IEconomy, IGdpItem, IGdpPerCapitaItem, IPopulationItem } from "./db-types";

export { DatabaseReader };
export type { IDatabaseReader };


interface IDatabaseReader {
	// All economies: countries, territories and aggregates
	GetEconomies(): Promise<IEconomy[]>;
	// Population, thousands of people
	GetPopulationItems(): Promise<IPopulationItem[]>;
	// GDP, millions of US dollars
	GetGdpItems(): Promise<IGdpItem[]>;
	// GDP per capita, US dollars
	GetGdpPerCapitaItems(): Promise<IGdpPerCapitaItem[]>;
}


/**
 * Reader of the database. A file is loaded once, so the methods can be called any number of times;
 * if loading has failed, the next call tries again.
 *
 * The imports of the files above must be equal to DATABASE_FILE_NAMES in db-serializer.ts (webpack needs literal paths).
 */
function DatabaseReader(): IDatabaseReader {

	const m_texts = new Map<string, Promise<string>>();   // texts of the files by address


	return {
		GetEconomies: async () => ParseEconomies(await _LoadText(economies_url)),
		GetPopulationItems: async () => ParseYearlyItems(await _LoadText(population_url)),
		GetGdpItems: async () => ParseYearlyItems(await _LoadText(gdp_url)),
		GetGdpPerCapitaItems: async () => ParseYearlyItems(await _LoadText(gdp_pc_url)),
	};


	function _LoadText(url: string): Promise<string> {
		let text = m_texts.get(url);
		if(text === undefined) {
			text = _Fetch(url).catch((error: unknown) => {
				m_texts.delete(url);
				throw error;
			});
			m_texts.set(url, text);
		}
		return text;
	}

	async function _Fetch(url: string): Promise<string> {
		const response = await fetch(url);
		if(!response.ok) {
			throw new Error(`Failed to load ${url}: ${response.status}`);
		}
		return response.text();
	}
}
