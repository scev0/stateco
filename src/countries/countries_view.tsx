import { GdpLoader } from "../gdp/gdp_loader";
import type { IGdpLoader } from "../gdp/gdp_loader";
import { LineChart } from "../line_chart";
import type { ILineChart, ILineChartPoint, ILineChartSeries } from "../line_chart";
import { HideHTMLElement, InputSelect, ShowHTMLElement } from "../view-utils";
import type { IInputSelect, IInputSelectItem } from "../view-utils";

export { CountriesView };
export type { ICountriesView };


// The chart starts from this year, the last year is taken from the data
const FIRST_YEAR = 1990;

// Code of the world in the GDP data: it is an aggregate, but it is the first and the default value of the select
const WORLD_CODE = "WLD";

// Colors of the charts (Tableau 10 palette with red moved to the first place). The first color is the color of the
// chart of the country selected above the chart, the others are given to the countries added for comparison.
// The number of colors is the maximum number of charts shown at once.
const SERIES_COLORS = [
	"#e15759", "#4e79a7", "#f28e2b", "#59a14f", "#76b7b2",
	"#edc948", "#b07aa1", "#ff9da7", "#9c755f", "#bab0ac"
];
const MAX_SERIES_COUNT = SERIES_COLORS.length;

// Chart of an economy: its color and whether it is hidden. The chart of the economy selected above the chart
// is the first one, the others are added for comparison.
interface ICompareItem {
	code: string;
	color: string;
	is_hidden: boolean;   // the chart is not drawn, but its row stays in the list
}

interface ICountriesView {
	// Page element, built when the view is created. It is always the same element.
	GetView: () => HTMLElement;
	// Loads the data and shows the chart. The data is loaded only once, so it is safe to call it on each
	// selection of the tab. If loading has failed, the next call tries again.
	Load: () => Promise<void>;
}


/**
 * Page of the "Countries" tab: select of a country (or the world), the chart of its GDP by years and
 * a block to the right of the chart where more countries can be added to the chart for comparison.
 */
function CountriesView(): ICountriesView {

	const m_loader: IGdpLoader = GdpLoader();
	let m_is_load_started = false;

	let m_all_items: IInputSelectItem[] = [];   // all values of the selects: the world, countries and territories
	let m_main_code = WORLD_CODE;               // economy selected above the chart, it cannot be removed
	let m_is_main_hidden = false;               // the chart of the main economy is hidden
	let m_compare_items: ICompareItem[] = [];   // economies added for comparison, in the order of adding
	let m_toggle_els: Map<string, HTMLElement> = new Map();   // buttons "Show / Hide" of the list, by economy code

	let m_select_el: IInputSelect;
	let m_compare_select_el: IInputSelect;
	let m_legend_el: HTMLElement;
	let m_chart_el: ILineChart;
	let m_status_el: HTMLElement;
	const m_elem: HTMLElement =
	<div className="countries-view">
		<div className="countries-view-toolbar">
			{ m_select_el = InputSelect({ placeholder: "Country", onchange: _OnCountryChange }) }
		</div>
		<div className="countries-view-chart-panel">
			{ m_status_el = <div className="countries-view-status hidden" /> }
			<div className="countries-view-chart-row">
				<div className="countries-view-chart-box">
					{ m_chart_el = LineChart({
						format_axis_value: _FormatAxisValue,
						format_tooltip_value: _FormatValue,
						no_data_text: "No data",
					}) }
				</div>
				<div className="countries-view-compare">
					<div className="countries-view-compare-title">Select to compare:</div>
					{ m_compare_select_el = InputSelect({ placeholder: "Country", onchange: _OnCompareChange }) }
					{ m_legend_el = <div className="countries-view-legend" /> }
				</div>
			</div>
		</div>
	</div>;

	// There is nothing to select until the data is loaded
	m_compare_select_el.SetDisabled(true);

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

		m_all_items = _BuildSelectItems();
		m_select_el.SetItems(m_all_items);
		m_select_el.SetValue(WORLD_CODE);
		_Refresh();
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

	// The select above the chart: the chosen economy becomes the main one and its chart is shown. If it was added
	// for comparison, it is moved out of the comparison list.
	function _OnCountryChange(code: string): void {
		m_main_code = code;
		m_is_main_hidden = false;
		m_compare_items = m_compare_items.filter((item) => item.code !== code);
		_Refresh();
	}

	// The select of the comparison block: adds the chart of the chosen economy
	function _OnCompareChange(code: string): void {
		const color = _GetFreeColor();
		if(color === null || code === m_main_code || m_compare_items.some((item) => item.code === code)) {
			return;
		}

		m_compare_items.push({ code, color, is_hidden: false });
		_Refresh();
	}

	function _OnCompareRemove(code: string): void {
		m_compare_items = m_compare_items.filter((item) => item.code !== code);
		_Refresh();
	}

	// The first color which is not used by the added charts (the first color of the palette is the main chart's)
	function _GetFreeColor(): string | null {
		const free_color = SERIES_COLORS.slice(1).find(
			(color) => !m_compare_items.some((item) => item.color === color)
		);
		return free_color || null;
	}

	function _Refresh(): void {
		_UpdateChart();
		_UpdateLegend();
		_UpdateCompareSelect();
	}

	// All charts: the main economy is the first one, then the added ones in the order of adding
	function _GetItems(): ICompareItem[] {
		const main_item: ICompareItem = { code: m_main_code, color: SERIES_COLORS[0], is_hidden: m_is_main_hidden };
		return [main_item].concat(m_compare_items);
	}

	// Only shown charts are drawn, so the scale of the axis follows them
	function _UpdateChart(): void {
		const series: ILineChartSeries[] = [];

		for(const item of _GetItems()) {
			const economy_series = item.is_hidden ? null : _BuildSeries(item.code, item.color);
			if(economy_series) {
				series.push(economy_series);
			}
		}
		m_chart_el.SetSeries(series);
	}

	function _BuildSeries(code: string, color: string): ILineChartSeries | null {
		const economy = m_loader.GetEconomyByCode(code);
		if(!economy) {
			return null;
		}

		const points: ILineChartPoint[] = [];
		m_loader.GetYears().forEach((year, index) => {
			if(year >= FIRST_YEAR) {
				points.push({ x: year, y: economy.values[index] });
			}
		});
		return { id: economy.code, name: economy.name, color, points };
	}

	// List of the charts: color, name, the button which shows or hides the chart and, except the main chart,
	// the button which removes the chart
	function _UpdateLegend(): void {
		while(m_legend_el.firstChild) {
			m_legend_el.removeChild(m_legend_el.firstChild);
		}
		m_toggle_els.clear();

		_GetItems().forEach((item, index) => {
			m_legend_el.appendChild(_CreateLegendItem(item, index > 0));
		});
	}

	function _CreateLegendItem(item: ICompareItem, is_removable: boolean): HTMLElement {
		const economy = m_loader.GetEconomyByCode(item.code);
		const name = economy ? economy.name : item.code;

		const swatch_el: HTMLElement = <span className="countries-view-legend-swatch" />;
		swatch_el.style.background = item.color;

		// The icon shows the current state, the button and its tooltip tell the action
		const toggle_action = item.is_hidden ? "Show" : "Hide";
		const toggle_el: HTMLElement =
			<button className="countries-view-legend-button" type="button" title={ toggle_action }
				onclick={ () => _OnToggleVisibility(item.code) }
			>
				<span className={ "countries-view-legend-icon " + (item.is_hidden ? "icon-eye-off" : "icon-eye") } />
			</button>;
		toggle_el.setAttribute("aria-label", `${toggle_action} ${name}`);
		m_toggle_els.set(item.code, toggle_el);

		// A long name is cut with an ellipsis, the whole name is the tooltip of the row
		const item_el: HTMLElement =
			<div className={ "countries-view-legend-item" + (item.is_hidden ? " chart-hidden" : "") } title={ name }>
				{ swatch_el }
				<span className="countries-view-legend-name">{ name }</span>
				{ toggle_el }
			</div>;

		if(is_removable) {
			const remove_el: HTMLElement =
				<button className="countries-view-legend-button countries-view-legend-remove" type="button" title="Remove"
					onclick={ () => _OnCompareRemove(item.code) }
				>
					×
				</button>;
			remove_el.setAttribute("aria-label", `Remove ${name}`);
			item_el.appendChild(remove_el);
		} else {
			// The main chart cannot be removed: an empty place keeps the buttons "Show / Hide" in one column
			item_el.appendChild(<span className="countries-view-legend-button-place" />);
		}
		return item_el;
	}

	// Shows or hides the chart, its row stays in the list
	function _OnToggleVisibility(code: string): void {
		if(code === m_main_code) {
			m_is_main_hidden = !m_is_main_hidden;
		} else {
			const item = m_compare_items.find((compare_item) => compare_item.code === code);
			if(item) {
				item.is_hidden = !item.is_hidden;
			}
		}
		_UpdateChart();
		_UpdateLegend();

		// The list is built again: keep the focus on the button for keyboard users
		const toggle_el = m_toggle_els.get(code);
		if(toggle_el) {
			toggle_el.focus();
		}
	}

	// The select offers the economies which are not on the chart yet and is disabled when there is no room
	// for one more chart. The chosen value is dropped from the list, so the field is empty after the choice.
	function _UpdateCompareSelect(): void {
		const used_codes = new Set<string>([m_main_code]);
		m_compare_items.forEach((item) => used_codes.add(item.code));

		m_compare_select_el.SetItems(m_all_items.filter((item) => !used_codes.has(item.id)));

		const is_full = used_codes.size >= MAX_SERIES_COUNT;
		m_compare_select_el.SetDisabled(is_full);
		m_compare_select_el.title = is_full ? `Maximum of ${MAX_SERIES_COUNT} charts` : "";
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
