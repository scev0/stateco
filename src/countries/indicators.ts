
import type { IDataProvider } from "../database/data-provider";
import type { IDatabaseReader } from "../database/db-reader";
import type { IYearlyItem } from "../database/db-types";

export { CreateIndicators, Indicator };
export type { IIndicator };


// Indicator which can be shown on the chart of the "Countries" tab
interface IIndicator {
	id: string;                  // id of its button
	title: string;               // text of the button
	tooltip: string;             // tooltip of the button
	FormatValue: (value: number) => string;                         // value in the tooltip of the chart
	FormatAxisValue: (value: number, max_tick: number) => string;  // tick of the vertical axis

	LoadData(): Promise<void>;
	// Values for economy, null if the indicator has no data of the economy at all
	GetItemsByEconomyCode: (code: string) => IYearlyItem[] | null;
}

interface IIndicatorParams {
	id: string;                  // id of its button
	title: string;               // text of the button
	tooltip: string;             // tooltip of the button
	format_units: IFormatUnit[];

	GetItems: () => Promise<IYearlyItem[]>;
	FormatValue?: (value: number) => string;    // value in the tooltip of the chart
}

function Indicator(params: IIndicatorParams): IIndicator {

	let m_items: IYearlyItem[] = [];
	let m_items_by_code: Map<string, IYearlyItem[]> = new Map();

	return {
		id: params.id,
		title: params.title,
		tooltip: params.tooltip,
		FormatValue: params.FormatValue ?? FormatValue,
		FormatAxisValue,

		LoadData,
		GetItemsByEconomyCode: (code) => m_items_by_code.get(code) || null,
	};


	// Value in the tooltip: "31.34T", "4.17B", the smallest unit has no fractional part: "765M"
	function FormatValue(value: number): string {
		const unit = _GetUnit(value, params.format_units);

		if(unit.divisor === 1) {
			return Math.round(value) + unit.suffix;
		}
		return (value / unit.divisor).toFixed(2) + unit.suffix;
	}

	// Tick of the vertical axis: all ticks use the same unit,
	// chosen by the biggest tick: "20T", "0.5B", "40M". Zero is "0".
	function FormatAxisValue(value: number, max_tick: number): string {
		if(value === 0) {
			return "0";
		}

		const unit = _GetUnit(max_tick, params.format_units);
		return parseFloat((value / unit.divisor).toFixed(2)) + unit.suffix;
	}

	async function LoadData(): Promise<void> {
		m_items = await params.GetItems();

		// Years which have at least one value for any economy
		const years = Array.from(new Set(m_items.map((item) => item.year))).sort((a, b) => a - b);
		const items_by_code = new Map<string, IYearlyItem[]>();

		for(const item of m_items) {
			let economy_items = items_by_code.get(item.economy_code);
			if(!economy_items) {
				economy_items = years.map(year => ({
					economy_code: item.economy_code,
					year: year,
					value: null
				}));
				items_by_code.set(item.economy_code, economy_items);
			}
			for(const economy_item of economy_items) {
				if(economy_item.year === item.year) {
					economy_item.value = item.value;
				}
			}
		}

		m_items_by_code = items_by_code;
	}


	// The biggest unit which is not bigger than the value, the smallest one for small values
	function _GetUnit(value: number, units: IFormatUnit[]): IFormatUnit {
		return units.find((unit) => value >= unit.divisor) || units[units.length - 1];
	}
}

// Format of unit of a value: the value is divided by |divisor| and the |suffix| is added
interface IFormatUnit {
	divisor: number;
	suffix: string;
}

// Units from the biggest to the smallest. GDP is in US$ millions: 31338014 - "31.34T" (trillions of dollars)
const GDP_UNITS: IFormatUnit[] = [
	{ divisor: 1e6, suffix: "T" },
	{ divisor: 1e3, suffix: "B" },
	{ divisor: 1, suffix: "M" },
];

// GDP per capita is in US dollars: 85420 - "85K" on the axis, "85,420" in the tooltip
const GDP_PC_UNITS: IFormatUnit[] = [
	{ divisor: 1e3, suffix: "K" },
	{ divisor: 1, suffix: "" },
];

// Population is in thousands of people: 1412000 - "1.41B" (billions of people)
const POP_UNITS: IFormatUnit[] = [
	{ divisor: 1e6, suffix: "B" },
	{ divisor: 1e3, suffix: "M" },
	{ divisor: 1, suffix: "K" },
];


// Whole dollars with the thousands separator: 85,420
const GDP_PC_FORMATTER = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });

/**
 * Creates the indicators in the order of their buttons. The first one is shown when the page is opened.
 * To add an indicator, add its data to the database and describe it here.
 *
 * @param data_provider data_provider which gives the data of the indicators
 */
function CreateIndicators(data_provider: IDataProvider): IIndicator[] {
	return [
		Indicator({
			id: "gdp",
			title: "GDP",
			tooltip: "GDP, Current USD",
			format_units: GDP_UNITS,
			GetItems: () => data_provider.GetGdpItems(),
		}),
		Indicator({
			id: "gdp_pc",
			title: "GDP PC",
			tooltip: "GDP per capita, Current USD",
			format_units: GDP_PC_UNITS,
			GetItems: () => data_provider.GetGdpPerCapitaItems(),
			FormatValue: (value) => GDP_PC_FORMATTER.format(value),
		}),
		Indicator({
			id: "pop",
			title: "POP",
			tooltip: "Total population",
			format_units: POP_UNITS,
			GetItems: () => data_provider.GetPopulationItems(),
		}),
	];
}
