
import { DatabaseReader } from "./db-reader";
import type { IEconomy, IGdpItem, IGdpPerCapitaItem, IPopulationItem } from "./db-types";

export { DataProvider };
export type { IDataProvider };


enum DataTag {
	Economies 		= "economies",
	Gdp 			= "gdp",
	GdpPerCapita 	= "gdp_pc",
	Population 		= "population",
}

interface IDataProvider {
	GetEconomies(): Promise<IEconomy[]>;
	GetGdpItems(): Promise<IGdpItem[]>;
	GetGdpPerCapitaItems(): Promise<IGdpPerCapitaItem[]>;
	GetPopulationItems(): Promise<IPopulationItem[]>;
}

function DataProvider(): IDataProvider {

	const m_db_reader = DatabaseReader();

	const m_load_promises = new Map<DataTag, Promise<unknown>>();


	return {
		GetEconomies,
		GetGdpItems,
		GetGdpPerCapitaItems,
		GetPopulationItems,
	};


	async function GetEconomies(): Promise<IEconomy[]> {
		const items = await _GetLoadPromise(DataTag.Economies, async () => {
			const raw_db_items = await m_db_reader.GetEconomies();
			// there could be some data transformation before caching in m_load_promises
			return raw_db_items;
		});
		// there could be all sorts of complex logic here: filtering, mapping, sorting
		// return items.filter(item => item.type === "country");
		return items;
	}

	function GetGdpItems(): Promise<IGdpItem[]> {
		return _GetLoadPromise(DataTag.Gdp, () => m_db_reader.GetGdpItems());
	}

	function GetGdpPerCapitaItems(): Promise<IGdpPerCapitaItem[]> {
		return _GetLoadPromise(DataTag.GdpPerCapita, () => m_db_reader.GetGdpPerCapitaItems());
	}

	function GetPopulationItems(): Promise<IPopulationItem[]> {
		return _GetLoadPromise(DataTag.Population, () => m_db_reader.GetPopulationItems());
	}


	function _GetLoadPromise<T>(tag: DataTag, loader: () => Promise<T>): Promise<T> {
		let load_promise = m_load_promises.get(tag) as Promise<T> | undefined;

		if (load_promise === undefined) {
			load_promise = loader().catch((error: unknown) => {
				m_load_promises.delete(tag);
				throw error;
			});
			m_load_promises.set(tag, load_promise);
		}

		return load_promise;
	}
}
