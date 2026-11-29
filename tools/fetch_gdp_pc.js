const { fetchYearlyIndicator, run } = require('./wb_common');

// World Bank indicator "GDP per capita (current US$)". Values are stored in US dollars rounded to an integer.
run(() => fetchYearlyIndicator({
	url: 'https://api.worldbank.org/v2/en/indicator/NY.GDP.PCAP.CD?downloadformat=csv',
	entry_prefix: 'API_NY.GDP.PCAP.CD_DS2_en_csv_v2_',
	title: 'GDP per capita',
	value_divisor: 1,
	output_file_name: 'wb_gdp_pc_cur_usd.dat'
}));
