
export { Resizer };
export type { IResizer };


const MIN_LEFT_WIDTH = 280;    // minimum width of the left column, px
const MIN_RIGHT_WIDTH = 290;   // minimum width of the right column, px (same as in CSS)


/** Draggable splitter between the columns */
interface IResizer {
	/** Subscribes to the pointer events of the splitter */
	Init(): void;
}


/**
 * Changes the width of the left column: drag the splitter with a mouse or a finger.
 * The width is written to the CSS variable --left-col of |layout_el|.
 *
 * @param layout_el      container with three columns (grid)
 * @param resizer_el     splitter between the columns
 * @param left_panel_el  left column (classifier tree)
 */
function Resizer(layout_el: HTMLElement, resizer_el: HTMLElement, left_panel_el: HTMLElement): IResizer {

	let m_start_x = 0;       // cursor position at the start of dragging
	let m_start_width = 0;   // width of the left column at the start of dragging

	return {
		Init
	};


	function Init(): void {
		resizer_el.addEventListener("pointerdown", _OnPointerDown);
		resizer_el.addEventListener("pointermove", _OnPointerMove);
		resizer_el.addEventListener("pointerup", _StopResize);
		resizer_el.addEventListener("pointercancel", _StopResize);
	}

	function _OnPointerDown(event: PointerEvent): void {
		m_start_x = event.clientX;
		m_start_width = left_panel_el.getBoundingClientRect().width;

		// Pointer events keep going to the splitter even when the cursor leaves it
		resizer_el.setPointerCapture(event.pointerId);
		resizer_el.classList.add("dragging");
		document.body.classList.add("resizing");
		event.preventDefault();
	}

	function _OnPointerMove(event: PointerEvent): void {
		if(!resizer_el.hasPointerCapture(event.pointerId)) {
			return;
		}

		// Upper limit: the right column must not become narrower than its minimum
		const max_width = Math.max(
			MIN_LEFT_WIDTH,
			layout_el.clientWidth - resizer_el.offsetWidth - MIN_RIGHT_WIDTH
		);
		const width = m_start_width + (event.clientX - m_start_x);
		const clamped = Math.min(Math.max(width, MIN_LEFT_WIDTH), max_width);

		layout_el.style.setProperty("--left-col", `${clamped}px`);
	}

	// End of dragging
	function _StopResize(): void {
		resizer_el.classList.remove("dragging");
		document.body.classList.remove("resizing");
	}
}
