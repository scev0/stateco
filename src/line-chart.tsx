import { HideHTMLElement, ShowHTMLElement } from "./view-utils";

export { LineChart };
export type { ILineChart, ILineChartProps, ILineChartSeries, ILineChartPoint };


interface ILineChartPoint {
	x: number;          // position on the horizontal axis, for example a year
	y: number | null;   // value, null - no data, the line is interrupted at this point
}

interface ILineChartSeries {
	id: string;
	name: string;                  // shown in the tooltip
	color?: string;                // CSS color, taken from the default palette if omitted
	points: ILineChartPoint[];     // sorted by x
}

interface ILineChartProps {
	// Label of a tick on the vertical axis; |max_tick| is the biggest tick of the axis,
	// it lets the formatter choose the same unit for all ticks
	format_axis_value: (value: number, max_tick: number) => string;
	// Value in the tooltip
	format_tooltip_value: (value: number) => string;
	// Text instead of the chart if the series have no values at all
	no_data_text?: string;
}

interface ILineChart extends HTMLElement {
	// Replaces all lines of the chart. Several series are drawn in one plot area with common axes.
	SetSeries: (series: ILineChartSeries[]) => void;
	// Replaces the formatters of the values given when the chart was created (for example, for another unit)
	SetFormat: (format_axis_value: ILineChartProps["format_axis_value"],
				format_tooltip_value: ILineChartProps["format_tooltip_value"]) => void;
}

// Point of a series which can be hovered, with its position in pixels
interface IHoverPoint {
	series: ILineChartSeries;
	color: string;
	x: number;
	y: number;
	px: number;
	py: number;
}

interface IPixelPoint {
	x: number;
	y: number;
}

const SVG_NAMESPACE = "http://www.w3.org/2000/svg";

const SERIES_COLORS = ["#f0626d", "#2d7fd3", "#2fa36b", "#e6a117", "#8a63d2", "#17a2b8"];

// Space between the edges of the chart and the plot area, px
const MARGIN_LEFT = 52;     // labels of the vertical axis
const MARGIN_RIGHT = 28;
const MARGIN_TOP = 16;
const MARGIN_BOTTOM = 32;   // labels of the horizontal axis

const MIN_X_LABEL_SPACING = 56;      // minimum distance between labels of the horizontal axis, px
const MIN_Y_TICK_SPACING = 50;       // minimum distance between ticks of the vertical axis, px
// Steps of the vertical axis are these numbers multiplied by a power of ten: 10, 20, 40, 50, 100, 200, 400, ...
const Y_STEP_MULTIPLIERS = [1, 2, 4, 5];
const EPSILON = 1e-9;            // protects rounding of numbers like 0.3 / 0.1 from errors of floating point
const X_STEPS = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000];

// Line of a series: dots at the data points, connected with segments which do not touch the dots
const DOT_RADIUS = 2.5;      // dot at a data point, px
const LINE_WIDTH = 3;        // segment between two dots, px
const DOT_GAP = 3;           // visible gap between a dot and the end of a segment, px
// Distance from the center of a dot to the end of a segment: the dot, the gap and the round cap of the segment
const SEGMENT_OFFSET = DOT_RADIUS + DOT_GAP + LINE_WIDTH / 2;

const MARKER_RADIUS = 4.5;
const TOOLTIP_GAP = 14;           // distance from the point to the edge of the tooltip, px
const TOOLTIP_ARROW_OFFSET = 20;  // distance from the edge of the tooltip to the arrow tip, px


/**
 * Line chart drawn with SVG: dashed grid, labels of the axes, one line per series
 * (dots at the data points connected with segments).
 * A hover over the plot area shows a marker on the nearest point and a tooltip with its value.
 * The chart is redrawn when its size changes. While the element is hidden it has no size and is not drawn.
 */
function LineChart(props: ILineChartProps): ILineChart {

	let m_series: ILineChartSeries[] = [];
	let m_format_axis_value = props.format_axis_value;
	let m_format_tooltip_value = props.format_tooltip_value;
	let m_hover_points: IHoverPoint[] = [];
	let m_hover_max_distance = 10;   // maximum horizontal distance from the cursor to a hovered point, px
	let m_marker_el: SVGElement | null = null;

	let m_svg_el: SVGElement;
	let m_tooltip_el: HTMLElement;
	let m_tooltip_title_el: HTMLElement;
	let m_tooltip_value_el: HTMLElement;
	let m_no_data_el: HTMLElement;
	const m_elem: ILineChart =
	<div className="line-chart">
		{ m_svg_el = _CreateSvgElement("svg", { "class": "line-chart-svg" }) }
		{ m_tooltip_el =
		<div className="line-chart-tooltip hidden">
			{ m_tooltip_title_el = <div className="line-chart-tooltip-title" /> }
			{ m_tooltip_value_el = <div className="line-chart-tooltip-value" /> }
		</div> }
		{ m_no_data_el = <div className="line-chart-no-data hidden">{ props.no_data_text || "No data" }</div> }
	</div>;

	m_elem.SetSeries = SetSeries;
	m_elem.SetFormat = SetFormat;

	new ResizeObserver(() => _Render()).observe(m_elem);

	return m_elem;


	function SetSeries(series: ILineChartSeries[]): void {
		m_series = series.slice();
		_Render();
	}

	function SetFormat(format_axis_value: ILineChartProps["format_axis_value"],
					   format_tooltip_value: ILineChartProps["format_tooltip_value"]): void {
		m_format_axis_value = format_axis_value;
		m_format_tooltip_value = format_tooltip_value;
		_Render();
	}

	function _Render(): void {
		_HideHover();
		while(m_svg_el.firstChild) {
			m_svg_el.removeChild(m_svg_el.firstChild);
		}
		m_marker_el = null;
		m_hover_points = [];
		HideHTMLElement(m_no_data_el);

		const width = m_elem.clientWidth;
		const height = m_elem.clientHeight;
		if(width === 0 || height === 0) {
			// The chart is hidden (for example its tab is not selected), it is drawn when it gets a size
			return;
		}
		m_svg_el.setAttribute("width", String(width));
		m_svg_el.setAttribute("height", String(height));
		m_svg_el.setAttribute("viewBox", `0 0 ${width} ${height}`);

		// Ranges of the data
		let x_min = Infinity;
		let x_max = -Infinity;
		let y_min = Infinity;
		let y_max = -Infinity;
		for(const series of m_series) {
			for(const point of series.points) {
				x_min = Math.min(x_min, point.x);
				x_max = Math.max(x_max, point.x);
				if(point.y !== null) {
					y_min = Math.min(y_min, point.y);
					y_max = Math.max(y_max, point.y);
				}
			}
		}
		if(m_series.length === 0) {
			return;
		}
		if(y_max === -Infinity) {
			ShowHTMLElement(m_no_data_el);
			return;
		}

		// Plot area
		const plot_left = MARGIN_LEFT;
		const plot_top = MARGIN_TOP;
		const plot_width = Math.max(10, width - MARGIN_LEFT - MARGIN_RIGHT);
		const plot_height = Math.max(10, height - MARGIN_TOP - MARGIN_BOTTOM);
		const plot_right = plot_left + plot_width;
		const plot_bottom = plot_top + plot_height;

		// Vertical axis: starts from zero, ticks are "nice" numbers. The chart may go above the last tick.
		const data_min = Math.min(0, y_min);
		const data_max = y_max > data_min ? y_max : data_min + 1;
		const y_axis = _GetYAxis(data_min, data_max, plot_height);
		const max_tick = y_axis.min + y_axis.tick_count * y_axis.step;

		const x_span = x_max - x_min;
		const GetPx = (x: number): number => {
			return x_span === 0 ? plot_left + plot_width / 2 : plot_left + (x - x_min) / x_span * plot_width;
		};
		const GetPy = (y: number): number => {
			return plot_bottom - (y - y_axis.min) / (y_axis.max - y_axis.min) * plot_height;
		};

		// Grid and labels of the vertical axis
		for(let i = 0; i <= y_axis.tick_count; i++) {
			const value = y_axis.min + i * y_axis.step;
			const py = GetPy(value);

			_CreateSvgElement("line", {
				"class": i === 0 ? "line-chart-axis" : "line-chart-grid",
				x1: plot_left, x2: plot_right, y1: _Fixed(py), y2: _Fixed(py)
			}, m_svg_el);

			const label_el = _CreateSvgElement("text", {
				"class": "line-chart-label",
				x: plot_left - 10, y: _Fixed(py), dy: "0.32em", "text-anchor": "end"
			}, m_svg_el);
			label_el.textContent = m_format_axis_value(value, max_tick);
		}

		// Labels of the horizontal axis
		const x_step = _GetXStep(x_span, plot_width);
		for(let x = Math.ceil(x_min / x_step) * x_step; x <= x_max; x += x_step) {
			const label_el = _CreateSvgElement("text", {
				"class": "line-chart-label",
				x: _Fixed(GetPx(x)), y: plot_bottom + 20, "text-anchor": "middle"
			}, m_svg_el);
			label_el.textContent = String(x);
		}

		// Lines. A value of null interrupts the line, a single point between gaps is drawn as a dot.
		m_series.forEach((series, series_index) => {
			const color = series.color || SERIES_COLORS[series_index % SERIES_COLORS.length];
			const segments: IPixelPoint[][] = [];
			let segment: IPixelPoint[] = [];

			for(const point of series.points) {
				if(point.y === null) {
					if(segment.length > 0) {
						segments.push(segment);
					}
					segment = [];
					continue;
				}

				const pixel = { x: GetPx(point.x), y: GetPy(point.y) };
				segment.push(pixel);
				m_hover_points.push({ series, color, x: point.x, y: point.y, px: pixel.x, py: pixel.y });
			}
			if(segment.length > 0) {
				segments.push(segment);
			}

			// Segments are drawn first, so that the dots are over them. A segment of a single point has only a dot.
			const lines_path = segments.map(_BuildLinesPath).filter((d) => d !== "").join(" ");
			const dots_path = segments.map(_BuildDotsPath).join(" ");
			if(lines_path !== "") {
				_CreateSvgElement("path", {
					"class": "line-chart-line", d: lines_path, stroke: color, "stroke-width": LINE_WIDTH
				}, m_svg_el);
			}
			_CreateSvgElement("path", {
				"class": "line-chart-dots", d: dots_path, stroke: color, "stroke-width": DOT_RADIUS * 2
			}, m_svg_el);
		});

		// Marker of the hovered point and the transparent area which catches the pointer
		m_marker_el = _CreateSvgElement("circle", {
			"class": "line-chart-marker", r: MARKER_RADIUS, display: "none"
		}, m_svg_el);

		const hover_area_el = _CreateSvgElement("rect", {
			"class": "line-chart-hover-area",
			x: plot_left, y: 0, width: plot_width, height: plot_bottom
		}, m_svg_el);
		hover_area_el.addEventListener("pointermove", _OnPointerMove);
		hover_area_el.addEventListener("pointerleave", _HideHover);

		// The nearest data point is hovered if it is not farther than half of the distance between points
		m_hover_max_distance = Math.max(10, x_span === 0 ? 10 : plot_width / x_span / 2);
	}

	function _OnPointerMove(event: PointerEvent): void {
		const rect = m_svg_el.getBoundingClientRect();
		const mouse_x = event.clientX - rect.left;
		const mouse_y = event.clientY - rect.top;

		// The nearest column of points first, then the nearest point in the column
		let nearest: IHoverPoint | null = null;
		let best_dx = Infinity;
		let best_dy = Infinity;
		for(const point of m_hover_points) {
			const dx = Math.abs(point.px - mouse_x);
			const dy = Math.abs(point.py - mouse_y);
			if(dx < best_dx - 0.5 || (Math.abs(dx - best_dx) <= 0.5 && dy < best_dy)) {
				nearest = point;
				best_dx = dx;
				best_dy = dy;
			}
		}

		if(nearest === null || best_dx > m_hover_max_distance) {
			_HideHover();
		} else {
			_ShowHover(nearest);
		}
	}

	function _ShowHover(point: IHoverPoint): void {
		if(m_marker_el !== null) {
			m_marker_el.setAttribute("cx", _Fixed(point.px));
			m_marker_el.setAttribute("cy", _Fixed(point.py));
			m_marker_el.setAttribute("stroke", point.color);
			m_marker_el.removeAttribute("display");
		}

		m_tooltip_title_el.textContent = `${point.series.name} (${point.x})`;
		m_tooltip_value_el.textContent = m_format_tooltip_value(point.y);
		ShowHTMLElement(m_tooltip_el);

		// Below the point and to the right of it, if there is enough room; otherwise above and to the left.
		// The arrow of the tooltip always points to the point.
		const chart_width = m_elem.clientWidth;
		const chart_height = m_elem.clientHeight;
		const tooltip_width = m_tooltip_el.offsetWidth;
		const tooltip_height = m_tooltip_el.offsetHeight;

		const is_below = point.py + TOOLTIP_GAP + tooltip_height <= chart_height;
		const is_left_aligned = point.px - TOOLTIP_ARROW_OFFSET + tooltip_width <= chart_width;

		const left = is_left_aligned ? point.px - TOOLTIP_ARROW_OFFSET : point.px + TOOLTIP_ARROW_OFFSET - tooltip_width;
		const top = is_below ? point.py + TOOLTIP_GAP : point.py - TOOLTIP_GAP - tooltip_height;

		m_tooltip_el.classList.toggle("below", is_below);
		m_tooltip_el.classList.toggle("above", !is_below);
		m_tooltip_el.classList.toggle("align-left", is_left_aligned);
		m_tooltip_el.classList.toggle("align-right", !is_left_aligned);
		m_tooltip_el.style.left = `${Math.max(0, left)}px`;
		m_tooltip_el.style.top = `${Math.max(0, top)}px`;
	}

	function _HideHover(): void {
		HideHTMLElement(m_tooltip_el);
		if(m_marker_el !== null) {
			m_marker_el.setAttribute("display", "none");
		}
	}
}


function _CreateSvgElement(tag: string,
						   attributes: { [name: string]: string | number } = {},
						   parent?: Element): SVGElement
{
	const element = document.createElementNS(SVG_NAMESPACE, tag) as SVGElement;
	for(const name in attributes) {
		element.setAttribute(name, String(attributes[name]));
	}
	if(parent) {
		parent.appendChild(element);
	}
	return element;
}

/**
 * Dots of a line: a segment of zero length ("M x,y L x,y") with a round cap is drawn as a circle,
 * its diameter is the stroke width.
 */
function _BuildDotsPath(points: IPixelPoint[]): string {
	return points.map((p) => `M${_Fixed(p.x)},${_Fixed(p.y)} L${_Fixed(p.x)},${_Fixed(p.y)}`).join(" ");
}

/**
 * Segments between neighbouring dots. A segment starts and ends at the same distance (SEGMENT_OFFSET) from the
 * centers of its dots whatever the slope is. If the dots are closer than two offsets, there is no segment.
 *
 * @returns path data, empty string if there are no segments
 */
function _BuildLinesPath(points: IPixelPoint[]): string {
	const commands: string[] = [];

	for(let i = 0; i < points.length - 1; i++) {
		const from = points[i];
		const to = points[i + 1];
		const dx = to.x - from.x;
		const dy = to.y - from.y;
		const distance = Math.hypot(dx, dy);

		if(distance > SEGMENT_OFFSET * 2) {
			// Unit vector from the first dot to the second one
			const ux = dx / distance;
			const uy = dy / distance;

			commands.push(
				`M${_Fixed(from.x + ux * SEGMENT_OFFSET)},${_Fixed(from.y + uy * SEGMENT_OFFSET)} ` +
				`L${_Fixed(to.x - ux * SEGMENT_OFFSET)},${_Fixed(to.y - uy * SEGMENT_OFFSET)}`
			);
		}
	}
	return commands.join(" ");
}

function _Fixed(value: number): string {
	return value.toFixed(1);
}

// Scale of the vertical axis
interface IYAxis {
	min: number;          // value at the bottom of the plot area
	max: number;          // value at the top of the plot area, it can be above the last tick
	step: number;         // distance between ticks
	tick_count: number;   // number of intervals between the ticks, from |min| to the last tick
}

/**
 * Chooses the scale of the vertical axis: the smallest step (1, 2, 4 or 5 multiplied by a power of ten) at which
 * the ticks are not closer than MIN_Y_TICK_SPACING. The top of the scale is the maximum of the data rounded up
 * to a half of the step, so there is little empty space above the chart. The last tick is the biggest multiple
 * of the step which fits the scale: for the data maximum of 173 and the step of 40 the ticks are 0, 40, 80, 120, 160
 * and the top of the scale is 180.
 */
function _GetYAxis(data_min: number, data_max: number, plot_height: number): IYAxis {
	const first_exponent = Math.floor(Math.log10(data_max - data_min)) - 2;
	const last_exponent = first_exponent + 3;

	// The step bigger than the whole range always fits, it is the answer if the plot area is too small for any step
	const fallback_axis = _BuildYAxis(data_min, data_max, Math.pow(10, last_exponent));
	for(let exponent = first_exponent; exponent <= last_exponent; exponent++) {
		for(const multiplier of Y_STEP_MULTIPLIERS) {
			const candidate = _BuildYAxis(data_min, data_max, multiplier * Math.pow(10, exponent));
			if(candidate.step / (candidate.max - candidate.min) * plot_height >= MIN_Y_TICK_SPACING) {
				return candidate;
			}
		}
	}
	return fallback_axis;
}

function _BuildYAxis(data_min: number, data_max: number, step: number): IYAxis {
	const half_step = step / 2;
	const min = Math.floor(data_min / step + EPSILON) * step;
	const max = Math.ceil(data_max / half_step - EPSILON) * half_step;

	return { min, max, step, tick_count: Math.floor((max - min) / step + EPSILON) };
}

// The smallest step of the horizontal axis at which labels do not overlap
function _GetXStep(span: number, plot_width: number): number {
	for(const step of X_STEPS) {
		if(span / step * MIN_X_LABEL_SPACING <= plot_width) {
			return step;
		}
	}
	return X_STEPS[X_STEPS.length - 1];
}
