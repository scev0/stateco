import { YearlyLoader } from "./yearly_loader";
import type { IYearlyLoader } from "./yearly_loader";
import type { IDatabaseReader } from "../database/database_reader";

export { CreateIndicators };
export type { IIndicator };


// Indicator which can be shown on the chart of the "Countries" tab
interface IIndicator {
	id: string;                  // id of its button
	title: string;               // text of the button
	tooltip: string;             // tooltip of the button
	loader: IYearlyLoader;       // the data of the indicator, loaded when the indicator is shown for the first time
	format_value: (value: number) => string;                         // value in the tooltip of the chart
	format_axis_value: (value: number, max_tick: number) => string;  // tick of the vertical axis
}

// Unit of a value: the value is divided by |divisor| and the |suffix| is added
interface IValueUnit {
	divisor: number;
	suffix: string;
}

// Units from the biggest to the smallest. GDP is in US$ millions: 31338014 - "31.34T" (trillions of dollars)
const GDP_UNITS: IValueUnit[] = [
	{ divisor: 1e6, suffix: "T" },
	{ divisor: 1e3, suffix: "B" },
	{ divisor: 1, suffix: "M" },
];

// GDP per capita is in US dollars: 85420 - "85K" on the axis, "85,420" in the tooltip
const GDP_PC_UNITS: IValueUnit[] = [
	{ divisor: 1e3, suffix: "K" },
	{ divisor: 1, suffix: "" },
];

// Population is in thousands of people: 1412000 - "1.41B" (billions of people)
const POP_UNITS: IValueUnit[] = [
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
 * @param database database which gives the data of the indicators
 */
function CreateIndicators(database: IDatabaseReader): IIndicator[] {
	return [
		{
			id: "gdp",
			title: "GDP",
			tooltip: "GDP, Current USD",
			loader: YearlyLoader(() => database.GetGdpItems()),
			format_value: (value) => _FormatValue(value, GDP_UNITS),
			format_axis_value: (value, max_tick) => _FormatAxisValue(value, max_tick, GDP_UNITS),
		},
		{
			id: "gdp_pc",
			title: "GDP PC",
			tooltip: "GDP per capita, Current USD",
			loader: YearlyLoader(() => database.GetGdpPerCapitaItems()),
			format_value: (value) => GDP_PC_FORMATTER.format(value),
			format_axis_value: (value, max_tick) => _FormatAxisValue(value, max_tick, GDP_PC_UNITS),
		},
		{
			id: "pop",
			title: "POP",
			tooltip: "Total population",
			loader: YearlyLoader(() => database.GetPopulationItems()),
			format_value: (value) => _FormatValue(value, POP_UNITS),
			format_axis_value: (value, max_tick) => _FormatAxisValue(value, max_tick, POP_UNITS),
		},
	];
}


// The biggest unit which is not bigger than the value, the smallest one for small values
function _GetUnit(value: number, units: IValueUnit[]): IValueUnit {
	return units.find((unit) => value >= unit.divisor) || units[units.length - 1];
}

// Value in the tooltip: "31.34T", "4.17B", the smallest unit has no fractional part: "765M"
function _FormatValue(value: number, units: IValueUnit[]): string {
	const unit = _GetUnit(value, units);

	if(unit.divisor === 1) {
		return Math.round(value) + unit.suffix;
	}
	return (value / unit.divisor).toFixed(2) + unit.suffix;
}

// Tick of the vertical axis: all ticks use the same unit, chosen by the biggest tick: "20T", "0.5B", "40M".
// Zero is "0".
function _FormatAxisValue(value: number, max_tick: number, units: IValueUnit[]): string {
	if(value === 0) {
		return "0";
	}

	const unit = _GetUnit(max_tick, units);
	return parseFloat((value / unit.divisor).toFixed(2)) + unit.suffix;
}
