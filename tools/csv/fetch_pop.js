const { fetchYearlyIndicator, run } = require('./wb_common');

// World Bank indicator "Population, total". Values are stored in thousands of people.
run(() => fetchYearlyIndicator({
	url: 'https://api.worldbank.org/v2/en/indicator/SP.POP.TOTL?downloadformat=csv',
	entry_prefix: 'API_SP.POP.TOTL_DS2_en_csv_v2_',
	title: 'population',
	value_divisor: 1000,
	output_file_name: 'wb_pop_total.dat'
}));
