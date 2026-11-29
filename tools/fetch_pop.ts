// Downloads "Population, total" of the World Bank and saves it to the database (thousands of people):
// data/wb_pop_total.dat
//
// Run: node tools/fetch_pop.ts

import { RunFetchIndicator } from "./fetch_indicator.ts";

RunFetchIndicator({
	indicator_code: "SP.POP.TOTL",
	title: "population",
	value_divisor: 1000,
	Save: (database, items) => database.SavePopulationItems(items)
});
