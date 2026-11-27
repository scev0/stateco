import { GdpLoader } from "../gdp/gdp_loader";
import type { IGdpLoader } from "../gdp/gdp_loader";
import { LineChart } from "../line_chart";
import type { ILineChart, ILineChartPoint } from "../line_chart";
import { HideHTMLElement, InputSelect, ShowHTMLElement } from "../view-utils";
import type { IInputSelect, IInputSelectItem } from "../view-utils";

export { CountriesView };
export type { ICountriesView };


// The chart starts from this year, the last year is taken from the data
const FIRST_YEAR = 1990;

// Code of the world in the GDP data: it is an aggregate, but it is the first and the default value of the select
const WORLD_CODE = "WLD";

interface ICountriesView {
	// Page element, built when the view is created. It is always the same element.
	GetView: () => HTMLElement;
	// Loads the data and shows the chart. The data is loaded only once, so it is safe to call it on each
	// selection of the tab. If loading has failed, the next call tries again.
	Load: () => Promise<void>;
}


/**
 * Page of the "Countries" tab: select of a country (or the world) and the chart of its GDP by years.
 */
function CountriesView(): ICountriesView {

	const m_loader: IGdpLoader = GdpLoader();
	let m_is_load_started = false;

	let m_select_el: IInputSelect;
	let m_chart_el: ILineChart;
	let m_status_el: HTMLElement;
	const m_elem: HTMLElement =
	<div className="countries-view">
		<div className="countries-view-toolbar">
			{ m_select_el = InputSelect({ placeholder: "Country", onchange: _OnCountryChange }) }
		</div>
		<div className="countries-view-chart-panel">
			{ m_status_el = <div className="countries-view-status hidden" /> }
			{ m_chart_el = LineChart({
				format_axis_value: _FormatAxisValue,
				format_tooltip_value: _FormatValue,
				no_data_text: "No data",
			}) }
		</div>
	</div>;

	return {
		GetView,
		Load,
	};


	function GetView(): HTMLElement {
		return m_elem;
	}

	async function Load(): Promise<void> {
		if(m_is_load_started) {
			return;
		}
		m_is_load_started = true;

		_ShowStatus("Loading…");
		try {
			await m_loader.Load();
		} catch(error) {
			console.error("CountriesView:Load():", error);
			m_is_load_started = false;
			_ShowStatus("Failed to load GDP data.");
			return;
		}
		HideHTMLElement(m_status_el);

		m_select_el.SetItems(_BuildSelectItems());
		m_select_el.SetValue(WORLD_CODE);
		_ShowEconomy(WORLD_CODE);
	}

	function _ShowStatus(text: string): void {
		m_status_el.textContent = text;
		ShowHTMLElement(m_status_el);
	}

	// Countries and territories sorted by name, the world is the first
	function _BuildSelectItems(): IInputSelectItem[] {
		const items: IInputSelectItem[] = m_loader.GetEconomies()
			.filter((economy) => economy.type === "country" || economy.type === "territory")
			.sort((a, b) => a.name.localeCompare(b.name, "en"))
			.map((economy) => ({ id: economy.code, title: economy.name }));

		const world = m_loader.GetEconomyByCode(WORLD_CODE);
		if(world) {
			items.unshift({ id: world.code, title: world.name });
		}
		return items;
	}

	function _OnCountryChange(code: string): void {
		_ShowEconomy(code);
	}

	// Shows the GDP of one economy. More series can be passed to SetSeries() later to compare economies.
	function _ShowEconomy(code: string): void {
		const economy = m_loader.GetEconomyByCode(code);
		if(!economy) {
			m_chart_el.SetSeries([]);
			return;
		}

		const points: ILineChartPoint[] = [];
		m_loader.GetYears().forEach((year, index) => {
			if(year >= FIRST_YEAR) {
				points.push({ x: year, y: economy.values[index] });
			}
		});

		m_chart_el.SetSeries([{ id: economy.code, name: economy.name, points }]);
	}
}


/**
 * GDP in the tooltip. The data is in US$ millions: 31338014 - "31.34T" (trillions),
 * 4168 - "4.17B" (billions), 765 - "765M" (millions).
 */
function _FormatValue(value_millions: number): string {
	if(value_millions >= 1e6) {
		return (value_millions / 1e6).toFixed(2) + "T";
	}
	if(value_millions >= 1e3) {
		return (value_millions / 1e3).toFixed(2) + "B";
	}
	return Math.round(value_millions) + "M";
}

/**
 * GDP on the vertical axis: all ticks of the axis use the same unit, chosen by the biggest value
 * of the axis: "20T", "0.5B", "40M". Zero is "0".
 */
function _FormatAxisValue(value_millions: number, axis_max_millions: number): string {
	if(value_millions === 0) {
		return "0";
	}

	let divisor = 1;
	let suffix = "M";
	if(axis_max_millions >= 1e6) {
		divisor = 1e6;
		suffix = "T";
	} else if(axis_max_millions >= 1e3) {
		divisor = 1e3;
		suffix = "B";
	}
	return parseFloat((value_millions / divisor).toFixed(2)) + suffix;
}
