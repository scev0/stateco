import type { IDatabaseReader } from "./db-reader";
import type { IEconomy, IGdpItem, IGdpPerCapitaItem, IGdpPppItem, IGdpPerCapitaPppItem, IPopulationItem, IYearlyItem } from "./db-types";

export { DataProvider, YearlyIndicator };
export type { IDataProvider, YearlyItems, YearlyItemsByEconomy };


// Kinds of the requests. Together with the parameters of a request a kind makes the key of the cache.
enum DataTag {
	Economies = "economies",
	Gdp = "gdp",
	GdpPpp = "gdp_ppp",
	GdpPerCapita = "gdp_pc",
	GdpPerCapitaPpp = "gdp_pc_ppp",
	Population = "population",
	YearlyByEconomy = "yearly_by_economy",
}

// Indicators with a value per year, the parameter of GetYearlyItemsByEconomy()
enum YearlyIndicator {
	Gdp = DataTag.Gdp,
	GdpPpp = DataTag.GdpPpp,
	GdpPerCapita = DataTag.GdpPerCapita,
	GdpPerCapitaPpp = DataTag.GdpPerCapitaPpp,
	Population = DataTag.Population,
}

// Items of one economy: an item for every year of the indicator, ascending. The value is null if there is no data.
type YearlyItems = readonly Readonly<IYearlyItem>[];

// Items of the indicator grouped by the code of the economy. An economy which has no data of the indicator
// at all is not in the map.
type YearlyItemsByEconomy = ReadonlyMap<string, YearlyItems>;

/**
 * Everything which is returned by the provider is cached and shared by all callers, so it is read-only.
 * To get the data in another form (filtered, sorted, merged), add a method which makes a new array
 * and does not change the source one.
 */
interface IDataProvider {
	// All economies: countries, territories and aggregates
	GetEconomies(): Promise<readonly IEconomy[]>;
	// GDP, millions of US dollars
	GetGdpItems(): Promise<readonly IGdpItem[]>;
	// GDP PPP, millions of current international dollars
	GetGdpPppItems(): Promise<readonly IGdpPppItem[]>;
	// GDP per capita, US dollars
	GetGdpPerCapitaItems(): Promise<readonly IGdpPerCapitaItem[]>;
	// GDP per capita, PPP, international US dollars
	GetGdpPerCapitaPppItems(): Promise<readonly IGdpPerCapitaPppItem[]>;
	// Population, thousands of people
	GetPopulationItems(): Promise<readonly IPopulationItem[]>;
	// Items of the indicator by the economy code, with an item for every year which has any data
	GetYearlyItemsByEconomy(indicator: YearlyIndicator): Promise<YearlyItemsByEconomy>;
}


/**
 * Intermediary between the database and the UI: the UI gets the data only from here.
 * The result of a request is cached, so the database is read once for each request. If a request has failed,
 * nothing is cached and the next call tries again.
 */
function DataProvider(db_reader: IDatabaseReader): IDataProvider {

	const m_db_reader = db_reader;

	const m_load_promises = new Map<string, Promise<unknown>>();   // results of the requests by key of the cache


	return {
		GetEconomies,
		GetGdpItems,
		GetGdpPppItems,
		GetGdpPerCapitaItems,
		GetGdpPerCapitaPppItems,
		GetPopulationItems,
		GetYearlyItemsByEconomy,
	};


	function GetEconomies(): Promise<readonly IEconomy[]> {
		return _GetLoadPromise(_MakeKey(DataTag.Economies), () => m_db_reader.GetEconomies());
	}

	function GetGdpItems(): Promise<readonly IGdpItem[]> {
		return _GetLoadPromise(_MakeKey(DataTag.Gdp), () => m_db_reader.GetGdpItems());
	}

	function GetGdpPppItems(): Promise<readonly IGdpPppItem[]> {
		return _GetLoadPromise(_MakeKey(DataTag.GdpPpp), () => m_db_reader.GetGdpPppItems());
	}

	function GetGdpPerCapitaItems(): Promise<readonly IGdpPerCapitaItem[]> {
		return _GetLoadPromise(_MakeKey(DataTag.GdpPerCapita), () => m_db_reader.GetGdpPerCapitaItems());
	}

	function GetGdpPerCapitaPppItems(): Promise<readonly IGdpPerCapitaPppItem[]> {
		return _GetLoadPromise(_MakeKey(DataTag.GdpPerCapitaPpp), () => m_db_reader.GetGdpPerCapitaPppItems());
	}

	function GetPopulationItems(): Promise<readonly IPopulationItem[]> {
		return _GetLoadPromise(_MakeKey(DataTag.Population), () => m_db_reader.GetPopulationItems());
	}

	// The grouping is made once for each indicator and cached, so it is cheap to ask for it again
	function GetYearlyItemsByEconomy(indicator: YearlyIndicator): Promise<YearlyItemsByEconomy> {
		return _GetLoadPromise(_MakeKey(DataTag.YearlyByEconomy, [indicator]), async () => {
			const items = await _GetYearlyItems(indicator);
			return _GroupByEconomy(items);
		});
	}


	// Key of the cache: the kind of the request and its parameters, so requests of different kinds or with
	// different parameters never share a cache entry
	function _MakeKey(tag: DataTag, params: string[] = []): string {
		return [tag as string].concat(params).join("|");
	}

	// Gives the cached result of the request. The request is started only if there is no result yet.
	function _GetLoadPromise<T>(key: string, loader: () => Promise<T>): Promise<T> {
		let load_promise = m_load_promises.get(key) as Promise<T> | undefined;

		if(load_promise === undefined) {
			load_promise = loader().catch((error: unknown) => {
				// A failed request is not kept, the next call tries again
				m_load_promises.delete(key);
				throw error;
			});
			m_load_promises.set(key, load_promise);
		}
		return load_promise;
	}

	function _GetYearlyItems(indicator: YearlyIndicator): Promise<readonly IYearlyItem[]> {
		switch(indicator) {
			case YearlyIndicator.Gdp:
				return GetGdpItems();

			case YearlyIndicator.GdpPpp:
				return GetGdpPppItems();

			case YearlyIndicator.GdpPerCapita:
				return GetGdpPerCapitaItems();

			case YearlyIndicator.GdpPerCapitaPpp:
				return GetGdpPerCapitaPppItems();

			case YearlyIndicator.Population:
				return GetPopulationItems();
		}
	}

	// Groups the items by the economy. Every economy gets an item for every year which has at least one value
	// for any economy, so all the series have the same years. If there are several items of an economy
	// for a year, the last one is used.
	function _GroupByEconomy(items: readonly IYearlyItem[]): YearlyItemsByEconomy {
		const years = Array.from(new Set(items.map((item) => item.year))).sort((a, b) => a - b);
		const year_indexes = new Map<number, number>(years.map((year, index) => [year, index]));

		const items_by_code = new Map<string, IYearlyItem[]>();
		for(const item of items) {
			let economy_items = items_by_code.get(item.economy_code);
			if(!economy_items) {
				economy_items = years.map((year) => ({ economy_code: item.economy_code, year, value: null }));
				items_by_code.set(item.economy_code, economy_items);
			}
			economy_items[year_indexes.get(item.year) as number].value = item.value;
		}
		return items_by_code;
	}
}
