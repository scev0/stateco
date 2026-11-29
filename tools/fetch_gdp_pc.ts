// Downloads "GDP per capita (current US$)" of the World Bank and saves it to the database (US dollars):
// data/wb_gdp_pc_cur_usd.dat
//
// Run: node tools/fetch_gdp_pc.ts

import { RunFetchIndicator } from "./fetch_indicator.ts";

RunFetchIndicator({
	indicator_code: "NY.GDP.PCAP.CD",
	title: "GDP per capita",
	value_divisor: 1,
	Save: (database, items) => database.SaveGdpPerCapitaItems(items)
});
