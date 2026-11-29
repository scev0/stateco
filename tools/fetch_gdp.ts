// Downloads "GDP (current US$)" of the World Bank and saves it to the database (millions of US dollars):
// data/wb_gdp_cur_usd.dat
//
// Run: node tools/fetch_gdp.ts

import { RunFetchIndicator } from "./fetch_indicator.ts";

RunFetchIndicator({
	indicator_code: "NY.GDP.MKTP.CD",
	title: "GDP",
	value_divisor: 1000000,
	Save: (database, items) => database.SaveGdpItems(items)
});
